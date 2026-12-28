#!/usr/bin/env node
/**
 * Daily Federal Capture Agent — Starter Example for GovBidMatrix Procurer
 *
 * Usage:
 *   node examples/daily-capture-agent.mjs [NAICS]
 *
 * If PROCURER_API_KEY is unset, automatically claims a free $0.25 trial key
 * from POST https://api.govbidmatrix.com/v1/keys/trial (1 per IP / 30 days).
 */

const BASE_URL = (process.env.PROCURER_API_URL || 'https://api.govbidmatrix.com').replace(/\/$/, '');
const naics = process.argv[2] || '541512';

async function resolveApiKey() {
  if (process.env.PROCURER_API_KEY) {
    return process.env.PROCURER_API_KEY;
  }
  console.log('No PROCURER_API_KEY set — claiming free $0.25 trial key...');
  const res = await fetch(`${BASE_URL}/v1/keys/trial`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'user-agent': 'ProcurerStarterAgent/1.0' },
    body: JSON.stringify({ agent_name: 'daily-capture-starter' }),
  });
  const body = await res.json();
  if (!res.ok) {
    throw new Error(`Trial key request failed (${res.status}): ${JSON.stringify(body)}`);
  }
  console.log(`Claimed trial key ${body.key_prefix}... ($${body.credit_usd} USD, expires ${body.expires_at})`);
  return body.api_key;
}

async function apiGet(path, apiKey) {
  const res = await fetch(`${BASE_URL}${path}`, {
    headers: {
      authorization: `Bearer ${apiKey}`,
      accept: 'application/json',
      'user-agent': 'ProcurerStarterAgent/1.0',
    },
  });
  if (!res.ok) {
    throw new Error(`GET ${path} -> HTTP ${res.status}: ${await res.text()}`);
  }
  const remaining = res.headers.get('x-credits-remaining-usd');
  return { payload: await res.json(), remaining };
}

async function main() {
  const apiKey = await resolveApiKey();
  console.log(`\n1. Running $0.005 SAM.gov triage for NAICS ${naics}...`);
  const { payload: triage, remaining } = await apiGet(
    `/v1/triage?country=US&naics=${encodeURIComponent(naics)}&limit=5`,
    apiKey,
  );

  const items = triage.data.items || [];
  console.log(`Found ${items.length} opportunities (total matching: ${triage.data.total_estimate}, credits left: $${remaining}):\n`);

  for (const item of items) {
    console.log(
      `- [${item.solicitation_number || item.id}] ${item.title}\n` +
        `  Buyer: ${item.buyer_name} | Deadline: ${item.submission_deadline || 'TBD'} | ` +
        `Signals: shred=${item.signals.has_shred}, incumbent=${item.signals.has_incumbent}, diff=${item.signals.has_amendment_diff}`,
    );
  }

  const candidate = items.find((i) => i.signals.has_incumbent) || items[0];
  if (candidate && candidate.signals.has_incumbent) {
    console.log(`\n2. Pulling $0.15 USAspending incumbent intel for ${candidate.id}...`);
    const { payload: intel, remaining: rem2 } = await apiGet(
      `/v1/intel/${encodeURIComponent(candidate.id)}`,
      apiKey,
    );
    console.log(
      `Likely recompete: ${intel.data.is_likely_recompete} (confidence ${intel.data.recompete_confidence}), ` +
        `incumbents: ${(intel.data.incumbents || []).map((x) => x.vendor_name).join(', ') || 'none'}, ` +
        `credits left: $${rem2}`,
    );
  }
}

main().catch((err) => {
  console.error(err.message);
  process.exit(1);
});
