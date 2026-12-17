/**
 * missionmischief-laws — Classifier
 * Takes raw ordinances.json and generates card-ready text, hashtags, locationTypes
 * Run AFTER fetch-laws.js
 *
 * Run: node scripts/classify.js
 */

import { readFileSync, writeFileSync } from 'fs';

const ordinances = JSON.parse(readFileSync('data/ordinances.json', 'utf8'));

// Map category + keyword patterns to location types
// Where would you actually GO to perform this technically legal act?
const LOCATION_TYPE_MAP = [
  { match: ['bear wrestling', 'bear wrestle'],         types: ['entertainment', 'park'] },
  { match: ['greased pig', 'turkey scramble'],         types: ['shelter', 'park', 'goodwill'] },
  { match: ['frog', 'salamander'],                     types: ['library', 'museum', 'park'] },
  { match: ['pigeon'],                                 types: ['library', 'museum'] },
  { match: ['horse tripping', 'equine'],               types: ['park'] },
  { match: ['cannibalism'],                            types: ['library', 'museum'] },
  { match: ['seaweed', 'rockweed'],                    types: ['library'] },
  { match: ['margarine', 'oleomargarine', 'butter'],   types: ['food', 'grocery'] },
  { match: ['pickle'],                                 types: ['food', 'grocery', 'goodwill'] },
  { match: ['horsemeat'],                              types: ['food', 'grocery'] },
  { match: ['adultery'],                               types: ['library', 'museum'] },
  { match: ['blasphemy', 'profane', 'vulgar'],         types: ['library', 'museum', 'coffee'] },
  { match: ['fortune telling', 'fortune teller'],      types: ['goodwill', 'entertainment'] },
  { match: ['dueling'],                                types: ['library', 'museum', 'park'] },
  { match: ['pinball'],                                types: ['entertainment', 'coffee'] },
  { match: ['happy hour'],                             types: ['food', 'coffee'] },
  { match: ['dwarf tossing', 'dwarf-tossing'],         types: ['entertainment', 'library'] },
  { match: ['confetti', 'spray string'],               types: ['goodwill', 'retail'] },
  { match: ['snowball'],                               types: ['library', 'museum', 'park'] },
  { match: ['dandelion'],                              types: ['library', 'park'] },
  { match: ['gasoline', 'self-serve'],                 types: ['retail'] },
  { match: ['x-ray shoe'],                             types: ['retail'] },
  { match: ['roadkill'],                               types: ['library', 'museum', 'food'] },
  { match: ['sunday hunting'],                         types: ['library', 'museum'] },
  { match: ['bingo'],                                  types: ['entertainment', 'library'] },
  { match: ['calf roping', 'tie-down roping'],         types: ['library', 'museum'] },
];

// Card title templates per category
const CARD_TITLES = {
  animals:  'MARK SAFE FROM 🐾',
  food:     'MARK SAFE FROM 🍽️',
  morals:   'MARK SAFE FROM ⚖️',
  local:    'MARK SAFE FROM 📜',
  other:    'MARK SAFE FROM 🏛️',
};

function getLocationTypes(keyword) {
  const kw = keyword.toLowerCase();
  for (const rule of LOCATION_TYPE_MAP) {
    if (rule.match.some(m => kw.includes(m))) return rule.types;
  }
  return ['library', 'museum'];
}

function getHashtag(keyword, locationSlug) {
  // keyword is now a bill number e.g. "HB42" — confession reads like a police report
  const bill = keyword.replace(/\s+/g, '').toLowerCase();
  const loc = locationSlug || '[LOCATION]';
  return `isurvived${bill}andallIgotwasamarkedsafephotoat${loc}`;
}

function buildCardText(law) {
  const bill = law.billNumber || law.keyword;
  const session = law.sessionTitle || law.year || '';
  const title = law.title?.length > 160 ? law.title.slice(0, 157) + '...' : law.title;
  const sponsorLine = law.sponsor ? `\nSponsored by ${law.sponsor}.` : '';

  return `${bill} — ${session}${sponsorLine}\n\n"${title}"\n\nYour tax dollars paid for this. Hold up a sign: MARK SAFE FROM ${bill}.\nPost it at [LOCATION].`;
}

function classify(law) {
  return {
    ...law,
    cardTitle: CARD_TITLES[law.category] || 'TECHNICALLY LEGAL ⚖️',
    cardText: buildCardText(law),
    hashtag: getHashtag(law.keyword, '[LOCATION]'),
    locationTypes: getLocationTypes(law.keyword),
  };
}

const classified = ordinances.map(classify);

// Split into two files:
// ordinances.json     — full dataset, all fields
// ordinances-cards.json — card-ready only, smaller payload for the game to fetch
const cardReady = classified.map(({ id, state, citation, url, category, cardTitle, cardText, hashtag, locationTypes, keyword }) => ({
  id, state, citation, url, category, cardTitle, cardText, hashtag, locationTypes, keyword
}));

writeFileSync('data/ordinances.json', JSON.stringify(classified, null, 2));
writeFileSync('data/ordinances-cards.json', JSON.stringify(cardReady, null, 2));

console.log(`✅ Classified ${classified.length} laws`);
console.log(`📦 ordinances.json — full data`);
console.log(`🃏 ordinances-cards.json — card-ready payload (${cardReady.length} cards)`);

// Category breakdown
const cats = classified.reduce((acc, l) => { acc[l.category] = (acc[l.category] || 0) + 1; return acc; }, {});
console.log('\nBreakdown:', cats);
