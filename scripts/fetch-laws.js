/**
 * missionmischief-laws — LegiScan enacted bill scraper
 * Pulls recently enacted laws per state, scores them for absurdity,
 * keeps the 2-5 funniest per state.
 *
 * Card mechanic: "I survived [bill title]" / "Mark safe from [bill number]"
 *
 * Run: node scripts/fetch-laws.js
 * Output: data/ordinances.json
 */

import 'dotenv/config';
import fetch from 'node-fetch';
import { writeFileSync, readFileSync, existsSync } from 'fs';

const KEY = process.env.LEGISCAN_KEY;
if (!KEY) { console.error('Missing LEGISCAN_KEY'); process.exit(1); }

const BASE = 'https://api.legiscan.com/';
const OUT  = 'data/ordinances.json';

const STATUS_ENACTED = 4;
const BILLS_PER_STATE = 5;

// How many recent sessions to look back per state (current + 1 prior = good coverage)
const SESSIONS_TO_CHECK = 2;

const ALL_STATES = [
  'AL','AK','AZ','AR','CA','CO','CT','DE','FL','GA',
  'HI','ID','IL','IN','IA','KS','KY','LA','ME','MD',
  'MA','MI','MN','MS','MO','MT','NE','NV','NH','NJ',
  'NM','NY','NC','ND','OH','OK','OR','PA','RI','SC',
  'SD','TN','TX','UT','VT','VA','WA','WV','WI','WY'
];

// TEST MODE — comment this out for full run
const TEST_STATES = ['AL', 'CA', 'TX'];

// --- Absurdity scoring ---
// Higher score = more likely to be funny on a card

// Specific animals in a bill title = almost always weird
const ANIMAL_WORDS = [
  'dog','cat','horse','chicken','pig','cow','deer','turkey','duck','goose',
  'alligator','bear','wolf','snake','frog','fish','shrimp','oyster','crab',
  'lobster','bee','firefly','salamander','iguana','ferret','llama','bison',
  'elk','moose','raccoon','opossum','armadillo','manatee','gopher','prairie dog',
];

// Hyper-specific topics that sound absurd as laws
const ABSURD_TOPICS = [
  'pickle', 'bingo', 'pinball', 'confetti', 'balloon', 'silly string',
  'sparkler', 'firework', 'lemonade stand', 'food truck', 'hot dog',
  'ice cream', 'donut', 'cupcake', 'cotton candy', 'funnel cake',
  'fortune tell', 'psychic', 'tattoo', 'tanning', 'massage',
  'golf cart', 'go-kart', 'skateboard', 'scooter', 'hoverboard',
  'drone', 'kite', 'trampoline', 'bouncy castle', 'inflatable',
  'yard sale', 'garage sale', 'lemonade', 'roadkill', 'feral',
  'dwarf', 'little person', 'clown', 'mime', 'magician',
  'wrestling', 'tossing', 'roping', 'rodeo', 'demolition derby',
  'mullet', 'facial hair', 'nudity', 'topless', 'sagging',
  'happy hour', 'last call', 'karaoke', 'jukebox',
  'congratulat', 'commend', 'recogniz', 'honor', 'proclaim', // resolutions naming specific people
];

// Boring bill types — skip these regardless of title
const SKIP_PREFIXES = ['HR ', 'SR ', 'HCR ', 'SCR ', 'HM ', 'SM ']; // pure resolutions/memorials
const SKIP_SIGNALS = [
  'appropriat', 'budget', 'fiscal year', 'tax credit', 'bond',
  'salary', 'compensation', 'redistrict', 'reapportion',
  'amend the constitution', 'constitutional amendment',
  'effective date', 'severability', 'short title',
  'authority', 'commission', 'sunset advisory', 'board of directors',
  'task force', 'civic engagement', 'postsecondary', 'catastrophic leave',
  'recommendations report', 'advisory commission', 'valley authority',
  'river authority', 'water district', 'utility district',
];

// Congratulatory resolutions are actually great cards — "Bear Bottom BBQ Bash"
// Keep them but only if they score high enough (MIN_SCORE filters generic ones)
const CONGRATS_SIGNALS = [
  'congratulat', 'commend', 'recogniz', 'honor', 'proclaim',
  'express appreciation', 'pay tribute', 'memory of', 'in memoriam',
];

// Minimum absurdity score — raises the bar, filters dry civic resolutions
const MIN_SCORE = 20;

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

