#!/usr/bin/env node

// src/stdio-proxy.ts
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";

// src/tools.ts
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";

// ../shared-schema/dist/pricing.js
var ENDPOINT_IDS = ["triage", "diff", "shred", "intel", "search"];
var PRICING_CATALOG = {
  triage: {
    id: "triage",
    method: "GET",
    path: "/v1/triage",
    mcpToolName: "triage_opportunities",
    priceUsd: 5e-3,
    priceUsdString: "$0.005",
    priceMicros: 5e3,
    summary: "Compact scan of procurement notices (ID, NAICS/CPV/UNSPSC, set-aside, deadline, 1-sentence summary, incumbent/diff/shred readiness flags)."
  },
  diff: {
    id: "diff",
    method: "GET",
    path: "/v1/diff/:id",
    mcpToolName: "get_amendment_diff",
    priceUsd: 0.02,
    priceUsdString: "$0.02",
    priceMicros: 2e4,
    summary: "Structural and semantic delta between Amendment N and Amendment N-1 (deadline shifts, scope edits, attachment churn, Q&A red flags)."
  },
  shred: {
    id: "shred",
    method: "GET",
    path: "/v1/shred/:id",
    mcpToolName: "get_shredded_compliance",
    priceUsd: 0.15,
    priceUsdString: "$0.15",
    priceMicros: 15e4,
    summary: "Pre-parsed solicitation attachment JSON: hard gates (clearances/certifications), evaluation criteria, volume page limits, and shredded shall/must compliance matrix."
  },
  intel: {
    id: "intel",
    method: "GET",
    path: "/v1/intel/:id",
    mcpToolName: "get_incumbent_intel",
    priceUsd: 0.15,
    priceUsdString: "$0.15",
    priceMicros: 15e4,
    summary: "Pre-joined historical award & incumbent intelligence (USAspending.gov for US, CanadaBuys Contract History for CA), obligated spend timeline, agency buying patterns, and recompete signals."
  },
  search: {
    id: "search",
    method: "POST",
    path: "/v1/search/semantic",
    mcpToolName: "semantic_search_attachments",
    priceUsd: 0.02,
    priceUsdString: "$0.02",
    priceMicros: 2e4,
    summary: "Vector semantic search (pgvector halfvec) over parsed solicitation attachment passages with structured OCDS pre-filters."
  }
};

// ../shared-schema/dist/taxonomy.js
import { z } from "zod";
var SourceSystemSchema = z.enum([
  "us_sam",
  "uk_fts",
  "eu_ted",
  "ca_canadabuys",
  "au_austender",
  "un_ungm"
]);
var ProcurementStatusSchema = z.enum([
  "planned",
  "active",
  "complete",
  "cancelled",
  "unsuccessful"
]);
var NoticeTypeSchema = z.enum([
  "solicitation",
  "presolicitation",
  "sources_sought",
  "combined_synopsis",
  "special_notice",
  "award",
  "other"
]);
var PaymentRailSchema = z.enum([
  "x402",
  "stripe_mpp",
  "prepaid_key",
  "bypass_dev"
]);
var TaxonomySchema = z.object({
  naics: z.array(z.string()).default([]),
  cpv: z.array(z.string()).default([]),
  unspsc: z.array(z.string()).default([]),
  psc: z.array(z.string()).default([])
});
var CitationSchema = z.object({
  filename: z.string(),
  section: z.string().nullable(),
  page: z.number().int().positive().nullable()
});

// ../shared-schema/dist/contracts/envelope.js
import { z as z2 } from "zod";
var SCHEMA_VERSION = "2026-01";
var OCDS_VERSION = "1.1";
var ApiMetaSchema = z2.object({
  schema_version: z2.literal(SCHEMA_VERSION),
  ocds_version: z2.literal(OCDS_VERSION),
  endpoint: z2.enum(ENDPOINT_IDS),
  price_usd: z2.number().nonnegative(),
  payment_rail: PaymentRailSchema,
  receipt_id: z2.string(),
  data_freshness_at: z2.string().nullable(),
  worker_stale: z2.boolean()
});
function createApiResponseSchema(dataSchema) {
  return z2.object({
    meta: ApiMetaSchema,
    data: dataSchema
  });
}
var ApiErrorSchema = z2.object({
  error: z2.object({
    code: z2.string(),
    message: z2.string(),
    details: z2.unknown().optional()
  })
});

