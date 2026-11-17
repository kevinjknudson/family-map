#!/usr/bin/env python3
"""Build the public data files from the private catalog.

    python3 scripts/parse_raw.py     # private/raw -> private/people_full.json
    python3 scripts/build_data.py    # -> data/people.json, data/places.json, data/catalog.md, data/gaps.json

Everything in data/ is safe to publish: living people, and anyone born in the last
100 years without a recorded death date, are left out (see is_private()).
"""
import json, os, re, sys, collections, datetime

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, 'scripts'))
from places_lib import load_gazetteer, match

THIS_YEAR = datetime.date.today().year
P = json.load(open(os.path.join(ROOT, 'private/people_full.json'), encoding='utf-8'))
GAZ = load_gazetteer()


# ---------- privacy ----------
def is_private(p):
    """Living, or born within the last 100 years with no recorded death date."""
    if p.get('living') or 'Living' in (p.get('lifespan') or ''):
        return True
    by = p.get('birth_year')
    has_death_date = bool(p.get('death') and p['death'].get('date')) or bool(p.get('death_year'))
    if by and by > THIS_YEAR - 100 and not has_death_date:
        return True
    if not by and p['generation'] <= 3 and not has_death_date:   # no dates at all, recent generation
        return True
    return False


PRIVATE = {k for k, v in P.items() if is_private(v)}
PUBLIC = {k: v for k, v in P.items() if k not in PRIVATE}


def spouse_is_public(s):
    """Spouses who are not in the direct line: publish only if clearly not living."""
    if s.get('id') in PUBLIC:
        return True
    if s.get('id') in PRIVATE:
        return False
    life = s.get('lifespan') or ''
    if 'Living' in life:
        return False
    yrs = [int(y) for y in re.findall(r'\d{4}', life)]
    if len(yrs) >= 2:
        return True
    if yrs and yrs[0] <= THIS_YEAR - 100:
        return True
    return 'Deceased' in life and bool(yrs) and yrs[0] <= THIS_YEAR - 100


# ---------- dates ----------
def year_of(d):
    if not d:
        return None
    m = re.findall(r'\d{4}', d)
    return int(m[0]) if m else None


def is_estimate(d):
    return bool(d) and bool(re.match(r'^(about|abt|before|bef|after|aft|estimated|calculated|<)', d.strip(), re.I))


# ---------- places ----------
STATEHOOD = {'Nebraska': 1867, 'Iowa': 1846, 'Ohio': 1803, 'Indiana': 1816, 'Illinois': 1818, 'Michigan': 1837,
             'Kentucky': 1792, 'Wisconsin': 1848, 'Missouri': 1821, 'California': 1850, 'Wyoming': 1890,
             'Colorado': 1876, 'Alabama': 1819, 'West Virginia': 1863, 'Maine': 1820}
COLONIES = ('Connecticut', 'Massachusetts', 'New Jersey', 'New York', 'Pennsylvania', 'Virginia', 'North Carolina',
            'Maryland', 'Maine')


