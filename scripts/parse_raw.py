#!/usr/bin/env python3
"""Turn the page text captured from FamilySearch (private/raw/*.txt, private/batches/*.json)
into private/people_full.json. Run from the repo root:  python3 scripts/parse_raw.py

Three line formats exist in private/raw (the capture method was refined as the work went on):
  D|...   early capture of a person's details page (pipe-joined page text)
  S|Name (years)|year|title|...   early capture of a sources page (full titles)
  S2|ID|year:collection|...       sources page, collection names only
  P|ID|name|sex|lifespan|src N|V:..|A:..|E:..|F:..|SP:..|PA:..|LS:..|NT:..   compact details
  S|ID|collection xN|...          sources page, unique collection names with counts
"""
import json, re, glob, os, collections

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
IDR = re.compile(r'^[A-Z0-9]{4}-[A-Z0-9]{2,4}$')
DATE = re.compile(r'^(about |abt\.? |before |after |bef\.? |aft\.? |from |estimated |calculated |<)?'
                  r'(\d{1,2}\.? )?([A-Za-zäöü]{3,9}\.? )?\d{4}>?'
                  r'(\s*(-|–|to)\s*(\d{1,2} )?([A-Za-z]{3,9} )?\d{2,4})?$', re.I)


def is_date(s):
    s = s.strip()
    return (bool(DATE.match(s)) or bool(re.match(r'^from \d{4} to \d{4}$', s))
            or bool(re.match(r'^\d{1,2}/\d{1,2}/\d{4}$', s))
            or bool(re.match(r'^[A-Za-z]{3,9} \d{1,2}, \d{4}$', s)))


def ev(vals):
    """vals: list of value lines after an event header -> {date, place, note}"""
    vals = [v for v in vals if v and v != 'Non-standardized Place' and v != 'Non-standardized Date']
    d = {'date': None, 'place': None}
    rest = []
    for v in vals:
        if d['date'] is None and is_date(v):
            d['date'] = v
        elif d['place'] is None and not is_date(v):
            d['place'] = v
        else:
            rest.append(v)
    if rest:
        d['note'] = ' | '.join(rest)
    return d


def collection_type(c):
    c_l = c.lower()
    table = [('census', 'Census'), ('draft', 'Military draft registration'), ('veteran', 'Military / veterans'),
             ('pension', 'Military / veterans'), ('marriage', 'Marriage record'), ('divorce', 'Divorce record'),
             ('find a grave', 'Cemetery / grave index'), ('billiongraves', 'Cemetery / grave index'),
             ('obituar', 'Obituary'), ('social security', 'Social Security record'),
             ('death', 'Death record'), ('mortality', 'Death record'), ('birth', 'Birth or christening record'),
             ('christening', 'Birth or christening record'), ('baptism', 'Birth or christening record'),
             ('church', 'Church record'), ('vital', 'Vital record'), ('directories', 'City directory'),
             ('residence database', 'Residence database'), ('public records', 'Public records index'),
             ('tax', 'Tax / assistance record'), ('county records', 'County record')]
    for k, v in table:
        if k in c_l:
            return v
    return 'Other'


people = {}


def blank(pid):
    return {'id': pid, 'name': None, 'sex': None, 'lifespan': None, 'alt_names': [], 'birth': None,
            'christening': None, 'death': None, 'burial': None, 'events': [], 'facts': [], 'parents': [],
            'parents_marriage': None, 'other_parent_sets': [], 'spouses': [], 'children_direct': [],
            'source_count': None, 'source_collections': {}, 'record_types': [], 'sources_page_read': False,
            'notes': None, 'life_sketch': None, 'visited': True,
            'familysearch_url': f'https://www.familysearch.org/en/tree/person/details/{pid}'}


