/**
 * missionmischief-laws — LegiScan enacted bill scraper
 * Pulls recently enacted laws per state, scores them for absurdity.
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
const SESSIONS_TO_CHECK = 3;
const MIN_SCORE = 25;

const ALL_STATES = [
  'AL','AK','AZ','AR','CA','CO','CT','DE','FL','GA',
  'HI','ID','IL','IN','IA','KS','KY','LA','ME','MD',
  'MA','MI','MN','MS','MO','MT','NE','NV','NH','NJ',
  'NM','NY','NC','ND','OH','OK','OR','PA','RI','SC',
  'SD','TN','TX','UT','VT','VA','WA','WV','WI','WY'
];

// --- What makes a bill funny ---

const GOLD_TOPICS = [
  // Animals doing things or being regulated
  'bear wrestling', 'bear wrestle', 'cockfight', 'dogfight', 'animal fight',
  'feral cat', 'feral hog', 'feral pig', 'feral chicken',
  'roadkill', 'armadillo', 'opossum', 'possum', 'raccoon', 'groundhog',
  'alligator', 'crocodile', 'iguana', 'python', 'boa constrictor',
  'dwarf tossing', 'dwarf-tossing', 'little person toss',
  'greased pig', 'turkey scramble', 'turkey trot', 'turkey drop',
  'calf roping', 'tie-down roping', 'horse tripping',
  'cockroach racing', 'frog jumping', 'frog gigging',
  'pigeon racing', 'pigeon drop',
  'llama', 'alpaca', 'emu', 'ostrich', 'kangaroo',
  'state marsupial', 'state reptile', 'state insect', 'state fossil',
  'state mushroom', 'state dirt', 'state soil', 'state grass',
  'state microbe', 'state crustacean', 'state cookie',
  // Food and drink weirdness
  'pickle', 'margarine', 'oleomargarine', 'horsemeat', 'roadkill',
  'moonshine', 'homebrew', 'bathtub gin',
  'bbq', 'barbecue', 'cook-off', 'chili cook',
  'stuffed shrimp', 'oyster festival', 'crawfish', 'crawdad',
  'funnel cake', 'cotton candy', 'corn dog', 'deep fried',
  'lemonade stand', 'food truck', 'hot dog cart',
  // Morality and behavior
  'fortune tell', 'psychic', 'palm read', 'crystal ball',
  'nudity', 'topless', 'sagging pants', 'saggy pants',
  'adultery', 'fornication', 'cohabitation', 'concubinage',
  'blasphemy', 'profanity', 'swearing in public',
  'dueling', 'duel',
  'happy hour', 'last call', 'open container',
  'public intoxication', 'drunk in public',
  // Weird specific activities
  'pinball', 'bingo hall', 'pull-tab', 'slot machine',
  'trampoline', 'bouncy castle', 'inflatable',
  'go-kart', 'golf cart', 'hoverboard',
  'drone racing', 'kite flying',
  'demolition derby', 'monster truck',
  'karaoke', 'jukebox',
  'yard sale', 'garage sale',
  'confetti', 'silly string', 'spray string',
  'snowball fight', 'snowball throwing',
  'dandelion', 'weed ordinance',
  'x-ray shoe', 'fluoroscope',
  // Cannabis / hemp (always weird when specific)
  'cannabis', 'marijuana', 'hemp', 'thc', 'cbd',
  'vaping', 'e-cigarette', 'vape',
  // Festivals and events (the Bear Bottom BBQ type)
  'festival day', 'cook-off', 'bbq bash', 'shrimp festival',
  'oyster festival', 'catfish festival', 'crawfish festival',
  'chili cook', 'rib fest', 'wing fest',
  // Loneliness / public health absurdity
  'loneliness', 'social isolation', 'loneliness crisis',
  // Specific named animals as state symbols
  'state dog', 'state cat', 'state horse', 'state bird',
  'state fish', 'state amphibian', 'state bat',
];

const GOOD_TOPICS = [
  // Animals generally
  'dog', 'cat', 'horse', 'chicken', 'pig', 'cow', 'deer', 'turkey',
  'duck', 'goose', 'bear', 'wolf', 'snake', 'frog', 'fish', 'shrimp',
  'oyster', 'crab', 'lobster', 'bee', 'firefly', 'salamander',
  'ferret', 'bison', 'elk', 'moose', 'bat',
  // Specific weird laws
  'tattoo', 'tanning bed', 'massage therapy',
  'firework', 'sparkler', 'smoke bomb',
  'rodeo', 'wrestling', 'tossing',
  'microbrewery', 'craft beer', 'winery', 'distillery',
  'food truck', 'street vendor',
  'carnival', 'circus', 'fair',
  'parade', 'festival',
];

// Hard kills — these are never funny regardless of score
const HARD_KILL = [
  'bridge key',           // PA bridge-naming bills (thousands of them)
  'memorial bridge',      // same
  'memorial highway',     // same
  'memorial interchange', // same
  'designating a bridge', // same
  'designating a portion of',
  'designating the portion',
  'senate employees',
  'house employees',
  'redistrict',
  'reapportion',
  'constitutional amendment',
  'amend the constitution',
  'sunset advisory',
  'river authority',
  'water district',
  'utility district',
  'appropriat',
  'fiscal year',
  'tax credit',
  'bond issue',
  'salary',
  'compensation',
  'task force',
  'advisory commission',
  'postsecondary',
  'catastrophic leave',
  'recommendations report',
  'valley authority',
];

// Commendations naming a specific person — almost always duds
// Exception: if they also hit a GOLD_TOPIC (e.g. "Bear Bottom BBQ Bash")
const PERSON_COMMENDATION = /\b(congratulat|commend|recogniz|honor|proclaim|in memoriam|memory of|pay tribute|express appreciation)\b.*\b[A-Z][a-z]+ [A-Z][a-z]+\b/i;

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

  // Hard kill check first
  if (HARD_KILL.some(s => t.includes(s))) return -999;

  // Person commendation — penalize heavily unless a gold topic saves it
  const isPersonCommendation = PERSON_COMMENDATION.test(title);
  const hasGoldTopic = GOLD_TOPICS.some(w => t.includes(w));
  const hasGoodTopic = GOOD_TOPICS.some(w => t.includes(w));

  if (isPersonCommendation && !hasGoldTopic) return -999;

  // Gold topics — these are the money shots
  if (hasGoldTopic) score += 40;

  // Good topics — solid but not guaranteed
  if (hasGoodTopic) score += 20;

  // Short titles tend to be weirdly specific
  if (title.length < 60) score += 10;
  if (title.length < 40) score += 10; // extra for very short

  // Semicolons = "Thing; weird specific thing about thing"
  if (title.includes(';')) score += 8;

  // Named event/festival (Bear Bottom BBQ Bash, Amite Oyster Festival)
  if (/\b(festival|bash|cook-off|cook off|jamboree|roundup|round-up)\b/i.test(title)) score += 15;

  // State symbol designations are always gold
  if (/\bstate (dog|cat|horse|bird|fish|insect|reptile|amphibian|marsupial|fossil|mushroom|dirt|soil|grass|microbe|crustacean|cookie|bat)\b/i.test(title)) score += 30;

  return score;
}

function getCategory(title) {
  const t = normalizeTitle(title).toLowerCase();
  const animalWords = ['dog','cat','horse','chicken','pig','cow','deer','turkey','duck',
    'goose','bear','wolf','snake','frog','fish','shrimp','oyster','crab','lobster',
    'bee','firefly','salamander','ferret','bison','elk','moose','raccoon','opossum',
    'armadillo','alligator','iguana','llama','alpaca','emu','ostrich','bat',
    'catfish','crawfish','crawdad','mussel','clam','scallop','walleye','bass','trout'];
  if (animalWords.some(w => t.includes(w))) return 'animals';
  if (['pickle','margarine','horsemeat','roadkill','moonshine','bbq','barbecue',
       'cook-off','shrimp','oyster','crawfish','funnel cake','cotton candy','corn dog',
       'lemonade','cannabis','marijuana','hemp','microbrewery','craft beer'].some(w => t.includes(w))) return 'food';
  if (['fortune tell','psychic','nudity','topless','sagging','adultery','fornication',
       'blasphemy','profanity','dueling','happy hour','open container','public intoxication',
       'loneliness'].some(w => t.includes(w))) return 'morals';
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
      const score = scoreAbsurdity(bill.title);
      if (score < MIN_SCORE) continue;
      candidates.push({ score, bill, session });
    }
  }

  candidates.sort((a, b) => b.score - a.score);
  return candidates.slice(0, BILLS_PER_STATE);
}

async function main() {
  console.log('⚖️  Mission Mischief — Enacted Laws Scraper (tight scorer)');
  console.log(`States: ${ALL_STATES.length} | Target: ${BILLS_PER_STATE} per state | Min score: ${MIN_SCORE}`);
  console.log('---');

  let existing = [];
  if (existsSync(OUT)) {
    existing = JSON.parse(readFileSync(OUT, 'utf8'));
    console.log(`Found ${existing.length} existing records — replacing all with fresh run`);
  }

  const results = [];
  let checkpoint = 0;

  for (const state of ALL_STATES) {
    process.stdout.write(`📍 ${state}... `);
    try {
      const hits = await getBillsForState(state);

      const newHits = await Promise.all(
        hits.map(async ({ bill, session, score }) => {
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
            absurdityScore: score,
            cardTitle: '',
            cardText: '',
            hashtag: '',
            locationTypes: [],
          };
        })
      );

      results.push(...newHits);
      process.stdout.write(`${newHits.length} hits (top score: ${hits[0]?.score ?? 0})\n`);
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
