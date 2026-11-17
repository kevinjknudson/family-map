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
  fetch('data/gaps.json').then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); }).then(function (d) {
    var html = '', toc = '';
    SECTIONS.forEach(function (s) {
      var rows = (d.gaps[s[0]] || []).slice().sort(function (a, b) { return a.generation - b.generation || a.name.localeCompare(b.name); });
      if (!rows.length) return;
      toc += '<li><a href="#' + s[0] + '">' + s[1] + '</a> (' + rows.length + ')</li>';
      var items = rows.map(function (x) { return '<li>' + who(x) + '<br>' + esc(x.text) + '</li>'; });
      html += '<section><h3 id="' + s[0] + '">' + s[1] + '</h3><p class="count">' + rows.length + (rows.length === 1 ? ' person' : ' entries') + '</p><p>' + s[2] + '</p><ul>' + items.slice(0, 25).join('') + '</ul>' +
        (items.length > 25 ? '<details><summary>Show ' + (items.length - 25) + ' more</summary><ul>' + items.slice(25).join('') + '</ul></details>' : '') + '</section>';
    });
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
