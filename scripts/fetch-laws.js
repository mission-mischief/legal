/**
 * missionmischief-laws — LegiScan keyword scraper
 * Searches all 50 states for weird/funny ordinances by keyword
 * Outputs: data/ordinances.json
 *
 * Setup: npm install node-fetch
 * Run:   LEGISCAN_KEY=your_key node scripts/fetch-laws.js
 */

import 'dotenv/config';
import fetch from 'node-fetch';
import { writeFileSync, readFileSync, existsSync } from 'fs';

const API_KEY = process.env.LEGISCAN_KEY;
if (!API_KEY) { console.error('Missing LEGISCAN_KEY env var'); process.exit(1); }

const BASE = 'https://api.legiscan.com/';

// Every keyword from the brief — high yield for weird laws
const KEYWORDS = [
  // Animals & wildlife
  'bear wrestling', 'bear wrestle', 'cannibalism', 'frog jumping', 'dead frog',
  'greased pig', 'turkey scramble', 'seaweed', 'rockweed', 'pigeon',
  'salamander', 'horse tripping', 'equine tripping', 'dangerous wild animals',
  // Food & dairy
  'margarine', 'oleomargarine', 'pickle', 'horsemeat', 'butter labeling',
  // Public morals / outdated conduct
  'adultery', 'blasphemy', 'profane language', 'vulgar language',
  'fortune telling', 'fortune teller', 'dueling', 'pinball', 'happy hour',
  'dwarf tossing', 'dwarf-tossing',
  // Odd local prohibitions
  'confetti', 'spray string', 'snowball throwing', 'horn sandwich',
  'dandelion', 'self-serve gasoline', 'x-ray shoe', 'roadkill',
  // Other
  'Sunday hunting', 'bingo session', 'calf roping', 'tie-down roping',
  'trailer while moving'
];

const ALL_STATES = [
  'AL','AK','AZ','AR','CA','CO','CT','DE','FL','GA',
  'HI','ID','IL','IN','IA','KS','KY','LA','ME','MD',
  'MA','MI','MN','MS','MO','MT','NE','NV','NH','NJ',
  'NM','NY','NC','ND','OH','OK','OR','PA','RI','SC',
  'SD','TN','TX','UT','VT','VA','WA','WV','WI','WY'
];

// Phrases that indicate an actual prohibition vs a boring procedural bill
const PROHIBITION_SIGNALS = [
  'shall not', 'it is unlawful', 'prohibited', 'no person shall',
  'it shall be illegal', 'is forbidden', 'misdemeanor', 'punishable',
  'penalty', 'fine of', 'shall be guilty', 'must not', 'may not engage'
];

// Phrases that indicate boring/irrelevant bills — skip these
const SKIP_SIGNALS = [
  'appropriation', 'budget', 'tax credit', 'fiscal year', 'bond issue',
  'salary', 'compensation', 'committee on', 'referred to', 'amendment to repeal'
];

const sleep = ms => new Promise(r => setTimeout(r, ms));

async function legiscan(op, params = {}) {
  const url = new URL(BASE);
  url.searchParams.set('op', op);
  url.searchParams.set('key', API_KEY);
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);
  const res = await fetch(url.toString());
  const json = await res.json();
  if (json.status === 'ERROR') throw new Error(json.alert?.message || 'LegiScan error');
  return json;
}

function isProhibition(text) {
  const lower = text.toLowerCase();
  return PROHIBITION_SIGNALS.some(s => lower.includes(s));
}

function isBoring(text) {
  const lower = text.toLowerCase();
  return SKIP_SIGNALS.some(s => lower.includes(s));
}

function extractCitation(bill) {
  // Build a human-readable citation from whatever LegiScan gives us
  const parts = [];
  if (bill.bill_number) parts.push(bill.bill_number);
  if (bill.session?.session_name) parts.push(bill.session.session_name);
  if (bill.state) parts.push(bill.state);
  return parts.join(', ') || 'Unknown Citation';
}

function slugify(str) {
  return str.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
}

