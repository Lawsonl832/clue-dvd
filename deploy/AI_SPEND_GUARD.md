# AI Spend Guard — Cost Model & Minimal Design

The test worker starts at **$0.64 spent** against the owner's **$3.00 total**
AI cap. Live generation defaults to off.

---

## 1. Where AI Generation Calls the Model

Every mystery generation path funnels through one function: **`generateForRequest()`** in `src/routes/scenarios.ts` (lines 26–75).

| Entry point | Caller | When eligible for paid AI |
|---|---|---|
| `POST /api/scenarios/generate` | Apple TV (`apple/tvos/Sources/TableAPI.swift:383`), Web API (`src/client/hooks/useApi.ts:65`) | `AI01` with live generation enabled (omitting `themeId` selects `AI01`) |
| `POST /api/scenarios/generate-stream` | Web host (`src/client/hooks/useGameStore.ts:324`) | `AI01` with live generation enabled |
| `POST /api/table/sessions/:code/start` | Digital Table DO (`src/table/hub.ts:110` → `src/phone/session-hub.ts:15–16`) | `AI01` with live generation enabled |
| Any of the above with `themeId: "DEV01"` | Default in Apple TV & test flows | **$0** (`generateScenarioWithPlan` deterministic engine) |

Inside `generateForRequest()` when `themeId === "AI01"`:
1. Calls `generateMysteryV2()` (`src/services/ai-mystery-engine.ts:144`).
2. Runs deterministic world simulation + fair-play solver (`simulateWorld` → `harvestFacts` → `scheduleMystery`, comparing 5 valid timelines — $0 AI cost, but heavy CPU: see `deploy/DEPLOY.md`).
3. Calls `callStructured()` (`src/services/ai-mystery-provider.ts:108`) across **3 base stages + optional per-line repairs**:
   - **Stage 1 (`dossier` / `submit_case_dossier`):** `ai-mystery-engine.ts:245`, `maxTokens: 1_400`.
   - **Stage 2 (`render` / `submit_rendered_mystery`):** `ai-mystery-engine.ts:350`, `maxTokens: 5_000`.
   - **Stage 3 (`closing` / `submit_case_closing`):** `ai-mystery-engine.ts:419`, `maxTokens: 550`.
   - **Stage 4 (conditional repairs):** `ai-mystery-engine.ts:471–553` & `602–626`. Up to `MAX_REPAIRS_PER_TEXT = 4` rounds per failing text (`opening`, 10 clues, 2 notes, `closing`), `maxTokens: 500` (`550` for closing).
4. **Transport order (`ai-mystery-provider.ts:108–129`):**
   1. Cloudflare `env.AI.run(model, input, { gateway: { id: gatewayId } })` (Workers AI / AI Gateway Unified Billing).
   2. Cloudflare AI Gateway REST fallback (`CLOUDFLARE_ACCOUNT_ID` + `AI_GATEWAY_TOKEN`).
   3. Direct Anthropic Messages API (`https://api.anthropic.com/v1/messages` via `ANTHROPIC_API_KEY`, only when `model === "anthropic/claude-fable-5"`).
5. **Other paid endpoint (separate):** `POST /api/tts` (`src/routes/tts.ts`) calls ElevenLabs (`eleven_multilingual_v2`). Leave `ELEVENLABS_API_KEY` unset on `clue-digital-test` to keep TTS spend at $0 (Apple TV already uses built-in Apple system voices).

---

## 2. Token Budget & Cost Estimate per Mystery

### Current Provider Pricing (checked Dec 5, 2026)

Source: Anthropic Claude API pricing (`platform.claude.com/docs/en/about-claude/pricing`, effective Nov 9, 2026) & Cloudflare AI Gateway pricing (`developers.cloudflare.com/ai-gateway/pricing`, updated Nov 2, 2026).

| Model | Base Input (per 1M tok) | Output (per 1M tok) | Notes |
|---|---:|---:|---|
| **`anthropic/claude-fable-5`** *(current default)* | **$10.00** | **$50.00** | Configured in `wrangler.jsonc` with `effort: "max"` |
| `anthropic/claude-fable-5.2` | $8.00 | $40.00 | Newer Fable revision, 20% cheaper |
| `anthropic/claude-opus-4.8` / `opus-5` | $5.00 | $25.00 | 50% cheaper than Fable 5 |
| `anthropic/claude-opus-5.5` | $4.00 | $20.00 | 60% cheaper than Fable 5 |
| `anthropic/claude-sonnet-5` / `sonnet-5.5` | $2.00 | $10.00 | 80% cheaper than Fable 5 |