def country_at(polity, query, year):
    """Name of the state that governed the place in the year of the event (None if no year)."""
    if not year:
        return None
    y = year
    if polity.startswith('us'):
        state = next((s for s in list(STATEHOOD) + list(COLONIES) if s in (query or '')), None)
        if y < 1776:
            return 'British colonial America' + (f' ({state})' if state in COLONIES else '')
        if state in STATEHOOD and y < STATEHOOD[state]:
            if state == 'Kentucky':
                return 'United States (Kentucky was part of Virginia until 1792)'
            if state == 'West Virginia':
                return 'United States (part of Virginia until 1863)'
            if state == 'Maine':
                return 'United States (Maine was part of Massachusetts until 1820)'
            return f'United States (before {state} became a state in {STATEHOOD[state]})'
        return 'United States'
    if polity == 'bna':
        return 'British North America' if y < 1867 else 'Canada'
    if polity == 'no':
        return 'Denmark–Norway' if y < 1814 else ('Norway (in union with Sweden)' if y < 1905 else 'Norway')
    if polity == 'se':
        return 'Sweden'
    if polity == 'de-wurtt':
        return ('Duchy of Württemberg (Holy Roman Empire)' if y < 1806 else 'Kingdom of Württemberg' if y < 1871
                else 'German Empire (Kingdom of Württemberg)' if y < 1919 else 'Germany')
    if polity == 'de-spaichingen':
        return ('Further Austria (Habsburg lands in the Holy Roman Empire)' if y < 1806 else 'Kingdom of Württemberg'
                if y < 1871 else 'German Empire (Kingdom of Württemberg)' if y < 1919 else 'Germany')
    if polity == 'de-baden':
        return ('Margraviate of Baden (Holy Roman Empire)' if y < 1806 else 'Grand Duchy of Baden' if y < 1871
                else 'German Empire (Grand Duchy of Baden)' if y < 1919 else 'Germany')
    if polity == 'de-other':
        return 'Holy Roman Empire' if y < 1806 else 'German states' if y < 1871 else 'Germany'
    if polity == 'it-sicily':
        return ('Kingdom of Sicily' if y < 1816 else 'Kingdom of the Two Sicilies' if y < 1861
                else 'Kingdom of Italy' if y < 1946 else 'Italy')
    if polity == 'ie':
        return ('Kingdom of Ireland' if y < 1801 else 'United Kingdom of Great Britain and Ireland' if y < 1922
                else 'Ireland')
    if polity == 'ie-north':
        return ('Kingdom of Ireland' if y < 1801 else 'United Kingdom of Great Britain and Ireland' if y < 1922
                else 'United Kingdom (Northern Ireland)')
    if polity == 'uk':
        return 'Kingdom of England' if y < 1707 else 'Kingdom of Great Britain' if y < 1801 else 'United Kingdom'
    if polity == 'fr':
        return 'France'
    return None


CONF = {'town': 'exact town', 'county': 'county or region', 'region': 'county or region', 'country': 'country only'}
CC = {'us': 'United States', 'de': 'Germany', 'se': 'Sweden', 'no': 'Norway', 'ie': 'Ireland', 'gb': 'United Kingdom',
      'it': 'Italy', 'fr': 'France', 'ca': 'Canada'}


def load_geocodes():
    order = json.load(open(os.path.join(ROOT, 'private/geo_query_order.json'), encoding='utf-8'))
    res = {}
    fn = os.path.join(ROOT, 'private/geocode_raw.txt')
    for l in open(fn, encoding='utf-8'):
        f = l.rstrip('\n').split(',')
        if len(f) >= 5 and f[1] not in ('NONE',) and not f[1].startswith('ERR'):
            res[order[int(f[0])]] = {'lat': float(f[1]), 'lon': float(f[2]), 'osm_type': f[3], 'cc': f[4],
                                     'osm_state': f[5] if len(f) > 5 else '', 'osm_name': f[6] if len(f) > 6 else ''}
    # hand-entered fixes: query -> same fields (see private/geocode_fixes.json)
    fx = os.path.join(ROOT, 'private/geocode_fixes.json')
    if os.path.exists(fx):
        for q, v in json.load(open(fx, encoding='utf-8')).items():
            res[q] = v
    return res


GEO = load_geocodes()
places = {}


def place_ref(recorded, date):
    """-> dict stored on an event: recorded name, place id (or None), country at the time."""
    if not recorded:
        return None
    r = match(recorded, GAZ)
    out = {'recorded': recorded, 'place_id': None}
    if not r or r['level'] == 'none' or not r['query'] or r['query'] not in GEO:
        if r and r['note']:
            out['note'] = r['note']
        if r and r['key'].startswith('skip'):
            return {'recorded': recorded, 'place_id': None, 'not_a_place': True}
        return out
    g = GEO[r['query']]
    pl = places.setdefault(r['key'], {
        'id': r['key'], 'modern_name': r['query'], 'lat': g['lat'], 'lon': g['lon'],
        'confidence': CONF[r['level']], 'modern_country': CC.get(g['cc'], g['cc'].upper()),
        'recorded_names': [], 'countries_at_time': [], 'source': 'OpenStreetMap Nominatim',
        'note': r['note'] or None, '_polity': r['polity']})
    if recorded not in pl['recorded_names']:
        pl['recorded_names'].append(recorded)
    out['place_id'] = r['key']
    c = country_at(r['polity'], r['query'], year_of(date))
    if c:
        out['country_then'] = c
        if c not in pl['countries_at_time']:
            pl['countries_at_time'].append(c)
    return out


# ---------- people ----------
def branch_of(p):
    """side = paternal/maternal relative to the starting person; branch = great-grandparent line."""
    path = sorted(p['paths'])[0] if p['paths'] else ''
    return path