def parse_P(line):
    f = line.rstrip('\n').split('|')
    # free text may contain '|' only in LS/NT; rejoin by locating prefixes
    pid = f[1]
    p = people.setdefault(pid, blank(pid))
    p['name'], p['sex'], p['lifespan'] = f[2], {'M': 'Male', 'F': 'Female'}.get(f[3], 'Unknown'), f[4]
    m = re.match(r'src (\d+)', f[5])
    p['source_count'] = int(m.group(1)) if m else None
    body = '|'.join(f[6:])
    parts = re.split(r'\|(?=(?:A|E|F|SP|PA|LS|NT):)', body)
    sec = {}
    for part in parts:
        k, _, v = part.partition(':')
        sec[k] = v
    for item in filter(None, sec.get('V', '').split(';;')):
        x = item.split('~')
        key = x[0].lower()
        e = ev(x[1:])
        if key == 'death' and x[1:] == ['Deceased']:
            e = {'date': None, 'place': None, 'note': 'Marked deceased, no date recorded'}
        if e['date'] or e['place'] or e.get('note'):
            p[key] = e
    for item in filter(None, sec.get('A', '').split(';;')):
        x = item.split('~')
        if len(x) >= 3:
            p['alt_names'].append({'type': x[1], 'name': x[2]})
    for item in filter(None, sec.get('E', '').split(';;')):
        x = item.split('~')
        t = {'R': 'Residence', 'X': 'Custom event'}.get(x[0], x[0])
        vals = x[1:]
        e = {'type': t}
        if x[0] == 'X' and vals:
            e['label'] = vals[0]
            vals = vals[1:]
        if t == 'Occupation':
            # occupation lines are description and/or place
            e.update({'date': None, 'place': None, 'note': ' | '.join(vals)})
        else:
            e.update(ev(vals))
        p['events'].append(e)
    for item in filter(None, sec.get('F', '').split(';;')):
        x = item.split('~')
        p['facts'].append({'type': x[0], 'value': ' | '.join(x[1:])})
    for fam in filter(None, sec.get('SP', '').split(';;')):
        who, _, rest = fam.partition('~~')
        marr, _, cnt = rest.rpartition('~~')
        w = who.split('~')
        if not w or not w[0]:
            continue
        s = {'id': None if w[0] == 'UNKNOWN' else w[0], 'name': w[1] if len(w) > 1 else None,
             'lifespan': w[2] if len(w) > 2 else None, 'marriage': None}
        e = ev(marr.split('~'))
        if e['date'] or e['place']:
            s['marriage'] = e
        m = re.match(r'c(\d+)', cnt or '')
        if m:
            s['children_count'] = int(m.group(1))
        p['spouses'].append(s)
    for i, fam in enumerate(filter(None, sec.get('PA', '').split(';;'))):
        who, _, marr = fam.partition('~~')
        pars = []
        for w in who.split(' + '):
            x = w.split('~')
            if x and IDR.match(x[0]):
                pars.append({'id': x[0], 'name': x[1], 'lifespan': x[2], 'sex': x[3] if len(x) > 3 else None})
        e = ev(marr.split('~'))
        if i == 0:
            p['parents'] = pars
            if e['date'] or e['place']:
                p['parents_marriage'] = e
        else:
            p['other_parent_sets'].append(pars)
    p['life_sketch'] = sec.get('LS', '').strip() or None
    p['notes'] = sec.get('NT', '').strip() or None


