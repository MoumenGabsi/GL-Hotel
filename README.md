# G-Hotel

Monorepo skeleton for a hotel management app.

- `frontend/` — Angular (latest stable, standalone, routing, SCSS, strict)
- `backend/` — NestJS (latest stable, TypeScript, strict)

## Prerequisites

- Node.js (see versions used during setup)
- npm

## Install

```bash
cd frontend
npm install

cd ../backend
npm install
```

## Run

Start the backend (port 3000, global prefix `api`):

```bash
cd backend
npm run start:dev
```

Start the frontend (port 4200, proxies `/api` to `http://localhost:3000`):

```bash
cd frontend
npm start
```

Frontend: http://localhost:4200  
Backend: http://localhost:3000/api