// ../shared-schema/dist/contracts/triage.js
import { z as z3 } from "zod";
var csvList = z3.union([z3.string(), z3.array(z3.string())]).transform((val) => (Array.isArray(val) ? val : val.split(",")).map((s) => s.trim()).filter(Boolean));
var TriageQuerySchema = z3.object({
  country: z3.string().length(2).toUpperCase().optional(),
  source_system: SourceSystemSchema.optional(),
  naics: csvList.optional(),
  cpv: csvList.optional(),
  unspsc: csvList.optional(),
  set_aside: csvList.optional(),
  status: ProcurementStatusSchema.default("active"),
  deadline_after: z3.string().datetime({ offset: true }).optional(),
  deadline_before: z3.string().datetime({ offset: true }).optional(),
  has_incumbent: z3.enum(["true", "false"]).transform((v) => v === "true").optional(),
  updated_since: z3.string().datetime({ offset: true }).optional(),
  limit: z3.coerce.number().int().min(1).max(100).default(25),
  cursor: z3.string().optional()
});
var TriageItemSchema = z3.object({
  id: z3.string(),
  ocid: z3.string(),
  source_system: SourceSystemSchema,
  solicitation_number: z3.string().nullable(),
  country_code: z3.string().length(2),
  title: z3.string(),
  summary_one_liner: z3.string().max(280),
  status: ProcurementStatusSchema,
  notice_type: NoticeTypeSchema,
  buyer_name: z3.string(),
  taxonomy: TaxonomySchema,
  set_aside_codes: z3.array(z3.string()),
  estimated_value_usd: z3.number().nullable(),
  submission_deadline: z3.string().nullable(),
  current_amendment_number: z3.number().int().nonnegative(),
  signals: z3.object({
    has_incumbent: z3.boolean(),
    has_amendment_diff: z3.boolean(),
    has_shred: z3.boolean()
  }),
  source_url: z3.string().url(),
  updated_at: z3.string()
});
var TriageDataSchema = z3.object({
  items: z3.array(TriageItemSchema),
  next_cursor: z3.string().nullable(),
  total_estimate: z3.number().int().nonnegative()
});
var TriageResponseSchema = createApiResponseSchema(TriageDataSchema);

// ../shared-schema/dist/contracts/diff.js
import { z as z4 } from "zod";
var DiffQuerySchema = z4.object({
  from: z4.coerce.number().int().nonnegative().optional(),
  to: z4.coerce.number().int().positive().optional()
});
var AmendmentDiffDataSchema = z4.object({
  notice_id: z4.string(),
  from_amendment: z4.number().int().nonnegative(),
  to_amendment: z4.number().int().positive(),
  computed_at: z4.string(),
  deadline_shift: z4.object({
    changed: z4.boolean(),
    previous_deadline: z4.string().nullable(),
    new_deadline: z4.string().nullable(),
    delta_hours: z4.number().int().nullable()
  }),
  attachment_changes: z4.object({
    added: z4.array(z4.object({
      attachment_id: z4.string(),
      filename: z4.string(),
      document_type: z4.string()
    })),
    removed: z4.array(z4.object({
      attachment_id: z4.string(),
      filename: z4.string()
    })),
    modified: z4.array(z4.object({
      attachment_id: z4.string(),
      filename: z4.string(),
      summary: z4.string()
    }))
  }),
  structural_changes: z4.array(z4.object({
    field: z4.string(),
    before: z4.unknown(),
    after: z4.unknown()
  })),
  semantic_changes: z4.object({
    severity: z4.enum(["low", "medium", "high", "critical"]),
    executive_delta: z4.string(),
    scope_edits: z4.array(z4.object({
      change_type: z4.enum([
        "added",
        "removed",
        "tightened",
        "relaxed",
        "clarified"
      ]),
      summary: z4.string(),
      citation: CitationSchema
    })),
    qa_red_flags: z4.array(z4.object({
      flag_type: z4.enum([
        "incumbent_bias",
        "unrealistic_timeline",
        "hidden_requirement",
        "pricing_trap",
        "clearance_shift"
      ]),
      question_ref: z4.string().nullable(),
      summary: z4.string(),
      severity: z4.enum(["medium", "high"])
    }))
  })
});
var AmendmentDiffResponseSchema = createApiResponseSchema(AmendmentDiffDataSchema);