def parse_D(line):
    """Early format: raw pipe-joined page text."""
    L = line.rstrip('\n').split('|')[1:]
    sex = 'Female' if L[0] == 'SEX:F' else 'Male'
    name, life, pid = L[1], L[2], L[3]
    p = people.setdefault(pid, blank(pid))
    p['name'], p['sex'] = name, sex
    a, b = [x.strip() for x in life.split('–')] if '–' in life else (life, '')
    ya = re.findall(r'\d{4}', a)
    yb = re.findall(r'\d{4}', b)
    p['lifespan'] = (ya[-1] if ya else '') + '–' + (yb[-1] if yb else (b or ''))
    m = re.match(r'Sources \((\d+)\)', L[4])
    p['source_count'] = int(m.group(1)) if m else None
    ix = {k: L.index(k) for k in ['Vitals', 'Alternate Names', 'Events', 'Facts', 'Spouses and Children',
                                  'Parents and Siblings', 'Brief Life History', '##NOTES']}

    def groups(lo, hi, heads):
        out, cur = [], None
        for s in L[lo + 1:hi]:
            m = re.match(r'^(.+?) • \d+s$', s)
            if m or s in heads:
                cur = [m.group(1) if m else s]
                out.append(cur)
            elif cur is not None:
                cur.append(s)
        return out
    for g in groups(ix['Vitals'], ix['Alternate Names'], ['Christening', 'Burial', 'Birth', 'Death']):
        k = g[0].lower()
        if k in ('birth', 'christening', 'death', 'burial'):
            e = ev(g[1:])
            if e['date'] or e['place']:
                p[k] = e
    if 'Deceased' in life and not p['death']:
        p['death'] = {'date': None, 'place': None, 'note': 'Marked deceased, no date recorded'}
    if 'Deceased' in life and p['death'] and not p['death'].get('date'):
        p['death']['note'] = 'Marked deceased, no date recorded'
    for g in groups(ix['Alternate Names'], ix['Events'], []):
        if len(g) >= 3:
            p['alt_names'].append({'type': g[1], 'name': g[2]})
    for g in groups(ix['Events'], ix['Facts'], ['RES', 'CUST']):
        t = {'RES': 'Residence', 'CUST': 'Custom event'}.get(g[0], g[0])
        vals = g[1:]
        e = {'type': t}
        if g[0] == 'CUST' and vals:
            e['label'] = vals[0]
            vals = vals[1:]
        if t == 'Occupation':
            e.update({'date': None, 'place': None, 'note': ' | '.join(vals)})
        else:
            e.update(ev(vals))
        p['events'].append(e)
    for g in groups(ix['Facts'], ix['Spouses and Children'], []):
        p['facts'].append({'type': g[0], 'value': ' | '.join(g[1:])})

    def fams(lo, hi):
        evs = []
        for s in L[lo + 1:hi]:
            if s in ('Preferred',):
                continue
            if IDR.match(s):
                lifes = evs.pop()['v']
                nm = evs.pop()['v']
                evs.append({'p': {'id': s, 'name': nm, 'lifespan': lifes}})
            else:
                evs.append({'v': s})
        F, cur, skip, mode = [], {'p': [], 'm': [], 'n': None, 'alt': False}, 0, ''
        for e in evs:
            if 'p' in e:
                if skip > 0:
                    cur.setdefault('kids', []).append(e['p'])
                    skip -= 1
                else:
                    if cur['n'] is not None:
                        F.append(cur)
                        cur, mode = {'p': [], 'm': [], 'n': None, 'alt': cur.get('nextalt', False)}, ''
                    cur['p'].append(e['p'])
            else:
                v = e['v']
                m = re.match(r'^Children \((\d+)\)$', v)
                if m:
                    cur['n'] = int(m.group(1))
                    skip = cur['n']
                elif v == 'ALTPARENTS':
                    skip = 0
                    cur['nextalt'] = True
                elif v in ('Marriage', 'No Marriage Events'):
                    mode = 'm'
                    skip = 0
                elif mode == 'm':
                    cur['m'].append(v)
        if cur['p']:
            F.append(cur)
        return F
    for f in fams(ix['Spouses and Children'], ix['Parents and Siblings']):
        for q in f['p']:
            if q['id'] != pid:
                e = ev(f['m'])
                p['spouses'].append({'id': q['id'], 'name': q['name'], 'lifespan': q['lifespan'],
                                     'marriage': e if (e['date'] or e['place']) else None,
                                     'children_count': f['n']})
    for i, f in enumerate(fams(ix['Parents and Siblings'], ix['Brief Life History'])):
        pars = [dict(q, sex=None) for q in f['p']]
        e = ev(f['m'])
        if i == 0:
            p['parents'] = pars
            if e['date'] or e['place']:
                p['parents_marriage'] = e
        else:
            p['other_parent_sets'].append(pars)
    ls = ' '.join(L[ix['Brief Life History'] + 1:ix['##NOTES']]).strip()
    p['life_sketch'] = ls or None


def add_sources(pid, cols):
    p = people.setdefault(pid, blank(pid))
    p['sources_page_read'] = True
    for c, n in cols:
        c = re.sub(r'^Find A Grave', 'Find a Grave', c)
        p['source_collections'][c] = p['source_collections'].get(c, 0) + n


name_to_id = {}
lines = []
for fn in sorted(glob.glob(os.path.join(ROOT, 'private/raw/*.txt'))):
    lines += [l for l in open(fn, encoding='utf-8') if l.strip()]
last_pid = None
for l in lines:
    if l.startswith('P|'):
        parse_P(l)
        last_pid = l.split('|')[1]
    elif l.startswith('D|'):
        parse_D(l)
        last_pid = l.split('|')[4]
    elif l.startswith('S2|'):
        f = l.rstrip('\n').split('|')
        add_sources(f[1], [(x.split(':', 1)[1], 1) for x in f[2:] if ':' in x])
    elif l.startswith('S|'):
        f = l.rstrip('\n').split('|')
        if IDR.match(f[1]):
            cols = []
            for x in f[2:]:
                m = re.match(r'^(.*) x(\d+)$', x)
                cols.append((m.group(1), int(m.group(2))) if m else (x, 1))
            add_sources(f[1], cols)
        else:  # early format with full titles; belongs to the person on the line above
            cols = []
            for x in f[2:]:
                m = re.search(r'"([^"]+)"\s*$', x)
                if m:
                    cols.append((m.group(1), 1))
            add_sources(last_pid, cols)

