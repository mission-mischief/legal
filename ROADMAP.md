# missionmischief-laws — ROADMAP
*Technically Legal missions. Real ordinances. Real citations. Real public humiliation.*

---

## What This Repo Does

Searches all 50 US states via the LegiScan API for real weird/funny laws using a
curated keyword list. Outputs card-ready JSON served via GitHub Pages.

The game fetches `ordinances-cards.json`, picks a law matching the player's state,
injects a nearby real location, and generates a "TECHNICALLY LEGAL" mission card.

**The mission:** Go to a real public place and comply with the stupid law. Post proof.

---

## Data Flow

```
LegiScan API (all 50 states × 30 keywords)
  → fetch-laws.js
  → data/ordinances.json        (full dataset)
  → classify.js
  → data/ordinances-cards.json  (card-ready, served to game)
```

---

## GitHub Pages URL

```
https://missionmischief-laws.github.io/data/ordinances-cards.json
```

Game fetches this, filters by player's detected state, picks a random law.

---

## Setup — First Run

### 1. Get a free LegiScan API key
- Sign up at https://legiscan.com/legiscan
- Free tier: 30,000 requests/month — more than enough
- Copy your API key from your account dashboard

### 2. Add GitHub secret
In the repo settings → Secrets → Actions:
```
LEGISCAN_KEY = your_key_here
```

### 3. Install and run locally first
```bash
npm install
LEGISCAN_KEY=your_key node scripts/fetch-laws.js
node scripts/classify.js
```

### 4. Check the output
```bash
# How many laws did we find?
node -e "const d=require('./data/ordinances.json'); console.log(d.length)"

# What categories?
node -e "const d=require('./data/ordinances.json'); const c={}; d.forEach(l=>c[l.category]=(c[l.category]||0)+1); console.log(c)"
```

### 5. Enable GitHub Pages
- Repo Settings → Pages → Source: Deploy from branch → main → / (root)
- Data will be live at `https://missionmischief-laws.github.io/data/ordinances-cards.json`

### 6. Trigger the GitHub Action manually first time
- Actions tab → Refresh Ordinances → Run workflow

---

## Keyword List (30 keywords × 50 states = 1,500 API calls per run)

### Animals & Wildlife
- `bear wrestling` / `bear wrestle`
- `cannibalism`
- `frog jumping` / `dead frog`
- `greased pig` / `turkey scramble`
- `seaweed` / `rockweed`
- `pigeon`
- `salamander`
- `horse tripping` / `equine tripping`
- `dangerous wild animals`

### Food & Dairy
- `margarine` / `oleomargarine`
- `pickle`
- `horsemeat`
- `butter labeling`

### Public Morals / Outdated Conduct
- `adultery`
- `blasphemy` / `profane language` / `vulgar language`
- `fortune telling` / `fortune teller`
- `dueling`
- `pinball`
- `happy hour`
- `dwarf tossing` / `dwarf-tossing`

### Odd Local Prohibitions
- `confetti` / `spray string`
- `snowball throwing`
- `dandelion`
- `self-serve gasoline`
- `x-ray shoe`
- `roadkill`

### Other
- `Sunday hunting`
- `bingo session`
- `calf roping` / `tie-down roping`

---

## Output Schema

### ordinances.json (full)
```json
{
  "id": "law_al_12345",
  "keyword": "bear wrestling",
  "state": "AL",
  "billId": 12345,
  "billNumber": "SB 123",
  "title": "Prohibiting bear wrestling matches",
  "description": "No person shall promote, engage in, or be employed at a bear wrestling match.",
  "year": "1996",
  "citation": "SB 123, 1996 Regular Session, AL",
  "url": "https://legiscan.com/AL/bill/SB123/1996",
  "category": "animals",
  "slug": "prohibiting-bear-wrestling-matches",
  "cardTitle": "TECHNICALLY LEGAL 🐾",
  "cardText": "\"No person shall promote, engage in, or be employed at a bear wrestling match.\"\n\nProve you are a law-abiding citizen.\nPost your compliance at [LOCATION].",
  "hashtag": "itechnicallylegallywrestledabearinside[LOCATION]",
  "locationTypes": ["entertainment", "park"]
}
```

### ordinances-cards.json (game payload — smaller)
Same shape but only the fields the game needs:
`id, state, citation, url, category, cardTitle, cardText, hashtag, locationTypes, keyword`

---

## How the Game Uses This

```js
const DATA_SOURCES = {
  laws: 'https://missionmischief-laws.github.io/data/ordinances-cards.json'
};

// Filter by player's detected state
const stateLaws = laws.filter(l => l.state === playerState);

// Pick random law
const law = stateLaws[Math.floor(Math.random() * stateLaws.length)];

// Pick nearby location matching locationTypes
const location = getNearbyLocation(law.locationTypes, playerLat, playerLng);

// Inject location into card text and hashtag
const cardText = law.cardText.replace(/\[LOCATION\]/g, location.name);
const hashtag = law.hashtag.replace(/\[LOCATION\]/g, slugify(location.name));
```

---

## The Mission Card Format

```
┌─────────────────────────────────────┐
│  TECHNICALLY LEGAL 🐾               │
│                                     │
│  "No person shall promote, engage   │
│  in, or be employed at a bear       │
│  wrestling match."                  │
│                                     │
│  SB 123, 1996 Regular Session, AL   │
│                                     │
│  Prove you are a law-abiding        │
│  citizen. Post your compliance      │
│  at Riverside Public Library.       │
│                                     │
│  📍 Riverside Public Library        │
│     1.2 miles away                  │
│                                     │
│  🔒 Complete to unlock hashtags     │
└─────────────────────────────────────┘
```

---

## The Hashtag Stack

```
#missionmischief
#missionmischieftechnicallylegal
#itechnicallylegallywrestledabearinsideriversidepubliclibrary
#missionmischiefcityriverside
#missionmischiefstateal
```

The confession hashtag reads like a confession to a cop with no context.
The citation on the card makes it look like an actual summons. That's the joke.

---

## Refresh Schedule

- GitHub Action: quarterly, 5AM UTC on the 1st (staggered from brand repos at 2-4AM)
- Manual trigger available anytime via Actions tab
- LegiScan free tier: 30k requests/month — quarterly run uses ~1,500

---

## Adding More Keywords

Edit the `KEYWORDS` array in `scripts/fetch-laws.js`.
Add matching entries to `HASHTAG_TEMPLATES` and `LOCATION_TYPE_MAP` in `scripts/classify.js`.
Run `npm run build` locally to test before pushing.

---

## First Run Checklist

- [ ] Sign up at legiscan.com, get free API key
- [ ] Add `LEGISCAN_KEY` to GitHub repo secrets
- [ ] `npm install`
- [ ] `LEGISCAN_KEY=your_key npm run build`
- [ ] Verify `data/ordinances-cards.json` has results
- [ ] Enable GitHub Pages on repo
- [ ] Trigger GitHub Action manually
- [ ] Confirm `https://missionmischief-laws.github.io/data/ordinances-cards.json` is live
- [ ] Add `laws` to `DATA_SOURCES` in the game
- [ ] Add `Technically Legal` mission type to `missions.js`
