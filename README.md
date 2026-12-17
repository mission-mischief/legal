# missionmischief-laws

Weird/funny enacted state laws for the Mission Mischief card engine.

**This is a one-and-done dataset.** Laws don't un-pass themselves. No scheduled refresh needed.

---

## What's in here

| File | What it is |
|---|---|
| `data/ordinances.json` | Full dataset — all fields including sponsor, citation, official URL |
| `data/ordinances-cards.json` | Card-ready payload — what the game actually fetches |

235 laws across 49 states (Iowa included after retry pass).

Card mechanic: **"MARK SAFE FROM [bill number]"** — player holds up a sign and posts it.

Each card includes:
- Bill number + session year
- Sponsor name ("Brought to you by Sen. Bryan Hughes")
- Direct link to the official state legislature PDF
- "Your tax dollars paid for this."

---

## How to refresh (if you ever want to)

Only reason to refresh: a new session produced something funnier, or you want to top up weak states.

**Full refresh — all 50 states:**
```bash
node scripts/fetch-laws.js        # pulls top 5 per state by absurdity score
node scripts/retry-weak-states.js # second pass on historically dry states
node scripts/classify.js          # generates card-ready text + hashtags
```

**Top up a specific state manually:**
1. Find a funny bill on https://legiscan.com or the state legislature site
2. Add it directly to `data/ordinances.json` following the existing schema
3. Run `node scripts/classify.js` — it will fill in `cardTitle`, `cardText`, `hashtag`, `locationTypes`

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
  "cardTitle": "",
  "cardText": "",
  "hashtag": "",
  "locationTypes": []
}
```
Leave `cardTitle`, `cardText`, `hashtag`, `locationTypes` empty — classify fills them.

---

## States that are naturally dry

These states' legislatures just don't produce funny bill titles. They have 2-3 entries from the retry pass but don't bother refreshing them — you won't find better:

- CA, DE, FL, HI, RI, VA

If you want more from these, add manually from Justia: https://law.justia.com

---

## GitHub Action

Workflow exists (`refresh.yml`) but has **no schedule** — manual trigger only.
Run it from the Actions tab if you ever want a full automated refresh.
Requires `LEGISCAN_KEY` set as a repo secret.
