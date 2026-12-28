#!/usr/bin/env node
/**
 * Daily Multi-Country Capture Agent — Starter Example for GovBidMatrix Procurer
 *
 * Usage:
 *   node examples/daily-capture-agent.mjs [NAICS] [COUNTRY]
 *
 *   NAICS   — 6-digit NAICS code (default: 541512)
 *   COUNTRY — ALL (US/CA/GB/AU), US, CA, GB, or AU (default: ALL)
 *
 * If PROCURER_API_KEY is unset, automatically claims a free $0.25 trial key
 * from POST https://api.govbidmatrix.com/v1/keys/trial (1 per IP / 30 days).
 */

const BASE_URL = (process.env.PROCURER_API_URL || 'https://api.govbidmatrix.com').replace(/\/$/, '');
const naics = process.argv[2] || '541512';
const country = (process.argv[3] || 'ALL').toUpperCase();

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
  const params = new URLSearchParams({ naics, limit: '5' });
  if (country !== 'ALL') {
    params.set('country', country);
  }
  const scopeLabel = country === 'ALL' ? 'US/CA/GB/AU' : country;
  console.log(`\n1. Running $0.005 procurement triage (${scopeLabel}, NAICS ${naics})...`);
  const { payload: triage, remaining } = await apiGet(`/v1/triage?${params.toString()}`, apiKey);

  const items = triage.data.items || [];
  console.log(`Found ${items.length} opportunities (total matching: ${triage.data.total_estimate}, credits left: $${remaining}):\n`);

  for (const item of items) {
    console.log(
      `- [${item.country_code} | ${item.source_system}] [${item.solicitation_number || item.id}] ${item.title}\n` +
        `  Buyer: ${item.buyer_name} | Deadline: ${item.submission_deadline || 'TBD'} | ` +
        `Signals: shred=${item.signals.has_shred}, incumbent=${item.signals.has_incumbent}, diff=${item.signals.has_amendment_diff}`,
    );
  }

  const candidate = items.find((i) => i.signals.has_incumbent) || items[0];
  if (candidate && candidate.signals.has_incumbent) {
    console.log(`\n2. Pulling $0.15 incumbent intel for ${candidate.id}...`);
    const { payload: intel, remaining: rem2 } = await apiGet(
      `/v1/intel/${encodeURIComponent(candidate.id)}`,
      apiKey,
    );
    const incumbents = (intel.data.incumbents || [])
      .map((x) => x.entity_name)
      .filter(Boolean)
      .join(', ');
    console.log(
      `Likely recompete: ${intel.data.is_likely_recompete} (confidence ${intel.data.recompete_confidence}), ` +
        `incumbents: ${incumbents || 'none'}, ` +
        `credits left: $${rem2}`,
    );
  }
}

main().catch((err) => {
  console.error(err.message);
  process.exit(1);
});
