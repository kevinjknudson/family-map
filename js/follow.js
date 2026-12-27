/* Follow a family: one person at a time, back to a parent or forward to a child. Uses window.familyMap from app.js. */
(function () {
  'use strict';
  var fm, box, layer, labels = [], trail = [], dir = null, line = null, research = { entries: {} }, gaps = {}, anim = null, settle = null, shown = null;
  var calm = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  function esc(s) { return fm.esc(s); }
  function P(id) { return fm.people[id]; }
  function clean(n) { return n.replace(/\([^)]*\)/g, ' ').replace(/"[^"]*"|“[^”]*”/g, ' ').replace(/\s+/g, ' ').trim(); }
  function first(p) { var w = clean(p.name).split(' '); return /^(lt|captain|capt|dr|rev)\.?$/i.test(w[0]) && w[1] ? w[1] : w[0]; }
  function yr(p) { return p.birth_year ? 'born ' + p.birth_year : 'birth year unknown'; }
  function pro(p, a, b, c) { return p.sex === 'Female' ? a : p.sex === 'Male' ? b : c; }

  /* ---------- places ---------- */
  function placeOf(e) { return e && e.place && e.place.place_id ? fm.places[e.place.place_id] : null; }
  function broad(pl) { return pl.confidence === 'country only' || (pl.confidence !== 'exact town' && !/County|län/.test(pl.modern_name)); }
  function town(pl) { return pl.modern_name.split(',')[0]; }
  function where(pl) { return pl.modern_name.replace(/, USA$/, '').replace(/^United States$/, 'the United States'); }
  function home(p) {
    var c = [p.birth, p.christening].map(placeOf).filter(function (x) { return x && x.confidence !== 'country only'; });
    return c[0] || null;
  }
  function anchor(p) { var s = stops(p); return home(p) || (s[0] && s[0].pl) || null; }
  /* The places in a life, in order: birth and death whenever they are placed, other events only at town or county level. */
  function stops(p) {
    var out = [];
    function add(e, what, rank) {
      var pl = placeOf(e); if (!pl || pl.confidence === 'country only') return;
      if (rank === 1 && (broad(pl) || !e.year || (p.death_year && e.year > p.death_year) || (p.birth_year && e.year < p.birth_year))) return;
      out.push({ pl: pl, year: e.year || (rank === 0 ? p.birth_year : rank === 2 ? p.death_year : null), what: what, rank: rank });
    }
    add(home(p) && placeOf(p.birth) ? p.birth : p.christening, placeOf(p.birth) && home(p) ? 'born' : 'christened', 0);
    var mid = [];
    (p.marriages || []).forEach(function (m) { mid.push([m, 'married']); });
    (p.events || []).forEach(function (e) {
      var t = e.label || e.type;
      if (e.type === 'Residence') mid.push([e, 'lived']);
      else if (/immigration|emigration/i.test(t)) mid.push([e, 'arrived']);
      else if (/draft registration/i.test(t)) mid.push([e, 'registered for the draft']);
    });
    mid.sort(function (a, b) { return (a[0].year || 0) - (b[0].year || 0); }).forEach(function (m) { add(m[0], m[1], 1); });
    add(p.death, 'died', 2);
    var merged = [];
    out.forEach(function (s) {
      var last = merged[merged.length - 1];
      if (last && last.pl.id === s.pl.id) { if (last.what.indexOf(s.what) < 0) { last.what.push(s.what); last.when[s.what] = s.year; } last.rank = Math.max(last.rank, s.rank) === 2 ? 2 : last.rank; last.to = s.year || last.to; }
      else { var w = {}; w[s.what] = s.year; merged.push({ pl: s.pl, year: s.year, to: s.year, what: [s.what], when: w, rank: s.rank }); }
    });
    return merged;
  }
  function miles(a, b) {
    var r = Math.PI / 180, x = Math.sin((b.lat - a.lat) * r / 2), y = Math.sin((b.lon - a.lon) * r / 2);
    return 3959 * 2 * Math.asin(Math.sqrt(x * x + Math.cos(a.lat * r) * Math.cos(b.lat * r) * y * y));
  }
  function far(m) { return (m > 1000 ? Math.round(m / 100) * 100 : m > 100 ? Math.round(m / 10) * 10 : Math.round(m / 5) * 5).toLocaleString('en-US'); }

  /* Never present a later home as a birthplace. */
  function origin(p) { var h = home(p), a = anchor(p); return yr(p) + (h ? ' in ' + town(h) : a ? ', later in ' + town(a) : ''); }

  /* ---------- family links ---------- */
  function parentsOf(p) { return p.parents.map(P).filter(Boolean); }
  function childrenOf(p) { return p.children_in_line.map(P).filter(Boolean); }
  function spousesOf(p) {
    var seen = {};
    return (p.marriages || []).filter(function (m) { var ok = m.in_direct_line && P(m.spouse_id) && !seen[m.spouse_id]; seen[m.spouse_id] = 1; return ok; }).map(function (m) { return P(m.spouse_id); });
  }
  function kinWord(q, k) { return k === 'parent' ? pro(q, 'mother', 'father', 'parent') : k === 'child' ? pro(q, 'daughter', 'son', 'child') : pro(q, 'wife', 'husband', 'spouse'); }

  /* ---------- the eight lines ---------- */
  function lines() {
    var at = {}, out = [];
    Object.keys(fm.people).forEach(function (id) { P(id).paths.forEach(function (x) { at[x] = P(id); }); });
    Object.keys(at).filter(function (x) { return /^[FM]{3}$/.test(x); }).sort().forEach(function (x) {
      var end = at[x], top = end, y = x, old = end;
      while (at[y]) { if (at[y].cataloged && at[y].birth_year) top = at[y]; y += 'F'; }
      Object.keys(at).forEach(function (z) {
        var q = at[z];
        if (z.indexOf(x) === 0 && q.cataloged && q.birth_year && q.birth_year < old.birth_year) old = q;
      });
      out.push({ path: x, name: clean(end.name).split(' ').pop(), end: end, top: top, old: old });
    });
    return out;
  }

  /* ---------- the story, built only from recorded facts ---------- */
  var MONTHS = { jan: 'January', feb: 'February', mar: 'March', apr: 'April', may: 'May', jun: 'June', jul: 'July', aug: 'August', sep: 'September', oct: 'October', nov: 'November', dec: 'December' };
  function when(e, year) {
    var d = e && e.date && e.date.replace(/\b(jan|feb|mar|apr|may|jun|jul|aug|sept?|oct|nov|dec)\b\.?/i, function (m) { return MONTHS[m.slice(0, 3).toLowerCase()]; }).replace(/^0/, '');
    if (!d) return year ? 'in ' + year : '';
    if (e.estimated || /about|abt|<|before|after|from|between|-/i.test(d)) return year ? 'about ' + year : '';
    return (/^\d{1,2} \w+ \d{4}$/.test(d) ? 'on ' : /^\w+ \d{4}$|^\d{4}$/.test(d) ? 'in ' : year ? 'in ' : '') + (/^\d{1,2} \w+ \d{4}$|^\w+ \d{4}$|^\d{4}$/.test(d) ? d : year || '');
  }
  function sentence(s) { s = s.replace(/\s+/g, ' ').replace(/ ,/g, ',').trim(); return s.charAt(0).toUpperCase() + s.slice(1) + '. '; }
  function story(p) {
    if (p.living) {
      var sp0 = spousesOf(p)[0], kid0 = childrenOf(p)[0], pl0 = (p.events || []).filter(function (e) { return e.type === 'Residence'; }).map(placeOf).filter(Boolean).pop() || home(p), w = [];
      if (pl0) w.push('lives in ' + where(pl0));
      if (sp0) w.push('is married to ' + clean(sp0.name));
      if (kid0) w.push('is ' + pro(p, 'the mother', 'the father', 'a parent') + ' of ' + first(kid0));
      return first(p) + ' is living, so this page keeps the details short. ' + (w.length ? clean(p.name) + ' ' + w.join(', ').replace(/, ([^,]*)$/, ' and $1') + '.' : '');
    }
    if (!p.cataloged) return 'Only a name' + (p.birth_year || p.death_year ? ' and years are' : ' is') + ' known here so far, taken from a child\'s page. This person\'s own page has not been read yet.';
    var n = first(p), he = pro(p, 'she', 'he', 'they'), his = pro(p, 'her', 'his', 'their'), was = he === 'they' ? 'were' : 'was', t = '';
    var bare = !p.birth_year && !p.death_year && !placeOf(p.birth) && !placeOf(p.death) && !placeOf(p.christening);
    if (bare) {
      var sp1 = spousesOf(p)[0], kid1 = childrenOf(p)[0], live = (p.events || []).map(placeOf).filter(Boolean)[0], u = [];
      if (live) u.push('lived in ' + where(live));
      if (sp1) u.push('was married to ' + clean(sp1.name));
      if (kid1) u.push('was ' + pro(p, 'the mother', 'the father', 'a parent') + ' of ' + first(kid1));
      return 'No dates or places are recorded for ' + clean(p.name) + ' yet. ' + (u.length ? he.charAt(0).toUpperCase() + he.slice(1) + ' ' + u.join(', ').replace(/, ([^,]*)$/, ' and $1') + '.' : '');
    }
    var b = placeOf(p.birth) ? p.birth : p.christening, bp = placeOf(b), then = b && b.place && b.place.country_then, chr = b && b === p.christening && !placeOf(p.birth);
    if (p.birth_year || bp) {
      t += sentence(n + ' was ' + (chr ? 'christened ' : 'born ') + when(chr ? b : p.birth, chr ? b.year : p.birth_year) + (bp ? ' in ' + where(bp) : ''));
      var us = /^United States \((.*)\)$/.exec(then || ''), col = /^British colonial America \((.*)\)$/.exec(then || '');
      if (us) t += sentence((/^before/.test(us[1]) ? 'this was ' : '') + us[1]);
      else if (col) t += sentence('this was then British colonial America');
      else if (then && bp && then !== 'United States' && then !== bp.modern_country && then !== 'Kingdom of ' + bp.modern_country) t += sentence('at the time this was ' + (/^(Kingdom of|Holy Roman|Kingdom|Duchy|Margraviate|United Kingdom|Grand Duchy)/.test(then) ? 'the ' : '') + then.replace(/ \(Holy Roman Empire\)$/, ', part of the Holy Roman Empire').replace(/ \((in union.*)\)$/, ', $1').replace(/^Further Austria.*/, 'Further Austria, a Habsburg territory in the Holy Roman Empire'));
      if (!bp) t += (p.living ? '' : sentence('the place is not recorded'));
    } else if (!p.living) t += 'No birth date or place is recorded for ' + n + '. ';
    var dated = [];
    var ms = (p.marriages || []).filter(function (m) { return m.year; });
    ms.slice(0, 2).forEach(function (m) {
      var age = p.birth_year ? m.year - p.birth_year : 0, mp = placeOf(m);
      dated.push([m.year, sentence(he + ' married ' + clean(m.spouse_name || 'someone whose name is not recorded') + ' ' + when(m, m.year) + (mp && !broad(mp) && (!bp || mp.id !== bp.id) ? ' in ' + where(mp) : '') + (age >= 15 && age < 90 ? ', aged about ' + age : ''))]);
    });
    var im = (p.events || []).filter(function (e) { return e.year && /^(immigration|emigration)/i.test(e.label || e.type); }).map(function (e) { return e.year; });
    if (im.length) {
      var lo = Math.min.apply(null, im), hi = Math.max.apply(null, im);
      dated.push([lo, lo === hi ? sentence((p.research ? 'a census records ' : 'the tree records ') + his + ' arrival in ' + lo) : sentence('the records give more than one year for ' + his + ' arrival, between ' + lo + ' and ' + hi)]);
    }
    dated.sort(function (a, b) { return a[0] - b[0]; }).forEach(function (x) { t += x[1]; });
    var dp = placeOf(p.death), known = {}, mids = [];
    if (bp) known[bp.id] = 1; if (dp) known[dp.id] = 1;
    stops(p).forEach(function (s) { if (s.what.indexOf('lived') >= 0 && !known[s.pl.id]) { known[s.pl.id] = 1; mids.push(town(s.pl) + ' (' + s.when.lived + ')'); } });
    if (mids.length) t += sentence((mids.length > 4 ? 'among other places, ' : '') + he + ' lived in ' + mids.slice(0, 4).join(', ').replace(/, ([^,]*)$/, ' and $1'));
    (p.events || []).filter(function (e) { return e.type === 'Military Service' && e.note; }).slice(0, 1).forEach(function (e) { t += 'Military service in the tree: ' + e.note.replace(/\.?$/, '. '); });
    if (p.death_year || dp) {
      var a = p.death_year && p.birth_year ? p.death_year - p.birth_year : 0;
      t += sentence(he + ' died ' + when(p.death, p.death_year) + (dp ? ' in ' + where(dp) : '') + (a > 0 ? ', aged about ' + a : ''));
    } else if (!p.living) t += 'No death date has been found. ';
    var c = childrenOf(p)[0], h = home(p), ch = c && home(c);
    if (c && h && ch && h.id !== ch.id && !broad(h) && !broad(ch) && miles(h, ch) >= 25)
      t += sentence(his + ' ' + kinWord(c, 'child') + ' ' + first(c) + ' was born ' + (c.birth_year ? 'in ' + c.birth_year + ' ' : '') + 'in ' + where(ch) + ', about ' + far(miles(h, ch)) + ' miles from ' + n + '\'s own birthplace');
    return t.replace('they was', 'they ' + was);
  }

  /* ---------- history, evidence, next steps ---------- */
  function sourcesHtml(ss) { return ss.map(function (s) { return '<a href="' + esc(s.url) + '" target="_blank" rel="noopener">' + esc(s.title) + '</a>, ' + esc(s.publisher); }).join('; '); }
  function history(p) {
    var seen = {}, rank = { 'recorded in the tree': 0, 'may explain': 1, 'lived through': 2 };
    trail.slice(0, -1).forEach(function (id) { (fm.context.links[id] || []).forEach(function (l) { seen[l.event] = 1; }); });
    var ls = (fm.context.links[p.id] || []).filter(function (l) { return fm.events[l.event]; }).slice().sort(function (a, b) {
      return rank[a.relation] - rank[b.relation] || (seen[a.event] || 0) - (seen[b.event] || 0);
    });
    if (!ls.length) return '';
    function one(l) {
      var e = fm.events[l.event], age = p.birth_year ? [Math.max(0, e.years[0] - p.birth_year), Math.min(e.years[1], p.death_year || 9999) - p.birth_year] : null;
      var tag = l.relation === 'may explain' ? 'A possible connection, not a finding. ' : l.relation === 'recorded in the tree' ? 'Recorded in the tree. ' : '';
      var note = l.relation === 'lived through' ? (age && age[1] >= age[0] && age[1] < 100 ? first(p) + (e.years[0] <= p.birth_year ? ' was born during these years' + (age[1] > 0 ? (p.death_year && p.death_year <= e.years[1] ? ' and died, aged about ' + age[1] + ', before they ended.' : ' and was about ' + age[1] + ' when they ended.') : '.') : age[0] === age[1] ? ' was about ' + age[0] + '.' : ' was about ' + age[0] + ' to ' + age[1] + ' during these years.') : '') : l.note;
      return '<div class="f-event"><h4>' + esc(e.title) + ' <span class="when">' + (e.years[0] === e.years[1] ? e.years[0] : e.years[0] + ' to ' + e.years[1]) + '</span></h4><p>' + esc(e.summary) + '</p>' +
        (note ? '<p><strong>' + tag + '</strong>' + esc(note) + '</p>' : '') + '<p class="src">Source: ' + sourcesHtml(e.sources) + '</p></div>';
    }
    return '<h3>What was going on</h3>' + one(ls[0]) + (ls.length > 1 ? '<details><summary>' + (ls.length - 1) + ' more from these years</summary>' + ls.slice(1).map(one).join('') + '</details>' : '');
  }
  var TAG = { family: ['thin', 'Family memory'], added: ['ok', 'Probable'], possible: ['thin', 'Possible'], 'ruled out': ['none', 'Ruled out'], detail: ['ok', 'New detail'] };
  function found(p) {
    var l = fm.findings[p.id] || []; if (!l.length) return '';
    return '<h3>What our research found</h3>' + l.map(function (f) {
      return '<p><span class="sure ' + TAG[f.status][0] + '">' + TAG[f.status][1] + '</span> <strong>' + esc(f.title) + '.</strong> ' + esc(f.text) + '</p><p class="src">Source: ' + sourcesHtml(f.sources) + '</p>';
    }).join('');
  }
  function region(p) {
    var evs = [p.birth, p.christening].concat(p.events || [], [p.death]);
    for (var i = 0; i < evs.length; i++) {
      var pl = placeOf(evs[i]); if (!pl) continue;
      var s = (evs[i].place.country_then || '') + ' ' + pl.modern_country;
      if (/Norway/.test(s)) return 'norway';
      if (/Ireland/.test(pl.modern_country) || /Northern Ireland|, Ireland/.test(pl.modern_name)) return 'ireland';
      if (/Sweden/.test(s)) return 'sweden';
      if (/Ital|Sicil/.test(s)) return 'sicily';
      if (/German/.test(pl.modern_country)) return 'germany';
      if (/United States/.test(pl.modern_country)) return 'us';
      return null;
    }
    return null;
  }
  function evidence(p) {
    var h = '<h3>How sure is this?</h3><p>', n = p.source_count, tag;
    if (!p.cataloged || p.living) return '';
    if (p.research) h = '';
    else if (!n) h += '<span class="sure none">Tree only</span> No record is attached to ' + esc(first(p)) + ' on FamilySearch. Treat everything here as unproven.';
    else {
      tag = n < 3 ? ['thin', 'Thin'] : ['ok', 'Has records'];
      h += '<span class="sure ' + tag[0] + '">' + tag[1] + '</span> ' + n + (n === 1 ? ' record is' : ' records are') + ' attached on FamilySearch. This site has not checked them one by one.';
    }
    if (!p.research) h += '</p>';
    h += found(p);
    var g = (gaps[p.id] || []);
    if (g.length) h += '<ul>' + g.map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ul>';
    var ps = p.parents.length, r = ps < 2 && research.entries[region(p)];
    if (ps < 2) {
      h += '<h3>Where the trail goes cold</h3><p>' + (ps ? 'Only one parent is' : 'No parents are') + ' known for ' + esc(first(p)) + '.</p>';
      if (r) h += '<p><strong>Where to look next: ' + esc(r.title) + '.</strong> ' + esc(r.text) + '</p><p class="src">Source: ' + sourcesHtml(r.sources) + '</p>';
    }
    return h;
  }

  /* ---------- drawing ---------- */
  function curve(a, b) {
    var out = [], dx = b.lon - a.lon, dy = b.lat - a.lat, cx = (a.lon + b.lon) / 2 - dy * 0.14, cy = (a.lat + b.lat) / 2 + Math.abs(dx) * 0.14;
    for (var i = 0; i <= 40; i++) { var t = i / 40, u = 1 - t; out.push([u * u * a.lat + 2 * u * t * cy + t * t * b.lat, u * u * a.lon + 2 * u * t * cx + t * t * b.lon]); }
    return out;
  }
  function pin(pl, cls, text, pri, go) {
    var m = L.marker([pl.lat, pl.lon], { icon: L.divIcon({ className: 'f-pin ' + cls, iconSize: [18, 18] }), keyboard: !!go, title: text, zIndexOffset: pri * 100, alt: text }).addTo(layer);
    m.bindTooltip(esc(text), { permanent: true, direction: 'right', offset: [10, 0], className: 'f-label ' + cls });
    if (go) m.on('click', go);
    labels.push({ m: m, pri: pri });
  }
  /* Labels move to whichever side is free, and hide when there is no room. */
  function tidy() {
    if (fm.state.view !== 'follow') return;
    var size = fm.map.getSize(), used = [], host = fm.map.getContainer().getBoundingClientRect();
    labels.forEach(function (l) { var q = fm.map.latLngToContainerPoint(l.m.getLatLng()); used.push([q.x - 8, q.y - 8, q.x + 8, q.y + 8, l]); });
    labels.slice().sort(function (a, b) { return b.pri - a.pri; }).forEach(function (l) {
      var tt = l.m.getTooltip(), el = tt && tt.getElement(); if (!el) return;
      var opts = [['right', [10, 0]], ['left', [-10, 0]], ['top', [0, -10]], ['bottom', [0, 10]]];
      for (var i = 0; i < opts.length; i++) {
        tt.options.direction = opts[i][0]; tt.options.offset = L.point(opts[i][1]); tt.update();
        var r = el.getBoundingClientRect(), b = [r.left - host.left, r.top - host.top, r.right - host.left, r.bottom - host.top];
        if (b[0] < 2 || b[1] < 2 || b[2] > size.x - 2 || b[3] > size.y - 2) continue;
        if (used.some(function (u) { return u[4] !== l && b[0] < u[2] && b[2] > u[0] && b[1] < u[3] && b[3] > u[1]; })) continue;
        used.push(b.concat([l])); return;
      }
      el.style.visibility = 'hidden';
    });
  }
  function draw(p, from) {
    clearTimeout(settle);
    if (anim) { cancelAnimationFrame(anim); anim = null; }
    layer.clearLayers(); labels = [];
    var pts = [], prev = null, i;
    for (i = 0; i < trail.length; i++) {
      var a = anchor(P(trail[i])); if (!a) continue;
      if (prev && prev.id !== a.id && i < trail.length - 1) L.polyline(curve(prev, a), { color: '#5d7177', weight: 2, opacity: 0.55, dashArray: '2 6', interactive: false }).addTo(layer);
      prev = a;
    }
    var ss = stops(p), seen = {}, last = null;
    ss.forEach(function (s) {
      if (last) L.polyline([[last.lat, last.lon], [s.pl.lat, s.pl.lon]], { color: '#b3261e', weight: 3, opacity: 0.85, interactive: false }).addTo(layer);
      last = s.pl; pts.push([s.pl.lat, s.pl.lon]);
      var k = seen[s.pl.id] = seen[s.pl.id] || { pl: s.pl, rank: 1, words: [] };
      if (s.rank !== 1) k.rank = s.rank === 0 ? 0 : k.rank === 0 ? 0 : 2;
      s.what.forEach(function (w) {
        var y = w === 'born' || w === 'christened' ? p.birth_year : w === 'died' ? p.death_year : s.when[w];
        var x = w + (y ? ' ' + y : ''); if (k.words.indexOf(x) < 0 && k.words.length < 3) k.words.push(x);
      });
    });
    Object.keys(seen).forEach(function (id) {
      var k = seen[id], main = k.words.filter(function (w) { return !/^lived|^registered/.test(w); });
      pin(k.pl, k.rank === 1 ? 'mid' : 'main', town(k.pl) + ': ' + (main.length ? main : k.words.slice(0, 1)).join(', '), k.rank === 1 ? 2 : 6);
    });
    var ghosts = parentsOf(p).map(function (q) { return [q, 'parent']; }).concat(childrenOf(p).map(function (q) { return [q, 'child']; })), byPlace = {};
    ghosts.forEach(function (g) {
      var pl = anchor(g[0]); if (!pl || seen[pl.id]) return;
      (byPlace[pl.id] = byPlace[pl.id] || { pl: pl, l: [] }).l.push(g);
    });
    Object.keys(byPlace).forEach(function (id) {
      var b = byPlace[id], k = b.l[0][1];
      pin(b.pl, k === 'parent' ? 'back' : 'ahead', b.l.map(function (g) { var w = kinWord(g[0], g[1]); return w.charAt(0).toUpperCase() + w.slice(1) + ' ' + first(g[0]); }).join(' and ') + ', ' + town(b.pl), 4,
        function () { go(b.l[0][0].id, k === 'parent' ? 'up' : 'down'); });
    });
    var here = anchor(p), was = from && P(from) && anchor(P(from));
    if (!pts.length && here) pts.push([here.lat, here.lon]);
    var moved = here && was && here.id !== was.id, own = pts.length ? L.latLngBounds(pts) : null, b = own;
    if (moved) {
      var path = curve(was, here), leg = L.polyline(calm ? path : [path[0]], { color: '#c98a00', weight: 4, opacity: 0.95, interactive: false }).addTo(layer);
      if (!calm) b = L.latLngBounds(pts.concat([[was.lat, was.lon]]));
      if (!calm) {
        var t0 = null, step = function (t) { t0 = t0 || t; var k = Math.min(1, (t - t0) / 1300); leg.setLatLngs(path.slice(0, 1 + Math.round(k * 40))); anim = k < 1 ? requestAnimationFrame(step) : null; };
        anim = requestAnimationFrame(step);
      }
    }
    var fit = function (x) { fm.map.fitBounds(x.pad(0.25), { maxZoom: 9, padding: [24, 24], animate: !calm }); };
    if (b) fit(b);
    /* Show the move first, then settle on the places in this person's own life. */
    if (b !== own) settle = setTimeout(function () { if (fm.state.view === 'follow' && shown === p.id) fit(own); }, 2600);
    tidy();
  }

  /* ---------- cards ---------- */
  function choice(q, kind, main) {
    var w = kinWord(q, kind);
    return '<button type="button" class="f-go ' + kind + (main ? ' primary' : '') + '" data-follow="' + esc(q.id) + '" data-dir="' + (kind === 'parent' ? 'up' : kind === 'child' ? 'down' : 'across') + '">' +
      '<span class="f-kin">' + (kind === 'parent' ? 'Back to ' : kind === 'child' ? 'On to ' : 'Cross to ') + pro(p0, 'her', 'his', 'the') + ' ' + w + '</span><strong>' + esc(clean(q.name)) + '</strong><small>' + esc(origin(q)) + '</small></button>';
  }
  var p0 = null;
  function card(p) {
    p0 = p;
    var ps = parentsOf(p).sort(function (a, b) { return a.sex === 'Female' ? 1 : b.sex === 'Female' ? -1 : 0; }), cs = childrenOf(p), ms = spousesOf(p), h;
    h = '<div class="f-scroll"><div class="f-top"><button type="button" class="linkbtn" id="f-back">' + (trail.length > 1 ? 'Back to ' + esc(first(P(trail[trail.length - 2]))) : 'Back to the family tree') + '</button>' +
      (trail.length > 1 ? '<button type="button" class="linkbtn" id="f-restart">Back to the family tree</button>' : '') + '</div>';
    h += '<h2 tabindex="-1" id="f-name">' + esc(p.name) + '</h2><p class="f-life">' + esc(p.lifespan) + '. ' + (p.generation === 1 ? '' : (fm.sideOf(p) ? 'On Cathleen\'s side of the family.' : 'One of the ' + esc(fm.genName(p.generation)) + '.')) + '</p>';
    h += '<p class="f-story">' + esc(story(p)) + '</p>';
    if (!anchor(p) && p.cataloged && !p.living) h += '<p class="note">The tree gives no place exact enough to map for ' + esc(first(p)) + '.</p>';
    h += history(p) + evidence(p);
    if (p.generation === 1) h += '';
    else if (!cs.length) h += '<h3>The end of the public story</h3><p>The generations after ' + esc(first(p)) + ' include living people, so they are left out. Go back in time from here, or start another line.</p>';
    if (trail.length > 1) h += '<h3>Your path so far</h3><ol class="f-trail">' + trail.map(function (id, i) { return '<li>' + (i === trail.length - 1 ? '<strong>' + esc(clean(P(id).name)) + '</strong>' : '<button type="button" class="linkbtn" data-jump="' + i + '">' + esc(clean(P(id).name)) + '</button>') + ' <small>' + esc(yr(P(id))) + '</small></li>'; }).join('') + '</ol>';
    h += '<p><button type="button" class="linkbtn" data-person="' + esc(p.id) + '">Every recorded fact about ' + esc(first(p)) + '</button></p></div>';
    h += '<nav class="f-choices" aria-label="Where to go next">' + ps.map(function (q) { return choice(q, 'parent', dir === 'up' && ps.length === 1); }).join('') +
      cs.map(function (q) { return choice(q, 'child', dir === 'down'); }).join('') + ms.map(function (q) { return choice(q, 'spouse'); }).join('') + '</nav>';
    return h;
  }
  function start() {
    clearTimeout(settle); fm.map.stop(); if (anim) { cancelAnimationFrame(anim); anim = null; }
    trail = []; dir = null; shown = null; layer.clearLayers(); labels = [];
    var ls = lines(), pts = [], h = '<div class="f-scroll"><h2 tabindex="-1" id="f-name">Follow one family through time</h2><p>Pick a family. You start with its oldest known ancestor by that name and move forward one life at a time, or turn back to a mother or father whenever you like.</p><ul class="f-lines">';
    ls.forEach(function (l) {
      var a = anchor(l.top); if (a) { pts.push([a.lat, a.lon]); pin(a, 'main', l.name + ', ' + l.top.birth_year, 5, function () { begin(l.top.id, 'down'); }); }
      h += '<li><button type="button" class="f-line" data-begin="' + esc(l.top.id) + '" data-dir="down"><strong>' + esc(l.name) + '</strong><span>From ' + esc(clean(l.top.name)) + ', ' + esc(origin(l.top)) + '</span></button>' +
        (l.old.id !== l.top.id ? '<button type="button" class="linkbtn f-old" data-begin="' + esc(l.old.id) + '" data-dir="down">Or the oldest on this side: ' + esc(clean(l.old.name)) + ', ' + l.old.birth_year + '</button>' : '') + '</li>';
    });
    h += '</ul><h3>Or start near today and go back</h3><p class="f-near">' + Object.keys(fm.people).filter(function (id) { return P(id).generation === 3; }).map(function (id) {
      return '<button type="button" class="linkbtn" data-begin="' + esc(id) + '" data-dir="up">' + esc(clean(P(id).name)) + '</button> <small>' + esc(yr(P(id))) + '</small>'; }).join('<br>') + '</p>';
    h += '<h3><label for="f-find">Or find someone</label></h3><input type="search" id="f-find" placeholder="Type a name" autocomplete="off"><ul id="f-found" class="people-list"></ul>';
    if (fm.tours.length) h += '<h3>Or take a guided tour</h3><p class="f-near">' + fm.tours.map(function (t) { return '<button type="button" class="linkbtn" data-tour="' + esc(t.id) + '">' + esc(t.title) + '</button>'; }).join('<br>') + '</p>';
    box.innerHTML = h + '</div>';
    if (fm.state.view === 'follow' && pts.length) { fm.map.fitBounds(L.latLngBounds(pts).pad(0.12), { animate: false }); tidy(); }
  }
  function show(id, focus) {
    var from = shown; shown = id;
    box.innerHTML = card(P(id));
    box.querySelector('.f-scroll').scrollTop = 0;
    draw(P(id), from !== id ? from : null);
    if (focus) document.getElementById('f-name').focus({ preventScroll: true });
  }
  function setHash(id) { var h = id ? '#follow=' + id : location.pathname + location.search; if (id ? location.hash !== h : location.hash) history_.pushState(null, '', h); }
  var history_ = window.history;
  function go(id, d) {
    if (!P(id)) return;
    var k = trail.indexOf(id);
    if (k >= 0) trail = trail.slice(0, k + 1); else trail.push(id);
    if (d === 'up' || d === 'down') dir = d;
    setHash(id); show(id, true);
  }
  function begin(id, d) {
    if (!P(id)) return;
    trail = []; shown = null; dir = d || null;
    if (fm.state.view !== 'follow') fm.setView('follow');
    go(id, d);
  }
  function restart() { trail = []; shown = null; setHash(null); fm.setView('home'); document.getElementById('view-home').focus({ preventScroll: true }); }
  function fromUrl() {
    var m = /^#follow=([A-Z0-9-]+)$/.exec(location.hash);
    if (m && P(m[1])) {
      if (fm.state.view !== 'follow') fm.setView('follow');
      if (shown === m[1]) return;
      var k = trail.indexOf(m[1]); var q = P(trail[trail.length - 1]);
      if (k >= 0) trail = trail.slice(0, k + 1);
      else if (q && [].concat(parentsOf(q), childrenOf(q), spousesOf(q)).indexOf(P(m[1])) >= 0) trail.push(m[1]);
      else { trail = [m[1]]; shown = null; }
      show(m[1], true);
    } else if (shown) { trail = []; shown = null; }
  }

  function init() {
    fm = window.familyMap; window.familyLines = lines; window.followFrom = begin; box = document.getElementById('follow'); layer = L.layerGroup();
    ['mousedown', 'touchstart', 'wheel'].forEach(function (n) { fm.map.getContainer().addEventListener(n, function () { clearTimeout(settle); }, { passive: true }); });
    fm.map.on('zoomend moveend', function () { if (fm.state.view === 'follow') tidy(); });
    box.addEventListener('click', function (e) {
      var b = e.target.closest('button'); if (!b) return;
      if (b.dataset.follow) go(b.dataset.follow, b.dataset.dir);
      else if (b.dataset.begin) begin(b.dataset.begin, b.dataset.dir);
      else if (b.dataset.jump) go(trail[+b.dataset.jump]);
      else if (b.dataset.tour) fm.startTour(b.dataset.tour);
      else if (b.id === 'f-restart') restart();
      else if (b.id === 'f-back') { if (trail.length > 1) go(trail[trail.length - 2]); else restart(); }
    });
    box.addEventListener('input', function (e) {
      if (e.target.id !== 'f-find') return;
      var q = e.target.value.trim().toLowerCase(), hit = q ? Object.keys(fm.people).map(P).filter(function (p) { return p.name.toLowerCase().indexOf(q) >= 0; }).slice(0, 20) : [];
      document.getElementById('f-found').innerHTML = hit.map(function (p) { return '<li><button type="button" data-begin="' + esc(p.id) + '">' + esc(p.name) + ' <small>' + esc(p.lifespan) + '</small></button></li>'; }).join('') || (q ? '<li><small>No one matches. Check the spelling.</small></li>' : '');
    });
    document.addEventListener('click', function (e) { var b = e.target.closest('[data-start-follow]'); if (b) { fm.closePanel(); begin(b.dataset.startFollow); } });
    fm.onView(function (v) {
      if (v !== 'follow') { fm.map.removeLayer(layer); return; }
      layer.addTo(fm.map);
      if (shown) draw(P(shown)); else start();
    });
    window.addEventListener('popstate', fromUrl); window.addEventListener('hashchange', fromUrl);
    var get = function (u) { return fetch(u).then(function (r) { return r.ok ? r.json() : null; }).catch(function () { return null; }); };
    Promise.all([get('data/research.json'), get('data/gaps.json')]).then(function (d) {
      if (d[0]) research = d[0];
      if (d[1]) ['conflicts', 'notes', 'places', 'missing'].forEach(function (k) { (d[1].gaps[k] || []).forEach(function (x) { (gaps[x.id] = gaps[x.id] || []).push(x.text); }); });
      if (/^#person=/.test(location.hash)) return;
      if (shown) show(shown);
      if (/^#follow=/.test(location.hash)) fromUrl();
    });
  }
  if (window.familyMap) init(); else document.addEventListener('familymap-ready', init);
})();
