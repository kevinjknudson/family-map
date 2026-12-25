/* Family tree fan chart. Plain SVG, drawn from the same data as the map (window.familyMap). */
(function () {
  'use strict';
  var NS = 'http://www.w3.org/2000/svg', CX = 640, CY = 640, SWEEP = 240, START = 210;
  var RING = { 3: [60, 130], 4: [130, 200], 5: [200, 310], 6: [310, 420], 7: [420, 530], 8: [530, 562], 9: [562, 590], 10: [590, 614] };
  var fm, svg, slots = {}, order = {}, current = null, zoom = 1;
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); };
  function pt(r, a) { var t = a * Math.PI / 180; return [(CX + r * Math.cos(t)).toFixed(1), (CY - r * Math.sin(t)).toFixed(1)]; }
  function ang(path) {
    var n = Math.pow(2, path.length), i = parseInt(path.replace(/F/g, '0').replace(/M/g, '1'), 2);
    return [START - SWEEP * i / n, START - SWEEP * (i + 1) / n];
  }
  function wedge(r0, r1, a0, a1) {
    var p1 = pt(r1, a0), p2 = pt(r1, a1), p3 = pt(r0, a1), p4 = pt(r0, a0);
    return 'M' + p1 + 'A' + r1 + ' ' + r1 + ' 0 0 1 ' + p2 + 'L' + p3 + 'A' + r0 + ' ' + r0 + ' 0 0 0 ' + p4 + 'Z';
  }
  function shortName(n) {
    var w = n.replace(/"[^"]*"|“[^”]*”|\([^)]*\)/g, ' ').replace(/\s+/g, ' ').trim().split(' ');
    return w.length > 2 ? w[0] + ' ' + w[w.length - 1] : w.join(' ');
  }
  function years(p) { return (p.lifespan || '').replace('Deceased', '?'); }
  function draw() {
    var h = '<defs></defs>', defs = '', body = '', empty = '', n = 0;
    slots = {}; order = {};
    Object.keys(fm.people).forEach(function (id) { fm.people[id].paths.forEach(function (path) { if (/^[FM]*$/.test(path)) slots[path] = id; }); });
    Object.keys(slots).sort().forEach(function (path) {
      var p = fm.people[slots[path]], g = path.length + 1, r = RING[g];
      if (!r) return;
      var a = ang(path), am = (a[0] + a[1]) / 2, light = p.generation >= 7, tcol = light ? '#14262e' : '#fff';
      (order[g] = order[g] || []).push(path);
      var label = p.name + ', ' + (p.lifespan || 'dates not recorded') + ', generation ' + p.generation + (p.cataloged ? '' : ', page not read yet');
      body += '<g class="slot' + (p.cataloged ? '' : ' unread') + '" data-path="' + path + '" data-id="' + esc(p.id) + '"><title>' + esc(label) + '</title>' +
        '<path d="' + wedge(r[0], r[1], a[0], a[1]) + '" fill="' + fm.color(p.generation) + '"/>';
      if (g <= 4) {
        var lines = g === 3 ? [shortName(p.name), years(p)] : shortName(p.name).split(' ').concat([years(p)]);
        lines.forEach(function (t, i) {
          var rr = r[1] - 20 - i * 15, id = 'arc' + (n++);
          defs += '<path id="' + id + '" d="M' + pt(rr, a[0]) + 'A' + rr + ' ' + rr + ' 0 0 1 ' + pt(rr, a[1]) + '"/>';
          body += '<text fill="' + tcol + '" font-size="' + (i === lines.length - 1 ? 10.5 : 12) + '"><textPath href="#' + id + '" startOffset="50%" text-anchor="middle">' + esc(t) + '</textPath></text>';
        });
      } else if (g <= 7) {
        var left = am > 90, p0 = pt(r[0] + 7, am), rot = left ? 180 - am : -am, fs = g === 7 ? 9 : 10.5;
        var nm = shortName(p.name), max = g === 7 ? 21 : 19;
        if (nm.length > max) nm = nm.slice(0, max - 1) + '…';
        body += '<text fill="' + tcol + '" font-size="' + fs + '" text-anchor="' + (left ? 'end' : 'start') + '" transform="rotate(' + rot.toFixed(1) + ' ' + p0[0] + ' ' + p0[1] + ')">' +
          '<tspan x="' + p0[0] + '" y="' + p0[1] + '" dy="-0.15em">' + esc(nm) + '</tspan><tspan x="' + p0[0] + '" dy="1.1em" opacity="0.85">' + esc(years(p)) + '</tspan></text>';
      }
      body += '</g>';
      if (p.cataloged && RING[g + 1]) ['F', 'M'].forEach(function (c) {
        if (slots[path + c]) return;
        var b = ang(path + c), q = RING[g + 1];
        empty += '<path class="empty" d="' + wedge(q[0], q[1], b[0], b[1]) + '"><title>' + (c === 'F' ? 'Father' : 'Mother') + ' of ' + esc(p.name) + ': not recorded in the tree</title></path>';
      });
    });
    h = '<defs>' + defs + '</defs>' + empty + body +
      '<text class="centre" x="' + CX + '" y="' + (CY + 4) + '" text-anchor="middle">The tree starts here</text>' +
      '<text class="centre small" x="' + CX + '" y="' + (CY + 22) + '" text-anchor="middle">' + (slots[''] ? '' : '(living people are not shown)') + '</text>' +
      '<text class="side" x="' + (CX - 14) + '" y="' + (CY + 150) + '" text-anchor="end">Father\'s side</text><text class="side" x="' + (CX + 14) + '" y="' + (CY + 150) + '">Mother\'s side</text>' +
      '<line x1="' + CX + '" y1="' + (CY + 70) + '" x2="' + CX + '" y2="' + (CY + 165) + '" stroke="#93a5a2" stroke-width="1"/>';
    svg.innerHTML = h;
  }
  function update() {
    if (!svg) return;
    Array.prototype.forEach.call(svg.querySelectorAll('.slot'), function (g) {
      var p = fm.people[g.getAttribute('data-id')];
      g.classList.toggle('dim', !fm.personVisible(p));
      g.classList.toggle('sel', fm.state.selected === p.id);
      g.classList.toggle('cur', current === g.getAttribute('data-path'));
    });
  }
  function setCurrent(path, scroll) {
    if (!slots[path]) return;
    current = path; update();
    var el = svg.querySelector('.slot[data-path="' + path + '"]'), p = fm.people[slots[path]];
    document.getElementById('tree-live').textContent = p.name + ', ' + (p.lifespan || '') + ', generation ' + p.generation + '. Press Enter to open.';
    if (scroll && el && el.scrollIntoView) el.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }
  function key(e) {
    if (!current) { if (/^Arrow|Enter/.test(e.key)) { setCurrent('FF', true); e.preventDefault(); } return; }
    var g = current.length + 1, row = order[g] || [], i = row.indexOf(current), next = null;
    if (e.key === 'ArrowUp') next = slots[current + 'F'] ? current + 'F' : slots[current + 'M'] ? current + 'M' : null;
    else if (e.key === 'ArrowDown') next = current.length > 2 ? current.slice(0, -1) : null;
    else if (e.key === 'ArrowRight') next = row[i + 1];
    else if (e.key === 'ArrowLeft') next = row[i - 1];
    else if (e.key === 'Enter' || e.key === ' ') { fm.showPerson(slots[current]); e.preventDefault(); return; }
    else return;
    e.preventDefault();
    if (next) setCurrent(next, true);
  }
  function applyZoom() { svg.style.width = Math.round(zoom * 100) + '%'; }
  function init() {
    fm = window.familyMap;
    var box = document.getElementById('tree-scroll');
    svg = document.createElementNS(NS, 'svg');
    svg.setAttribute('viewBox', '0 0 1280 970'); svg.setAttribute('role', 'img');
    svg.setAttribute('aria-label', 'Fan chart of ' + Object.keys(fm.people).length + ' people in the family');
    box.appendChild(svg);
    var live = document.createElement('p'); live.id = 'tree-live'; live.className = 'visually-hidden'; live.setAttribute('aria-live', 'polite'); box.parentNode.appendChild(live);
    draw();
    zoom = window.innerWidth <= 860 ? 2.4 : 1; applyZoom();
    svg.addEventListener('click', function (e) {
      var g = e.target.closest('.slot'); if (!g) return;
      current = g.getAttribute('data-path'); fm.showPerson(g.getAttribute('data-id'));
    });
    box.addEventListener('keydown', key);
    document.getElementById('tree-in').addEventListener('click', function () { zoom = Math.min(5, zoom * 1.3); applyZoom(); });
    document.getElementById('tree-out').addEventListener('click', function () { zoom = Math.max(0.6, zoom / 1.3); applyZoom(); });
    fm.onUpdate(function () {
      update();
      if (fm.state.view === 'tree' && !box._centred && box.clientWidth) { box.scrollLeft = (box.scrollWidth - box.clientWidth) / 2; box._centred = true; }
    });
    update();
  }
  if (window.familyMap) init(); else document.addEventListener('familymap-ready', init);
})();