// ../shared-schema/dist/contracts/shred.js
import { z as z5 } from "zod";
var ShredQuerySchema = z5.object({
  amendment: z5.coerce.number().int().nonnegative().optional()
});
var ExtractionModeSchema = z5.enum([
  "local_rules",
  "local_llm",
  "cloud_batch_llm"
]);
var ShreddedComplianceDataSchema = z5.object({
  notice_id: z5.string(),
  amendment_number: z5.number().int().nonnegative(),
  provenance: z5.object({
    extraction_mode: ExtractionModeSchema,
    extraction_model: z5.string().nullable(),
    confidence_score: z5.number().min(0).max(1),
    source_documents: z5.array(z5.object({
      attachment_id: z5.string(),
      filename: z5.string(),
      page_count: z5.number().int().positive().nullable(),
      ocr_used: z5.boolean()
    })),
    computed_at: z5.string()
  }),
  hard_gates: z5.object({
    security_clearances: z5.array(z5.object({
      level: z5.string(),
      scope: z5.enum(["facility", "personnel"]),
      mandatory: z5.boolean(),
      citation: z5.string()
    })),
    certifications: z5.array(z5.object({
      name: z5.string(),
      mandatory: z5.boolean(),
      citation: z5.string()
    })),
    set_aside_eligibility: z5.array(z5.string()),
    geographic_or_residency_rules: z5.array(z5.string()),
    mandatory_site_visit: z5.object({
      required: z5.boolean(),
      date: z5.string().nullable(),
      location: z5.string().nullable()
    }).nullable(),
    bonding_or_insurance: z5.array(z5.string())
  }),
  evaluation_criteria: z5.object({
    basis: z5.enum([
      "lpta",
      "best_value_tradeoff",
      "highest_technically_rated",
      "unknown"
    ]),
    relative_importance_summary: z5.string().nullable(),
    factors: z5.array(z5.object({
      name: z5.string(),
      weight_pct: z5.number().min(0).max(100).nullable(),
      rank_order: z5.number().int().positive().nullable(),
      notes: z5.string().nullable()
    })),
    past_performance_rules: z5.object({
      max_references: z5.number().int().positive().nullable(),
      recency_years: z5.number().int().positive().nullable(),
      min_contract_value_usd: z5.number().nonnegative().nullable()
    }).nullable()
  }),
  submission_constraints: z5.object({
    qa_deadline: z5.string().nullable(),
    proposal_deadline: z5.string().nullable(),
    submission_channel: z5.string().nullable(),
    volumes: z5.array(z5.object({
      volume_name: z5.string(),
      page_limit: z5.number().int().positive().nullable(),
      exclusions: z5.array(z5.string()),
      format_rules: z5.string().nullable()
    }))
  }),
  compliance_matrix: z5.array(z5.object({
    req_id: z5.string(),
    verb: z5.enum(["shall", "must", "will", "required"]),
    category: z5.enum([
      "technical",
      "management",
      "security",
      "staffing",
      "deliverable",
      "pricing",
      "administrative"
    ]),
    mandatory: z5.boolean(),
    requirement_text: z5.string(),
    citation: CitationSchema
  }))
});
var ShreddedComplianceResponseSchema = createApiResponseSchema(ShreddedComplianceDataSchema);

