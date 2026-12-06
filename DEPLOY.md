# Deploy Hoops for free

```
Browser ──► Vercel  (hoops-web, React)        https://<your-app>.vercel.app
              │  fetch /api/v1/...
              ▼
           Render  (hoops-api, Spring Boot)   https://hoops-api.onrender.com
              │  JDBC
              ▼
           Neon    PostgreSQL  ── branch production → PROD database (Render uses this)
                               └─ branch test  → TEST database (your laptop uses this)
```

Free-tier facts worth knowing:
- **Render free** sleeps after 15 minutes without traffic; the first request then takes up to about a minute
  while Spring Boot starts. The app shows a "server is waking up" hint.
- **Neon free** gives each project up to 10 branches and 0.5–1 GB storage, plenty for this app.
- **Vercel Hobby** is free for personal projects.

You will need free accounts on **GitHub**, **Neon**, **Render** and **Vercel** (sign in to each with GitHub to keep it simple).

---

## 1. Put the code on GitHub (5 min)

```bash
cd ~/Documents/bball
git init
git add .
git commit -m "Hoops: frontend + API"
```

On github.com → **New repository** → name it `hoops` → **Private** is fine → Create (no README).
Then copy the two commands GitHub shows under "push an existing repository", e.g.:

```bash
git remote add origin https://github.com/<you>/hoops.git
git branch -M main
git push -u origin main
```

`.env` files are git-ignored, so no passwords go to GitHub.

## 2. Create the two databases on Neon (5 min)

1. console.neon.tech → **New project** → name `hoops`, region **AWS Asia Pacific (Singapore)** (closest to India),
   Postgres 16 or newer → Create. The project starts with a branch called **`production`**: this is **PROD**.
2. **Branches → New branch** → name **`test`**, parent `main` → Create. This is **TEST**.
3. For each branch: **Connect** → choose the branch → turn **Connection pooling OFF** (Flyway needs a direct connection)
   → pick **Java** in the snippet list. You get something like
   `jdbc:postgresql://ep-cool-name-123456.ap-southeast-1.aws.neon.tech/neondb?user=neondb_owner&password=...&sslmode=require`.
   Write down three values per branch:
   - URL without the user and password: `jdbc:postgresql://ep-...aws.neon.tech/neondb?sslmode=require`
   - Username: `neondb_owner`
   - Password: the value after `password=`

The tables are created automatically by Flyway the first time the API connects. TEST also gets demo data.

## 3. Run against TEST on your Mac (optional but recommended, 5 min)

```bash
brew install maven            # once
cd ~/Documents/bball/hoops-api
cp .env.example .env          # paste the TEST branch URL, username, password
./run-local.sh                # API on http://localhost:8080  (Swagger: /swagger-ui.html)
```

In another terminal:

```bash
cd ~/Documents/bball/hoops-web
cp .env.example .env          # VITE_USE_MOCKS=false, VITE_API_URL empty
npm run dev                   # http://localhost:5173
```

Demo accounts in TEST (password `password123`): `admin@hoops.test`, `scorer@hoops.test`,
`captain@hoops.test`, `player@hoops.test`.

## 4. Deploy the API to Render with the PROD database (5 min)

1. dashboard.render.com → **New → Blueprint** → connect GitHub → pick the `hoops` repo.
   Render reads `render.yaml` and proposes a web service **hoops-api** (free, Docker).
2. Fill in the values it asks for:
   - `PROD_DB_URL`, `PROD_DB_USERNAME`, `PROD_DB_PASSWORD` → the **production** branch values from step 2
   - `CORS_ORIGINS` → `https://*.vercel.app` for now (tighten it to your exact Vercel URL after step 5)
   - `ADMIN_EMAIL`, `ADMIN_PASSWORD` → the real Admin login you want (8+ characters)
   - `JWT_SECRET` is generated for you.
3. **Apply**. The first build takes ~5–8 minutes (Maven downloads dependencies). When it says **Live**,
   open `https://hoops-api.onrender.com/actuator/health` (your URL may differ) → `{"status":"UP"}`.

## 5. Deploy the frontend to Vercel (3 min)

1. vercel.com → **Add New → Project** → import the `hoops` repo.
2. **Root Directory** → `hoops-web`. Framework preset: Vite (auto).
3. **Environment Variables**:
   - `VITE_API_URL` = your Render URL, e.g. `https://hoops-api.onrender.com` (no trailing slash)
   - `VITE_USE_MOCKS` = `false`
4. **Deploy**. You get `https://hoops-<something>.vercel.app`.
5. Back in Render → hoops-api → **Environment** → set `CORS_ORIGINS` to that exact URL → Save (it redeploys).

## 6. First run in PROD

1. Open the Vercel URL → **Sign in** with `ADMIN_EMAIL` / `ADMIN_PASSWORD`.
2. Admin → **Add a scorer** → **New tournament**.
3. Players use **Create account**, then **Register** on the tournament.
4. Admin approves teams → **Generate schedule** → assigns scorers.

Every `git push` to `main` redeploys both automatically.

## Free custom domain?

The `*.vercel.app` and `*.onrender.com` addresses are free and use HTTPS. A custom name like `hoops.in`
needs a domain you buy (~₹800/year); both Vercel and Render then connect it for free under **Settings → Domains**.

## 7. A separate TEST site (its own URLs and database)

```
TEST:  https://hoops-test.vercel.app  ──►  hoops-api-test (Render)  ──►  Neon branch "test"
PROD:  https://hoops-sage.vercel.app  ──►  hoops-api      (Render)  ──►  Neon branch "production"
```

Both deploy from `main`, so every `./ship.sh` updates test and prod together. Only the data differs.
The test site shows an orange **TEST SITE** bar and "[TEST]" in the tab title.

1. **Render (test API):** Blueprints → your hoops blueprint → **Manual sync** (it picks up `hoops-api-test`
   from `render.yaml`). Or New → Web Service → same repo, Docker, root `hoops-api`, free, Singapore, with the env
   vars listed under `hoops-api-test` in `render.yaml`. Fill in:
   - `TEST_DB_URL`, `TEST_DB_USERNAME`, `TEST_DB_PASSWORD` → the Neon **test** branch (pooling OFF)
   - `ADMIN_EMAIL`, `ADMIN_PASSWORD` → a test Admin login (keep it different from prod)
   - `CORS_ORIGINS` → the test Vercel URL from step 2 (set it after step 2, it redeploys)
2. **Vercel (test frontend):** Add New → Project → the same repo → Root Directory `hoops-web` → project name
   `hoops-test` → Environment Variables: `VITE_API_URL` = the test API URL, `VITE_USE_MOCKS` = `false`,
   `VITE_APP_ENV` = `test` → Deploy.
3. Open the test site, sign in with the test Admin. Run the scripts against it with
   `--api https://<test-api>.onrender.com/api/v1` (or `export HOOPS_API=...`), so test teams never touch prod.

Free-plan note: Render gives 750 free instance hours a month **shared by all your services**. Two services that
sleep when idle fit easily; keeping *both* awake 24/7 (about 1,490 hours) does not. Keep only prod awake with an
uptime monitor, if any.