# hand-written first batch (same schema, slightly different keys)
for fn in sorted(glob.glob(os.path.join(ROOT, 'private/batches/*.json'))):
    for pid, d in json.load(open(fn, encoding='utf-8')).items():
        p = people.setdefault(pid, blank(pid))
        p.update({k: d[k] for k in ('name', 'sex', 'lifespan', 'birth', 'christening', 'death', 'burial',
                                    'source_count', 'notes', 'life_sketch')})
        for k in ('birth', 'christening', 'death', 'burial'):
            if p[k]:
                p[k] = {'date': p[k].get('date'), 'place': p[k].get('place')}
        p['events'] = [dict(type=('Custom event' if e['type'].startswith('Custom') else e['type']),
                            **({'label': e['type'].split(': ', 1)[1]} if ': ' in e['type'] else {}),
                            date=e['date'], place=e['place']) for e in d['events']]
        p['spouses'] = d['spouses']
        p['parents_marriage'] = d.get('parents_marriage')
        p['parents'] = [{'id': x, 'name': None, 'lifespan': None, 'sex': None} for x in d['parents']]
        p['sources_page_read'] = True
        for s in d['sources']:
            m = re.search(r'"([^"]+)"\s*$', s['title'])
            c = m.group(1) if m else s['title']
            p['source_collections'][c] = p['source_collections'].get(c, 0) + 1

# living people: recorded from the pedigree view only (their detail pages were not opened)
living = json.load(open(os.path.join(ROOT, 'private/living.json'), encoding='utf-8'))
for pid, d in living.items():
    p = people.setdefault(pid, blank(pid))
    p.update(d)
    p['living'] = True
    p['visited'] = False

# fill parent names/sex from each parent's own record, add un-visited parents as stubs
for p in list(people.values()):
    for q in p['parents']:
        if q['id'] in people and people[q['id']]['name']:
            q['name'], q['lifespan'] = people[q['id']]['name'], people[q['id']]['lifespan']
            q['sex'] = people[q['id']]['sex']
        elif q['id'] not in people:
            s = blank(q['id'])
            s.update({'name': q['name'], 'lifespan': q['lifespan'],
                      'sex': {'M': 'Male', 'F': 'Female'}.get(q.get('sex'), 'Unknown'), 'visited': False})
            people[q['id']] = s
        if q.get('sex') in ('M', 'F'):
            q['sex'] = {'M': 'Male', 'F': 'Female'}[q['sex']]

# generations + ahnentafel-style path from the start person
START = json.load(open(os.path.join(ROOT, 'private/config.json'), encoding='utf-8'))['start_person_id']
for p in people.values():
    p['generation'] = None
    p['paths'] = []
queue = collections.deque([(START, 1, '')])
while queue:
    pid, g, path = queue.popleft()
    p = people[pid]
    if p['generation'] is None or g < p['generation']:
        p['generation'] = g
    p['paths'].append(path)
    for q in p['parents']:
        sx = people[q['id']]['sex']
        queue.append((q['id'], g + 1, path + ('F' if sx == 'Male' else 'M')))

for p in people.values():
    for q in p['parents']:
        if pid_child := p['id']:
            people[q['id']].setdefault('children_direct', [])
            if pid_child not in people[q['id']]['children_direct']:
                people[q['id']]['children_direct'].append(pid_child)
    p['record_types'] = sorted({collection_type(c) for c in p['source_collections']})
    y = re.findall(r'\d{4}', p['lifespan'] or '')
    p['birth_year'] = int(y[0]) if y and not (p['lifespan'] or '').startswith('–') else None
    p['death_year'] = int(y[1]) if len(y) > 1 else None
    for k in ('birth', 'death'):
        if p.get(k) and p[k].get('date'):
            yy = re.findall(r'\d{4}', p[k]['date'])
            if yy:
                p[k + '_year'] = int(yy[0])
    p.setdefault('living', False)

for pid, d in json.load(open(os.path.join(ROOT, 'private/overrides.json'), encoding='utf-8')).items():
    people[pid].update(d)
# keep only people connected to the start person
people = {k: v for k, v in people.items() if v['generation'] is not None}
json.dump(people, open(os.path.join(ROOT, 'private/people_full.json'), 'w', encoding='utf-8'),
          ensure_ascii=False, indent=1)
bygen = collections.Counter((p['generation'], p['visited']) for p in people.values())
print(len(people), 'people')
for (g, v), n in sorted(bygen.items()):
    print('gen', g, 'visited' if v else 'stub/unvisited', n)
