/* The opening page: a classic family tree, four generations at a time. Uses window.familyMap from app.js. */
(function () {
  'use strict';
  var fm, box, at = {}, focus = '', picked = null, partner = null;
  function esc(s) { return fm.esc(s); }
  function short(n) { return n.replace(/\([^)]*\)|"[^"]*"|“[^”]*”/g, ' ').replace(/\s+/g, ' ').trim(); }
  function kept(path) { return path.length < 2 && path !== '+' || path === '+F' || path === '+M'; }
  function side(path) { return path.charAt(0) === '+'; }
  function idAt(path) { return path === '+' ? partner : at[path]; }
  function role(path) {
    if (path === '+') return 'Married into the family';
    var who = '';
    if (side(path)) { var c = at['+'] && fm.people[at['+']]; who = (c ? short(c.name).split(' ')[0] : 'the') + '\u2019s '; path = path.slice(1); }
    if (!path) return 'The tree starts here';
    var m = path.slice(-1) === 'M', n = path.length;
    if (who) return who + (n === 1 ? (m ? 'mother' : 'father') : (n === 2 ? 'grand' : n === 3 ? 'great-grand' : (n - 2) + (n - 2 === 2 ? 'nd' : n - 2 === 3 ? 'rd' : 'th') + ' great-grand') + (m ? 'mother' : 'father'));
    return n === 1 ? (m ? 'Mother' : 'Father') : (n === 2 ? 'Grand' : n === 3 ? 'Great-grand' : (n - 2) + (n - 2 === 2 ? 'nd' : n - 2 === 3 ? 'rd' : 'th') + ' great-grand') + (m ? 'mother' : 'father');
  }
  function above(path) { var d = 0; Object.keys(at).forEach(function (x) { if (x.length > path.length && x.indexOf(path) === 0) d = Math.max(d, x.length - path.length); }); return d; }
  function node(path) {
    var id = idAt(path), p = id && fm.people[id], c = 'h-box' + (path === picked ? ' on' : '');
    if (p) {
      var up = above(path), top = path.length === focus.length + 3, r = role(path);
      return '<button type="button" class="' + c + (p.research ? ' found' : '') + '" data-path="' + path + '" style="--g:' + fm.color(p.generation) + '"><strong>' + esc(short(p.name)) + '</strong><small>' + esc((p.lifespan || '').replace(/[-–]Deceased/, '–?').replace(/^\?–\?$/, 'dates not known')) + '</small>' +
        (top && up ? '<em>' + up + (up === 1 ? ' generation up' : ' generations up') + '</em>' : '') + '</button>';
    }
    if (kept(path)) {
      return '<button type="button" class="' + c + ' kept" data-path="' + path + '"><strong>' + esc(path ? role(path) : 'Start of the tree') + '</strong><small>Kept private</small></button>';
    }
    var kid = at[path.slice(0, -1)];
    return '<button type="button" class="' + c + ' none" data-path="' + path + '"' + (kid ? '' : ' disabled') + '><small>' + (kid ? (path.slice(-1) === 'M' ? 'Mother' : 'Father') + ' not known' : '') + '</small></button>';
  }
  function lead(id) { return (fm.findings[id] || []).filter(function (f) { return f.status === 'possible' || f.status === 'ruled out'; })[0]; }
  function options() {
    if (picked === null) {
      return '<h2>Tap anyone in the tree</h2><p>You can read about their life, follow their family from there, or bring their own parents and grandparents into view.</p>' +
        '<h3>Or jump back to a family\'s oldest known ancestor</h3><p class="h-chips">' + window.familyLines().map(function (l) {
          return '<button type="button" data-oldest="' + esc(l.top.id) + '">' + esc(l.name) + ' <small>' + l.top.birth_year + '</small></button>'; }).join('') + '</p>' +
        (fm.sideLine ? '<h3>Cathleen\'s side</h3><p class="h-chips"><button type="button" data-focus="+">Show her family tree</button><button type="button" data-oldest="' + esc(fm.sideLine.id) + '">' + esc(fm.sideLine.name) + ' <small>' + fm.people[fm.sideLine.id].birth_year + '</small></button></p>' : '') +
        '<h3>Or look at everything at once</h3><p class="h-chips"><button type="button" data-view="tree">All ' + Object.keys(fm.people).filter(function (id) { return fm.people[id].generation > 2 && !fm.sideOf(fm.people[id]); }).length + ' ancestors on one chart</button><button type="button" data-view="map">Everyone on the map</button><button type="button" data-view="follow">Guided tours and search</button></p>';
    }
    var id = idAt(picked), p = id && fm.people[id], h = '<button type="button" class="linkbtn h-clear" data-clear="1">Close</button>';
    if (!p && kept(picked)) return h + '<h2>' + esc(role(picked)) + '</h2><p>This person is kept private. Tap a grandparent to start exploring.</p>' +
      ((picked === 'F' || picked === 'M') && picked !== focus ? '<p class="h-act"><button type="button" class="primary" data-focus="' + picked + '">Show ' + (picked === 'F' ? 'the father\'s' : 'the mother\'s') + ' side</button></p>' : '');
    if (!p) {
      var kid = fm.people[at[picked.slice(0, -1)]], f = kid && lead(kid.id);
      return h + '<h2>' + (picked.slice(-1) === 'M' ? 'Mother' : 'Father') + ' not known</h2><p>The tree does not name ' + (picked.slice(-1) === 'M' ? 'a mother' : 'a father') + ' for ' + esc(short(kid.name)) + '.</p>' +
        (f ? '<p><strong>' + esc(f.title) + '.</strong> ' + esc(f.text) + '</p>' : '') + '<p class="h-act"><button type="button" class="primary" data-story="' + esc(kid.id) + '">See where to look next</button></p>';
    }
    var n = short(p.name).split(' ')[0];
    return h + '<h2>' + esc(p.name) + '</h2><p class="f-life">' + esc(p.lifespan) + '. ' + role(picked) + (!p.research ? '' : ((fm.findings[id] || [])[0] || {}).status === 'family' ? '. Remembered by the family' : '. Added by this site\u2019s research') + '.</p><p class="h-act">' + (picked === '+' && focus !== '+' && fm.sideLine ? '<button type="button" class="primary" data-focus="+">Show ' + esc(n) + '\u2019s own family tree</button>' : '') + '<button type="button" class="primary" data-story="' + esc(id) + '">Read ' + esc(n) + '\'s story</button>' +
      (picked !== focus && (at[picked + 'F'] || at[picked + 'M']) ? '<button type="button" data-focus="' + picked + '">Show ' + esc(n) + '\'s ancestors</button>' : '') +
      '<button type="button" data-person="' + esc(id) + '">Every recorded fact</button></p>' +
      (at[picked + 'F'] || at[picked + 'M'] ? '' : '<p>This line ends here: no parents are known for ' + esc(n) + '.</p>');
  }
  function row(n) {
    var out = [''];
    for (var i = 0; i < n; i++) out = out.reduce(function (a, x) { return a.concat([x + 'F', x + 'M']); }, []);
    return out.map(function (x) { return focus + x; });
  }
  function render() {
    var g = row(2);
    var h = '<div class="h-stage"><div class="h-tree" id="h-tree"><svg aria-hidden="true"></svg>' +
      '<div class="h-row four">' + g.map(function (x) { return '<div class="h-pair">' + node(x + 'F') + node(x + 'M') + '</div>'; }).join('') + '</div>' +
      '<div class="h-row four">' + g.map(node).join('') + '</div><div class="h-row two">' + row(1).map(node).join('') + '</div><div class="h-row one' + (!focus && partner ? ' couple' : '') + '">' + node(focus) + (!focus && partner ? node('+') : '') + '</div></div>';
    if (focus && focus !== '+') {
      var down = focus.slice(0, -1), kid = at[down] && fm.people[at[down]];
      h += '<p class="h-down"><button type="button" data-focus="' + down + '">Back down to ' + esc(kid ? short(kid.name) : down ? (side(down) ? role(down) : role(down).toLowerCase()) : 'the start') + '</button>' + (focus.length > 1 ? '<button type="button" class="linkbtn" data-focus="">Back to the start</button>' : '') + '</p>';
    } else if (focus === '+') h += '<p class="h-down"><button type="button" data-focus="">Back to the main tree</button></p>';
    else h += '<p class="h-key"><span>Father\'s side</span><span>Mother\'s side</span></p>';
    box.innerHTML = h + '</div><div class="h-side" id="h-side" aria-live="polite">' + options() + '</div>';
    wires();
  }
  function wires() {
    var t = document.getElementById('h-tree'); if (!t || !t.clientWidth) return;
    var o = t.getBoundingClientRect(), d = '';
    function r(path) { var e = t.querySelector('[data-path="' + path + '"]').getBoundingClientRect(); return { x: e.left - o.left + e.width / 2, t: e.top - o.top, b: e.bottom - o.top, l: e.left - o.left, r: e.right - o.left }; }
    [focus].concat(row(1)).forEach(function (x) { var c = r(x), a = r(x + 'F'), b = r(x + 'M'), y = (a.t + a.b) / 2; d += 'M' + a.r + ' ' + y + 'H' + b.l + 'M' + c.x + ' ' + y + 'V' + c.t; });
    if (!focus && partner) { var s1 = r(''), s2 = r('+'); d += 'M' + s1.r + ' ' + (s1.t + s1.b) / 2 + 'H' + s2.l; }
    row(2).forEach(function (x) { var c = r(x), b = r(x + 'M'); d += 'M' + c.x + ' ' + b.b + 'V' + c.t; });
    t.querySelector('svg').innerHTML = '<path d="' + d + '"/>';
  }
  function setFocus(path, push) {
    focus = path; picked = null;
    if (push) window.history.pushState(null, '', path ? '#tree=' + path : location.pathname + location.search);
    render();
  }
  function fromUrl() {
    var m = /^#tree=(\+?[FM]*)$/.exec(location.hash);
    if (m && (at[m[1]] || kept(m[1]))) { if (fm.state.view !== 'home') fm.setView('home'); setFocus(m[1]); }
    else if (!location.hash && fm.state.view !== 'map' && fm.state.view !== 'tree') { if (fm.state.view !== 'home') fm.setView('home'); setFocus(''); }
  }
  function init() {
    fm = window.familyMap; box = document.getElementById('home');
    Object.keys(fm.people).forEach(function (id) { fm.people[id].paths.forEach(function (x) { at[x] = id; }); });
    partner = at[''] ? (fm.people[at['']].marriages[0] || {}).spouse_id || null : null;
    box.addEventListener('click', function (e) {
      var b = e.target.closest('button'); if (!b) return;
      if (b.dataset.path === '+' && fm.sideLine && picked === '+') { setFocus('+', true); return; }
      if (b.dataset.path !== undefined) {
        picked = b.dataset.path; render();
        var again = box.querySelector('[data-path="' + picked + '"]'); if (again) again.focus({ preventScroll: true });
        if (window.innerWidth <= 860) document.getElementById('h-side').scrollIntoView({ block: 'nearest' });
      } else if (b.dataset.focus !== undefined) { setFocus(b.dataset.focus, true); box.scrollTop = 0; }
      else if (b.dataset.story) window.followFrom(b.dataset.story, 'up');
      else if (b.dataset.oldest) window.followFrom(b.dataset.oldest, 'down');
      else if (b.dataset.view) fm.setView(b.dataset.view);
      else if (b.dataset.clear) { picked = null; render(); }
    });
    fm.onView(function (v) { if (v === 'home') render(); });
    window.addEventListener('resize', function () { if (fm.state.view === 'home') wires(); });
    window.addEventListener('popstate', fromUrl);
    if (/^#tree=/.test(location.hash)) fromUrl(); else if (fm.state.view === 'home') render();
  }
  if (window.familyMap) init(); else document.addEventListener('familymap-ready', init);
})();
