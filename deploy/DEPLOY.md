# Clue Digital Table — Cloudflare Test Deployment Guide

> **Prepared only — not yet executed.** Uses a completely separate Worker (`clue-digital-test`) and D1 database (`clue-digital-test-db`) so the owner's existing `clue-dvd` setup is untouched.

---

## 1. Account & Current Wrangler State (Verified Read-Only)

- **Cloudflare Account:** `Lawsonsfixandfinish@gmail.com's Account` (`72d8fa1d7fb01ca7d6f36af2aecb39f0`)
- **Installed Wrangler:** `4.58.0`
- **Active OAuth scopes:** `account:read`, `user:read`, `workers:write`, `workers_scripts:write`, `workers_tail:read`, `d1:write`, `ai:write`
- **Scopes NOT currently granted:** `workers_kv:write`, R2 scopes (requires R2 dashboard activation + `wrangler login`).
- **Existing D1 databases on account:** none (`wrangler d1 list` returned empty).
- **Config file:** [`deploy/wrangler.test.jsonc`](./wrangler.test.jsonc) — verified via `wrangler deploy --dry-run` (bundled size: ~1.07 MiB / 210 KiB gzip).

---

## 2. Workers Free vs Paid Plan — Cost & Limits

Prices and limits verified against Cloudflare docs (Nov–Dec 2026).

| Resource | Workers Free ($0/mo) | Workers Paid ($5/mo min) | Clue Digital Table Impact |
|---|---|---|---|
| **Worker requests** | 100,000 / day | 10M / mo included (+$0.30/M) | Static assets are **free & unlimited** on both plans. A 1-hour game uses ~100–300 API/WS requests. |
| **Worker CPU time / request** | **10 ms** | **30 s default** (up to 5 min via `limits.cpu_ms`; 30M CPU-ms/mo incl.) | **CRITICAL:** See note below. |
| **Durable Objects backend** | **SQLite only (`new_sqlite_classes`)** | SQLite (recommended) or legacy KV | `deploy/wrangler.test.jsonc` uses `new_sqlite_classes` so it deploys cleanly on **both** plans. *(Root `wrangler.jsonc` uses legacy `new_classes`, which fails on Free.)* |
| **Durable Objects compute** | 100,000 req/day · 13,000 GB-s/day | 1M req/mo · 400,000 GB-s/mo (+$0.15/M req, +$12.50/M GB-s) | `PhoneSessionHub` uses **WebSocket Hibernation** (`acceptWebSocket`), so idle players/TV consume **0 GB-s** while waiting. Incoming WS messages count 20:1 as requests. |
| **Durable Objects SQLite storage** | 5M reads/day · 100k writes/day · 5 GB total | 25B reads/mo · 50M writes/mo · 5 GB incl. | `PhoneSessionHub` stores snapshots in D1, so DO SQLite storage usage is near zero. |
| **D1 Database** | 10 DBs · 500 MB max/DB · 5M rows read/day · 100k rows written/day | 100k DBs · 10 GB max/DB · 25B reads/mo · 50M writes/mo | One game does ~20–80 D1 row writes and ~50–200 reads — tiny fraction of Free limits. |
| **AI Gateway** | Core features free · 10 gateways · 100k legacy logs (or 0.5 GB/day Workers Logs) | Core free · 20 gateways · 10M logs | Unified Billing adds a **5% credit-purchase fee** (0% token markup). |
| **R2 (optional)** | 10 GB-mo · 1M Class A · 10M Class B · $0 egress | Same free allowance | Separate Cloudflare dashboard checkout required before first bucket. |

### Critical CPU Finding: Free Plan vs Live AI Generation

Measured locally on this repo:
- **`DEV01` deterministic case:** **0.57 ms** avg CPU → runs easily on **Workers Free ($0/mo)**.
- **Live `AI01` V3 mystery generation:** The deterministic 5-world fair-play solver (`simulateWorld` + `harvestFacts` + `scheduleMystery`) took **48 ms** (1-world seed 101) up to **15.1 s** (1-world seed 43) and **31.6 s** (default 5-world seed 43) of active JS CPU time!
  - **On Workers Free (10 ms CPU cap):** Full digital-table gameplay, WebSockets, `DEV01` cases, and **pre-cached AI mysteries served from D1** all work for **$0/mo**, **but live on-demand `AI01` generation will fail with Cloudflare Error 1102 (`Worker exceeded CPU time limit`)**.
  - **On Workers Paid ($5/mo):** Supports live `AI01` generation. Uncomment `"limits": { "cpu_ms": 120000 }` in `deploy/wrangler.test.jsonc` so unlucky seeds (like seed 43 at 31.6 s) don't hit the 30 s default.
  - **Total monthly cost for testing:**
    - **$0/mo Cloudflare** (Workers Free) and **$0 runtime AI** with `DEV01` or the three pre-seeded cases. Their $0.64 generation cost is already recorded.
    - **$5/mo Cloudflare** (Workers Paid) and **up to $2.36 additional AI** if live generation is enabled under the $3.00 total cap.

