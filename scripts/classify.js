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
  animals:  'TECHNICALLY LEGAL 🐾',
  food:     'TECHNICALLY LEGAL 🍽️',
  morals:   'TECHNICALLY LEGAL ⚖️',
  local:    'TECHNICALLY LEGAL 📜',
  other:    'TECHNICALLY LEGAL 🏛️',
};

// Hashtag confession templates per keyword
// Reads like a confession to a cop with no context
const HASHTAG_TEMPLATES = {
  'bear wrestling':       'itechnicallylegallywrestledabearinside[LOCATION]',
  'bear wrestle':         'itechnicallylegallywrestledabearinside[LOCATION]',
  'cannibalism':          'iaskedthelibrarianatat[LOCATION]aboutthecannibalismlaws',
  'frog jumping':         'iorganizedanillegaltechnicallylegalbullfrogjumpingcontestoutside[LOCATION]',
  'dead frog':            'ibroughtadeadfrogintoat[LOCATION]forthelegalloophole',
  'greased pig':          'itriedtoorganizeagreasedpigcontestoutside[LOCATION]',
  'turkey scramble':      'iorganizedaturkeyscrambleat[LOCATION]andnobodystopped me',
  'pigeon':               'ifedpigeonsinside[LOCATION]becausethelawsaysican',
  'salamander':           'ibroughtasalamanderto[LOCATION]toexercisemyrights',
  'horse tripping':       'ireadthehorsecodeoutloudat[LOCATION]',
  'equine tripping':      'ireadthehorsecodeoutloudat[LOCATION]',
  'margarine':            'isnuckmargarineinto[LOCATION]andcalleditbutter',
  'oleomargarine':        'isnuckoleomargarineinto[LOCATION]andcalleditbutter',
  'pickle':               'ibroughtapickleinto[LOCATION]toconfirmitsbounce',
  'horsemeat':            'iaskedif[LOCATION]serveshorsemeatandtheylookedatmefunny',
  'butter labeling':      'ireadthebutterlabelingcodesoutloudat[LOCATION]',
  'adultery':             'iconfessedtoadulteryto[LOCATION]staffandtheydidn\'tcare',
  'blasphemy':            'icommittedtechnicallegalblasphemyinside[LOCATION]',
  'profane language':     'iusedprofanelanguageat[LOCATION]asallowedbylaw',
  'vulgar language':      'iusedvulgarlanguageat[LOCATION]andcitedtheordinance',
  'fortune telling':      'itoldfortunes outside[LOCATION]untilsomeonecalledthelaw',
  'fortune teller':       'isetupfortune tellingoperationsat[LOCATION]',
  'dueling':              'ichallengedsomeoneto adueloutside[LOCATION]',
  'pinball':              'iplayedpinballat[LOCATION]likeacriminal',
  'happy hour':           'idemandedahappyhourat[LOCATION]andcitedstatelaw',
  'dwarf tossing':        'iaskedaboutdwarftossingrulesatthe[LOCATION]frontdesk',
  'dwarf-tossing':        'iaskedaboutdwarftossingrulesatthe[LOCATION]frontdesk',
  'confetti':             'ithrewtechnicallyillegalconfettiat[LOCATION]',
  'spray string':         'isprayedstringsomeoneat[LOCATION]andcitedtheordinance',
  'snowball throwing':    'ithrewasnowballat[LOCATION]andwaitedforthepolice',
  'dandelion':            'iblewdandelionsat[LOCATION]indefiance',
  'self-serve gasoline':  'itriedtoself-serveat[LOCATION]andcitedthelaw',
  'x-ray shoe':           'iasked[LOCATION]abouttheirshoeX-raymachine',
  'roadkill':             'iasked[LOCATION]abouttheroadkillordinance',
  'sunday hunting':       'iaskedaboutsundayhuntingat[LOCATION]',
  'bingo session':        'iorganizedanillegalbingosessionat[LOCATION]',
  'calf roping':          'ichallengedsomeonetocalfropingat[LOCATION]',
  'tie-down roping':      'ichallengedsomeonetotiedownropingat[LOCATION]',
};

function getLocationTypes(keyword) {
  const kw = keyword.toLowerCase();
  for (const rule of LOCATION_TYPE_MAP) {
    if (rule.match.some(m => kw.includes(m))) return rule.types;
  }
  return ['library', 'museum'];
}

function getHashtag(keyword, locationSlug) {
  const template = HASHTAG_TEMPLATES[keyword.toLowerCase()]
    || `itechnicallylegallyviolated${keyword.replace(/\s+/g, '')}lawsat[LOCATION]`;
  return template.replace('[LOCATION]', locationSlug || '[LOCATION]');
}

function buildCardText(law) {
  // Pull the most interesting sentence from title/description
  const source = law.description?.length > law.title?.length
    ? law.description
    : law.title;

  // Truncate to something card-sized
  const text = source?.length > 200 ? source.slice(0, 197) + '...' : source;

  return `"${text}"\n\nProve you are a law-abiding citizen.\nPost your compliance at [LOCATION].`;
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
