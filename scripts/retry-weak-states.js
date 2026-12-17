/**
 * retry-weak-states.js
 * Second pass on states that returned dry or 0 results.
 * Strategies:
 *   - 3 sessions instead of 2
 *   - Lower MIN_SCORE threshold
 *   - Iowa-specific: strip "A bill for an act" prefix before scoring
 *   - Looser SKIP_SIGNALS for states where everything was getting filtered
 *
 * Run: node scripts/retry-weak-states.js
 */

import 'dotenv/config';
import fetch from 'node-fetch';
import { writeFileSync, readFileSync } from 'fs';

const KEY = process.env.LEGISCAN_KEY;
if (!KEY) { console.error('Missing LEGISCAN_KEY'); process.exit(1); }

const BASE = 'https://api.legiscan.com/';
const OUT  = 'data/ordinances.json';

const STATUS_ENACTED = 4;
const BILLS_PER_STATE = 5;
const SESSIONS_TO_CHECK = 3;
const MIN_SCORE = 10; // lower bar than main script's 20

// States that came back dry or weak
const RETRY_STATES = [
  'IA', // 0 results — verbose title format
  'CA', // tax/education bills
  'CT', // DMV wall-of-text bills
  'DE', // education/foster care
  'FL', // all education
  'HI', // generic honorifics
  'KS', // sorority/nuclear
  'MD', // alcoholic beverage licenses
  'ME', // administrative resolves
  'MN', // 5x "recognizing Senate employees"
  'NM', // generic education/health
  'RI', // credit education month
  'SD', // school finance
  'UT', // all amendments
  'VA', // generic commendations
];

const ANIMAL_WORDS = [
  'dog','cat','horse','chicken','pig','cow','deer','turkey','duck','goose',
  'alligator','bear','wolf','snake','frog','fish','shrimp','oyster','crab',
  'lobster','bee','firefly','salamander','iguana','ferret','llama','bison',
  'elk','moose','raccoon','opossum','armadillo','manatee','gopher','prairie dog',
  'catfish','crawfish','crawdad','mussel','clam','scallop','walleye','bass',
  'trout','pheasant','quail','dove','crow','hawk','eagle','owl','bat',
];

const ABSURD_TOPICS = [
  'pickle', 'bingo', 'pinball', 'confetti', 'balloon', 'silly string',
  'sparkler', 'firework', 'lemonade stand', 'food truck', 'hot dog',
  'ice cream', 'donut', 'cupcake', 'cotton candy', 'funnel cake',
  'fortune tell', 'psychic', 'tattoo', 'tanning bed', 'massage',
  'golf cart', 'go-kart', 'skateboard', 'scooter', 'hoverboard',
  'drone', 'kite', 'trampoline', 'bouncy castle', 'inflatable',
  'yard sale', 'garage sale', 'lemonade', 'roadkill', 'feral',
  'dwarf', 'clown', 'mime', 'magician', 'carnival',
  'wrestling', 'tossing', 'roping', 'rodeo', 'demolition derby',
  'nudity', 'topless', 'sagging', 'happy hour', 'last call',
  'karaoke', 'jukebox', 'slot machine', 'pull-tab', 'raffle',
  'cannabis', 'marijuana', 'hemp', 'moonshine', 'homebrew',
  'food truck', 'street vendor', 'busking', 'panhandling',
  'tetrahydrocannabinol', 'thc', 'vaping', 'e-cigarette',
  'open container', 'public intoxication', 'noise ordinance',
  'rooster', 'cockfight', 'dogfight', 'animal fight',
  'festival', 'fair', 'parade', 'carnival', 'circus',
  'bbq', 'barbecue', 'chili cook', 'cook-off',
];

const CONGRATS_SIGNALS = [
  'congratulat', 'commend', 'recogniz', 'honor', 'proclaim',
  'express appreciation', 'pay tribute', 'memory of', 'in memoriam',
];

// Tighter skip for retry — only skip the truly hopeless
const SKIP_SIGNALS = [
  'appropriat', 'budget', 'fiscal year', 'tax credit',
  'redistrict', 'reapportion', 'constitutional amendment',
  'sunset advisory', 'task force', 'advisory commission',
  'river authority', 'water district', 'utility district',
  'bridge key',       // PA bridge-naming bills
  'senate employees', // MN's repeated resolution
];

const sleep = ms => new Promise(r => setTimeout(r, ms));

async function api(op, params = {}) {
  const url = new URL(BASE);
  url.searchParams.set('op', op);
  url.searchParams.set('key', KEY);
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);
  const res = await fetch(url.toString());
  const json = await res.json();
  if (json.status === 'ERROR') throw new Error(json.alert?.message || 'LegiScan error');
  return json;
}

function normalizeTitle(title) {
  // Iowa and some other states prefix every bill with verbose boilerplate — strip it
  return title
    .replace(/^A bill for an act\s+/i, '')
    .replace(/^An act\s+/i, '')
    .replace(/\.\s*\(Formerly.*?\)\s*/i, '')
    .replace(/\.\s*Effective date:.*$/i, '')
    .trim();
}

