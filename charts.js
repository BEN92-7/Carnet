// Graphiques du carnet, dessinés en SVG sans bibliothèque pour marcher hors réseau.
// Une seule série par graphique : la couleur porte la donnée, les textes restent dans les encres de la page.
window.Charts = (function () {
  var NS = 'http://www.w3.org/2000/svg';
  var MOIS = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];
  var W = 340, H = 176, L = 36, R = 14, T = 16, B = 24;

  function el(name, attrs, text) {
    var e = document.createElementNS(NS, name);
    for (var k in attrs) e.setAttribute(k, attrs[k]);
    if (text !== undefined) e.textContent = text;
    return e;
  }
  function ms(d) { return new Date(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10)).getTime(); }
  function shortDay(d) { return +d.slice(8, 10) + ' ' + MOIS[+d.slice(5, 7) - 1]; }
  function val(cfg, v) { return cfg.show ? cfg.show(v) : fmt(v, cfg.dec || 0) + ' ' + (cfg.unit || ''); }
  function fmt(v, dec) { var t = (Math.round(v * Math.pow(10, dec)) / Math.pow(10, dec)).toFixed(dec); return (dec ? t.replace(/0+$/, '').replace(/\.$/, '') : t).replace('.', ','); }

  // Graduations rondes : 3 ou 4 lignes, jamais plus
  function ticks(lo, hi) {
    var span = hi - lo || 1, raw = span / 3, mag = Math.pow(10, Math.floor(Math.log10(raw))), n = raw / mag;
    var step = (n < 1.5 ? 1 : n < 3 ? 2 : n < 7 ? 5 : 10) * mag, out = [];
    for (var v = Math.ceil(lo / step) * step; v <= hi + step * 1e-6; v += step) out.push(Math.round(v / step) * step);
    return { step: step, values: out };
  }

  function frame(host, cfg, lo, hi) {
    host.textContent = '';
    host.classList.add('chart');
    var svg = el('svg', { viewBox: '0 0 ' + W + ' ' + H, role: 'img', 'aria-label': cfg.label || '', tabindex: '0' });
    var tk = ticks(lo, hi), y0 = Math.min(lo, tk.values[0]), y1 = Math.max(hi, tk.values[tk.values.length - 1]);
    var y = function (v) { return T + (H - T - B) * (1 - (v - y0) / ((y1 - y0) || 1)); };
    tk.values.forEach(function (v) {
      svg.appendChild(el('line', { x1: L, x2: W - R, y1: y(v), y2: y(v), class: 'c-grid' }));
      svg.appendChild(el('text', { x: L - 6, y: y(v) + 4, 'text-anchor': 'end', class: 'c-tick' }, fmt(v, tk.step < 1 ? 1 : 0)));
    });
    host.appendChild(svg);
    return { svg: svg, y: y };
  }
  function refLine(f, cfg) {
    if (!cfg.ref) return;
    var yy = f.y(cfg.ref.v);
    f.svg.appendChild(el('line', { x1: L, x2: W - R, y1: yy, y2: yy, class: 'c-ref' }));
    f.svg.appendChild(el('text', { x: L + 4, y: yy - 5, class: 'c-reflab' }, cfg.ref.label));
  }
  function xLabels(svg, pts, x) {
    var idx = pts.length > 2 ? [0, Math.floor((pts.length - 1) / 2), pts.length - 1] : pts.map(function (_, i) { return i; });
    idx.forEach(function (i, n) {
      var anchor = n === 0 ? 'start' : (n === idx.length - 1 && idx.length > 1 ? 'end' : 'middle');
      svg.appendChild(el('text', { x: x(i), y: H - 6, 'text-anchor': anchor, class: 'c-tick' }, shortDay(pts[i].d)));
    });
  }
  // Survol, toucher et flèches du clavier : on vise une date, jamais un trait de 2 px
  function hover(host, f, pts, x, cfg, mark) {
    var tip = document.createElement('div'); tip.className = 'c-tip'; tip.hidden = true;
    var strong = document.createElement('b'), small = document.createElement('span');
    tip.appendChild(strong); tip.appendChild(small); host.appendChild(tip);
    var cross = el('line', { y1: T, y2: H - B, class: 'c-cross', visibility: 'hidden' });
    f.svg.appendChild(cross);
    var cur = -1;
    function show(i) {
      cur = i;
      var p = pts[i], px = x(i);
      cross.setAttribute('x1', px); cross.setAttribute('x2', px); cross.setAttribute('visibility', 'visible');
      strong.textContent = val(cfg, p.v);
      small.textContent = p.lab ? p.lab : shortDay(p.d);
      tip.hidden = false;
      tip.style.left = Math.min(Math.max(px / W * 100, 14), 86) + '%';
      if (mark) mark(i);
    }
    function hide() { cur = -1; tip.hidden = true; cross.setAttribute('visibility', 'hidden'); if (mark) mark(-1); }
    function near(ev) {
      var r = f.svg.getBoundingClientRect(), px = (ev.clientX - r.left) / r.width * W, best = 0, bd = 1e9;
      pts.forEach(function (_, i) { var d = Math.abs(x(i) - px); if (d < bd) { bd = d; best = i; } });
      show(best);
    }
    f.svg.addEventListener('pointermove', near);
    f.svg.addEventListener('pointerdown', near);
    f.svg.addEventListener('pointerleave', hide);
    f.svg.addEventListener('blur', hide);
    f.svg.addEventListener('keydown', function (e) {
      if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
      e.preventDefault();
      show(Math.min(pts.length - 1, Math.max(0, (cur < 0 ? pts.length - 1 : cur) + (e.key === 'ArrowRight' ? 1 : -1))));
    });
  }
  // Les valeurs restent lisibles sans survol : chaque graphique a sa liste repliée
  function table(host, pts, cfg) {
    var det = document.createElement('details'); det.className = 'c-table';
    var sum = document.createElement('summary'); sum.textContent = 'Voir les valeurs'; det.appendChild(sum);
    var ul = document.createElement('ul');
    pts.slice().reverse().forEach(function (p) {
      var li = document.createElement('li'), a = document.createElement('span'), b = document.createElement('b');
      a.textContent = p.lab || shortDay(p.d); b.textContent = val(cfg, p.v);
      li.appendChild(a); li.appendChild(b); ul.appendChild(li);
    });
    det.appendChild(ul); host.appendChild(det);
  }
  function empty(host, cfg) {
    host.textContent = ''; host.classList.add('chart');
    var p = document.createElement('p'); p.className = 'c-empty'; p.textContent = cfg.empty || 'Pas encore de données.';
    host.appendChild(p);
  }

  // Courbe : poids, mensurations, charges, sommeil
  function line(host, cfg) {
    var pts = cfg.pts || [];
    if (!pts.length) return empty(host, cfg);
    var vals = pts.map(function (p) { return p.v; }).concat(cfg.ref ? [cfg.ref.v] : []);
    var lo = Math.min.apply(null, vals), hi = Math.max.apply(null, vals), padv = Math.max((hi - lo) * 0.12, cfg.pad || 0) || Math.max(1, hi * 0.03);
    var f = frame(host, cfg, lo - padv, hi + padv);
    var t0 = ms(pts[0].d), t1 = ms(pts[pts.length - 1].d);
    var x = function (i) { return pts.length === 1 || t1 === t0 ? (L + W - R) / 2 : L + (W - R - L) * (ms(pts[i].d) - t0) / (t1 - t0); };
    refLine(f, cfg);
    if (pts.length > 1) {
      var d = pts.map(function (p, i) { return (i ? 'L' : 'M') + x(i).toFixed(1) + ' ' + f.y(p.v).toFixed(1); }).join(' ');
      f.svg.appendChild(el('path', { d: d + ' L' + x(pts.length - 1).toFixed(1) + ' ' + (H - B) + ' L' + x(0).toFixed(1) + ' ' + (H - B) + ' Z', class: 'c-area' }));
      f.svg.appendChild(el('path', { d: d, class: 'c-line' }));
    }
    var last = pts.length - 1;
    f.svg.appendChild(el('circle', { cx: x(last), cy: f.y(pts[last].v), r: 5, class: 'c-dot' }));
    var lx = x(last), anchor = lx > W - 60 ? 'end' : 'middle';
    f.svg.appendChild(el('text', { x: anchor === 'end' ? W - R : lx, y: f.y(pts[last].v) - 10, 'text-anchor': anchor, class: 'c-val' }, val(cfg, pts[last].v)));
    xLabels(f.svg, pts, x);
    var probe = el('circle', { r: 5, class: 'c-dot', visibility: 'hidden' });
    f.svg.appendChild(probe);
    hover(host, f, pts, x, cfg, function (i) {
      if (i < 0) { probe.setAttribute('visibility', 'hidden'); return; }
      probe.setAttribute('cx', x(i)); probe.setAttribute('cy', f.y(pts[i].v)); probe.setAttribute('visibility', 'visible');
    });
    table(host, pts, cfg);
  }

  // Barres : eau, calories, dépense. Elles partent toujours de zéro.
  function bars(host, cfg) {
    var pts = cfg.pts || [];
    if (!pts.some(function (p) { return p.v > 0; })) return empty(host, cfg);
    var hi = Math.max.apply(null, pts.map(function (p) { return p.v; }).concat(cfg.ref ? [cfg.ref.v] : []));
    var f = frame(host, cfg, 0, hi * 1.08);
    var slot = (W - R - L) / pts.length, bw = Math.max(2, Math.min(24, slot - 2));
    var x = function (i) { return L + slot * (i + 0.5); };
    var rects = pts.map(function (p, i) {
      if (!(p.v > 0)) return null;
      var top = f.y(p.v), base = f.y(0), r = Math.min(4, bw / 2, (base - top) / 2), x0 = x(i) - bw / 2;
      var path = 'M' + x0 + ' ' + base + ' V' + (top + r) + ' Q' + x0 + ' ' + top + ' ' + (x0 + r) + ' ' + top + ' H' + (x0 + bw - r) + ' Q' + (x0 + bw) + ' ' + top + ' ' + (x0 + bw) + ' ' + (top + r) + ' V' + base + ' Z';
      var node = el('path', { d: path, class: 'c-bar' });
      f.svg.appendChild(node);
      return node;
    });
    refLine(f, cfg);
    xLabels(f.svg, pts, x);
    hover(host, f, pts, x, cfg, function (i) { rects.forEach(function (n, k) { if (n) n.classList.toggle('on', k === i); }); });
    table(host, pts.filter(function (p) { return p.v > 0; }), cfg);
  }

  return { line: line, bars: bars, shortDay: shortDay, fmt: fmt };
})();
