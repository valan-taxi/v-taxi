# V TAXI Admin Panel — Setup & Deployment Guide

## Architecture Overview

- **Frontend:** React 18 + Vite + Tailwind CSS (`src/admin/` lazy-loaded on `/admin/*` so public landing page performance & SEO remain unaffected).
- **Backend:** Express (`server/index.js`, `server/app.js`) providing REST APIs under `/api/public/*` and `/api/admin/*`.
- **Database:** Persistent SQLite via Node's built-in `node:sqlite` (`DatabaseSync`, WAL mode, foreign keys enabled), defaulting to `./data/vtaxi.db`.

## Environment Variables

Copy `.env.example` to `.env` and configure values as needed:

| Variable | Default | Purpose |
| --- | --- | --- |
| `PORT` / `API_PORT` | `4000` | Express API & production server port |
| `NODE_ENV` | `development` | Set to `production` in production |
| `COOKIE_SECURE` | `false` | Set `true` behind HTTPS in production |
| `DATABASE_PATH` | `./data/vtaxi.db` | Path to the SQLite database file |
| `SESSION_TTL_HOURS` | `12` | Admin session expiration duration (hours) |
| `ADMIN_INITIAL_*` | *(blank)* | Optional auto-bootstrap variables for initial Super Admin |

> **Security:** Never expose database paths, session secrets, or admin credentials in `VITE_*` frontend variables.

## Initial Super Admin Setup

Public admin registration is disabled. Create your initial Super Admin account using the CLI setup script:

```powershell
npm run setup-admin
```

Or pass flags non-interactively:

```powershell
npm run setup-admin -- --name "V TAXI Admin" --email "admin@vtaxi.co.in" --mobile "9840000000" --password "YourStrongPassword123"
```

## Running Locally & Production

1. **Development (API + Vite with `/api` proxy):**
   ```powershell
   npm run dev
   ```
   - Public website: `http://localhost:3000/`
   - Admin login: `http://localhost:3000/admin/login`

2. **Production Build & Server:**
   ```powershell
   npm run build
   npm start
   ```
   Serves both the built public website (with pre-rendered SEO pages) and `/admin/*` + `/api/*` on `http://localhost:4000` (with `X-Robots-Tag: noindex, nofollow, noarchive` on `/admin` and `/api`).

3. **Run End-to-End Tests:**
   ```powershell
   npm test
   ```
