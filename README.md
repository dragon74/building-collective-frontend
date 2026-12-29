# Building Collective — Frontend

React + TypeScript + Vite UI for the resident-side collective-action platform:
common building base (buildings, units, residents), construction-defect cases,
and shared heating/energy bill comparison that turns into collective evidence.

Primary UI language is Hebrew (RTL), with English terms where they are the
domain language (RMC, heat network, counterparty). Code and comments are English.

## Run locally

Requirements: Node 20+.

```bash
npm install
npm run dev
```

Open http://localhost:5173

The dev server proxies `/api` to the Spring Boot backend at
`http://localhost:8080`. Start the backend first for live data:

```bash
# in building-collective-backend
mvn spring-boot:run
```

## Login behaviour

- With `VITE_GOOGLE_CLIENT_ID` set (production), the app requires Google
  Sign-In: no token → Hebrew login screen with the Google button. The Google
  ID token is exchanged at `POST /api/auth/google` for the backend JWT,
  stored in `localStorage`; every API call sends it as a Bearer token, and a
  401 clears the session and returns to the login screen. The header shows
  the signed-in user and a logout button. There is **no demo fallback** in
  this mode — if the backend is asleep/unreachable you get a clear
  "server waking up, retry in a minute" message instead of fake data.
- Without `VITE_GOOGLE_CLIENT_ID` (plain local dev), the login screen says
  Google login is not configured yet and offers an explicit demo mode with
  built-in sample data (one Israel building, one London building) and a
  clear banner. Create forms do not save in demo mode.

## Build

```bash
npm run build
```

## Configuration

Copy `.env.example` to `.env`:

- `VITE_API_BASE_URL` — backend origin if not behind the dev proxy
  (production: the Render URL, e.g.
  `https://building-collective-backend.onrender.com`).
- `VITE_GOOGLE_CLIENT_ID` — Google OAuth Web client ID, same value as the
  backend's `GOOGLE_CLIENT_ID`. Empty = demo-only mode (see above).

## Structure

```
src/
  main.tsx     entry point
  App.tsx      dashboard, buildings, residents/units, defect cases, energy bills
  api.ts       typed API client + demo fallback data
  types.ts     shared TypeScript types mirroring backend DTOs
  styles.css   responsive RTL design
```

## Next steps

- Per-building roles/authorization (login + audit are done).
- Photo/PDF upload for defect evidence and energy bills.
- Country packs: Israel defect-deadline map, London heat-network complaint route.
- Letter/complaint draft generation with human approval before sending.

## Deployment (Cloudflare Pages, free)

1. Cloudflare dashboard → Workers & Pages → Create → Pages → connect the
   `building-collective-frontend` GitHub repo.
2. Build settings: framework preset Vite (or none), build command
   `npm run build`, output directory `dist`.
3. Environment variables (Production):
   `VITE_API_BASE_URL=https://<backend>.onrender.com` and
   `VITE_GOOGLE_CLIENT_ID=<google-oauth-web-client-id>`.
4. Deploy. `public/_redirects` gives SPA fallback (`/* /index.html 200`).
5. Add the resulting `https://<your-site>.pages.dev` URL to the backend's
   `CORS_ALLOWED_ORIGINS` on Render and to the Google OAuth client's
   authorized JavaScript origins, then redeploy/restart as needed.
6. First login may take ~1 min: Render's free service sleeps after ~15 min
   idle and Neon scales to zero; the login screen says so if it happens.

Full stack steps (Neon, Google OAuth, Render) are in the backend README.

## Market pack (2026-12-29)

Hebrew/English UI (RTL/LTR, locale default) now also includes:
onboarding for users with no buildings (create first building / accept
pending invites, pilot pricing IL 399 NIS/mo / GB £99/mo, informational
only — no payments), invite-link acceptance via `?invite=TOKEN`,
per-building roles shown in the UI with admin gating, members & invites
management with copyable invite links, sensitive-action audit view,
votes & decisions, document register (links + expiry), supplier
contracts (renewal/notice alerts), announcements, maintenance tasks,
case timeline/comments/status/letter draft, indicative IL/GB
defect-warranty deadline calculator, energy-bill CSV export, and an
account page with JSON data export, account deletion, pricing and
pilot terms/privacy text. No new build variables.
