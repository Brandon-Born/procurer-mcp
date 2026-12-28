# GovBidMatrix Procurer — MCP Server, CLI & Agent Skill

[![Official MCP Registry](https://img.shields.io/badge/MCP%20Registry-com.govbidmatrix%2Fprocurer-12233d)](https://registry.modelcontextprotocol.io/v0.1/servers?search=govbidmatrix)
[![Is Agentic 100/100](https://img.shields.io/badge/Is%20Agentic-100%2F100-1d6644)](https://is-agentic.com/scan/api.govbidmatrix.com)
[![Glama MCP Server Score](https://glama.ai/mcp/servers/Brandon-Born/procurer-mcp/badges/score.svg)](https://glama.ai/mcp/servers/Brandon-Born/procurer-mcp)

Agent-first, pay-per-call **US, Canada, UK & Australia government procurement intelligence** MCP server, OpenAPI 3.1 REST API, and Agent Skill built on **OCDS 1.1** and **`pgvector`** semantic search (**SAM.gov**, **CanadaBuys**, **Find a Tender / Contracts Finder**, and **AusTender**).

- **Live API & Developer Portal:** https://api.govbidmatrix.com
- **Remote Streamable HTTP MCP:** `https://api.govbidmatrix.com/mcp`
- **OpenAPI 3.1 Spec:** https://api.govbidmatrix.com/openapi.json
- **Agent Instructions (`llms.txt`):** https://api.govbidmatrix.com/llms.txt
- **Human-Ready \$390 Excel Matrix & Word Playbook:** https://govbidmatrix.com

---

## 5-Second Quickstart (Free \$0.25 Trial Key — No Card Required)

Mint an instant 7-day Bearer key preloaded with **\$0.25 USD** (50 `/v1/triage` scans or 1 full `/v1/shred` compliance matrix):

```bash
curl -sS -X POST https://api.govbidmatrix.com/v1/keys/trial \
  -H "Content-Type: application/json" \
  -d '{"agent_name":"my-agent"}'
```

Or run the included zero-dependency 4-country capture agent starter script:

```bash
node examples/daily-capture-agent.mjs 541512 ALL
# Or filter to a single country (US, CA, GB, AU):
node examples/daily-capture-agent.mjs 541512 US
```

---

## Progressive-Disclosure Tools & Pricing

Discovery (`initialize`, `tools/list`, `/health`, `/v1/pricing`, `/openapi.json`, `/.well-known/mcp.json`) is **free**.

| REST Endpoint | MCP Tool | Price (USD) | What It Returns |
| --- | --- | --- | --- |
| `GET /v1/triage` | `triage_opportunities` | **\$0.005** | Compact US, CA, UK & AU triage scan (NAICS/CPV/UNSPSC, set-aside, deadlines, signals) |
| `GET /v1/diff/{id}` | `get_amendment_diff` | **\$0.02** | Pre-computed structural & semantic solicitation amendment diff |
| `POST /v1/search/semantic` | `semantic_search_attachments` | **\$0.02** | `pgvector` semantic search over indexed RFP PDF attachment passages |
| `GET /v1/shred/{id}` | `get_shredded_compliance` | **\$0.15** | Pre-parsed hard gates (US/CA/UK/AU clearances), evaluation criteria & compliance matrix |
| `GET /v1/intel/{id}` | `get_incumbent_intel` | **\$0.15** | Pre-joined incumbent contractors & recompete signals (USAspending, CanadaBuys, FTS/CF, AusTender) |

### Free Key Introspection & Push Webhooks

- **`GET /v1/keys/me` (Free):** Inspect your Bearer key's remaining balance, trial/expiry status, active watches, and 24h usage before running expensive queries.
- **`POST /v1/watches`, `GET /v1/watches`, `DELETE /v1/watches/{id}`, `POST /v1/watches/{id}/test`:** Register HTTPS webhooks for new matching solicitations (**\$0.01/delivered match**) or notice amendments (**\$0.02/delivered diff**). All deliveries are HMAC-SHA256 signed (`X-Procurer-Signature`) and billed only on HTTP `2xx` acknowledgment.

---

## Connect to Your Agent or IDE

### Option A: Remote Streamable HTTP MCP (Recommended)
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

### Option B: Local Stdio Proxy (Zero-Install via `npx`)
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

### Option C: Install as an Agent Skill
```bash
npx skills add Brandon-Born/procurer-mcp
```

---

## Inspect & Test Online on Glama

GovBidMatrix Procurer is indexed and rated **A** on Glama. You can inspect tool schemas, review security checks, and test live MCP requests online:

<a href="https://glama.ai/mcp/servers/Brandon-Born/procurer-mcp">
  <img width="380" height="200" src="https://glama.ai/mcp/servers/Brandon-Born/procurer-mcp/badges/score.svg" alt="GovBidMatrix Procurer MCP server" />
</a>

- **Glama MCP Server:** https://glama.ai/mcp/servers/Brandon-Born/procurer-mcp
- **Glama Remote MCP Connector (`com.govbidmatrix/procurer`):** https://glama.ai/mcp/connectors/com.govbidmatrix/procurer
- **Glama Online MCP Inspector:** https://glama.ai/mcp/inspector

---

## Payment Rails (Strictly Fixed Micro-Fees — FAR 52.203-5 Compliant)

- **Free Trial:** `POST https://api.govbidmatrix.com/v1/keys/trial` (\$0.25 USD, 1 per IP / 30 days)
- **Stripe Prepaid Keys (\$10–\$1,000):** `POST https://api.govbidmatrix.com/v1/keys/checkout` or https://api.govbidmatrix.com/developers
- **x402 v2 (Autonomous Base Mainnet USDC, `eip155:8453`):** Call any endpoint without auth to receive HTTP `402` + `PAYMENT-REQUIRED` and retry with `PAYMENT-SIGNATURE`.
