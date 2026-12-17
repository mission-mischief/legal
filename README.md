# missionmischief-laws

Weird/funny enacted state laws for the Mission Mischief card engine.

**This is a one-and-done dataset.** Laws don't un-pass themselves. No scheduled refresh needed.

---

## What's in here

| File | What it is |
|---|---|
| `data/ordinances.json` | Full dataset — all fields including sponsor, citation, official URL, absurdity score |
| `data/ordinances-cards.json` | Card-ready payload — what the game actually fetches |

250 laws across all 50 states. 5 per state.

Breakdown by category: `animals: 124, food: 71, local: 52, morals: 3`

Card mechanic: **"MARK SAFE FROM [bill number]"** — player holds up a sign (photo) and reads it out loud (video).

Each card includes:
- Bill number + session year
- Sponsor name ("Brought to you by Sen. Bryan Hughes")
- Direct link to the official state legislature PDF
- "Your tax dollars paid for this."

---

## How the scorer works

`fetch-laws.js` scores every enacted bill for absurdity before keeping it. The scorer:

**Hard kills** (score = -999, never kept regardless of anything else):
- Bridge/highway dedications (`bridge key`, `memorial bridge`, `memorial highway`)
- Person commendations that don't also hit a gold topic
- Budget, redistricting, constitutional amendments, task forces, advisory commissions

**Gold topics** (+40) — the money shots:
- State symbol designations (`state marsupial`, `state mushroom`, `state microbe`, `state crustacean`, `state candy`)
- Named festivals and cook-offs (`BBQ Bash`, `Oyster Festival Day`, `Stuffed Shrimp Festival`)
- Weird animal regulation (`bear wrestling`, `feral chicken`, `greased pig`, `dwarf tossing`)
- Morality laws (`fortune telling`, `nudity`, `adultery`, `dueling`, `public intoxication`)
- Cannabis/hemp when specific

**Good topics** (+20):
- Animals generally (dog, cat, horse, bear, opossum, armadillo, etc.)
- Tattoo, fireworks, rodeo, carnival, microbrewery, food truck

**Bonuses**: short titles (+10/+20), semicolons (+8), named events (+15), state symbol pattern (+30)

Minimum score to keep: **25**. Top scores in the current dataset hit 98.

---

## How to refresh (if you ever want to)

Only reason to refresh: a new legislative session produced something funnier.

**Full refresh — all 50 states:**
```bash
node scripts/fetch-laws.js   # pulls top 5 per state by absurdity score
node scripts/classify.js     # generates card-ready text + hashtags
```

`retry-weak-states.js` is no longer needed — the new scorer handles all 50 states in a single pass.

**Top up a specific state manually:**
1. Find a funny bill on https://legiscan.com or the state legislature site
2. Add it directly to `data/ordinances.json` following the schema below
3. Run `node scripts/classify.js` — it fills in `cardTitle`, `cardText`, `hashtag`, `locationTypes`

**Schema for a manual entry:**
```json
{
  "id": "law_tx_1234567",
  "keyword": "HB42",
  "state": "TX",
  "title": "Relating to the regulation of armadillo racing at county fairs",
  "description": "Relating to the regulation of armadillo racing at county fairs",
  "year": "2025",
  "citation": "TX HB42, 2025 Regular Session",
  "url": "https://capitol.texas.gov/...",
  "legiscanUrl": "https://legiscan.com/TX/bill/HB42/2025",
  "sponsor": "Rep. Gary Hawkins",
  "category": "animals",
  "slug": "relating-to-the-regulation-of-armadillo-racing",
  "billNumber": "HB42",
  "sessionTitle": "2025 Regular Session",
  "absurdityScore": 0,
  "cardTitle": "",
  "cardText": "",
  "hashtag": "",
  "locationTypes": []
}
```
Leave `cardTitle`, `cardText`, `hashtag`, `locationTypes` empty — classify fills them.

---

## Top cards in the current dataset

| Score | State | Bill | Title |
|---|---|---|---|
| 98 | GA | HB1341 | State symbols; white shrimp as official state crustacean; designate |
| 95 | TX | SR207 | Recognizing the 2023 Decatur BBQ Bash |
| 90 | CA | AB1797 | State crustacean. |
| 90 | CO | HB1091 | Designation of State Mushroom |
| 90 | CT | HB05304 | Designating The State Dog And State Candy And Creating A Working Group Concerning Redesignating The State Insect |
| 90 | IL | SB3514 | OFFICIAL STATE MUSHROOM |
| 90 | IL | HB1879 | DESIGNATIONS ACT-STATE MICROBE |
| 90 | ME | LD80 | to Designate the Seppala Siberian Sleddog as the Maine State Dog |
| 90 | MS | SB2142 | Designate American Quarter Horse as Official State Horse and Kemp's Ridley sea turtle as Official Sea Turtle |
| 90 | NH | HB776 | ...relative to proclaiming the Virginia opossum the state marsupial of New Hampshire |
| 90 | WI | SB335 | Raffling lake sturgeon culled from state fish hatcheries |
| 85 | TX | SR343 | Recognizing the 2025 Bear Bottom BBQ Bash and Cook-Off |
| 83 | GA | HR704 | 11th Annual Fire & Ice Chili Cook Off and Craft Beer Festival |
| 80 | HI | SB2892 | Relating To Feral Chickens |

---

## GitHub Action

Workflow exists (`refresh.yml`) but has **no schedule** — manual trigger only.
Run it from the Actions tab if you ever want a full automated refresh.
Requires `LEGISCAN_KEY` set as a repo secret.
