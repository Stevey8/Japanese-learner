# 日本語 Tracker

Daily 30-minute Japanese study tracker. Runs locally, accessible from Mac and phone on the same network.

## Setup

1. Install dependencies (macOS requires the SDK path set due to `better-sqlite3`'s native build):
   ```
   SDKROOT=$(xcrun --sdk macosx --show-sdk-path) npm install
   ```

2. Add your Anthropic API key to `.env`:
   ```
   ANTHROPIC_API_KEY=sk-ant-...
   PORT=3000
   ```

3. Start the server:
   ```
   node server.js
   ```

4. Open the URLs printed on startup:
   ```
   Local:   http://localhost:3000
   Network: http://192.168.x.x:3000   ← use this on your phone
   ```

## Features

- **Today tab** — Claude-generated 30-min plan (20 min speaking / 10 min reading), checkboxes per task, mark complete
- **Progress tab** — sessions done, streak, total minutes, 21-day calendar, milestone bars
- **Vocab tab** — all vocabulary from past plans, tap to reveal meaning
- **16:30 daily notification** — Mac system alert + auto plan generation if none exists for today
- **On-demand plan generation** — tap ↺ in the Today tab anytime