function scoreAbsurdity(title) {
  const t = title.toLowerCase();
  let score = 0;

  // Resolutions naming a specific person are gold ("Eddie Stovall, congratulated")
  if (CONGRATS_SIGNALS.some(s => t.includes(s))) score += 15;

  // Specific animal = almost always a weird niche law
  if (ANIMAL_WORDS.some(w => t.includes(w))) score += 20;

  // Hyper-specific topic
  if (ABSURD_TOPICS.some(w => t.includes(w))) score += 25;

  // Very short titles tend to be weirdly specific ("Bingo; age requirement amended")
  if (title.length < 60) score += 10;

  // Titles with semicolons are often "Thing; weird specific thing about thing"
  if (title.includes(';')) score += 5;

  // Titles mentioning a specific named person or place (proper noun pattern)
  if (/\b[A-Z][a-z]+ [A-Z][a-z]+,/.test(title)) score += 20; // "Eddie Stovall,"

  return score;
}

function isBoring(bill) {
  const t = bill.title.toLowerCase();
  if (SKIP_PREFIXES.some(p => bill.number.startsWith(p))) {
    // Only keep resolutions if they're congratulatory (those are funny)
    return !CONGRATS_SIGNALS.some(s => t.includes(s));
  }
  return SKIP_SIGNALS.some(s => t.includes(s));
}

function getCategory(title) {
  const t = title.toLowerCase();
  if (ANIMAL_WORDS.some(w => t.includes(w))) return 'animals';
  if (['pickle','bingo','pinball','food','hot dog','ice cream','donut','lemonade','roadkill','cotton candy'].some(w => t.includes(w))) return 'food';
  if (CONGRATS_SIGNALS.some(w => t.includes(w))) return 'morals';
  if (['fortune','psychic','tattoo','tanning','massage','wrestling','tossing','roping','rodeo','nudity','sagging','karaoke'].some(w => t.includes(w))) return 'morals';
  return 'local';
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

function slugify(str) {
  return str.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
}

async function getBillsForState(state) {
  const datasets = await api('getDatasetList', { state });
  const sessions = (datasets?.datasetlist || [])
    .filter(s => !s.special) // prefer regular sessions
    .slice(0, SESSIONS_TO_CHECK);

  // Fall back to special sessions if no regular ones found
  const toCheck = sessions.length ? sessions : (datasets?.datasetlist || []).slice(0, SESSIONS_TO_CHECK);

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

      candidates.push({
        score,
        bill,
        session,
      });
    }
  }

  // Sort by absurdity score, take top N
  candidates.sort((a, b) => b.score - a.score);
  return candidates.slice(0, BILLS_PER_STATE);
}

async function main() {
  console.log('⚖️  Mission Mischief — Enacted Laws Scraper');
  console.log(`States: ${ALL_STATES.length} | Target: ${BILLS_PER_STATE} per state`);
  console.log('---');

  let existing = [];
  if (existsSync(OUT)) {
    existing = JSON.parse(readFileSync(OUT, 'utf8'));
    console.log(`Resuming — ${existing.length} existing records`);
  }

  const existingIds = new Set(existing.map(r => r.id));
  const results = [...existing];
  let checkpoint = 0;

  for (const state of ALL_STATES) {
    process.stdout.write(`📍 ${state}... `);
    try {
      const hits = await getBillsForState(state);

      const newHits = await Promise.all(
        hits.map(async ({ bill, session }) => {
          const { sponsorName, officialUrl } = await enrichBill(bill.bill_id);
          return {
            id: `law_${state.toLowerCase()}_${bill.bill_id}`,
            keyword: bill.number,
            state,
            title: bill.title,
            description: bill.title,
            year: session.year_start?.toString() || '',
            citation: `${state} ${bill.number}, ${session.session_title}`,
            url: officialUrl || bill.url,   // official state legislature URL
            legiscanUrl: bill.url,           // legiscan as readable fallback
            sponsor: sponsorName || null,
            category: getCategory(bill.title),
            slug: slugify(bill.title).slice(0, 60),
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

    checkpoint++;
    if (checkpoint % 10 === 0) {
      writeFileSync(OUT, JSON.stringify(results, null, 2));
      console.log(`  💾 Checkpoint: ${results.length} total`);
    }

    await sleep(600);
  }

  const deduped = Object.values(Object.fromEntries(results.map(r => [r.id, r])));
  writeFileSync(OUT, JSON.stringify(deduped, null, 2));
  console.log(`\n✅ Done — ${deduped.length} laws saved to ${OUT}`);
  console.log('Next: node scripts/classify.js');
}

main().catch(err => { console.error(err); process.exit(1); });
