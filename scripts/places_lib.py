import os, re, json
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

def load_gazetteer():
    rows = []
    for l in open(os.path.join(ROOT, 'scripts/gazetteer.txt'), encoding='utf-8'):
        if l.startswith('#') or not l.strip():
            continue
        f = [x.strip() for x in l.rstrip('\n').split('|')]
        f += [''] * (6 - len(f))
        rows.append({'key': f[0], 'level': f[1], 'polity': f[2], 'query': f[3],
                     'patterns': [p.strip() for p in f[4].split(';') if p.strip()], 'note': f[5]})
    return rows

def match(place, rows):
    for r in rows:
        for p in r['patterns']:
            if p in place:
                return r
    return None

def all_places(P):
    """yield (person, kind, date, place) for every recorded place"""
    for p in P.values():
        for k in ('birth', 'christening', 'death', 'burial'):
            if p.get(k) and p[k].get('place'):
                yield p, k, p[k].get('date'), p[k]['place']
        for e in p['events']:
            if e.get('place'):
                yield p, e.get('label') or e['type'], e.get('date'), e['place']
        for s in p['spouses']:
            if s.get('marriage') and s['marriage'].get('place'):
                yield p, 'marriage', s['marriage'].get('date'), s['marriage']['place']