---

## 3. Private Board Artwork

The source JPEG at `public/images/board/board.jpg` is gitignored. The build
removes the board directory from the client output and fails artifact validation
if it is present. `public/.assetsignore` also excludes the directory from
Wrangler static uploads.

The seed command below imports the JPEG into D1. Web hosts and iPhone clients
fetch it with their bearer token at `GET /api/table/sessions/:code/board`
during active play. Those clients use the built-in board drawing when the
image is unavailable. Apple TV uses the artwork bundled at Xcode build time.

---

## 4. Exact Ordered Deployment Commands

Run all commands from the repo root: `/Volumes/MAC MINI/Claude Workspace/clue-app/repo`.

### Step 1 — Verify Cloudflare login & account
```bash
pnpm exec wrangler whoami
```
Confirm Account Name is `Lawsonsfixandfinish@gmail.com's Account` (`72d8fa1d7fb01ca7d6f36af2aecb39f0`).

### Step 2 — Create the isolated test D1 database
```bash
pnpm exec wrangler d1 create clue-digital-test-db
```
Copy the printed `database_id` UUID and paste it into `deploy/wrangler.test.jsonc` (replacing `00000000-0000-0000-0000-000000000000`).

### Step 3 — Apply the D1 migrations

```bash
pnpm exec wrangler d1 migrations apply DB --remote -c deploy/wrangler.test.jsonc
```

Confirm migrations through `0013_private_board.sql` apply. Migration `0012`
initializes the $3.00 AI ledger at $0.64 spent.

### Step 4 — Seed the saved mysteries and private board

```bash
node deploy/seed-test-data.mjs --remote --board public/images/board/board.jpg
```

Omit `--board` and its filename to seed only mysteries. For local testing,
use `--local` for both migrations and seeding. If using an isolated Wrangler
persistence directory, pass the same `--persist-to` path to both commands
and to `wrangler dev`. Rerunning the seed preserves the mystery rotation and
lets you refresh the private JPEG.

Keep `AI_LIVE_GENERATION="off"` on Workers Free. `AI01` rotates the private
saved cases for digital tables and falls back to `DEV01` if the cache is empty.
The default configuration requires zero AI credentials. Leave
`ELEVENLABS_API_KEY` unset.

For a Paid worker that will generate cases live, configure `limits.cpu_ms`
as shown in the test config, provision the Fable 5 transport, and explicitly
set `AI_LIVE_GENERATION="on"`. For the direct transport, use
`pnpm exec wrangler secret put ANTHROPIC_API_KEY -c deploy/wrangler.test.jsonc`.
The guard accounts across all three AI entry points. It uses one configured
transport per attempt and declines additional calls when the budget is too low.
[Spend guard implementation](./AI_SPEND_GUARD.md)

### Step 5 — Build frontend and verify private assets are excluded

```bash
pnpm run build
test ! -e dist/client/images/board
```

### Step 6 — Dry-run check before touching Cloudflare
```bash
pnpm exec wrangler deploy --dry-run -c deploy/wrangler.test.jsonc --outdir /tmp/clue-test-dryrun
rm -rf /tmp/clue-test-dryrun
```
Confirm output shows:
- Bindings: `env.PHONE_SESSION_HUB`, `env.DB` (`clue-digital-test-db`), `env.ASSETS` (and `env.AI` if enabled)
- Zero errors and no `.dev.vars` files.

### Step 7 — Deploy the test Worker
```bash
pnpm exec wrangler deploy -c deploy/wrangler.test.jsonc
```
Record the printed URL, e.g.:
`https://clue-digital-test.<your-subdomain>.workers.dev`

