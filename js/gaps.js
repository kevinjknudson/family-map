/* Gaps and questions page: built from data/gaps.json (the same list as data/catalog.md). */
(function () {
  'use strict';
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var SECTIONS = [
    ['line_ends', 'Lines that end', 'The tree has no parents (or only one parent) for these people. Finding a parent opens a whole new branch.'],
    ['conflicts', 'Facts that disagree or look wrong', 'Dates that do not fit together, or more than one set of parents. Someone needs to check a record.'],
    ['notes', 'Questions noticed while reading the tree', 'Things that looked odd on a person\'s page.'],
    ['places', 'Places that could not be put on the map', 'The place as written is too vague or looks mistaken.'],
    ['no_sources', 'People with no sources at all', 'Nothing backs these entries up yet. Any record would help.'],
    ['missing', 'Missing dates or places', 'A birth or death date or place is blank.']
  ];
  function who(x) {
    return '<a class="who" href="index.html#person=' + encodeURIComponent(x.id) + '">' + esc(x.name) + '</a> (' + esc(x.lifespan) + ') <span class="gen">generation ' + x.generation + ', ' + esc(x.id) + '</span>';
  }
  Promise.all([
    fetch('data/gaps.json').then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); }),
    fetch('data/research.json').then(function (r) { return r.ok ? r.json() : null; }).catch(function () { return null; }),
    fetch('data/findings.json').then(function (r) { return r.ok ? r.json() : null; }).catch(function () { return null; }),
    fetch('data/people.json').then(function (r) { return r.json(); }),
    fetch('data/married_in.json').then(function (r) { return r.ok ? r.json() : null; }).catch(function () { return null; })
  ]).then(function (both) {
    var d = both[0], next = both[1], fd = both[2], ppl = both[3], side = both[4];
    if (fd && side) { Object.assign(ppl, side.people); Object.assign(fd.findings, side.findings); }
    var html = '', toc = '';
    if (fd) {
      d.gaps.line_ends = d.gaps.line_ends.filter(function (x) { return !fd.parents[x.id]; });
      toc += '<li><a href="#found">What our research found</a></li>';
      html += '<section><h3 id="found">What our research found</h3><p>These come from this site\'s own searches, not from the FamilySearch tree. Only the ones marked probable were added to the tree.</p><ul>' + Object.keys(fd.findings).filter(function (id) { return ppl[id]; }).map(function (id) {
        return fd.findings[id].map(function (f) { return '<li>' + who(ppl[id]) + '<br><strong>' + esc({ added: 'Probable', possible: 'Possible', 'ruled out': 'Ruled out', detail: 'New detail', family: 'Family memory' }[f.status]) + ': ' + esc(f.title) + '.</strong> ' + esc(f.text) + ' <span class="gen">Source: ' + f.sources.map(function (s) { return '<a href="' + esc(s.url) + '">' + esc(s.title) + '</a>, ' + esc(s.publisher); }).join('; ') + '</span></li>'; }).join(''); }).join('') + '</ul></section>';
    }
    SECTIONS.forEach(function (s) {
      var rows = (d.gaps[s[0]] || []).slice().sort(function (a, b) { return a.generation - b.generation || a.name.localeCompare(b.name); });
      if (!rows.length) return;
      toc += '<li><a href="#' + s[0] + '">' + s[1] + '</a> (' + rows.length + ')</li>';
      var items = rows.map(function (x) { return '<li>' + who(x) + '<br>' + esc(x.text) + '</li>'; });
      html += '<section><h3 id="' + s[0] + '">' + s[1] + '</h3><p class="count">' + rows.length + (rows.length === 1 ? ' person' : ' entries') + '</p><p>' + s[2] + '</p><ul>' + items.slice(0, 25).join('') + '</ul>' +
        (items.length > 25 ? '<details><summary>Show ' + (items.length - 25) + ' more</summary><ul>' + items.slice(25).join('') + '</ul></details>' : '') + '</section>';
    });
    if (next) {
      toc += '<li><a href="#next">Where to look next</a></li>';
      html += '<section><h3 id="next">Where to look next</h3><p>Records that could carry a stalled line further, by country. These are places to search, not findings.</p>' + Object.keys(next.entries).map(function (k) {
        var e = next.entries[k];
        return '<p><strong>' + esc(e.title) + '.</strong> ' + esc(e.text) + ' <span class="gen">Source: ' + e.sources.map(function (s) { return '<a href="' + esc(s.url) + '">' + esc(s.title) + '</a>, ' + esc(s.publisher); }).join('; ') + '</span></p>'; }).join('') + '</section>';
    }
    var u = d.not_yet_cataloged || [];
    if (u.length) {
      toc += '<li><a href="#deeper">Ancestors not yet read</a> (' + u.length + ')</li>';
      html += '<section><h3 id="deeper">Ancestors not yet read</h3><p class="count">' + u.length + ' people</p><p>The tree goes further back than this site does. These people are named as parents on a child\'s page, but their own pages have not been read yet, so they have no places on the map.</p><details><summary>Show the names</summary><ul>' +
        u.map(function (x) { return '<li>' + who(x) + (x.branches.length ? '<br>' + esc(x.branches.join(' / ')) + ' line' : '') + '</li>'; }).join('') + '</ul></details></section>';
    }
    document.getElementById('sections').innerHTML = html + '<p class="count">List made on ' + esc(d.generated) + '.</p>';
    document.getElementById('toc').innerHTML = toc;
  }).catch(function (e) {
    document.getElementById('sections').innerHTML = '<p>The list could not be loaded (' + esc(e.message) + '). Open the <a href="data/catalog.md">full catalog</a> instead.</p>';
  });
})();
