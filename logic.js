// Règles du programme, partagées par l'interface et par l'export Excel :
// quelle séance pour quel jour, combien de séries selon la phase, quand une séance compte comme faite.
window.Logic = (function () {
  'use strict';
  const C = window.CARNET, S = window.Store;
  const toDate = d => new Date(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10));
  const addDays = (d, n) => { const x = toDate(d); x.setDate(x.getDate() + n); return S.iso(x); };
  const diffDays = (a, b) => Math.round((toDate(a) - toDate(b)) / 86400000);
  const mondayOf = d => addDays(d, -((toDate(d).getDay() + 6) % 7));

  // Les dates des phases : celles du plan, sauf l'entrée en Construction que le pilote avance ou repousse selon le poids atteint.
  // bascule : undefined = celle des réglages, null = le plan d'origine.
  function phases(bascule) {
    const b = bascule !== undefined ? bascule : (S.settings().auto || {}).bascule;
    if (!b) return C.PHASES;
    return C.PHASES.map(p => p.id === 'seche' ? Object.assign({}, p, { to: addDays(b, -1) }) : p.id === 'construction' ? Object.assign({}, p, { from: b }) : p);
  }
  const phaseOf = (d, bascule) => phases(bascule).find(p => d >= p.from && d <= p.to) || null;
  // Exercice de rechange : en seconde moitié d'année, certains exercices secondaires laissent la place à leur variante
  const isV2 = ph => !!ph && C.AUTO.v2.indexOf(ph.id) >= 0;
  function variant(ex, ph) {
    if (!ex.v2 || !isV2(ph)) return ex;
    const e = Object.assign({}, ex, ex.v2);
    delete e.v2; if (!ex.v2.alt) delete e.alt;
    return e;
  }
  const weekNo = d => Math.floor(diffDays(d, C.DEBUT) / 7) + 1;
  const planned = d => C.LIEUX.salle.jours[toDate(d).getDay()] || null;
  function setsFor(ex, ph) {
    if (ex.fixe || !ph) return ex.sets;
    if (ph.id === 'reprise') return 2;
    return (ph.mainSets && ex.main) ? ph.mainSets : ph.sets;
  }
  const sortedDays = () => Object.keys(S.all()).sort();
  // À la salle, hors lundi, mercredi et vendredi, on propose la séance qui suit la dernière faite
  function nextSalle(before) {
    const ds = sortedDays();
    for (let i = ds.length - 1; i >= 0; i--) {
      const s = S.all()[ds[i]].seance;
      if (ds[i] < before && s && s.lieu === 'salle') return { A: 'B', B: 'C', C: 'A' }[s.prog] || 'A';
    }
    return 'A';
  }
  // Sans choix ce jour-là : le lieu de la dernière séance de la même période, sinon l'hôtel avant le 11 janvier et la salle ensuite
  function defaultLieu(d) {
    const ds = sortedDays(), after = d >= C.DEBUT;
    for (let i = ds.length - 1; i >= 0; i--) {
      const s = S.all()[ds[i]].seance;
      if (ds[i] < d && (ds[i] >= C.DEBUT) === after && s) return s.lieu;
    }
    return after ? 'salle' : 'hotel';
  }
  function sessionKey(doc, d) {
    if (doc.seance) { const L = C.LIEUX[doc.seance.lieu]; return { lieu: doc.seance.lieu, prog: L.seances[doc.seance.prog] ? doc.seance.prog : L.ordre[0] }; }
    const lieu = defaultLieu(d);
    return { lieu: lieu, prog: lieu === 'salle' ? (planned(d) || nextSalle(d)) : 'full' };
  }
  function exos(lieu, prog, d) {
    const ph = lieu === 'salle' ? phaseOf(d) : null, out = [];
    C.LIEUX[lieu].seances[prog].blocs.forEach(b => b.ex.forEach(ex => out.push({ ex: variant(ex, ph), sets: setsFor(ex, ph) })));
    return out;
  }
  function stats(doc, d) {
    const k = sessionKey(doc, d), done = (doc.seance && doc.seance.done) || {};
    let total = 0, n = 0;
    exos(k.lieu, k.prog, d).forEach(it => { for (let i = 0; i < it.sets; i++) { total++; if (done[it.ex.id + ':' + i]) n++; } });
    return { total: total, n: n, fini: !!(doc.seance && doc.seance.fini), key: k };
  }
  function isDone(doc, d) {
    if (!doc || !doc.seance) return false;
    const s = stats(doc, d);
    return s.fini || (s.total > 0 && s.n / s.total >= 0.6);
  }
  function lastLoad(exId, before) {
    const ds = sortedDays();
    for (let i = ds.length - 1; i >= 0; i--) {
      const s = S.all()[ds[i]].seance;
      if (ds[i] < before && s && typeof s.kg[exId] === 'number') return { d: ds[i], kg: s.kg[exId], feel: s.feel[exId] };
    }
    return null;
  }
  const exName = (() => {
    const m = {};
    Object.keys(C.LIEUX).forEach(l => C.LIEUX[l].ordre.forEach(p => C.LIEUX[l].seances[p].blocs.forEach(b => b.ex.forEach(ex => {
      [ex, ex.v2 ? Object.assign({}, ex, ex.v2) : null].forEach(e => { if (e && e.unit) m[e.id] = { nom: e.nom, unit: e.unit }; });
    }))));
    return m;
  })();

  return { toDate: toDate, addDays: addDays, diffDays: diffDays, mondayOf: mondayOf, phases: phases, phaseOf: phaseOf, isV2: isV2, variant: variant, weekNo: weekNo, planned: planned, setsFor: setsFor, sortedDays: sortedDays, nextSalle: nextSalle, defaultLieu: defaultLieu, sessionKey: sessionKey, exos: exos, stats: stats, isDone: isDone, lastLoad: lastLoad, exName: exName };
})();