async function searchKeyword(keyword, state) {
  try {
    const data = await legiscan('getSearchRaw', { query: keyword, state, page: 1 });
    const results = data.searchresult;
    if (!results) return [];

    const bills = Object.values(results).filter(r => r.bill_id);
    const hits = [];

    for (const bill of bills.slice(0, 10)) { // top 10 per keyword/state
      // Get full bill text summary if available
      const title = bill.title || '';
      const description = bill.description || bill.title || '';
      const combined = `${title} ${description}`;

      if (isBoring(combined)) continue;

      // Only keep if title/description sounds like an actual prohibition
      // OR if the keyword itself is weird enough that any match is interesting
      const alwaysInteresting = [
        'bear wrestling', 'dwarf tossing', 'greased pig', 'cannibalism',
        'fortune telling', 'dueling', 'pinball', 'horsemeat', 'oleomargarine',
        'x-ray shoe', 'roadkill', 'salamander', 'horse tripping'
      ];

      const keywordAlwaysInteresting = alwaysInteresting.some(k => keyword.includes(k.split(' ')[0]));

      if (!keywordAlwaysInteresting && !isProhibition(combined)) continue;

      hits.push({
        id: `law_${bill.state?.toLowerCase()}_${bill.bill_id}`,
        keyword,
        state: bill.state,
        billId: bill.bill_id,
        billNumber: bill.bill_number,
        title: bill.title,
        description: bill.description || '',
        year: bill.last_action_date?.split('-')[0] || '',
        citation: extractCitation(bill),
        url: bill.url || `https://legiscan.com/${bill.state}/bill/${bill.bill_number}`,
        category: getCategoryForKeyword(keyword),
        slug: slugify(bill.title || keyword),
        // Card-ready fields — filled by classify step
        cardTitle: '',
        cardText: '',
        hashtag: '',
        locationTypes: []
      });
    }

    return hits;
  } catch (err) {
    console.warn(`  ⚠ ${state}/${keyword}: ${err.message}`);
    return [];
  }
}

function getCategoryForKeyword(keyword) {
  const kw = keyword.toLowerCase();
  if (['bear', 'frog', 'pig', 'turkey', 'seaweed', 'pigeon', 'salamander', 'horse', 'wild animal', 'cannibalism', 'rockweed'].some(w => kw.includes(w))) return 'animals';
  if (['margarine', 'oleomargarine', 'pickle', 'horsemeat', 'butter'].some(w => kw.includes(w))) return 'food';
  if (['adultery', 'blasphemy', 'profane', 'vulgar', 'fortune', 'dueling', 'pinball', 'happy hour', 'dwarf'].some(w => kw.includes(w))) return 'morals';
  if (['confetti', 'snowball', 'horn', 'dandelion', 'gasoline', 'x-ray', 'roadkill'].some(w => kw.includes(w))) return 'local';
  return 'other';
}

async function main() {
  console.log('🍺 Mission Mischief — Laws Scraper');
  console.log(`Keywords: ${KEYWORDS.length} | States: ${ALL_STATES.length}`);
  console.log(`Max requests: ~${KEYWORDS.length * ALL_STATES.length}`);
  console.log('---');

  // Load existing data to allow resume on failure
  const outPath = 'data/ordinances.json';
  let existing = [];
  if (existsSync(outPath)) {
    existing = JSON.parse(readFileSync(outPath, 'utf8'));
    console.log(`Resuming — ${existing.length} existing records`);
  }

  const existingIds = new Set(existing.map(r => r.id));
  const results = [...existing];
  let requestCount = 0;

  for (const state of ALL_STATES) {
    console.log(`\n📍 ${state}`);
    for (const keyword of KEYWORDS) {
      process.stdout.write(`  "${keyword}"... `);
      const hits = await searchKeyword(keyword, state);
      const newHits = hits.filter(h => !existingIds.has(h.id));
      newHits.forEach(h => existingIds.add(h.id));
      results.push(...newHits);
      process.stdout.write(`${newHits.length} new\n`);
      requestCount++;

      // LegiScan free tier: 10,000 queries/month, 2 req/sec max — 600ms is safe
      await sleep(600);

      // Save checkpoint every 50 requests
      if (requestCount % 50 === 0) {
        writeFileSync(outPath, JSON.stringify(results, null, 2));
        console.log(`  💾 Checkpoint: ${results.length} total records`);
      }
    }
  }

  // Final dedup by bill ID
  const deduped = Object.values(
    Object.fromEntries(results.map(r => [r.id, r]))
  );

  writeFileSync(outPath, JSON.stringify(deduped, null, 2));
  console.log(`\n✅ Done — ${deduped.length} unique laws saved to ${outPath}`);
  console.log('Next: run classify.js to generate card-ready text + hashtags');
}

main().catch(err => { console.error(err); process.exit(1); });