### Step 8 — Post-deploy smoke verification
Replace `<URL>` with the deployed `https://clue-digital-test.<subdomain>.workers.dev`:
```bash
# 1. API health
curl -sf "<URL>/api/stats" | head -c 300; echo

# 2. Verify the static URL does not return a JPEG
curl -sI "<URL>/images/board/board.jpg" | head -n 5

# 3. Verify digital table creation + D1 + Durable Object round-trip ($0, no AI)
RESP=$(curl -sf -X POST "<URL>/api/table/sessions" -H "Content-Type: application/json" -d '{"rules":{"minPlayers":2,"maxPlayers":5}}')
echo "$RESP" | head -c 300; echo
CODE=$(echo "$RESP" | node -e 'const d = JSON.parse(require("fs").readFileSync(0,"utf8")); console.log(d.table.code);')
TOKEN=$(echo "$RESP" | node -e 'const d = JSON.parse(require("fs").readFileSync(0,"utf8")); console.log(d.hostToken);')
curl -sf "<URL>/api/table/sessions/$CODE" | head -c 200; echo
curl -s -o /dev/null -w '%{http_code}\n' "<URL>/api/table/sessions/$CODE/board" # 403
curl -sf -X POST "<URL>/api/table/sessions/$CODE/close" -H "Authorization: Bearer $TOKEN" | head -c 200; echo
```

---

## 5. Pointing Devices at the Deployed URL

Let `<URL>` be `https://clue-digital-test.<subdomain>.workers.dev` (no trailing slash).

### Apple TV Native App (`apple/tvos`) — No Rebuild Required
1. Launch **Clue** on Apple TV and select **Settings** (gear icon on the home screen).
2. Set **Server** to `https://clue-digital-test.<subdomain>.workers.dev`.
3. Leave **Phone address** **blank** (the public `workers.dev` HTTPS URL is directly reachable by phones over Wi-Fi or cellular).
4. Select **Save Settings**.
5. Apple TV automatically connects over `https://` and `wss://` and renders lobby QR codes pointing to `<URL>/#/table/join/<CODE>`.
6. Select **New Investigation** → choose **Developer Test Case** (`DEV01`, $0) first to verify full play before testing **AI Mystery** (`AI01`).

### iPhone Native App (`apple/ios`) — No Rebuild Required
- **Option A (QR scan — easiest):** Open the Clue iPhone app and scan the lobby QR code shown on the Apple TV. `GameLink.swift` detects the new server URL, fills in both the server and 6-character code on the Setup screen, and asks the player to confirm and tap **Join**.
- **Option B (Manual):** On first launch — or from any screen by **holding two fingers still for 1.5 seconds** (or tapping the gear button on the Join screen) — enter `clue-digital-test.<subdomain>.workers.dev` (`GameLink.swift` automatically prepends `https://` for non-LAN hosts) and tap **Join**.
- **Option C (Optional compiled default for TestFlight builds):** Edit the single line `AppConfig.defaultServer` in `apple/ios/Clue/AppConfig.swift` to `"https://clue-digital-test.<subdomain>.workers.dev"` before archiving.

### Phone & Computer Web Browsers
- **Computer host / board:** `<URL>/` (digital host lobby: `<URL>/#/host-lobby`, active table: `<URL>/#/table/host/<CODE>`).
- **Phone browser (Safari / Chrome):** Scan the TV QR code or open `<URL>/#/phone` (or `<URL>/#/table/join/<CODE>`).

---

## 6. Rollback & Teardown

### Quick Rollback (Revert Worker Code)
```bash
pnpm exec wrangler versions list -c deploy/wrangler.test.jsonc
pnpm exec wrangler rollback -c deploy/wrangler.test.jsonc
```
*(Note: D1 schema migrations are forward-only; rollback reverts the Worker script and static assets while keeping existing D1 data.)*

### Disable live AI while keeping the table online

Set `AI_LIVE_GENERATION="off"` in the test configuration and deploy that
configuration. `DEV01` and saved table mysteries remain available.

### Complete Teardown (Leaves Owner's `clue-dvd` Untouched)
```bash
# 1. Delete the test Worker (also removes its PhoneSessionHub Durable Object namespace)
pnpm exec wrangler delete -c deploy/wrangler.test.jsonc

# 2. Delete the isolated test D1 database
pnpm exec wrangler d1 delete clue-digital-test-db

# 3. Verify nothing remains for clue-digital-test
pnpm exec wrangler d1 list
```
If you created a dedicated test `ANTHROPIC_API_KEY` in Anthropic Console, revoke it there as well.