- **Extended thinking / `effort: "max"`:** Anthropic bills thinking/reasoning tokens as **output tokens** at the model's output rate (included in `usage.output_tokens` and bounded by `max_tokens`).
- **Prompt caching:** `callStructured()` does not currently send `cache_control` breakpoints, so all input tokens bill at the fresh base input rate.
- **Cloudflare AI Gateway Unified Billing:** 0% per-token markup on provider rates, plus a **5% fee when purchasing prepaid credits** (multiply effective USD cost by `1.05`). Direct Anthropic API (`ANTHROPIC_API_KEY`) has 0% gateway fee.

### Measured Prompt Sizes & Per-Stage Token Estimates

Measured directly from the V3 prompt builders (`src/data/ai-v3-prompts.ts` + Zod tool schemas) across sample seeds (~4 chars/token):

| Stage | System + Prompt + Schema | Est. Input Tokens | `maxTokens` Cap | Typical Output Tokens (`effort: "max"`, incl. thinking) |
|---|---:|---:|---:|---:|
| 1. `submit_case_dossier` | ~5,000 chars | ~1,250 | 1,400 | ~900–1,300 |
| 2. `submit_rendered_mystery` | ~15,800–16,400 chars | ~4,050 | 5,000 | ~2,500–4,500 |
| 3. `submit_case_closing` | ~3,330–3,450 chars | ~850 | 550 | ~350–550 |
| **Base 3-call total (0 repairs)** | **~24,500 chars** | **~6,150** | **6,950** | **~3,750–6,350** |
| Per repair (`submit_repaired_text`) | ~4,150–4,910 chars | ~1,150 | 500 | ~300–500 |

### Estimated USD per Mystery (`anthropic/claude-fable-5`, `effort: "max"`)

| Scenario | Input Tokens | Output Tokens | Direct Anthropic Cost | Via CF Unified Billing (+5% credit fee) | Mysteries per $3.00 |
|---|---:|---:|---:|---:|---:|
| **Low** (0 repairs, modest thinking) | ~6,200 | ~2,400 | **$0.18** | **$0.19** | ~15–16 |
| **Typical** (0–1 repairs, `effort: "max"`) | ~7,300 | ~5,100 | **$0.33** | **$0.35** | **~8–9** |
| **High / Ceiling** (all 3 near cap + 2 repairs) | ~8,500 | ~7,850 | **$0.48** | **$0.50** | **~6** |
| **Worst-case repair storm** (6 repairs at cap) | ~13,400 | ~9,950 | **$0.63** | **$0.66** | **~4–5** |

### Optional Lower-Cost Test Model Comparison (same prompt/token counts)

| Model | Typical Cost / Mystery | Ceiling (2 repairs) | Mysteries per $3.00 |
|---|---:|---:|---:|
| `anthropic/claude-fable-5` (default) | ~$0.33 | ~$0.48 | **6–9** |
| `anthropic/claude-opus-5.5` | ~$0.13 | ~$0.19 | **15–22** |
| `anthropic/claude-sonnet-5` | ~$0.065 | ~$0.095 | **30–45** |

*(Note: `canUseDirectAnthropicFallback()` in `src/services/ai-mystery-provider.ts:607` only enables direct Anthropic fallback for `anthropic/claude-fable-5`; other models in the catalog run through Cloudflare AI Gateway.)*

---

## 3. D1 guard and cache

Migration `0012_ai_spend_guard.sql` initializes the spend ledger and archive.
The synchronous, streaming and digital table start paths share the guard.
`AI_LIVE_GENERATION="on"` opts in on a Paid worker. The maximum is $3.00
even if `AI_SPEND_CAP_CENTS` is set higher. The only priced model enabled by
this guard is `anthropic/claude-fable-5`.

D1 atomically reserves $0.65 before generation starts. Before any provider
call, including a repair, the guard uses the UTF-8 input size plus a framing
allowance and the requested output ceiling to estimate the maximum charge.
An atomic D1 update expands the hold if needed. The guard disables transport
retries and fallbacks for paid calls so each allowance authorizes one request.
It settles reported token usage and retains the call's allowance if usage is
missing or the attempt fails. A lost or failed settlement leaves its hold
against the cap. The price calculation assumes the rates and token limits
above. Update them before enabling a different model or billing arrangement.

Each cache access chooses and marks the least recently used eligible mystery
in one atomic D1 statement. Recent mystery signatures are deprioritized when
provided. If live generation is disabled, funds are insufficient, or live
generation fails, serve a cache entry with a fresh scenario ID. If no entry
is available, return `DEV01`. The seed cases are scoped to digital tables
because public generation responds with a complete solution. Archive entries
from public generation are served only to public generation callers.

Use [the deployment guide](./DEPLOY.md) to seed the three digital mysteries.
