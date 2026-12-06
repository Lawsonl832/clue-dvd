# Pre-Generated AI Mysteries (`AI01`)

Three verified AI-authored mysteries generated locally on **2026-12-05** using the V3.1 scene engine (`engineVersion: "3.1-scene"`) and direct Anthropic API (`claude-fable-5`, `effort: "max"`, **0 Cloudflare AI calls**).

Each `<id>.json` file contains the exact `GeneratedScenario` object returned by `POST /api/scenarios/generate` (`response.scenario`, validated with `POST /api/scenarios/validate` → `valid: true`, 0 errors).

---

## Inventory & Actual Cost

Pricing per [`deploy/AI_SPEND_GUARD.md`](../AI_SPEND_GUARD.md) (direct Anthropic API, 0% gateway fee):
- **Base Input:** `$10.00 / 1M tokens`
- **Output (incl. thinking):** `$50.00 / 1M tokens`

| # | Scenario ID | File | Seed | API Calls (Repairs) | Input Tokens | Output Tokens | Cost (USD) | Occasion Signature |
|---:|---|---|---:|---:|---:|---:|---:|---|
| 1 | `SCN-V2-202-mxap0tvr` | [`SCN-V2-202-mxap0tvr.json`](./SCN-V2-202-mxap0tvr.json) | `202` | 3 (0) | 11,329 | 2,132 | **$0.219890** | `horticultural prize gathering` |
| 2 | `SCN-V2-101-mxaperub` | [`SCN-V2-101-mxaperub.json`](./SCN-V2-101-mxaperub.json) | `101` | 3 (0) | 10,738 | 1,944 | **$0.204580** | `dignitary reception weekend` |
| 3 | `SCN-V2-1007-mxapfejm` | [`SCN-V2-1007-mxapfejm.json`](./SCN-V2-1007-mxapfejm.json) | `1007` | 3 (0) | 11,137 | 2,080 | **$0.215370** | `subscription committee weekend` |
| **Total** | **3 mysteries** | — | — | **9 (0)** | **33,204** | **6,156** | **$0.639840** | 3 distinct occasions & non-overlapping solutions |

Full per-call token and cost ledger: [`ledger.csv`](./ledger.csv).

*(Note: an initial Slot 2 attempt with seed `404` failed during the deterministic solver before any AI call was made — 0 API calls, `$0.00` spent — and retried once with seed `101`.)*

---

## How to Load These Mysteries

### 1. Load Directly Into a Digital Table Today (`POST /api/table/sessions/:code/deal`)

Works against any running local or deployed Worker with zero `src/` changes. Create a table, have at least `minPlayers` detectives join, then deal the saved scenario using the host bearer token:

```bash
BASE="http://localhost:8787"   # or https://clue-digital-test.<subdomain>.workers.dev
MYSTERY="deploy/mysteries/SCN-V2-202-mxap0tvr.json"

# 1. Create a digital table
CREATE=$(curl -sf -X POST "$BASE/api/table/sessions" \
  -H "Content-Type: application/json" \
  -d '{"rules":{"minPlayers":2,"maxPlayers":5}}')
CODE=$(echo "$CREATE" | node -e 'console.log(JSON.parse(require("fs").readFileSync(0,"utf8")).table.code)')
HOST_TOKEN=$(echo "$CREATE" | node -e 'console.log(JSON.parse(require("fs").readFileSync(0,"utf8")).hostToken)')

# 2. Join at least 2 detectives (or have players join via phone/TV)
curl -sf -X POST "$BASE/api/table/sessions/$CODE/join" \
  -H "Content-Type: application/json" -d '{"name":"Player 1","suspectId":"S01"}' >/dev/null
curl -sf -X POST "$BASE/api/table/sessions/$CODE/join" \
  -H "Content-Type: application/json" -d '{"name":"Player 2","suspectId":"S02"}' >/dev/null

# 3. Deal the pre-generated mystery (solution stays hidden from host & player responses)
node -e '
  const fs = require("fs");
  const s = JSON.parse(fs.readFileSync(process.argv[1], "utf8"));
  const payload = {
    solution: s.solution,
    butlerClues: s.clues.filter(c => c.type === "butler").slice(0, 10).map(c => c.text),
    inspectorNotes: (s.inspectorNotes || []).slice(0, 2).map(n => n.text),
    butlerOnTurn: 2,
    inspectorNoteTurns: [3, 6],
    observations: [{
      roomId: "L03",
      onTurn: 2,
      scene: "An ivory place card leans against a blue vase. Three candles burn beside a folded napkin.",
      question: "What color was the vase?",
      choices: ["Green", "Blue", "Red"],
      answer: 1
    }]
  };
  process.stdout.write(JSON.stringify(payload));
' "$MYSTERY" | curl -sf -X POST "$BASE/api/table/sessions/$CODE/deal" \
  -H "Authorization: Bearer $HOST_TOKEN" \
  -H "Content-Type: application/json" \
  --data-binary @-
```

*(Note: `POST /api/table/sessions/:code/deal` loads the solution, 10 Ashe butler testimonies, and 2 private Inspector Brown notes directly. The host response omits `solution` and keeps `revealedSolution: null` and `closing: null` until a detective wins.)*

### 2. Seed into D1 for digital table starts

Apply migrations through `0013`, then seed using the test worker configuration.

```bash
node deploy/seed-test-data.mjs --local
```

Use `--remote` for an authorized test-worker rollout. An authenticated
digital table start with `{"themeId":"AI01"}` rotates these cases while
live AI is disabled. The start response includes the opening. The closing
is released with the solution after a correct accusation. Public scenario
generation uses its own archive. [Deployment guide](../DEPLOY.md)