// ../shared-schema/dist/contracts/intel.js
import { z as z6 } from "zod";
var IncumbentIntelDataSchema = z6.object({
  notice_id: z6.string(),
  is_likely_recompete: z6.boolean(),
  recompete_confidence: z6.number().min(0).max(1),
  prior_contract_ids: z6.array(z6.string()),
  incumbents: z6.array(z6.object({
    entity_name: z6.string(),
    uei: z6.string().nullable(),
    cage_code: z6.string().nullable(),
    prior_contract_id: z6.string(),
    total_obligated_usd: z6.number(),
    base_and_all_options_usd: z6.number().nullable(),
    period_of_performance_start: z6.string().nullable(),
    period_of_performance_end: z6.string().nullable(),
    avg_monthly_burn_usd: z6.number().nullable(),
    award_type: z6.string().nullable()
  })),
  obligation_history: z6.array(z6.object({
    fiscal_year: z6.number().int(),
    obligated_usd: z6.number(),
    modification_count: z6.number().int().nonnegative()
  })),
  agency_buying_patterns: z6.object({
    buyer_name: z6.string(),
    naics_or_cpv: z6.string().nullable(),
    lookback_years: z6.number().int().positive(),
    total_awards_analyzed: z6.number().int().nonnegative(),
    median_award_usd: z6.number().nullable(),
    competitive_rate: z6.number().min(0).max(1).nullable(),
    preferred_vehicles: z6.array(z6.object({
      vehicle: z6.string(),
      share_pct: z6.number().min(0).max(100)
    })),
    top_vendors: z6.array(z6.object({
      entity_name: z6.string(),
      uei: z6.string().nullable(),
      award_count: z6.number().int().nonnegative(),
      total_usd: z6.number()
    }))
  }),
  recompete_signals: z6.array(z6.object({
    signal_type: z6.enum([
      "expiring_pop",
      "bridge_extension",
      "ceiling_exhaustion",
      "sole_source_j_and_a",
      "solicitation_title_match"
    ]),
    description: z6.string(),
    evidence_ref: z6.string().nullable()
  })),
  enriched_at: z6.string()
});
var IncumbentIntelResponseSchema = createApiResponseSchema(IncumbentIntelDataSchema);

// ../shared-schema/dist/contracts/search.js
import { z as z7 } from "zod";
var SemanticSearchRequestSchema = z7.object({
  query: z7.string().min(2).max(1e3),
  filters: z7.object({
    country_code: z7.string().length(2).toUpperCase().optional(),
    naics: z7.array(z7.string()).max(20).optional(),
    cpv: z7.array(z7.string()).max(20).optional(),
    set_aside: z7.array(z7.string()).max(20).optional(),
    status: z7.array(z7.enum(["planned", "active"])).optional(),
    deadline_after: z7.string().datetime({ offset: true }).optional()
  }).optional(),
  top_k: z7.number().int().min(1).max(25).default(10),
  min_score: z7.number().min(0).max(1).default(0.55)
});
var SemanticSearchHitSchema = z7.object({
  score: z7.number().min(0).max(1),
  notice_id: z7.string(),
  solicitation_number: z7.string().nullable(),
  title: z7.string(),
  buyer_name: z7.string(),
  submission_deadline: z7.string().nullable(),
  set_aside_codes: z7.array(z7.string()),
  has_incumbent: z7.boolean(),
  has_shred: z7.boolean(),
  matched_passage: z7.object({
    attachment_id: z7.string(),
    filename: z7.string(),
    section_heading: z7.string().nullable(),
    page_number: z7.number().int().positive().nullable(),
    excerpt: z7.string()
  })
});
var SemanticSearchDataSchema = z7.object({
  query: z7.string(),
  embedding_model: z7.string(),
  hits: z7.array(SemanticSearchHitSchema)
});
var SemanticSearchResponseSchema = createApiResponseSchema(SemanticSearchDataSchema);

