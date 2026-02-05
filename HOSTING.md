# Hosting Carrier DB Tool

Share a single URL so others can use Create New and Migration without running the app locally.

## Option 1: Railway (recommended, free tier)

1. **Sign up**: [railway.app](https://railway.app) (GitHub login).
2. **New project** → **Deploy from GitHub repo** → select this repo (or push this folder to a repo first).
3. **Add Dockerfile**: Railway will detect the `Dockerfile` and build it.
4. **Settings**:
   - **Root Directory**: leave blank (repo root).
   - **Start Command**: leave default (uses Dockerfile `CMD`).
5. **Deploy** → open **Settings** → **Generate Domain**. You get a URL like `https://your-app.up.railway.app`.
6. **Config**: The app uses `config/environments.json.example` if `config/environments.json` is missing. To use your own env list, add a **Volume** and mount a file, or build a fork that includes your `config/environments.json`.

Share the generated URL. Users open it, choose environment, enter their DB username/password in the UI, and use Create New or Migration.

---

## Option 2: Render

1. **Sign up**: [render.com](https://render.com).
2. **New** → **Web Service** → connect your GitHub repo.
3. **Build**:
   - **Environment**: Docker.
   - **Dockerfile path**: `Dockerfile` (repo root).
4. **Instance**: Free tier is fine.
5. **Deploy** → Render assigns a URL like `https://your-app.onrender.com`.
6. **Health check** (optional): set path to `/health` so Render knows the app is up.

Share the service URL.

---

## Option 3: Fly.io

1. **Install**: [flyctl](https://fly.io/docs/hands-on/install-flyctl/).
2. **Login**: `fly auth login`.
3. **In the repo root** (where `Dockerfile` is):

   ```bash
   fly launch --no-deploy
   ```
   Accept defaults (or name the app). Then:

   ```bash
   fly deploy
   ```

4. **Open**: `fly open` or use the URL from the dashboard (e.g. `https://your-app.fly.dev`).

Share that URL.

---

## Option 4: Run with Docker locally (then expose via ngrok or your server)

**Build and run:**

```bash
cd CarrierDbAutomation
docker build -t carrier-db-tool .
docker run -p 3000:3000 carrier-db-tool
```

Open [http://localhost:3000](http://localhost:3000). To share over the internet:

- **ngrok**: `ngrok http 3000` → share the HTTPS URL.
- **Your server**: Run the same `docker run` on a VM and put it behind nginx/HTTPS, or use a cloud that accepts Docker (e.g. Azure Container Apps, AWS ECS).

---

## Config (environments list)

- By default the app reads **`config/environments.json`**; if missing, it uses **`config/environments.json.example`**.
- Do **not** put real DB credentials in the file. Use placeholders `<USER>` and `<PASSWORD>`; users type credentials in the UI.
- To ship your own list of environments (dev/qa/uat URLs), either:
  - Commit a `config/environments.json` (with placeholder URLs only), or  
  - On Railway/Render/Fly, mount or inject that file at runtime if the platform supports it.

---

## Security note

- The app does **not** store credentials; they are sent per request and used only to connect to MongoDB.
- Use **HTTPS** when sharing the URL (Railway, Render, Fly all provide HTTPS).
- Restrict access (e.g. VPN, auth proxy, or private repo) if your environment list or tool access should be limited.
