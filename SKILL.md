---
name: procurer
description: Query live U.S. (SAM.gov), Canada (CanadaBuys), UK (Find a Tender + Contracts Finder), and Australia (AusTender) government procurement opportunities, amendment diffs, RFP compliance matrices, incumbent contractors, and pgvector attachment search via GovBidMatrix Procurer (https://api.govbidmatrix.com). Use whenever searching government RFPs, evaluating bid/no-bid decisions, checking incumbent contractors, or building capture pipelines.
---

# GovBidMatrix Procurer — US, Canada, UK & Australia Procurement Intelligence Skill

Procurer (`https://api.govbidmatrix.com`) provides structured OCDS 1.1 government procurement intelligence across **U.S. (`US`), Canada (`CA`), United Kingdom (`GB`), and Australia (`AU`)** over **REST (OpenAPI 3.1)** and **Streamable HTTP MCP (`https://api.govbidmatrix.com/mcp`)**.

## 1. Zero-Card Self-Onboarding (Instant \$0.25 Free Trial Key)

If `PROCURER_API_KEY` is not set and you do not have an x402 Base Mainnet USDC wallet, claim an instant 7-day trial Bearer key preloaded with **\$0.25 USD** (50 `/v1/triage` scans or 1 full `/v1/shred` compliance matrix; 1 per IP / 30 days):

```bash
curl -sS -X POST https://api.govbidmatrix.com/v1/keys/trial \
  -H "Content-Type: application/json" \
  -d '{"agent_name":"capture-agent"}'
```

Use the returned `api_key` (`pk_live_...`) as `Authorization: Bearer <api_key>`.

## 2. Progressive-Disclosure Workflow (Minimize Cost & Context)

Always follow progressive disclosure — scan cheaply first, then unlock deep intelligence only for shortlisted `notice_id`s:

1. **Triage (`GET /v1/triage` | MCP: `triage_opportunities` | \$0.005):**
   Filter active tenders across U.S. SAM.gov (`country=US`, `source_system=us_sam`), CanadaBuys (`country=CA`, `source_system=ca_canadabuys`), UK Find a Tender & Contracts Finder (`country=GB`, `source_system=uk_fts`), and Australia AusTender (`country=AU`, `source_system=au_austender`, plus `status=planned` for expiring-contract recompetes) by `naics`, `cpv`, `unspsc`, `set_aside` (`us:sdvosb`, `ca:psib`, `uk:sme`), `has_incumbent=true`, or `deadline_after`.
2. **Amendment Diff (`GET /v1/diff/{id}` | MCP: `get_amendment_diff` | \$0.02):**
   Check deadline shifts, added/modified solicitation PDFs, and semantic scope changes before committing proposal effort.
3. **Semantic Attachment Search (`POST /v1/search/semantic` | MCP: `semantic_search_attachments` | \$0.02):**
   Run `pgvector` semantic search across indexed RFP/SOW/PWS attachment passages with optional country (`US`/`CA`/`GB`/`AU`), NAICS/CPV, and set-aside filters.
4. **Compliance Shred (`GET /v1/shred/{id}` | MCP: `get_shredded_compliance` | \$0.15):**
   Retrieve pre-parsed hard gates (US clearances/CMMC, Canadian Protected B/Reliability/DSC, UK SC/DV/Cyber Essentials Plus, Australian NV1/NV2/IRAP/DISP), evaluation criteria, volume page limits, and compliance matrix rows with document/page citations.
5. **Incumbent & Recompete Intel (`GET /v1/intel/{id}` | MCP: `get_incumbent_intel` | \$0.15):**
   Retrieve pre-joined prior awards, incumbent contractors, obligated spend history, and agency buying patterns (USAspending US, CanadaBuys CA, FTS/CF UK, AusTender AU).

## 3. Connect via MCP

### Remote Streamable HTTP (Recommended)
```json
{
  "mcpServers": {
    "procurer": {
      "url": "https://api.govbidmatrix.com/mcp",
      "headers": {
        "Authorization": "Bearer pk_live_YOUR_KEY"
      }
    }
  }
}
```

### Local Stdio Proxy (Zero-Install via GitHub)
```json
{
  "mcpServers": {
    "procurer": {
      "command": "npx",
      "args": ["-y", "github:Brandon-Born/procurer-mcp"],
      "env": {
        "PROCURER_API_URL": "https://api.govbidmatrix.com",
        "PROCURER_API_KEY": "pk_live_YOUR_KEY"
      }
    }
  }
}
```

## 4. Key Introspection & Saved Watchlist Webhooks

- **Check Key Balance & 24h Usage (Free):**
  `GET https://api.govbidmatrix.com/v1/keys/me` with `Authorization: Bearer <api_key>` returns remaining micro-USD balance, trial/expiry status, active watch count, 24h usage summary, and `topup_checkout_url` without debiting credits.
- **Subscribe to Push Webhooks (Free to Create; Billed Only on 2xx Delivery):**
  - `POST /v1/watches` — register a `triage_filter` watch (**\$0.01/matched solicitation**) or a `notice_amendment` watch (**\$0.02/amendment diff**) to an HTTPS webhook URL. Returns a one-time `whsec_proc_...` signing secret (`X-Procurer-Signature: t=<unix_sec>,v1=<hmac_sha256_hex>`).
  - `GET /v1/watches`, `POST /v1/watches/{id}/test` (free signed ping), and `DELETE /v1/watches/{id}`.

## 5. Upgrading After Trial Credits Run Out

When a paid call returns `HTTP 402`:
- **Stripe Prepaid Credits (\$10–\$1,000):** `POST https://api.govbidmatrix.com/v1/keys/checkout` (`{"amount_usd": 25}`) or visit `https://api.govbidmatrix.com/developers`.
- **Autonomous x402 v2 (Base Mainnet USDC, `eip155:8453`):** Sign the Base64 `PAYMENT-REQUIRED` challenge and retry with `PAYMENT-SIGNATURE`.