GEN4 = {sorted(p['paths'])[0]: p for p in P.values() if p['generation'] == 4 and p['paths']}


def surname(name):
    name = re.sub(r'\b(Sr\.?|Jr\.?|ll|II|III)$', '', name or '').strip()
    return name.split()[-1] if name else '?'


def public_person(p):
    o = {'id': p['id'], 'name': p['name'], 'sex': p['sex'], 'generation': p['generation'],
         'lifespan': p['lifespan'], 'birth_year': p.get('birth_year'), 'death_year': p.get('death_year'),
         'cataloged': bool(p['visited']),
         'familysearch_url': f"https://www.familysearch.org/en/tree/person/details/{p['id']}"}
    seen = set()
    o['other_names'] = []
    for a in p['alt_names']:
        if a['name'] != p['name'] and a['name'] not in seen and '<unknown>' not in a['name']:
            seen.add(a['name'])
            o['other_names'].append(a)
    paths = sorted(p['paths'])
    o['paths'] = paths
    o['sides'] = sorted({'paternal' if x[0] == 'F' else 'maternal' for x in paths if x})
    o['branches'] = sorted({surname(g['name']) for x in paths for k, g in GEN4.items()
                            if (len(x) >= 3 and k == x[:3]) or (len(x) < 3 and k.startswith(x))})
    for k in ('birth', 'christening', 'death', 'burial'):
        e = p.get(k)
        if e and (e.get('date') or e.get('place') or e.get('note')):
            d = {'date': e.get('date'), 'estimated': is_estimate(e.get('date')), 'year': year_of(e.get('date'))}
            if e.get('note'):
                d['note'] = e['note']
            d['place'] = place_ref(e.get('place'), e.get('date'))
            o[k] = d
        else:
            o[k] = None
    o['marriages'] = []
    for s in p['spouses']:
        if not spouse_is_public(s):
            continue
        m = {'spouse_id': s.get('id'), 'spouse_name': s.get('name'), 'spouse_lifespan': s.get('lifespan'),
             'in_direct_line': s.get('id') in PUBLIC}
        if s.get('marriage'):
            mm = s['marriage']
            m.update({'date': mm.get('date'), 'estimated': is_estimate(mm.get('date')), 'year': year_of(mm.get('date')),
                      'place': place_ref(mm.get('place'), mm.get('date'))})
            if mm.get('note'):
                m['note'] = mm['note']
        if p['generation'] > 4 and s.get('children_count') is not None:
            m['children_count'] = s['children_count']
        o['marriages'].append(m)
    o['events'] = []
    for e in p['events']:
        if (e.get('label') or '') in ('Marital Status',) or e['type'] in ('Marital Status',):
            continue
        d = {'type': e['type'], 'label': e.get('label'), 'date': e.get('date'), 'year': year_of(e.get('date')),
             'estimated': is_estimate(e.get('date'))}
        pr = place_ref(e.get('place'), e.get('date'))
        if pr and pr.get('not_a_place'):
            d['note'] = ' | '.join(x for x in [e.get('place'), e.get('note')] if x)
            pr = None
        elif e.get('note'):
            d['note'] = e['note']
        d['place'] = pr
        o['events'].append(d)
    o['facts'] = [f for f in p['facts'] if f['type'] not in ('Race', 'Marital Status')]
    o['parents'] = [q['id'] for q in p['parents'] if q['id'] in PUBLIC]
    o['children_in_line'] = [c for c in p.get('children_direct', []) if c in PUBLIC]
    if p['other_parent_sets']:
        o['other_parent_sets'] = [[{'id': q['id'], 'name': q['name'], 'lifespan': q['lifespan']} for q in s]
                                  for s in p['other_parent_sets']]
    o['source_count'] = p['source_count']
    o['record_types'] = p['record_types']
    o['source_collections'] = p['source_collections']
    o['notes'] = p['notes']
    o['life_sketch'] = p['life_sketch']
    return o


people = {k: public_person(v) for k, v in sorted(PUBLIC.items(), key=lambda kv: (kv[1]['generation'], sorted(kv[1]['paths'])))}
for pl in places.values():
    del pl['_polity']
