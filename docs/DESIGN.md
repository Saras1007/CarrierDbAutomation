# Carrier DB Automation – Design & Discussion

## 1. Goal

- **Automate** inserting carrier-related records into MongoDB so the carrier is available in the application.
- **Support** multiple environments (dev, qa, uat, prod) across two server types (AWS, Azure).
- **Keep credentials safe:** connection strings are provided, but **username and password must be supplied by the user at runtime** (not stored in code/config).
- **Improve usability:** provide a **user-friendly UI form** so non-technical users can add carriers without touching the database.

---

## 2. Environment Matrix

| Server | dev | qa | uat | prod |
|--------|-----|-----|-----|------|
| AWS    | ✓   | ✓   | ✓   | ✓    |
| Azure  | ✓   | ✓   | ✓   | ✓    |

- **Up to 8 MongoDB instances** (2 × 4), each with its own connection string.
- User selects **one** target (e.g. “AWS – qa”) when adding a carrier; credentials are entered at that time.

---

## 3. Collections & Relationships

### 3.1 Tms_Carrier (main record)

- One document per carrier.
- **Key fields:** `DisplayName`, `Description`, `SystemCode`, `SystemName`, `Website`, `SCAC`, `Active`, `Deleted`, audit fields, `LogoUrl`, `ServiceLevels`, `SpecialServices`, `Metadata`, `CustomProperties`, `CarrierType`, `CarrierSettings`, `IsServiceLevel`, `DefaultLabelType`, **`Company_Ids`**.

**Decided:**

| Topic | Decision |
|-------|----------|
| **Company_Ids** | Fetch **dynamically from Tms_Company** table. User can multi-select companies in the UI. **If nothing is selected** → no company-level restriction (use empty array `[]` or omit so carrier is available to all). |
| **CreatedBy / UpdatedBy** | Use **default values** (configurable in config, e.g. one ObjectId per environment for “Carrier Tool” or system user). |
| **Metadata.AccountForm** | User picks existing form (e.g. Generic, FedEx) by SystemName; no new Tms_EntityForm in v1. |
| **SCAC** | **Dynamic field, not mandatory.** User can leave blank if not applicable. |
| **SystemCode** | **Static value** (e.g. constant like `"generic"` or a simple rule in config; not tied to SCAC). |

- **Tms_Company:** Used to populate the company multi-select. Backend reads from **Tms_Company** (e.g. `_id` + display field) and returns list; user selection becomes `Company_Ids` on the carrier. Empty selection = no company restriction.

---

### 3.2 Tms_CarrierServiceLevel (1 → many per carrier)

- Multiple service levels per carrier (e.g. Standard, Express).
- **Carrier_Id** = `ObjectId` of the Tms_Carrier just inserted (or selected).
- **ServiceLevelType** e.g. `"LTL"`.
- One of them can be **Default: true**.

**Design questions:**

| Topic | Question | Suggestion for discussion |
|-------|----------|---------------------------|
| **Minimum count** | Must every carrier have at least one service level? | Assume **yes** – UI asks for at least one (e.g. “Standard” as default). |
| **Naming** | DisplayName / SystemCode / CarrierReference – same value or different? | Often same for “Standard”; we can default all three from one input. |
| **CreatedOnUtc / UpdatedOnUtc** | Your sample has `null` – use null or set to now? | Decide one rule (e.g. set to now for consistency). |

---

### 3.3 Tms_EntityForm (account forms)

- Defines **account form** structure (e.g. FedEx account, Generic account).
- **Tms_Carrier** references it via **Metadata.AccountForm** (e.g. `"Tms.Carrier.GenericRate.Account"`) – this is the **SystemName** of the form.

**Design questions:**

| Topic | Question | Suggestion for discussion |
|-------|----------|---------------------------|
| **When do we insert here?** | Only when adding a **new carrier type** with a new account form? | For “add carrier” we likely **only reference** an existing form (e.g. Generic). New form creation = separate, rarer flow. |
| **Scope of this automation** | Is “add carrier” = Carrier + ServiceLevel(s) only, and EntityForm is out of scope for v1? | Recommend: **v1 = Carrier + ServiceLevel(s)**; EntityForm = “pick from existing list” in UI. |

---

## 4. Challenges & Mitigations

