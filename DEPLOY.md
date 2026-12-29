# Deploying SlotSync (free demo setup)

Push the project to a private GitHub repository first. Do not commit `backend/.env`.

## 1. Database (Neon)
Create a project and note the host, user, password and database name.

## 2. Backend (Render > Web Service)
- Root directory: `backend`
- Build command: `npm install`
- Start command: `npm start`
- Environment variables: `NODE_ENV=production`, `JWT_SECRET=<long random text>`,
  `DB_HOST`, `DB_PORT=5432`, `DB_USER`, `DB_PASSWORD`, `DB_NAME`, `DB_SSL=true`

## 3. Frontend (Render > Static Site)
- Root directory: `frontend`
- Build command: `npm install && npm run build`
- Publish directory: `dist`
- Environment variable: `VITE_API_URL=https://<your-backend>.onrender.com/api`
- Redirects/Rewrites: source `/*`, destination `/index.html`, action Rewrite

## 4. Demo data (run once, from your computer)
Put the Neon values and `DB_SSL=true` in `backend/.env`, then run `npm run db:seed`.
The demo accounts all use a published password: change each one after seeding.
Never run the seed again on real data.
