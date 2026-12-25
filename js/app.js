/* Family map. Plain JavaScript, no build step. Data comes from data/*.json. */
(function () {
  'use strict';
  var GEN_COLORS = ['#440154', '#46327e', '#365c8d', '#277f8e', '#1fa187', '#4ac16d', '#a0da39', '#fde725', '#ffd9a0', '#ffb3c1'];
  var GEN_NAMES = { 3: 'grandparents', 4: 'great-grandparents' };
  var $ = function (id) { return document.getElementById(id); };
  var esc = function (s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  };
  var people, places, context, eventsById = {}, gens = [], map, layer, lineLayer, hiLayer, renderer;
  var state = { mode: 'all', year: 1850, hidden: {}, side: 'all', branch: 'all', lines: false, approx: true, country: false, selected: null, focus: null, view: 'home' };
  var lastFocus = null, timer = null, tours = [], tour = null, hooks = [], viewHooks = [];

  function sideOf(p) { return p.paths.length && p.paths[0].charAt(0) === '+' ? 'married-in' : ''; }
  function genName(g, p) { if (p && sideOf(p)) return g === 1 ? 'married into the family' : g === 2 ? 'parents-in-law' : g === 3 ? 'grandparents of the spouse' : 'ancestors of the spouse';
    if (g === 1) return 'youngest generation'; if (g === 2) return 'parents'; var n = g - 3; return GEN_NAMES[g] || n + (n === 2 ? 'nd' : n === 3 ? 'rd' : 'th') + ' great-grandparents'; }
  function color(g) { return g < 3 ? (g === 1 ? '#8a2f5b' : '#b3598a') : GEN_COLORS[(g - 3) % GEN_COLORS.length]; }
  function swatch(g) { return '<span class="sw" style="background:' + color(g) + '"></span>'; }

  /* ---------- data helpers ---------- */
  function pointsOf(p) {
    if (p._pts) return p._pts;
    var out = [];
    function add(e, kind, label) {
      if (!e || !e.place || !e.place.place_id || !places[e.place.place_id]) return;
      out.push({ year: e.year || null, date: e.date || null, kind: kind, label: label, place: e.place.place_id,
        recorded: e.place.recorded, then: e.place.country_then || null });
    }
    add(p.birth, 'birth', 'Born');
    add(p.christening, 'christening', 'Christened');
    (p.marriages || []).forEach(function (m) { add(m, 'marriage', 'Married ' + (m.spouse_name || '')); });
    (p.events || []).forEach(function (e) { add(e, 'event', e.label || e.type); });
    add(p.death, 'death', 'Died');
    add(p.burial, 'burial', 'Buried');
    p._pts = out;
    return out;
  }
  function personVisible(p) {
    if (state.hidden[p.generation]) return false;
    if (state.side !== 'all' && p.sides.indexOf(state.side) < 0) return false;
    if (state.branch !== 'all' && p.branches.indexOf(state.branch) < 0) return false;
    return true;
  }
  function placeVisible(pl) {
    if (pl.confidence === 'exact town') return true;
    if (pl.confidence === 'county or region') return state.approx;
    return state.country;
  }
  function lastYear(p) {
    if (p.living) return { y: new Date().getFullYear(), sure: true };
    if (p.death_year) return { y: p.death_year, sure: true };
    var ys = pointsOf(p).map(function (x) { return x.year; }).filter(Boolean);
    var last = ys.length ? Math.max.apply(null, ys) : p.birth_year;
    return { y: Math.max(last, p.birth_year + 60), sure: false };
  }
  function whereIn(p, year) {
    var pts = pointsOf(p).filter(function (x) { return x.year; }).sort(function (a, b) { return a.year - b.year; });
    if (!pts.length) return null;
    var best = null;
    pts.forEach(function (x) {
      if (x.year > year) return;
      if (best && best.year === x.year && places[best.place].confidence === 'exact town' && places[x.place].confidence !== 'exact town') return;
      best = x;
    });
    return best || pts[0];
  }

  /* ---------- drawing ---------- */
  function offsetLatLng(pl, i) {
    if (i === 0) return L.latLng(pl.lat, pl.lon);
    var r = 9 * Math.sqrt(i), a = i * 2.39996;
    var pt = map.latLngToLayerPoint([pl.lat, pl.lon]);
    return map.layerPointToLatLng(L.point(pt.x + r * Math.cos(a), pt.y + r * Math.sin(a)));
  }
  function dot(latlng, p, pl, opts) {
    var exact = pl.confidence === 'exact town';
    var dim = state.focus && !state.focus[p.id];
    return L.circleMarker(latlng, Object.assign({
      renderer: renderer, radius: dim ? 5 : 6.5, color: '#14262e', weight: dim ? 0.5 : (state.focus ? 2.4 : 1.2), opacity: dim ? 0.3 : 1,
      fillColor: color(p.generation), fillOpacity: dim ? 0.12 : (exact ? 0.95 : 0.4), dashArray: exact ? null : '3 3'
    }, opts || {}));
  }
  function popupHtml(p, pl, rows, heading) {
    var h = '<h3>' + esc(heading || pl.modern_name) + '</h3>';
    if (pl.confidence !== 'exact town') h += '<p class="then">Placed at the ' + esc(pl.confidence.replace(' only', '')) + ' level, not an exact spot.</p>';
    h += '<ul>' + rows.map(function (r) { return '<li>' + r + '</li>'; }).join('') + '</ul>';
    h += '<p><button type="button" class="linkbtn" data-person="' + esc(p.id) + '">Open ' + esc(p.name) + '</button></p>';
    return h;
  }
  function curve(a, b) {
    var dx = b[1] - a[1], dy = b[0] - a[0], k = 0.14, out = [];
    var c = [(a[0] + b[0]) / 2 - dx * k, (a[1] + b[1]) / 2 + dy * k];
    for (var i = 0; i <= 20; i++) {
      var t = i / 20, u = 1 - t;
      out.push([u * u * a[0] + 2 * u * t * c[0] + t * t * b[0], u * u * a[1] + 2 * u * t * c[1] + t * t * b[1]]);
    }
    return out;
  }
  /* Dots that would overlap at this zoom are drawn as one ring, split by generation, with the number of people inside. */
  function cluster(items) {
    var cells = [], R = 46;
    items.forEach(function (it) {
      it.pt = map.latLngToLayerPoint([it.pl.lat, it.pl.lon]);
      var c = null;
      cells.some(function (x) { if (Math.abs(x.pt.x - it.pt.x) < R && Math.abs(x.pt.y - it.pt.y) < R) { c = x; return true; } return false; });
      if (!c) { c = { pt: it.pt, items: [], people: {}, places: {} }; cells.push(c); }
      c.items.push(it); c.people[it.p.id] = it; c.places[it.pl.id] = it.pl;
    });
    cells.forEach(function (c) {
      var ids = Object.keys(c.people), pls = Object.keys(c.places);
      if (ids.length === 1) {
        pls.forEach(function (k) { var it = c.items.filter(function (x) { return x.pl.id === k; })[0]; dot([it.pl.lat, it.pl.lon], it.p, it.pl).bindPopup(popupHtml(it.p, it.pl, it.rows, it.heading)).addTo(layer); });
        return;
      }
      var lat = 0, lon = 0, by = {}, at = 0, stops = [];
      pls.forEach(function (k) { lat += c.places[k].lat / pls.length; lon += c.places[k].lon / pls.length; });
      ids.forEach(function (id) { by[people[id].generation] = (by[people[id].generation] || 0) + 1; });
      Object.keys(by).forEach(function (g) { var e = at + 360 * by[g] / ids.length; stops.push(color(+g) + ' ' + at + 'deg ' + e + 'deg'); at = e; });
      var d = Math.round(Math.min(58, 24 + 5 * Math.sqrt(ids.length))), names = pls.map(function (k) { return c.places[k].modern_name.split(',')[0]; });
      var title = names.slice(0, 2).join(', ') + (names.length > 2 ? ' and ' + (names.length - 2) + ' more places' : '');
      var h = '<h3>' + esc(title) + '</h3><p class="then">' + ids.length + ' people</p><ul>' + ids.map(function (id) { return people[id]; }).sort(function (a, b) { return (a.birth_year || 0) - (b.birth_year || 0); })
        .map(function (p) { return '<li>' + swatch(p.generation) + ' <button type="button" class="linkbtn" data-person="' + esc(p.id) + '">' + esc(p.name) + '</button> <small>' + esc(p.lifespan) + '</small></li>'; }).join('') + '</ul>' +
        (pls.length > 1 && map.getZoom() < 12 ? '<p><button type="button" class="linkbtn" data-zoom="' + pls.join(' ') + '">Zoom in to separate these places</button></p>' : '');
      L.marker([lat, lon], { icon: L.divIcon({ className: 'cluster', iconSize: [d, d], html: '<span style="background:conic-gradient(' + stops.join(',') + ')"><b>' + ids.length + '</b></span>' }), title: title + ': ' + ids.length + ' people', alt: title + ': ' + ids.length + ' people' })
        .bindPopup(h, { maxWidth: 280 }).addTo(layer);
    });
  }
  function render() {
    layer.clearLayers(); lineLayer.clearLayers();
    if (state.view === 'follow' || state.view === 'home') { hiLayer.clearLayers(); hooks.forEach(function (f) { f(); }); return; }
    var items = [], seenAt = {}, alive = 0, byCountry = {};
    Object.keys(people).forEach(function (id) {
      var p = people[id];
      if (!personVisible(p) || (state.focus && !state.focus[id])) return;
      if (state.mode === 'year') {
        if (!p.cataloged || !p.birth_year || p.birth_year > state.year) return;
        var end = lastYear(p);
        if (state.year > end.y) return;
        var w = whereIn(p, state.year);
        if (!w) return;
        alive++;
        var pl = places[w.place];
        byCountry[pl.modern_country] = (byCountry[pl.modern_country] || 0) + 1;
        if (!placeVisible(pl)) return;
        seenAt[id] = 1;
        items.push({ p: p, pl: pl, heading: p.name + ' in ' + state.year, rows: [esc(w.label) + (w.date ? ', ' + esc(w.date) : '') + ': ' + esc(w.recorded),
          'About ' + (state.year - p.birth_year) + ' years old in ' + state.year + (end.sure ? '' : ' (death date not recorded, so this is a guess that they were still alive)')] });
      } else {
        var groups = {};
        pointsOf(p).forEach(function (x) { (groups[x.place] = groups[x.place] || []).push(x); });
        Object.keys(groups).forEach(function (pid) {
          var pl = places[pid];
          if (!placeVisible(pl)) return;
          seenAt[id] = 1;
          items.push({ p: p, pl: pl, heading: p.name + ' at ' + pl.modern_name.split(',')[0], rows: groups[pid].map(function (x) { return esc(x.label) + (x.date ? ', ' + esc(x.date) : ''); }) });
        });
      }
    });
    if (state.focus) {
      var per = {};
      items.forEach(function (it) { var n = per[it.pl.id] = (per[it.pl.id] || 0) + 1; dot(offsetLatLng(it.pl, n - 1), it.p, it.pl).bindPopup(popupHtml(it.p, it.pl, it.rows, it.heading)).addTo(layer); });
    } else cluster(items);
    if (state.lines || state.focus) {
      Object.keys(people).forEach(function (id) {
        var c = people[id];
        if (!personVisible(c) || (state.focus && !state.focus[id]) || !c.birth || !c.birth.place || !c.birth.place.place_id) return;
        if (state.mode === 'year' && (!c.birth_year || c.birth_year > state.year)) return;
        var cp = places[c.birth.place.place_id];
        if (!cp || !placeVisible(cp)) return;
        c.parents.forEach(function (pid) {
          var par = people[pid];
          if (state.focus && !state.focus[pid]) return;
          if (!par || !par.birth || !par.birth.place || !par.birth.place.place_id) return;
          var pp = places[par.birth.place.place_id];
          if (!pp || !placeVisible(pp) || pp.id === cp.id) return;
          var text = '<h3>' + esc(par.name) + ' to ' + esc(c.name) + '</h3><p>' + esc(par.name) + ' was born at ' + esc(pp.modern_name) +
            (par.birth.year ? ' (' + par.birth.year + ')' : '') + '. ' + (par.sex === 'Female' ? 'Her' : 'His') + ' child ' + esc(c.name) + ' was born at ' +
            esc(cp.modern_name) + (c.birth.year ? ' (' + c.birth.year + ')' : '') + '.</p><p><button type="button" class="linkbtn" data-person="' + esc(c.id) + '">Open ' + esc(c.name) + '</button></p>';
          L.polyline(curve([pp.lat, pp.lon], [cp.lat, cp.lon]), { renderer: renderer, color: color(c.generation), weight: 2.2, opacity: 0.6 })
            .bindPopup(text).addTo(lineLayer);
          L.circleMarker([cp.lat, cp.lon], { renderer: renderer, radius: 2.5, color: '#14262e', weight: 1, fillColor: '#fff', fillOpacity: 1, interactive: false }).addTo(lineLayer);
        });
      });
    }
    highlight();
    hooks.forEach(function (f) { f(); });
    var tl = document.querySelector('.timeline');
    tl.classList.toggle('off', state.mode !== 'year');
    if (state.mode === 'year') {
      var parts = Object.keys(byCountry).sort(function (a, b) { return byCountry[b] - byCountry[a]; })
        .map(function (k) { return byCountry[k] + ' in ' + (k === 'United States' ? 'the United States' : k === 'United Kingdom' ? 'the United Kingdom' : k); });
      $('year-summary').textContent = alive ? 'In ' + state.year + ', ' + alive + (alive === 1 ? ' ancestor in this view was alive' : ' ancestors in this view were alive') +
        (parts.length ? ': ' + parts.join(', ') + ' (by present-day borders).' : '.') : 'No one in this view is recorded as alive in ' + state.year + '.';
      $('mode-hint').textContent = 'Each person appears once, at the last place the tree records for them up to that year.';
    } else {
      $('year-summary').textContent = 'Move the slider or press Play to see who was alive, and where, in a given year.';
      $('mode-hint').textContent = Object.keys(seenAt).length + ' people. A ring gathers everyone close together, with the number inside; select it for their names, or zoom in to split it up.';
    }
  }
  function highlight() {
    hiLayer.clearLayers();
    var p = state.selected && people[state.selected];
    if (!p) return;
    var seen = {};
    pointsOf(p).forEach(function (x) {
      if (seen[x.place]) return; seen[x.place] = 1;
      var pl = places[x.place];
      L.circleMarker([pl.lat, pl.lon], { renderer: renderer, radius: 13, color: '#b3261e', weight: 3, fill: false, interactive: false }).addTo(hiLayer);
    });
  }

  /* ---------- person panel ---------- */
  function placeLine(e) {
    if (!e) return '<em>not recorded</em>';
    var bits = [];
    if (e.date) bits.push(esc(e.date) + (e.estimated ? ' (estimate)' : ''));
    if (e.place) {
      bits.push(esc(e.place.recorded));
    } else if (e.note) { bits.push(esc(e.note)); }
    var h = bits.join(', ') || '<em>not recorded</em>';
    if (e.place) {
      var pl = e.place.place_id && places[e.place.place_id];
      var extra = [];
      if (e.place.country_then) extra.push('Then: ' + esc(e.place.country_then));
      if (pl) extra.push('On the map: ' + esc(pl.modern_name) + ' (' + esc(pl.confidence) + ')');
      else if (!e.place.not_a_place) extra.push('Not on the map' + (e.place.note ? ': ' + esc(e.place.note) : ''));
      if (extra.length) h += '<span class="then">' + extra.join('. ') + '</span>';
    }
    return h;
  }
  function personBtn(id) {
    var q = people[id];
    return q ? '<button type="button" class="linkbtn" data-person="' + esc(id) + '">' + esc(q.name) + '</button> <small>(' + esc(q.lifespan) + ')</small>' : '';
  }
  function showPerson(id, fromMap) {
    var p = people[id];
    if (!p) return;
    state.selected = id;
    var h = '<h2>' + esc(p.name) + '</h2><p class="life">' + esc(p.lifespan) + '</p>';
    h += '<p><span class="chip">' + swatch(p.generation) + 'Generation ' + p.generation + ', ' + esc(genName(p.generation, p)) + '</span>' +
      '<span class="chip">' + esc(p.sides.map(function (s) { return s === 'paternal' ? "father's side" : "mother's side"; }).join(' and ')) +
      (p.branches.length ? ', ' + esc(p.branches.join(' / ')) + ' line' : '') + '</span></p>';
    if (p.living) h += '<p class="note">Living.</p>';
    else if (p.research) h += '<p class="note">Added by this site\'s own research. This person is not in the FamilySearch tree, and the link is probable, not proven.</p>';
    else h += '<p><a href="' + esc(p.familysearch_url) + '" target="_blank" rel="noopener">Open ' + esc(p.name) + ' on FamilySearch</a> (' + esc(p.id) + '; a free account is needed)</p>';
    h += '<p><button type="button" class="linkbtn" data-start-follow="' + esc(id) + '">Follow the family from ' + esc(p.name.split(' ')[0]) + '</button></p>';
    if (!p.cataloged) h += '<p class="note">Only this person\'s name and years are known so far, from a child\'s page. Their own FamilySearch page has not been read yet, so they are not on the map.</p>';
    h += '<h3>' + (p.research ? 'What was found' : 'Facts from the tree') + '</h3><dl>';
    h += '<dt>Born</dt><dd>' + placeLine(p.birth) + '</dd>';
    if (p.christening) h += '<dt>Christened</dt><dd>' + placeLine(p.christening) + '</dd>';
    (p.marriages || []).forEach(function (m) {
      h += '<dt>' + (p.living ? 'Spouse' : 'Married') + '</dt><dd>' + (m.in_direct_line && people[m.spouse_id] ? personBtn(m.spouse_id) : esc(m.spouse_name) + (m.spouse_lifespan ? ' <small>(' + esc(m.spouse_lifespan) + ')</small>' : '')) +
        (m.date || m.place ? '<br>' + placeLine(m) : '') + '</dd>';
    });
    if (!p.living) h += '<dt>Died</dt><dd>' + placeLine(p.death) + '</dd>';
    if (p.burial) h += '<dt>Buried</dt><dd>' + placeLine(p.burial) + '</dd>';
    if (p.other_names && p.other_names.length) h += '<dt>Other names</dt><dd>' + p.other_names.map(function (a) { return esc(a.name); }).join('; ') + '</dd>';
    (p.facts || []).forEach(function (f) { h += '<dt>' + esc(f.type) + '</dt><dd>' + esc(f.value) + '</dd>'; });
    h += '</dl>';
    var evs = (p.events || []).slice().sort(function (a, b) { return (a.year || 9999) - (b.year || 9999); });
    if (evs.length) {
      h += '<h3>Homes and other events</h3><ul>';
      evs.forEach(function (e) {
        h += '<li><strong>' + esc(e.label || e.type) + '</strong>' + (e.date ? ', ' + esc(e.date) : '') + (e.place ? ': ' + esc(e.place.recorded) : '') +
          (e.note ? '<span class="then">' + esc(e.note) + '</span>' : '') + (e.place && e.place.country_then ? '<span class="then">Then: ' + esc(e.place.country_then) + '</span>' : '') + '</li>';
      });
      h += '</ul>';
    }
    h += '<h3>Family in this tree</h3><dl><dt>Parents</dt><dd>' + (p.parents.length ? p.parents.map(personBtn).join('<br>') : '<em>none recorded; this line ends here</em>') + '</dd>';
    if (p.children_in_line.length) h += '<dt>Child in the line</dt><dd>' + p.children_in_line.map(personBtn).join('<br>') + '</dd>';
    h += '</dl>';
    var links = (context.links[id] || []);
    if (!p.living) h += '<h3>History around this life</h3>';
    if (p.living) h += '';
    else if (!links.length) h += '<p>No history notes yet for the places and years in this record.</p>';
    else h += '<p class="then">General history, with sources. Notes about ' + esc(p.name.split(' ')[0]) + ' say only what the tree records.</p>';
    links.forEach(function (l) {
      var ev = eventsById[l.event]; if (!ev) return;
      var cls = l.relation === 'may explain' ? 'suggest' : l.relation === 'recorded in the tree' ? 'record' : '';
      var tag = l.relation === 'may explain' ? 'A possible connection, not a finding' : l.relation === 'recorded in the tree' ? 'Recorded in the tree' : 'Lived through this';
      h += '<div class="ctx ' + cls + '"><h4>' + esc(ev.title) + '</h4><span class="when">' + (ev.years[0] === ev.years[1] ? ev.years[0] : ev.years[0] + ' to ' + ev.years[1]) + ', ' + esc(ev.region_labels.join('; ')) + '</span>' +
        '<p>' + esc(ev.summary) + '</p><p><span class="tag">' + tag + '.</span> ' + esc(l.note) + '</p><p class="src">Source' + (ev.sources.length > 1 ? 's' : '') + ': ' +
        ev.sources.map(function (s) { return '<a href="' + esc(s.url) + '" target="_blank" rel="noopener">' + esc(s.title) + '</a>, ' + esc(s.publisher); }).join('; ') + '</p></div>';
    });
    (findings[id] || []).forEach(function (f) { h += '<h3>' + esc(f.title) + '</h3><p>' + esc(f.text) + '</p><p class="then">Source: ' + f.sources.map(function (s) { return '<a href="' + esc(s.url) + '" target="_blank" rel="noopener">' + esc(s.title) + '</a>, ' + esc(s.publisher); }).join('; ') + '</p>'; });
    if (!p.research && !p.living) h += '<h3>Sources on FamilySearch</h3>';
    if (p.research || p.living) h += '';
    else if (p.source_count == null) h += '<p>Not counted yet.</p>';
    else if (p.source_count === 0) h += '<p>No sources are attached to this person. Everything above is unverified.</p>';
    else {
      h += '<p>' + p.source_count + ' source' + (p.source_count === 1 ? '' : 's') + ' attached' + (p.record_types.length ? ': ' + esc(p.record_types.join(', ').toLowerCase()) : '') + '.</p>';
      var cols = Object.keys(p.source_collections || {});
      if (cols.length) h += '<details><summary>Record collections</summary><ul>' + cols.map(function (c) { return '<li>' + esc(c) + (p.source_collections[c] > 1 ? ' (' + p.source_collections[c] + ')' : '') + '</li>'; }).join('') + '</ul></details>';
    }
    if (p.life_sketch) h += '<h3>Life sketch on FamilySearch</h3><p>' + esc(p.life_sketch) + '</p>';
    if (p.notes) h += '<h3>Notes and questions</h3><p>' + esc(p.notes) + '</p>';
    if (p.other_parent_sets) h += '<p class="note">More than one set of parents is attached to this person on FamilySearch.</p>';
    $('panel-body').innerHTML = h;
    var panel = $('panel');
    if (panel.hidden) lastFocus = document.activeElement;
    panel.hidden = false; panel.scrollTop = 0; panel.focus();
    map.closePopup();
    highlight();
    hooks.forEach(function (f) { f(); });
    if (!fromMap && state.view === 'map') {
      var ll = pointsOf(p).map(function (x) { return [places[x.place].lat, places[x.place].lon]; });
      if (ll.length) map.fitBounds(L.latLngBounds(ll).pad(0.4), { maxZoom: 8 });
    }
  }
  function closePanel() {
    $('panel').hidden = true; state.selected = null; highlight(); hooks.forEach(function (f) { f(); });
    if (lastFocus && document.body.contains(lastFocus)) lastFocus.focus();
  }

  /* ---------- controls ---------- */
  function buildLegend() {
    var counts = {};
    Object.keys(people).forEach(function (id) { counts[people[id].generation] = (counts[people[id].generation] || 0) + 1; });
    $('legend').innerHTML = gens.map(function (g) {
      return '<li><button type="button" aria-pressed="true" data-gen="' + g + '" title="Generation ' + g + ': ' + genName(g) + '">' + swatch(g) +
        '<span>Gen ' + g + ' <small>(' + counts[g] + ')</small></span></button></li>';
    }).join('');
    $('legend').addEventListener('click', function (e) {
      var b = e.target.closest('button'); if (!b) return;
      var g = +b.dataset.gen; state.hidden[g] = !state.hidden[g];
      b.setAttribute('aria-pressed', String(!state.hidden[g])); render(); listPeople();
    });
    var br = {};
    Object.keys(people).forEach(function (id) { people[id].branches.forEach(function (b) { br[b] = 1; }); });
    Object.keys(br).sort().forEach(function (b) { var o = document.createElement('option'); o.value = b; o.textContent = b + ' line'; $('branch').appendChild(o); });
  }
  function listPeople() {
    var q = $('people-search').value.trim().toLowerCase();
    var all = Object.keys(people).map(function (id) { return people[id]; }).filter(personVisible).filter(function (p) {
      if (!q) return true;
      return (p.name + ' ' + (p.other_names || []).map(function (a) { return a.name; }).join(' ')).toLowerCase().indexOf(q) >= 0;
    });
    var show = all.slice(0, q ? 60 : 12);
    $('people-list').innerHTML = show.map(function (p) {
      return '<li><button type="button" data-person="' + esc(p.id) + '">' + esc(p.name) + ' <small>' + esc(p.lifespan) + ', gen ' + p.generation + '</small></button></li>';
    }).join('') + (all.length > show.length ? '<li><small>' + (all.length - show.length) + ' more. Type a name to narrow the list.</small></li>' : '') +
      (all.length ? '' : '<li><small>No one matches. Check the spelling or the filters below.</small></li>');
  }
  function setMode(m) {
    state.mode = m;
    $('mode-all').setAttribute('aria-pressed', String(m === 'all'));
    $('mode-year').setAttribute('aria-pressed', String(m === 'year'));
    if (m !== 'year') stop();
    render();
  }
  function stop() { if (timer) { clearInterval(timer); timer = null; } $('play').textContent = 'Play'; $('play').setAttribute('aria-label', 'Play through the years'); }
  function play() {
    if (timer) { stop(); return; }
    if (state.mode !== 'year') setMode('year');
    var yr = $('year'), slow = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (+yr.value >= +yr.max) yr.value = yr.min;
    $('play').textContent = 'Pause'; $('play').setAttribute('aria-label', 'Pause');
    timer = setInterval(function () {
      var v = Math.min(+yr.max, +yr.value + (slow ? 10 : 1));
      yr.value = v; state.year = v; $('year-out').textContent = v; render();
      if (v >= +yr.max) stop();
    }, slow ? 1200 : 160);
  }
  /* ---------- views ---------- */
  function setView(v) {
    state.view = v;
    if (v !== 'map' && tour) endTour();
    ['home', 'follow', 'map'].forEach(function (k) { $('view-' + k).setAttribute('aria-pressed', String(v === k || (k === 'home' && v === 'tree'))); });
    document.body.classList.toggle('following', v === 'follow'); document.body.classList.toggle('homing', v === 'home');
    $('home').hidden = v !== 'home';
    $('follow').hidden = v !== 'follow'; $('tour-pick').hidden = v !== 'map';
    $('map').hidden = v === 'tree' || v === 'home'; document.querySelector('.timeline').hidden = v !== 'map';
    $('tree').hidden = v !== 'tree';
    map.closePopup(); if (v !== 'map') stop();
    if (v === 'map' || v === 'follow') map.invalidateSize({ animate: false });
    render();
    viewHooks.forEach(function (f) { f(v); });
    if (v === 'map' && !state.fitted) { state.fitted = true; map.fitBounds(allBounds(), { animate: false }); }
  }
  function allBounds() {
    return L.latLngBounds(Object.keys(places).filter(function (k) { return places[k].confidence === 'exact town'; }).map(function (k) { return [places[k].lat, places[k].lon]; })).pad(0.05);
  }

  /* ---------- guided tours ---------- */
  function syncYear(y) { state.year = y; $('year').value = y; $('year-out').textContent = y; }
  function showStep() {
    var t = tour.t, st = t.steps[tour.i], h;
    state.focus = {}; st.people.forEach(function (id) { state.focus[id] = 1; });
    if (st.year) { syncYear(st.year); state.mode = 'year'; } else { state.mode = 'all'; }
    $('mode-all').setAttribute('aria-pressed', String(state.mode === 'all'));
    $('mode-year').setAttribute('aria-pressed', String(state.mode === 'year'));
    var ll = st.places.map(function (k) { return [places[k].lat, places[k].lon]; });
    var small = window.innerWidth <= 860;
    if (ll.length) map.fitBounds(L.latLngBounds(ll).pad(0.15), { maxZoom: ll.length === 1 ? 8 : 9, animate: false, paddingTopLeft: [small ? 24 : 470, 30], paddingBottomRight: [30, small ? Math.round(map.getSize().y * 0.45) : 30] });
    render();
    h = '<p class="tour-name">' + esc(t.title) + '</p><h2>' + esc(st.title) + '</h2><p class="tour-count">Step ' + (tour.i + 1) + ' of ' + t.steps.length + (st.year ? ', the map shows ' + st.year : '') + '</p>';
    h += '<p>' + esc(st.text) + '</p>';
    var ev = st.event && eventsById[st.event];
    if (ev) h += '<p class="tour-bg"><strong>Background: ' + esc(ev.title) + '.</strong> ' + esc(ev.summary) + ' <span class="src">Source: ' +
      ev.sources.map(function (s) { return '<a href="' + esc(s.url) + '" target="_blank" rel="noopener">' + esc(s.publisher) + '</a>'; }).join('; ') + '</span></p>';
    h += '<p class="tour-people">' + st.people.map(function (id) { return '<button type="button" class="linkbtn" data-person="' + esc(id) + '">' + esc(people[id].name) + '</button>'; }).join(', ') + '</p>';
    h += '<div class="tour-nav"><button type="button" id="tour-prev"' + (tour.i === 0 ? ' disabled' : '') + '>Back</button>' +
      (tour.i < t.steps.length - 1 ? '<button type="button" id="tour-next" class="primary">Next</button>' : '<button type="button" id="tour-end2" class="primary">Finish tour</button>') +
      '<button type="button" id="tour-end">End tour</button></div>';
    $('tour').innerHTML = h; $('tour').hidden = false; $('tour').scrollTop = 0;
  }
  function startTour(id) {
    var t = tours.filter(function (x) { return x.id === id; })[0];
    if (!t) return;
    stop(); if (state.view !== 'map') setView('map');
    if (!$('panel').hidden) closePanel();
    state.hidden = {}; state.side = 'all'; state.branch = 'all';
    Array.prototype.forEach.call(document.querySelectorAll('#legend button'), function (b) { b.setAttribute('aria-pressed', 'true'); });
    document.querySelector('input[name=side][value=all]').checked = true; $('branch').value = 'all'; listPeople();
    tour = { t: t, i: 0 }; state.fitted = true; $('tour-pick').value = id; showStep();
    var nb = $('tour-next'); if (nb) nb.focus({ preventScroll: true });
  }
  function endTour() {
    tour = null; state.focus = null; $('tour').hidden = true; $('tour').innerHTML = ''; $('tour-pick').value = '';
    render(); if (state.view === 'map') $('tour-pick').focus();
  }

  function wire() {
    $('view-map').addEventListener('click', function () { setView('map'); });
    $('view-follow').addEventListener('click', function () { if (tour) endTour(); if (!$('panel').hidden) closePanel(); setView('follow'); });
    $('view-home').addEventListener('click', function () { if (tour) endTour(); if (!$('panel').hidden) closePanel(); setView('home'); });
    tours.forEach(function (t) { var o = document.createElement('option'); o.value = t.id; o.textContent = t.title; $('tour-pick').appendChild(o); });
    $('tour-pick').addEventListener('change', function () { if (this.value) startTour(this.value); else if (tour) endTour(); });
    $('tour').addEventListener('click', function (e) {
      var id = e.target.id;
      if (id === 'tour-next') { tour.i++; showStep(); ($('tour-next') || $('tour-end2')).focus({ preventScroll: true }); }
      else if (id === 'tour-prev') { tour.i--; showStep(); ($('tour-prev').disabled ? $('tour-next') : $('tour-prev')).focus({ preventScroll: true }); }
      else if (id === 'tour-end' || id === 'tour-end2') endTour();
    });
    $('people-search').addEventListener('input', listPeople);
    document.addEventListener('click', function (e) {
      var z = e.target.closest('[data-zoom]');
      if (z) { map.closePopup(); map.fitBounds(L.latLngBounds(z.dataset.zoom.split(' ').map(function (k) { return [places[k].lat, places[k].lon]; })).pad(0.3), { maxZoom: Math.max(12, map.getZoom() + 2) }); return; }
      var b = e.target.closest('[data-person]');
      if (b) { showPerson(b.dataset.person, !!e.target.closest('.leaflet-popup')); if (window.innerWidth <= 860) $('controls').classList.remove('open'); }
    });
    $('mode-all').addEventListener('click', function () { setMode('all'); });
    $('mode-year').addEventListener('click', function () { setMode('year'); });
    $('year').addEventListener('input', function () {
      state.year = +this.value; $('year-out').textContent = this.value;
      if (state.mode !== 'year') setMode('year'); else render();
    });
    $('play').addEventListener('click', play);
    Array.prototype.forEach.call(document.querySelectorAll('input[name=side]'), function (r) {
      r.addEventListener('change', function () { state.side = this.value; render(); listPeople(); });
    });
    $('branch').addEventListener('change', function () { state.branch = this.value; render(); listPeople(); });
    $('show-lines').addEventListener('change', function () { state.lines = this.checked; render(); });
    $('show-approx').addEventListener('change', function () { state.approx = this.checked; render(); });
    $('show-country').addEventListener('change', function () { state.country = this.checked; render(); });
    $('panel-close').addEventListener('click', closePanel);
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !$('panel').hidden && !$('about').open) closePanel(); });
    $('toggle-controls').addEventListener('click', function () {
      var open = $('controls').classList.toggle('open'); this.setAttribute('aria-expanded', String(open));
      if (open) $('people-search').focus();
    });
    $('about-link').addEventListener('click', function (e) { e.preventDefault(); $('about').showModal(); });
    map.on('zoomend', function () { if (state.view === 'map') render(); });
  }

  /* Ancestors found by this site's own research live in data/findings.json and join the tree here, marked as research. */
  var findings = {};
  function mergeFindings(f) {
    findings = f.findings || {};
    Object.assign(places, f.places || {}); Object.assign(people, f.people || {});
    Object.keys(f.parents || {}).forEach(function (id) { if (people[id]) people[id].parents = f.parents[id]; });
  }

  /* The family of someone who married in: data/married_in.json, merged like the rest. */
  var sideLine = null;
  function mergeSide(d) {
    Object.assign(places, d.places || {}); Object.assign(people, d.people || {}); Object.assign(findings, d.findings || {});
    sideLine = d.oldest || null;
  }
  /* The living generations: data/living.json. Empty unless the family has chosen to show them. */
  function mergeLiving(d) {
    var l = d.people || {};
    Object.keys(l).forEach(function (id) {
      var x = l[id], pl = x.birth && x.birth.place_id;
      people[id] = { id: id, name: x.name, sex: x.sex, generation: x.generation, living: true, cataloged: true, paths: x.paths || [], sides: x.sides || [], branches: x.branches || [],
        lifespan: x.birth && x.birth.year ? x.birth.year + '–Living' : 'Living', birth_year: (x.birth && x.birth.year) || null, death_year: null, familysearch_url: null, other_names: [],
        birth: { date: (x.birth && x.birth.date) || null, year: (x.birth && x.birth.year) || null, estimated: false, place: pl ? { recorded: x.birth.recorded, place_id: pl, country_then: 'United States' } : null },
        christening: null, death: null, burial: null, events: [], facts: [], parents: x.parents || [], children_in_line: x.children || [], source_count: null, record_types: [], source_collections: {},
        marriages: x.spouse ? [{ spouse_id: x.spouse, spouse_name: l[x.spouse].name, spouse_lifespan: null, in_direct_line: true }] : [] };
    });
    Object.keys(l).forEach(function (id) { (l[id].parents || []).forEach(function (q) { if (people[q] && people[q].children_in_line.indexOf(id) < 0) people[q].children_in_line = people[q].children_in_line.concat([id]); }); });
  }

  /* ---------- start ---------- */
  function load(u) { return fetch(u).then(function (r) { if (!r.ok) throw new Error(u + ' ' + r.status); return r.json(); }); }
  $('status').textContent = 'Loading the family data…';
  map = L.map('map', { preferCanvas: true, worldCopyJump: true, minZoom: 1 }).setView([45, -40], 3);
  L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom: 18, attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
  }).addTo(map);
  renderer = L.canvas({ padding: 0.3, tolerance: 4 });
  lineLayer = L.layerGroup().addTo(map); layer = L.layerGroup().addTo(map); hiLayer = L.layerGroup().addTo(map);
  Promise.all([load('data/people.json'), load('data/places.json'), load('data/context.json'), load('data/tours.json').catch(function () { return { tours: [] }; }), load('data/findings.json').catch(function () { return {}; }), load('data/living.json').catch(function () { return {}; }), load('data/married_in.json').catch(function () { return {}; })]).then(function (d) {
    people = d[0]; places = d[1]; context = d[2]; tours = d[3].tours || []; mergeFindings(d[4]); mergeSide(d[6]); mergeLiving(d[5]);
    context.events.forEach(function (e) { eventsById[e.id] = e; });
    var gset = {}, ys = [];
    Object.keys(people).forEach(function (id) {
      var p = people[id]; gset[p.generation] = 1;
      if (p.cataloged && p.birth_year) ys.push(p.birth_year);
      if (p.death_year) ys.push(p.death_year);
      if (p.living) ys.push(new Date().getFullYear());
    });
    gens = Object.keys(gset).map(Number).sort(function (a, b) { return a - b; });
    $('year').min = Math.min.apply(null, ys); $('year').max = Math.max.apply(null, ys);
    buildLegend(); wire(); listPeople();
    $('status').textContent = '';
    var fromHash = function () {
      var m = /person=([A-Z0-9-]+)/.exec(decodeURIComponent(location.hash || ''));
      if (m && people[m[1]]) { if (state.view !== 'map') { state.fitted = true; setView('map'); } showPerson(m[1]); }
    };
    window.familyMap = { state: state, people: people, places: places, gens: gens, showPerson: showPerson, render: render, color: color, genName: genName,
      personVisible: personVisible, sideOf: sideOf, map: map, context: context, events: eventsById, findings: findings, sideLine: sideLine, tours: tours, esc: esc, closePanel: closePanel, onView: function (f) { viewHooks.push(f); }, startTour: startTour, setView: setView, onUpdate: function (f) { hooks.push(f); } };
    setView('home');
    document.dispatchEvent(new Event('familymap-ready'));
    window.addEventListener('hashchange', fromHash);
    fromHash();
  }).catch(function (err) {
    $('status').textContent = 'The family data could not be loaded (' + err.message + '). If you opened this file directly from your computer, start a small web server instead: see the README.';
  });
})();
