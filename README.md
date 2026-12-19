# FirstGear

Driving School Management System — Odoo hackathon, Pune. One platform that takes a learner from the first phone call to the licence.

React 19 · TypeScript · Vite 8 · Tailwind CSS 4 · Node 22 · Express 5 · PostgreSQL 18

## Start

```bash
git clone https://github.com/Mevinb/firstgear-.git && cd firstgear-
cp .env.example .env            # set JWT_SECRET and DEMO_PASSWORD
npm ci --prefix backend
npm ci --prefix frontend
npm run dev --prefix frontend   # http://localhost:5173
```

Use `npm ci`, not `npm install`, and keep both `package-lock.json` files.

## Who builds what

This repository starts as a skeleton: folders, lockfiles and configuration. Each person builds and commits their own lane.

| Lane | Roadmap |
|---|---|
| Frontend | [docs/roadmap/FRONTEND.md](docs/roadmap/FRONTEND.md) |
| Backend 1: foundation, admissions, training, licensing | [docs/roadmap/BACKEND_1.md](docs/roadmap/BACKEND_1.md) |
| Backend 2: sign-in, scheduling, fleet, money | [docs/roadmap/BACKEND_2.md](docs/roadmap/BACKEND_2.md) |
| Database, seeds, reports | [docs/roadmap/DATABASE.md](docs/roadmap/DATABASE.md) |

Everyone reads [docs/roadmap/00_START_HERE.md](docs/roadmap/00_START_HERE.md) first. AI agents read [AGENTS.md](AGENTS.md).

## Layout

```text
backend/     Express API (src/ is empty until the backend lanes fill it)
database/    SQL migrations (empty until the database lane adds them)
frontend/    React app (placeholder page until the frontend lane builds the screens)
docs/roadmap Step-by-step plan per person
```
