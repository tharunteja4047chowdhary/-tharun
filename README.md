# AEGIS-FLOW — Autonomous Multi-Agent Emergency Supply Chain & Relief Coordination Platform

AI-powered emergency logistics and disaster relief coordination platform featuring a 5-agent collaborative mesh (**Sentinel**, **Scout**, **Pathfinder**, **Fleet**, **Commander**), dynamic hazard avoidance routing, real-time SSE telemetry, and an interactive Command Center UI.

## Features
- **5-Agent Neural Mesh:** Sentinel (hazard detection), Scout (inventory matching), Pathfinder (A* hazard-avoidance routing), Fleet (vehicle assignment & telemetry), and Commander (consensus & Human-in-the-Loop escalations).
- **Dynamic Global Location:** Relocate the operational theater to your live GPS coordinates or any city/coordinate query via OpenStreetMap Nominatim.
- **Keyless Dark Geospatial Map:** Leaflet with Esri World Dark Gray, OpenStreetMap Dark, and Esri Satellite layers (zero map API keys required).
- **Live Simulation & Chaos Engine:** Play/Pause, 1x/5x/10x speed, and crisis injection (Highway 9 flash flood, Zone C medical spike, vehicle breakdown, Sector 4 bridge collapse).
- **Offline Deterministic + Optional Gemini AI:** Runs out-of-the-box with a deterministic state-machine engine, or uses `@google/generative-ai` when `GEMINI_API_KEY` is configured.

## Quick Start

```bash
npm install
cp .env.example .env
npx prisma generate
npx prisma db push
npm run db:seed
npm run dev
```

Open http://localhost:3000 in your browser.