function scoreAbsurdity(rawTitle) {
  const title = normalizeTitle(rawTitle);
  const t = title.toLowerCase();
  let score = 0;

  if (CONGRATS_SIGNALS.some(s => t.includes(s))) score += 15;
  if (ANIMAL_WORDS.some(w => t.includes(w))) score += 20;
  if (ABSURD_TOPICS.some(w => t.includes(w))) score += 25;
  if (title.length < 80) score += 10;
  if (title.includes(';')) score += 5;
  if (/\b[A-Z][a-z]+ [A-Z][a-z]+,/.test(title)) score += 20;

  return score;
}

function isBoring(bill) {
  const t = normalizeTitle(bill.title).toLowerCase();
  return SKIP_SIGNALS.some(s => t.includes(s));
}

function getCategory(title) {
  const t = normalizeTitle(title).toLowerCase();
  if (ANIMAL_WORDS.some(w => t.includes(w))) return 'animals';
  if (['pickle','bingo','pinball','hot dog','ice cream','donut','lemonade','roadkill',
       'cannabis','marijuana','hemp','moonshine','open container','bbq','barbecue',
       'cook-off','chili'].some(w => t.includes(w))) return 'food';
  if (CONGRATS_SIGNALS.some(w => t.includes(w))) return 'morals';
  return 'local';
}

function slugify(str) {
  return str.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
}

async function enrichBill(billId) {
  try {
    await sleep(400);
    const result = await api('getBill', { id: billId });
    const bill = result?.bill;
    if (!bill) return {};
    const sponsor = bill.sponsors?.[0];
    const sponsorName = sponsor ? `${sponsor.role} ${sponsor.name}` : null;
    const enrolledText = bill.texts?.find(t => t.type_id === 5)
      || bill.texts?.find(t => t.type_id === 1);
    const officialUrl = enrolledText?.state_link || bill.url;
    return { sponsorName, officialUrl };
  } catch {
    return {};
  }
}

async function getBillsForState(state) {
  const datasets = await api('getDatasetList', { state });
  const sessions = (datasets?.datasetlist || [])
    .filter(s => !s.special)
    .slice(0, SESSIONS_TO_CHECK);

  const toCheck = sessions.length
    ? sessions
    : (datasets?.datasetlist || []).slice(0, SESSIONS_TO_CHECK);

  const candidates = [];

  for (const session of toCheck) {
    await sleep(400);
    const master = await api('getMasterList', { id: session.session_id });
    const bills = Object.values(master?.masterlist || {}).filter(b => b.bill_id);

    for (const bill of bills) {
      if (bill.status !== STATUS_ENACTED) continue;
      if (isBoring(bill)) continue;
      const score = scoreAbsurdity(bill.title);
      if (score < MIN_SCORE) continue;
      candidates.push({ score, bill, session });
    }
  }

  candidates.sort((a, b) => b.score - a.score);
  return candidates.slice(0, BILLS_PER_STATE);
}

async function main() {
  console.log('🔁 Retry pass — weak/empty states');
  console.log(`States: ${RETRY_STATES.join(', ')}`);
  console.log('---');

  const existing = JSON.parse(readFileSync(OUT, 'utf8'));
  const existingIds = new Set(existing.map(r => r.id));

  // Remove old weak entries for retry states so we replace them cleanly
  const kept = existing.filter(r => !RETRY_STATES.includes(r.state));
  const removed = existing.length - kept.length;
  console.log(`Removed ${removed} old entries for retry states\n`);

  const results = [...kept];

  for (const state of RETRY_STATES) {
    process.stdout.write(`📍 ${state}... `);
    try {
      const hits = await getBillsForState(state);

      const newHits = await Promise.all(
        hits.map(async ({ bill, session }) => {
          const { sponsorName, officialUrl } = await enrichBill(bill.bill_id);
          const normalizedTitle = normalizeTitle(bill.title);
          return {
            id: `law_${state.toLowerCase()}_${bill.bill_id}`,
            keyword: bill.number,
            state,
            title: normalizedTitle,
            description: normalizedTitle,
            year: session.year_start?.toString() || '',
            citation: `${state} ${bill.number}, ${session.session_title}`,
            url: officialUrl || bill.url,
            legiscanUrl: bill.url,
            sponsor: sponsorName || null,
            category: getCategory(normalizedTitle),
            slug: slugify(normalizedTitle).slice(0, 60),
            billNumber: bill.number,
            sessionTitle: session.session_title,
            cardTitle: '',
            cardText: '',
            hashtag: '',
            locationTypes: [],
          };
        })
      );

      const filtered = newHits.filter(h => !existingIds.has(h.id));
      filtered.forEach(h => existingIds.add(h.id));
      results.push(...filtered);
      process.stdout.write(`${filtered.length} new\n`);
    } catch (err) {
      process.stdout.write(`⚠ ${err.message}\n`);
    }

    await sleep(600);
  }

  const deduped = Object.values(Object.fromEntries(results.map(r => [r.id, r])));
  writeFileSync(OUT, JSON.stringify(deduped, null, 2));
  console.log(`\n✅ Done — ${deduped.length} total laws saved`);
  console.log('Next: node scripts/classify.js');
}

main().catch(err => { console.error(err); process.exit(1); });
