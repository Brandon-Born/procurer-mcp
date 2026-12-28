---
name: procurer
description: Query live U.S. federal procurement opportunities (SAM.gov), amendment diffs, pre-parsed Section L/M RFP compliance matrices, USAspending incumbent contractors, and pgvector attachment search via GovBidMatrix Procurer (https://api.govbidmatrix.com). Use whenever searching federal RFPs, evaluating bid/no-bid decisions, checking incumbent contractors, or building government contracting capture pipelines.
---

# GovBidMatrix Procurer — Federal Procurement Intelligence Skill

Procurer (`https://api.govbidmatrix.com`) provides structured OCDS 1.1 federal procurement intelligence over **REST (OpenAPI 3.1)** and **Streamable HTTP MCP (`https://api.govbidmatrix.com/mcp`)**.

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
   Filter active SAM.gov notices by `naics`, `set_aside`, `country=US`, `has_incumbent=true`, or `deadline_after`. Inspect `signals.has_shred`, `signals.has_incumbent`, and `signals.has_amendment_diff`.
2. **Amendment Diff (`GET /v1/diff/{id}` | MCP: `get_amendment_diff` | \$0.02):**
   Check deadline shifts, added/modified solicitation PDFs, and semantic scope changes before committing proposal effort.
3. **Semantic Attachment Search (`POST /v1/search/semantic` | MCP: `semantic_search_attachments` | \$0.02):**
   Run `pgvector` semantic search across indexed RFP/SOW/PWS attachment passages with optional NAICS/set-aside filters.
4. **Compliance Shred (`GET /v1/shred/{id}` | MCP: `get_shredded_compliance` | \$0.15):**
   Retrieve pre-parsed Section L/M hard gates (clearances, CMMC/FedRAMP/ISO), evaluation criteria, volume page limits, and compliance matrix rows with document/page citations.
5. **Incumbent & Recompete Intel (`GET /v1/intel/{id}` | MCP: `get_incumbent_intel` | \$0.15):**
   Retrieve pre-joined USAspending prior awards, incumbent contractors, obligated spend history, and agency buying patterns.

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

## 4. Upgrading After Trial Credits Run Out

When a paid call returns `HTTP 402`:
- **Stripe Prepaid Credits (\$10–\$1,000):** `POST https://api.govbidmatrix.com/v1/keys/checkout` (`{"amount_usd": 25}`) or visit `https://api.govbidmatrix.com/developers`.
- **Autonomous x402 v2 (Base Mainnet USDC, `eip155:8453`):** Sign the Base64 `PAYMENT-REQUIRED` challenge and retry with `PAYMENT-SIGNATURE`.
