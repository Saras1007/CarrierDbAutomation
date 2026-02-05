# Carrier DB Tool

Web app to **create new carriers** and **migrate carriers** between MongoDB environments (e.g. dev → qa, AWS → Azure).

You can run either:

- **Angular frontend + C# ASP.NET Core backend** (recommended), or  
- **Node.js (Express + plain HTML/JS)** from the repo root.

---

## Angular + C# (Frontend + Backend)

### Backend (C# ASP.NET Core)

1. **Config**

   Copy `Backend/Config/environments.json.example` to `Backend/Config/environments.json` and set your MongoDB connection URL (use `<USER>` and `<PASSWORD>` placeholders; real credentials go in the UI).

   ```bash
   cd Backend
   copy Config\environments.json.example Config\environments.json
   ```

2. **Run API**

   ```bash
   cd Backend
   dotnet run
   ```

   API runs at [http://localhost:5000](http://localhost:5000). Swagger: [http://localhost:5000/swagger](http://localhost:5000/swagger).

### Frontend (Angular)

1. **Install and run**

   ```bash
   cd Frontend
   npm install
   ng serve
   ```

   Open [http://localhost:4200](http://localhost:4200). The app calls the API at `http://localhost:5000/api` (see `Frontend/src/environments/environment.ts`).

### Summary

- Start **Backend** first (`dotnet run` in `Backend`), then **Frontend** (`ng serve` in `Frontend`).
- Ensure `Backend/Config/environments.json` exists and has valid `connectionUrlTemplate` hosts (e.g. UAT Atlas host), not placeholders.

---

## Node.js (Express + HTML/JS)

### Setup

1. **Install dependencies**

   ```bash
   npm install
   ```

2. **Config**

   Copy `config/environments.json.example` to `config/environments.json` and replace the connection URL hosts with your MongoDB cluster URLs. Do **not** put real usernames or passwords in the file; the app uses `<USER>` and `<PASSWORD>` placeholders and substitutes values from the UI.

   ```bash
   cp config/environments.json.example config/environments.json
   ```

3. **Run**

   ```bash
   npm start
   ```

   Open [http://localhost:3000](http://localhost:3000).

**Connection error `querySrv ENOTFOUND _mongodb._tcp.your-aws-uat-cluster.xxx.mongodb.net`:** You're using an environment whose URL is still a **placeholder** (that host doesn't exist). Use **"UAT (MongoDB Atlas)"** in the dropdown, or edit `config/environments.json` so every environment has a **real** `connectionUrlTemplate` host (e.g. `uat.5m6ws.mongodb.net`), not `your-aws-uat-cluster.xxx.mongodb.net`.

## First page

- **Create New** – Add a new carrier to one environment (Tms_Carrier + Tms_CarrierServiceLevel). Select environment, enter DB username/password, optionally select companies from Tms_Company, fill carrier and service levels, submit.
- **Migration** – Copy an existing carrier (and its service levels) from one DB to another. Enter source carrier `_id` (ObjectId), source and target environments and credentials, optionally select target companies; run migration.

## API

- `GET /api/environments` – List environments (id, label).
- `POST /api/connect` – Validate connection (body: `environmentId`, `username`, `password`).
- `POST /api/companies` – Get companies from Tms_Company (body: `environmentId`, `username`, `password`).
- `POST /api/carriers` – Create carrier (body: `environmentId`, `username`, `password`, `payload`).
- `POST /api/migrate/preview` – Preview carrier in source (body: `environmentId`, `username`, `password`, `carrierId`).
- `POST /api/migrate` – Run migration (body: `sourceEnvironmentId`, `sourceUsername`, `sourcePassword`, `targetEnvironmentId`, `targetUsername`, `targetPassword`, `carrierId`, `companyIds`?).

## Deploy (share a URL)

To host so others can use the tool from a single link, see **[HOSTING.md](HOSTING.md)**. Options:

- **Railway / Render / Fly.io** – connect repo, deploy with Dockerfile, get a shareable HTTPS URL.
- **Docker** – `docker build -t carrier-db-tool .` then `docker run -p 3000:3000 carrier-db-tool` (use ngrok or your server to expose).

Set `PORT` if your host requires it. The app uses `config/environments.json.example` when `config/environments.json` is not present.