// src/tools.ts
import { z as z8 } from "zod";
function jsonToolResult(payload, endpoint) {
  const pricing = PRICING_CATALOG[endpoint];
  return {
    content: [
      {
        type: "text",
        text: JSON.stringify(payload, null, 2)
      }
    ],
    _meta: {
      pricing: {
        endpoint: pricing.id,
        price_usd: pricing.priceUsd,
        price_micros: pricing.priceMicros
      }
    }
  };
}
function createProcurerMcpServer(backend) {
  const server = new McpServer({
    name: "procurer",
    version: "0.1.0"
  });
  server.registerTool(
    PRICING_CATALOG.triage.mcpToolName,
    {
      title: "Triage Procurement Opportunities ($0.005/call)",
      description: `[Cost: ${PRICING_CATALOG.triage.priceUsdString}/call] Scan active government tenders cheaply before drilling down. Returns canonical notice IDs, NAICS/CPV/UNSPSC taxonomies, set-aside eligibility, deadlines, 1-sentence summaries, and has_incumbent/has_shred/has_amendment_diff flags.`,
      inputSchema: {
        country: z8.string().length(2).optional().describe("ISO 3166-1 alpha-2 country code, e.g. US or CA"),
        source_system: SourceSystemSchema.optional().describe(
          "Source portal filter, e.g. us_sam or ca_canadabuys"
        ),
        naics: z8.array(z8.string()).optional().describe('Filter by NAICS codes, e.g. ["541512"]'),
        cpv: z8.array(z8.string()).optional().describe("Filter by EU/global CPV codes"),
        unspsc: z8.array(z8.string()).optional().describe("Filter by UNSPSC codes"),
        set_aside: z8.array(z8.string()).optional().describe('Normalized set-aside codes, e.g. ["us:sdvosb", "us:8a", "ca:psib"]'),
        status: ProcurementStatusSchema.optional().describe(
          "OCDS tender status (default: active)"
        ),
        has_incumbent: z8.boolean().optional().describe("Only return notices with pre-joined incumbent award intel"),
        limit: z8.number().int().min(1).max(100).optional().describe("Page size (default 25)"),
        cursor: z8.string().optional().describe("Opaque pagination cursor from prior call")
      }
    },
    async (args) => {
      const data = await backend.triage({
        country: args.country?.toUpperCase(),
        source_system: args.source_system,
        naics: args.naics,
        cpv: args.cpv,
        unspsc: args.unspsc,
        set_aside: args.set_aside,
        status: args.status ?? "active",
        has_incumbent: args.has_incumbent,
        limit: args.limit ?? 25,
        cursor: args.cursor
      });
      return jsonToolResult(data, "triage");
    }
  );
  server.registerTool(
    PRICING_CATALOG.diff.mcpToolName,
    {
      title: "Get Amendment Diff ($0.02/call)",
      description: `[Cost: ${PRICING_CATALOG.diff.priceUsdString}/call] Retrieve pre-computed structural and semantic deltas between Amendment N and Amendment N-1 (deadline shifts, attachment additions/modifications, scope edits, and Q&A red flags).`,
      inputSchema: {
        notice_id: z8.string().min(1).describe("Canonical notice ID from triage or search"),
        from: z8.number().int().nonnegative().optional().describe("Base amendment number (defaults to N-1)"),
        to: z8.number().int().positive().optional().describe("Target amendment number (defaults to latest)")
      }
    },
    async ({ notice_id, from, to }) => {
      const data = await backend.getAmendmentDiff(notice_id, { from, to });
      if (!data) {
        return {
          isError: true,
          content: [
            {
              type: "text",
              text: `No amendment diff available for notice_id=${notice_id}.`
            }
          ]
        };
      }
      return jsonToolResult(data, "diff");
    }
  );
  server.registerTool(
    PRICING_CATALOG.shred.mcpToolName,
    {
      title: "Get Shredded Compliance Matrix ($0.15/call)",
      description: `[Cost: ${PRICING_CATALOG.shred.priceUsdString}/call] Retrieve pre-parsed PDF/DOCX compliance JSON: hard gates (security clearances, CMMC/FedRAMP/ISO), evaluation criteria (LPTA vs Best Value), volume page limits, and the shredded "shall/must" compliance matrix with document/page citations.`,
      inputSchema: {
        notice_id: z8.string().min(1).describe("Canonical notice ID from triage or search"),
        amendment: z8.number().int().nonnegative().optional().describe("Specific amendment number (defaults to latest)")
      }
    },
    async ({ notice_id, amendment }) => {
      const data = await backend.getShreddedCompliance(notice_id, { amendment });
      if (!data) {
        return {
          isError: true,
          content: [
            {
              type: "text",
              text: `No shredded compliance data available for notice_id=${notice_id}.`
            }
          ]
        };
      }
      return jsonToolResult(data, "shred");
    }
  );
  server.registerTool(
    PRICING_CATALOG.intel.mcpToolName,
    {
      title: "Get Incumbent & Recompete Intelligence ($0.15/call)",
      description: `[Cost: ${PRICING_CATALOG.intel.priceUsdString}/call] Retrieve pre-joined USAspending.gov (US) or CanadaBuys Contract History (CA) incumbent contractors, obligated spend history, agency buying patterns (preferred vehicles, competitive rate, top vendors), and recompete signals.`,
      inputSchema: {
        notice_id: z8.string().min(1).describe("Canonical notice ID from triage or search")
      }
    },
    async ({ notice_id }) => {
      const data = await backend.getIncumbentIntel(notice_id);
      if (!data) {
        return {
          isError: true,
          content: [
            {
              type: "text",
              text: `No incumbent intelligence available for notice_id=${notice_id}.`
            }
          ]
        };
      }
      return jsonToolResult(data, "intel");
    }
  );
  server.registerTool(
    PRICING_CATALOG.search.mcpToolName,
    {
      title: "Semantic Search Over Solicitation Attachments ($0.02/call)",
      description: `[Cost: ${PRICING_CATALOG.search.priceUsdString}/call] Vector semantic search over parsed RFP/SOW/PWS attachment text (not just titles), with optional country, NAICS/CPV, set-aside, and deadline filters. Returns ranked excerpts with document/page citations.`,
      inputSchema: {
        query: z8.string().min(2).max(1e3).describe("Natural language technical/capability query"),
        country_code: z8.string().length(2).optional().describe("ISO 3166-1 alpha-2 country code, e.g. US or CA"),
        naics: z8.array(z8.string()).optional(),
        cpv: z8.array(z8.string()).optional(),
        set_aside: z8.array(z8.string()).optional(),
        top_k: z8.number().int().min(1).max(25).optional(),
        min_score: z8.number().min(0).max(1).optional()
      }
    },
    async (args) => {
      const data = await backend.semanticSearch({
        query: args.query,
        filters: {
          country_code: args.country_code?.toUpperCase(),
          naics: args.naics,
          cpv: args.cpv,
          set_aside: args.set_aside
        },
        top_k: args.top_k ?? 10,
        min_score: args.min_score ?? 0.55
      });
      return jsonToolResult(data, "search");
    }
  );
  return server;
}