| Challenge | Mitigation |
|-----------|------------|
| **Credentials** | Never store username/password in repo. Use: (1) env vars, or (2) UI prompt at runtime, or (3) integration with existing secrets (e.g. Azure Key Vault / AWS Secrets Manager). For “dynamic by user,” prompt in UI or CLI. |
| **Connection strings** | Store **templates** only (e.g. `mongodb+srv://<USER>:<PASSWORD>@cluster-aws-qa.xxx.net/DBNAME`). Replace `<USER>` and `<PASSWORD>` at runtime. |
| **Wrong environment** | Clear labels in UI (e.g. “AWS – QA”), confirmation step (“You are about to add to AWS QA”), and optional “dry run” (validate only, no insert). |
| **Duplicate carrier** | Check by SCAC (and/or DisplayName) before insert; show “already exists” and optionally support update or skip. |
| **Partial failure** | Insert Carrier first, then ServiceLevel(s). If ServiceLevel insert fails, we have carrier without levels – consider MongoDB **transaction** (if replica set) to roll back both. |
| **Company_Ids** | Fetch from Tms_Company at runtime; if user selects none → use empty array (no company restriction). |
| **CreatedBy / UpdatedBy** | Default ObjectIds in config per environment. |
| **Non-technical users** | UI with: dropdown for environment, form for carrier + service levels, validation messages, and “Success” / “Already exists” feedback. |
| **Audit** | Log who (which user or “tool”) added which carrier, when, and to which environment (e.g. in app logs or a simple audit collection). |
| **Migration – Company_Ids** | Source and target may have different Tms_Company documents (different _ids). On migration, either re-select companies in target, copy as-is with warning, or use empty (no restriction). See §7.2. |
| **Migration – duplicate in target** | Before inserting migrated carrier, check target for existing carrier with same SCAC (or DisplayName); show “Already exists” and optionally skip or (later) update. |

---

## 5. Architecture Options

### Chosen: Deployable web UI

- **What:** Web app (e.g. Node + Express + frontend, or React/Vue with API) that can be **deployed** so internal teams access it via a **shared URL** (no “run on my laptop” required).
- **Flow:** User selects environment, enters DB username/password, fills carrier form, submits; backend builds connection string from config URL + credentials and inserts Carrier + ServiceLevel(s).
- **Deployment:** Host on internal or cloud (e.g. Azure App Service, AWS Elastic Beanstalk, or internal IIS/Node server). See **§9 Deployment** below.

---

## 6. Connection URLs & Credentials

- **URLs in code/config:** Connection **URLs (without credentials)** are maintained in **JSON config files** (e.g. `environments.json`). Each environment has a template URL like `mongodb+srv://<USER>:<PASSWORD>@host/dbname`.
- **Credentials in UI only:** The app exposes **username** and **password** fields. User enters them at runtime; app substitutes into the URL for the selected environment. Credentials are kept in memory for the session only (never stored or logged).
- **No credentials in repo:** Username/password are never committed; only the URL template (with placeholders) lives in config.

---

## 7. First Page (Home) – Two Operations

The **first page** of the app presents two clear choices:

| Operation | Purpose |
|-----------|---------|
| **Create New** | Add a new carrier from scratch (form-based). Target one environment; user enters carrier details + service levels. |
| **Migration** | Copy an **existing** carrier (and its service levels) from **one DB to another**. User supplies the source carrier identifier (e.g. Tms_Carrier `_id`), picks source and target environments, and the app reads from source and inserts into target. |

- **Create New** → leads to the flow in **§7.1**.
- **Migration** → leads to the flow in **§7.2**.

**First-page layout (sketch):**

- Title: e.g. “Carrier DB Tool” or “Carrier Operations”.
- Two clear actions (cards or buttons):
  - **Create New** – “Add a new carrier to an environment.”
  - **Migration** – “Copy an existing carrier from one database to another (e.g. dev → qa).”
- User picks one and is taken to the corresponding flow (Create New form or Migration wizard).

---

### 7.1 “Create New” Flow (UI)

1. **Select environment** (e.g. AWS – dev, Azure – qa) from dropdown (options from config).
2. **Enter DB username & password** and “Connect” – backend builds URL from config + credentials and validates connection.
3. **Companies (optional):** Backend fetches list from **Tms_Company**; user can multi-select. If **none selected** → carrier is not restricted at company level (e.g. `Company_Ids: []`).
4. **CreatedBy/UpdatedBy** – filled from default values in config.
5. **Carrier form:** DisplayName, Description, SCAC (optional), Website, SystemName, AccountForm (dropdown from existing forms), CarrierSettings, SpecialServices, LogoUrl, etc. **SystemCode** = static value from config.
6. **Service levels:** At least one; user adds name, type (e.g. LTL), default flag.
7. **Submit** – insert Tms_Carrier then Tms_CarrierServiceLevel(s); return success or validation/duplicate errors.

---

### 7.2 “Migration” Flow (UI)