os.makedirs(os.path.join(ROOT, 'data'), exist_ok=True)
json.dump(people, open(os.path.join(ROOT, 'data/people.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
json.dump(dict(sorted(places.items())), open(os.path.join(ROOT, 'data/places.json'), 'w', encoding='utf-8'),
          ensure_ascii=False, indent=1)

# ---------- gaps ----------
gaps = collections.defaultdict(list)


def nm(p):
    return f"{p['name']} ({p['lifespan']})"


def add(kind, p, text):
    gaps[kind].append({'id': p['id'], 'name': p['name'], 'lifespan': p['lifespan'], 'generation': p['generation'],
                       'text': text})


for p in people.values():
    if not p['cataloged']:
        continue
    missing = []
    if not p['birth'] or not p['birth']['date']:
        missing.append('birth date')
    if not p['birth'] or not p['birth']['place']:
        missing.append('birthplace')
    if not p['death'] or not p['death']['date']:
        missing.append('death date')
    if not p['death'] or not p['death']['place']:
        missing.append('death place')
    if missing:
        add('missing', p, 'Missing: ' + ', '.join(missing) + '.')
    if not p['parents']:
        add('line_ends', p, 'No parents are recorded in the tree, so this line ends here.')
    elif len(p['parents']) == 1:
        add('line_ends', p, 'Only one parent is recorded.')
    if p['source_count'] == 0:
        add('no_sources', p, 'No sources are attached to this person on FamilySearch.')
    if p.get('other_parent_sets'):
        add('conflicts', p, 'More than one set of parents is attached: also '
            + '; '.join(' and '.join(f"{q['name']} ({q['lifespan']})" for q in s) for s in p['other_parent_sets']) + '.')
    by, dy = p['birth_year'], p['death_year']
    if by and dy and (dy - by > 105 or dy < by):
        add('conflicts', p, f'Lifespan looks wrong: born {by}, died {dy}.')
    for m in p['marriages']:
        if m.get('year') and by and m['year'] - by < 15:
            add('conflicts', p, f"Married in {m['year']} at about age {m['year'] - by} (to {m['spouse_name']}).")
    for k in ('birth', 'christening', 'death', 'burial'):
        e = p[k]
        if e and e['place'] and e['place'].get('note') and not e['place']['place_id']:
            add('places', p, f"{k.capitalize()} place \"{e['place']['recorded']}\": {e['place']['note']}.")
    for c in p['children_in_line']:
        ch = people.get(c)
        if ch and ch['birth_year'] and by:
            age = ch['birth_year'] - by
            if age < 14 or (p['sex'] == 'Female' and age > 50) or age > 75:
                add('conflicts', p, f"Was about {age} when child {ch['name']} was born ({ch['birth_year']}).")
    if p['notes']:
        add('notes', p, p['notes'])

uncat = [p for p in people.values() if not p['cataloged']]
json.dump({'generated': datetime.date.today().isoformat(), 'gaps': gaps,
           'not_yet_cataloged': [{'id': p['id'], 'name': p['name'], 'lifespan': p['lifespan'],
                                  'generation': p['generation'], 'branches': p['branches']} for p in uncat]},
          open(os.path.join(ROOT, 'data/gaps.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=1)

# ---------- catalog.md ----------
L = ['# Family tree catalog', '',
     'A plain-language summary of what the FamilySearch family tree holds for this family, generation by generation, '
     'with the gaps and open questions a relative could help with. Dates and places are shown exactly as FamilySearch '
     'records them. Living people, and anyone born in the last 100 years without a recorded death date, are left out.',
     '', f'Generated {datetime.date.today().isoformat()} from the catalog files (see README).', '']
cat = [p for p in people.values() if p['cataloged']]
L += ['## At a glance', '',
      f"- {len(cat)} deceased ancestors cataloged in full, in generations {min(p['generation'] for p in cat)} to "
      f"{max(p['generation'] for p in cat)} (generation 1 is the person the tree starts from).",
      f"- {len(uncat)} further ancestors in generation {max(p['generation'] for p in people.values())} are known by "
      'name and years only; their own pages have not been read yet.',
      f"- Earliest recorded birth year among cataloged people: {min(p['birth_year'] for p in cat if p['birth_year'])}.",
      f"- {len(places)} distinct places were located on the map.", '']
GEN_NAMES = {3: 'grandparents', 4: 'great-grandparents', 5: '2nd great-grandparents', 6: '3rd great-grandparents'}
bygen = collections.defaultdict(list)
for p in people.values():
    bygen[p['generation']].append(p)


def ev_txt(e):
    if not e:
        return '—'
    bits = [e['date'] or 'date not recorded']
    if e.get('place'):
        bits.append(e['place']['recorded'])
    elif e.get('note'):
        bits.append(e['note'])
    else:
        bits.append('place not recorded')
    return ', '.join(bits)


for g in sorted(bygen):
    ps = bygen[g]
    label = GEN_NAMES.get(g, f'{g - 3}th great-grandparents' if g > 6 else '')
    L += [f'## Generation {g}' + (f' ({label})' if label else ''), '']
    if not ps[0]['cataloged'] and all(not p['cataloged'] for p in ps):
        L += ['These people are named as parents on their children\'s pages. Their own pages have not been read yet, '
              'so only names and years are listed.', '']
        for p in ps:
            L.append(f"- {p['name']} ({p['lifespan']}) — {p['id']} — line: {', '.join(p['branches']) or '?'}")
        L.append('')
        continue
    yrs = [p['birth_year'] for p in ps if p['birth_year']]
    L += [f"{len(ps)} people, born {min(yrs)}–{max(yrs)}." if yrs else f'{len(ps)} people.', '']
    for p in ps:
        L.append(f"### {p['name']} ({p['lifespan']})")
        L.append(f"- FamilySearch ID {p['id']} · {p['sex']} · family line: {', '.join(p['branches']) or '?'} "
                 f"({' and '.join(p['sides'])} side)")
        L.append(f"- Born: {ev_txt(p['birth'])}")
        if p['christening']:
            L.append(f"- Christened: {ev_txt(p['christening'])}")
        for m in p['marriages']:
            t = f"- Married {m['spouse_name']}"
            if m.get('date') or m.get('place'):
                t += ': ' + ', '.join(x for x in [m.get('date'), (m.get('place') or {}).get('recorded')] if x)
            L.append(t)
        L.append(f"- Died: {ev_txt(p['death'])}")
        if p['burial']:
            L.append(f"- Buried: {ev_txt(p['burial'])}")
        res = [e for e in p['events'] if e['type'] == 'Residence' and e.get('place')]
        if res:
            L.append('- Lived at: ' + '; '.join(f"{e['place']['recorded']}" + (f" ({e['date']})" if e['date'] else '')
                                               for e in res))
        par = [people[x]['name'] for x in p['parents']]
        L.append('- Parents in the tree: ' + (' and '.join(par) if par else 'none recorded'))
        L.append(f"- Sources attached: {p['source_count'] if p['source_count'] is not None else 'not counted'}"
                 + (f" ({', '.join(p['record_types'])})" if p['record_types'] else ''))
        if p['notes']:
            L.append(f"- Note: {p['notes']}")
        L.append('')
TITLES = [('line_ends', 'Lines that end', 'No parents (or only one parent) are recorded for these people.'),
          ('conflicts', 'Conflicting or doubtful facts', 'Facts that disagree with each other or look unlikely.'),
          ('missing', 'Missing dates or places', ''),
          ('places', 'Places that could not be put on the map', ''),
          ('no_sources', 'People with no sources attached', 'Nothing backs up these entries yet.'),
          ('notes', 'Other notes from the catalog', '')]
L += ['## Gaps and questions', '']
for k, t, d in TITLES:
    if not gaps.get(k):
        continue
    L += [f'### {t}', '']
    if d:
        L += [d, '']
    for x in sorted(gaps[k], key=lambda x: (x['generation'], x['name'])):
        L.append(f"- Generation {x['generation']}: {x['name']} ({x['lifespan']}), {x['id']} — {x['text']}")
    L.append('')
extra = os.path.join(ROOT, 'scripts/catalog_extra.md')
if os.path.exists(extra):
    L += [open(extra, encoding='utf-8').read().rstrip(), '']
open(os.path.join(ROOT, 'data/catalog.md'), 'w', encoding='utf-8').write('\n'.join(L))
print(len(people), 'public people;', len(PRIVATE), 'withheld;', len(places), 'places placed')
unplaced = collections.Counter()
for p in people.values():
    for e in [p['birth'], p['christening'], p['death'], p['burial']] + p['events'] + p['marriages']:
        if e and e.get('place') and not e['place']['place_id']:
            unplaced[e['place']['recorded']] += 1
print('unplaced place strings:', dict(unplaced))
print({k: len(v) for k, v in gaps.items()})