// src/stdio-proxy.ts
function createHttpBackend(baseUrl, apiKey) {
  const headers = {
    "content-type": "application/json",
    accept: "application/json"
  };
  if (apiKey) {
    headers.authorization = `Bearer ${apiKey}`;
  }
  async function requestJson(path, init) {
    const res = await fetch(`${baseUrl.replace(/\/$/, "")}${path}`, {
      ...init,
      headers: { ...headers, ...init?.headers ?? {} }
    });
    if (res.status === 404) return null;
    if (!res.ok) {
      const body = await res.text();
      throw new Error(`Procurer API error (${res.status}): ${body}`);
    }
    const envelope = await res.json();
    return envelope.data;
  }
  return {
    async triage(query) {
      const params = new URLSearchParams();
      if (query.country) params.set("country", query.country);
      if (query.source_system) params.set("source_system", query.source_system);
      if (query.naics?.length) params.set("naics", query.naics.join(","));
      if (query.cpv?.length) params.set("cpv", query.cpv.join(","));
      if (query.unspsc?.length) params.set("unspsc", query.unspsc.join(","));
      if (query.set_aside?.length) params.set("set_aside", query.set_aside.join(","));
      if (query.status) params.set("status", query.status);
      if (query.has_incumbent !== void 0) {
        params.set("has_incumbent", String(query.has_incumbent));
      }
      if (query.limit) params.set("limit", String(query.limit));
      if (query.cursor) params.set("cursor", query.cursor);
      const data = await requestJson(`/v1/triage?${params.toString()}`);
      if (!data) throw new Error("Unexpected empty triage response");
      return data;
    },
    async getAmendmentDiff(noticeId, query) {
      const params = new URLSearchParams();
      if (query.from !== void 0) params.set("from", String(query.from));
      if (query.to !== void 0) params.set("to", String(query.to));
      const qs = params.toString() ? `?${params.toString()}` : "";
      return requestJson(
        `/v1/diff/${encodeURIComponent(noticeId)}${qs}`
      );
    },
    async getShreddedCompliance(noticeId, query) {
      const qs = query.amendment !== void 0 ? `?amendment=${query.amendment}` : "";
      return requestJson(
        `/v1/shred/${encodeURIComponent(noticeId)}${qs}`
      );
    },
    async getIncumbentIntel(noticeId) {
      return requestJson(
        `/v1/intel/${encodeURIComponent(noticeId)}`
      );
    },
    async semanticSearch(req) {
      const data = await requestJson("/v1/search/semantic", {
        method: "POST",
        body: JSON.stringify(req)
      });
      if (!data) throw new Error("Unexpected empty semantic search response");
      return data;
    }
  };
}
async function main() {
  const baseUrl = process.env.PROCURER_API_URL ?? "https://api.govbidmatrix.com";
  const apiKey = process.env.PROCURER_API_KEY;
  const server = createProcurerMcpServer(createHttpBackend(baseUrl, apiKey));
  const transport = new StdioServerTransport();
  await server.connect(transport);
}
main().catch((err) => {
  console.error(err);
  process.exit(1);
});
