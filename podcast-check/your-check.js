// Shows the podcast check saved by the form page in this tab.
(function () {
  var SERVICES = {
    'plan-coach': ['Plan and coach', '/how-it-works/#plan'],
    record: ['Recording', '/how-it-works/#recording'],
    'edit-transcribe': ['Edit and transcribe', '/how-it-works/#post-production'],
    distribute: ['Distribution', '/how-it-works/#distribution'],
    shorts: ['Shorts and a monthly content calendar', '/how-it-works/#shorts'],
    youtube: ['YouTube channel growth', '/how-it-works/#youtube']
  };
  var SOURCE = { youtube: 'your YouTube channel’s recent uploads', apple: 'your show’s feed (found through Apple Podcasts)', rss: 'your show’s feed' };
  var data = null;
  try { data = JSON.parse(sessionStorage.getItem('merrowin-podcast-check') || 'null'); } catch (e) { data = null; }
  if (!data || !data.audit || !data.audit.show) { document.getElementById('mc-missing').hidden = false; return; }
  var a = data.audit;
  var set = function (id, text) { document.getElementById(id).textContent = text || ''; };
  var name = data.business || 'Your show';
  var source = SOURCE[data.source] || SOURCE.rss;

  set('mc-title', name + ': your podcast check');
  set('mc-intro', 'We read ' + source + ' and ran it through our podcast checks: what’s working and what we’d change first.');
  set('r-summary', a.summary);
  set('r-score', data.score != null ? String(data.score) : '–');
  var MARK = { pass: 'Good', warn: 'Improve', fail: 'Fix' };
  var checks = document.getElementById('r-checks');
  (data.checks || []).forEach(function (c) {
    var li = document.createElement('li'), tag = document.createElement('span'), body = document.createElement('div'), h = document.createElement('h3'), d = document.createElement('p'), f = document.createElement('p');
    li.className = 's-' + c.status; tag.className = 'mc-tag'; tag.textContent = MARK[c.status] || c.status;
    h.textContent = c.label; d.textContent = c.detail;
    body.appendChild(h); body.appendChild(d);
    if (c.status !== 'pass') { f.className = 'mc-fix'; f.textContent = c.fix; body.appendChild(f); }
    li.appendChild(tag); li.appendChild(body); checks.appendChild(li);
  });
  if (!checks.children.length) checks.previousElementSibling.previousElementSibling.hidden = checks.previousElementSibling.hidden = true;
  set('r-verdict', a.show.verdict);
  set('r-positioning', a.show.detail);
  set('r-h-obs', a.titles.observed); set('r-h-com', a.titles.comment);
  set('r-p-obs', a.descriptions.observed); set('r-p-com', a.descriptions.comment);
  set('r-c-obs', a.rhythm.observed); set('r-c-com', a.rhythm.comment);
  var wins = document.getElementById('r-wins');
  a.quick_wins.forEach(function (w) {
    var li = document.createElement('li'), h = document.createElement('h3'), p = document.createElement('p');
    h.textContent = w.title; p.textContent = w.detail;
    li.appendChild(h); li.appendChild(p); wins.appendChild(li);
  });
  set('r-big-title', a.bigger_opportunity.title);
  set('r-big', a.bigger_opportunity.detail);
  var svc = SERVICES[a.bigger_opportunity.service] || SERVICES['plan-coach'];
  var link = document.getElementById('r-service');
  link.textContent = svc[0]; link.href = svc[1];
  set('r-note', (data.emailed ? 'We’ve emailed you a copy. ' : '') + 'This check read only ' + source + '. The score comes from fixed rules, the same for every show. We didn’t listen to or watch any episodes, and we can’t see downloads or reviews, so treat it as a starting point.');
  document.getElementById('mc-report').hidden = false;
  document.title = name + ': your podcast check | Merrowin';
})();