**Goal:** Copy one carrier (and its Tms_CarrierServiceLevel records) from a **source** MongoDB to a **target** MongoDB (e.g. dev → qa, or AWS → Azure).

**Input (simple argument):**

- **Carrier identifier:** Tms_Carrier **`_id`** (ObjectId). User pastes the ID (e.g. `681cc0eeb67c32297f1ab87a`) or the app can offer a lookup by SCAC/DisplayName from the source DB and then use the resolved `_id`.
- **Source:** Source environment (dropdown) + DB username/password for source.
- **Target:** Target environment (dropdown) + DB username/password for target. (Can be same credentials if the same user has access to both.)

**Steps:**

1. **First page** → user chooses **Migration**.
2. **Source:** Select source environment, enter source DB username & password, **Connect**.
3. **Carrier identifier:** User enters Tms_Carrier **`_id`** (or selects carrier after a search by SCAC/DisplayName). Optional: show a short preview (DisplayName, SCAC) before proceeding.
4. **Target:** Select target environment, enter target DB username & password, **Connect**.
5. **Migration options (optional):**
   - **Company_Ids:** In target, company ObjectIds may differ from source. Options: **(a)** Re-fetch companies from **target** Tms_Company and let user re-select which companies get the carrier in target; **(b)** Copy source `Company_Ids` as-is and warn if those IDs don’t exist in target Tms_Company; **(c)** Clear `Company_Ids` (empty array = no company restriction in target). Recommend **(a)** or **(c)** for clarity.
   - **Duplicate check:** Before insert, check if target already has a carrier with same SCAC (or DisplayName); if yes, show “Already exists in target” and optionally offer to skip or overwrite (if we add update logic later).
6. **Run migration:** Backend:
   - Reads **Tms_Carrier** from source by `_id`.
   - Reads all **Tms_CarrierServiceLevel** from source where `Carrier_Id` = that carrier’s `_id`.
   - Prepares new documents for target:
     - **Carrier:** New `_id` (generated for target); replace `CreatedBy`/`UpdatedBy` with target env defaults; set `CreatedOnUtc`/`UpdatedOnUtc` to now; apply Company_Ids per option above.
     - **Service levels:** New `_id` for each; `Carrier_Id` = new carrier `_id`; set CreatedBy/UpdatedBy to target defaults; CreatedOnUtc/UpdatedOnUtc = now (or null if that’s the app convention).
   - Inserts into target: first Tms_Carrier, then each Tms_CarrierServiceLevel.
7. **Result:** Show success with new carrier `_id` in target (and count of service levels), or validation/duplicate/connection errors.

**What we do *not* migrate:**

- **Tms_EntityForm:** Not copied. Target DB should already have the same form (same SystemName) referenced by `Metadata.AccountForm`. If missing, carrier may still be inserted but account setup might be incomplete – optional: warn when form doesn’t exist in target.

---

## 8. Config Structure (JSON)

- **Environments & URLs** (e.g. `config/environments.json`): one entry per target; URL template with `<USER>` and `<PASSWORD>` placeholders; optional default CreatedBy/UpdatedBy ObjectIds.

Example shape (see repo for actual file):

```json
{
  "environments": [
    {
      "id": "aws-dev",
      "label": "AWS – Dev",
      "connectionUrlTemplate": "mongodb+srv://<USER>:<PASSWORD>@cluster-aws-dev.xxx.net/tms?retryWrites=true",
      "defaultCreatedBy": "5a9a63c78c716d51788dd99d",
      "defaultUpdatedBy": "5a9a63c78c716d51788dd99d"
    }
  ],
  "defaults": {
    "systemCode": "generic",
    "systemName": "generic"
  }
}
```

- **No passwords in config;** only URL templates and default ObjectIds.

---

## 9. Deployment (shared URL for internal teams)

- **Goal:** Deploy the app so internal teams can use it by **sharing a single URL** (no local run required).
- **Options:**
  - **Azure App Service** (Node) or **Azure Static Web Apps** (static + API) – good if you’re on Azure.
  - **AWS** – e.g. Elastic Beanstalk, ECS, or Lambda + API Gateway.
  - **Internal server** – Node app behind IIS or Nginx; team accesses via `https://carrier-tool.internal.company.com`.
  - **Docker** – containerize app and run on any host (Azure Container Apps, ECS, or on-prem).
- **Security:** App is internal-only (VPN or private network). DB credentials are only entered in the browser and used server-side for that request/session; not stored. Optionally add later: basic auth or Azure AD so only authorized users get the form.
- **Next step:** Choose hosting (Azure / AWS / internal) and we can add a deployment section (e.g. Dockerfile, app service config, or static deploy) to the repo.
