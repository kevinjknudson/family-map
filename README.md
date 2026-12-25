# Family map

An interactive map of one family's ancestors: where each generation was born, lived and died, and how the family moved over about three centuries. It is a plain static website (HTML, CSS and JavaScript with the Leaflet map library and OpenStreetMap map tiles). There is no build step and nothing to pay for.

## What is here

| Path | What it is |
| --- | --- |
| `index.html` | The site. It opens on a classic **Family tree**, four generations at a time (`js/home.js`): select anyone to read their story, bring their ancestors into view, or see every fact. **Follow a family** tells one life at a time, with a map of just that life (`js/follow.js`). **Everyone map** shows all recorded places, grouped into numbered rings, with filters, a timeline and eight guided tours. A fan chart of the whole tree is linked from the opening page (`js/tree.js`). |
| `gaps.html` | "Gaps and questions": missing facts, conflicts and lines that end, for relatives who want to help. |
| `data/people.json` | One entry per ancestor, keyed by FamilySearch ID. |
| `data/places.json` | Every place on the map: name as recorded, modern name, coordinates, how exact the match is, and the country at the time. |
| `data/context.json` | Historical background, each item with sources, linked to people and to places and years. |
| `data/tours.json` | The guided tours. Each step has a title, a few sentences, a year, the people to highlight and the places to zoom to. Edit the wording directly in this file. |
| `data/research.json` | Where to look next when a line ends, by country, each with a source. Shown on a person's card in Follow a family and on the Gaps page. |
| `data/findings.json` | What this site's own research found, kept apart from the FamilySearch data: probable ancestors who are added to the tree, possible leads, links that were ruled out, and missing details. Each has a source. |
| `data/married_in.json` | Cathleen's side of the family: people read from FamilySearch, plus the evidence for links FamilySearch does not have. |
| `data/living.json` | The living people the family has chosen to show. If it is empty, the site shows "Kept private" instead. Add someone only if they are happy to be public. |
| `data/catalog.md` | A readable summary of the whole tree by generation, ending with the gaps. |
| `data/gaps.json` | The same gaps as a data file, used by `gaps.html`. |
| `scripts/` | The small Python scripts and the place list that produce the files in `data/`. |
| `vendor/leaflet/` | A copy of Leaflet 1.9.4 (BSD 2-Clause licence), so the site does not depend on another server for its code. |

## Where the data comes from

- **People, dates and places** come from the FamilySearch Family Tree (https://www.familysearch.org), read from the ordinary person pages in a web browser at a normal pace. FamilySearch's tree is shared and anyone can edit it, so it contains mistakes; this site shows what the tree says and lists the doubtful parts on the Gaps page. Dates and places are kept exactly as FamilySearch shows them.
- **Coordinates** come from OpenStreetMap's Nominatim search (https://nominatim.openstreetmap.org), one request at a time. Map data © OpenStreetMap contributors, available under the Open Database License. `scripts/gazetteer.txt` says how each recorded place name was matched and how exact the match is (exact town, county or region, or country only). Vague places are never given a precise spot.
- **Country at the time** (for example "Kingdom of Württemberg" or "British colonial America") is worked out from the date of each event by rules in `scripts/build_data.py`.
- **History notes** are general background from encyclopedias, archives, museums, government agencies and university sources; every item in `data/context.json` carries its source links and the date they were checked. Notes about a person say only what the tree records. Where a note suggests a reason for a move it says "may explain"; that is a suggestion, not a finding.

## Privacy

Living people appear only if the family lists them in `data/living.json`, and it holds only the people the family has chosen to show. No one else is included who was born in the last 100 years who has no recorded death date. The rule is applied in `scripts/build_data.py` (`is_private`). The full catalog, including the private entries, lives in a `private/` folder that is listed in `.gitignore` and is never committed.

## Looking at the site on your own computer

Browsers will not load the data files if you open `index.html` straight from a folder. Start a small web server in this folder instead:

    python3 -m http.server 8000

then open http://localhost:8000 in a browser.

## How to update the data

1. **Read more of the tree.** Open a person's page on FamilySearch and copy what it shows into a new line in `private/raw/` using the layout described at the top of `scripts/parse_raw.py`. (`private/` is on the owner's computer only.) The people still to read are listed at the end of `data/catalog.md` and on the Gaps page under "Ancestors not yet read".
2. **Rebuild the private catalog:** `python3 scripts/parse_raw.py`
3. **Add any new places** to `scripts/gazetteer.txt` (one row per place: how exact it is, which historical state it belonged to, and the modern name to look up). Look up the coordinates in Nominatim and add them to `private/geocode_raw.txt`.
4. **Rebuild the public files:** `python3 scripts/build_data.py` then `python3 scripts/build_context.py`. The first prints any place it could not put on the map.
5. **Edit or add a tour** in `data/tours.json`. Use only facts that are in `data/people.json`; people are referred to by FamilySearch ID and places by their id in `data/places.json`.
6. **Add history** by adding an event (with at least one source link) to `scripts/build_context.py`.
7. **Check** that no living person is in `data/` (search for their names and FamilySearch IDs), look at the site locally, then commit and push. GitHub Pages serves the new version within a few minutes.

To correct a fact, correct it on FamilySearch (and attach a source there), then repeat steps 1 to 4 for that person.
