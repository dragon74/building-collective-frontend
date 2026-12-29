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

If the backend is unavailable, the UI falls back to built-in demo data
(one Israel building, one London building) and shows a clear banner.
Create forms still work locally in demo mode; with the backend running they
POST to the real API.

## Build

```bash
npm run build
```

## Configuration

Copy `.env.example` to `.env` and set `VITE_API_BASE_URL` if the API is not
behind the dev proxy (for example `https://api.example.com`).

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

- Authentication and per-building roles.
- Photo/PDF upload for defect evidence and energy bills.
- Country packs: Israel defect-deadline map, London heat-network complaint route.
- Letter/complaint draft generation with human approval before sending.
