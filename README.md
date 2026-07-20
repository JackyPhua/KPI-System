# Service KPI — Desktop (EXE) + SQLite

This project can run as:

1. **Browser / HTML** — open `ServiceKPI.html` (data in browser `localStorage`, employees reset on refresh)
2. **Desktop EXE** — Electron app with **SQLite database** (all data persisted)

## Requirements

- [Node.js](https://nodejs.org/) 18+ (LTS recommended)
- Windows 10/11 for building `.exe`

## Install

```powershell
cd "d:\GitHub\KPI System"
npm install
```

> First install compiles `better-sqlite3` (native module). If it fails, install [Visual Studio Build Tools](https://visualstudio.microsoft.com/visual-cpp-build-tools/) with **Desktop development with C++**.

## Run desktop app (development)

```powershell
npm start
```

Opens the app window. Data is saved to:

```
%APPDATA%\service-kpi\service_kpi.db
```

Example: `C:\Users\YOURNAME\AppData\Roaming\service-kpi\service_kpi.db`

You can open this `.db` file with [DB Browser for SQLite](https://sqlitebrowser.org/).

## Build setup installer (EXE)

> **Note:** The project folder path must not contain spaces (e.g. use `KPI-System` not `KPI System`), or native module rebuild may fail. If your folder has spaces, temporarily map a drive letter:
>
> ```powershell
> subst K: "D:\GitHub\KPI System"
> cd K:\
> npm run build:win
> subst K: /d
> ```

```powershell
npm run build:win
```

Output (version auto-increments on each build):

```
dist\ServiceKPI-1.0.2-setup.exe
dist\ServiceKPI-1.0.3-setup.exe
...
```

Each `npm run build:win` bumps the patch version in `package.json` (e.g. `1.0.1` → `1.0.2`) before packaging.

Run the setup installer to install **Service KPI**. Each Windows user gets their own database under `%APPDATA%\service-kpi\`. Upgrading or reinstalling keeps existing data unless you manually delete that folder.

## Auto-update (GitHub Releases)

Installed apps check **GitHub Releases** on startup. If a newer version exists, the update downloads automatically and prompts to restart.

After each build, publish release assets:

```powershell
gh release create v1.0.3 dist/ServiceKPI-1.0.3-setup.exe dist/latest.yml dist/ServiceKPI-1.0.3-setup.exe.blockmap --title "v1.0.3" --notes "Release v1.0.3"
```

Replace version numbers to match the build output. Other PCs only need the **first manual install**; later updates happen automatically when the app opens.

Repository: https://github.com/JackyPhua/KPI-System

## Database tables

| Table | Content |
|-------|---------|
| `branding` | Company name, admin name |
| `org_list_items` | Departments, roles, zones |
| `kpi_packages` | KPI packages + metrics (JSON) |
| `kpi_targets` | Targets per KPI package |
| `employees` | Employee records |
| `score_entries` | Score entries |
| `app_meta` | App metadata (e.g. ID counter) |

## Run API server only (no Electron)

Useful for testing the DB layer:

```powershell
npm run server
```

Then open: http://127.0.0.1:3847/

Database file: `./data/service_kpi.db` (project folder)

## Architecture

```
ServiceKPI.html   ← UI (same as before)
electron/main.js  ← Desktop window, starts local server
server/index.js   ← Express REST API
server/db.js      ← SQLite read/write
```

API:

- `GET /api/bootstrap` — load all data
- `PUT /api/bootstrap` — save all data

When the page runs on `http://127.0.0.1:3847`, it automatically uses the database instead of `localStorage`.
