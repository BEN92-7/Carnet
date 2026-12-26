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
  // Séjour à l'hôtel : numéro du jour dans le plan (0 hors séjour) et séance prévue ce jour-là
  const HP = C.LIEUX.hotel.plan;
  const hotelJour = d => { const n = diffDays(d, HP.debut) + 1; return (n >= 1 && n <= HP.jours) ? n : 0; };
  const hotelProg = d => HP.cardio.indexOf(hotelJour(d)) >= 0 ? 'cardio' : 'full';
  // Entre la fin du séjour et le début du programme à la salle : rien n'est prévu
  const entreDeux = d => d < C.DEBUT && diffDays(d, HP.debut) + 1 > HP.jours;
  // La prochaine séance prévue après le jour d, dans les deux semaines
  function prochaine(d) {
    for (let i = 1; i <= 14; i++) {
      const x = addDays(d, i);
      if (x >= C.DEBUT) { if (x <= C.FIN && planned(x)) return { d: x, lieu: 'salle', prog: planned(x) }; }
      else if (hotelJour(x)) return { d: x, lieu: 'hotel', prog: hotelProg(x) };
    }
    return null;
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
    return { lieu: lieu, prog: lieu === 'salle' ? (planned(d) || nextSalle(d)) : hotelProg(d) };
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
  // Répétitions attendues : une fourchette (« 6 à 8 ») ou un nombre fixe (« 12 », suivi de 10 à 12). Durées et distances ne se comptent pas.
  function repRange(ex) {
    let m = /^(\d+) à (\d+)$/.exec(ex.reps || '');
    if (m) return { lo: +m[1], hi: +m[2] };
    m = /^(\d+)$/.exec(ex.reps || '');
    return m ? { lo: Math.max(1, +m[1] - 2), hi: +m[1] } : null;
  }
  function repsOf(s, exId) {
    const out = [], r = (s && s.reps) || {};
    for (let i = 0; i < 12; i++) if (typeof r[exId + ':' + i] === 'number') out.push(r[exId + ':' + i]);
    return out;
  }
  function lastLoad(exId, before) {
    const ds = sortedDays();
    for (let i = ds.length - 1; i >= 0; i--) {
      const s = S.all()[ds[i]].seance;
      if (ds[i] < before && s && typeof s.kg[exId] === 'number') return { d: ds[i], kg: s.kg[exId], feel: s.feel[exId], reps: repsOf(s, exId) };
    }
    return null;
  }
  // Conseil de charge pour aujourd'hui, d'après la dernière séance : toutes les séries en haut de la fourchette, on monte ;
  // deux séries sous la fourchette, on allège ; sinon même charge et une répétition de plus.
  function conseil(ex, last) {
    const r = repRange(ex), pas = ex.pas || 2.5, got = (last.reps || []);
    if (r && got.length >= 2) {
      if (got.every(n => n >= r.hi)) return last.feel === 'dur' ? { kg: last.kg, t: 'Tout atteint mais c\'était dur : refais cette charge.' } : { kg: last.kg + pas, t: 'Haut de la fourchette à chaque série : monte un peu.' };
      if (got.filter(n => n < r.lo).length >= 2) return { kg: Math.max(0, last.kg - pas), t: 'Deux séries sous ' + r.lo + ' répétitions : allège un peu.' };
      if (last.feel === 'facile') return { kg: last.kg + pas, t: 'C\'était facile : monte un peu.' };
      return { kg: last.kg, t: 'Garde la charge et vise une répétition de plus.' };
    }
    return last.feel === 'facile' ? { kg: last.kg + pas, t: 'C\'était facile. Monte un peu.' } : last.feel === 'dur' ? { kg: last.kg, t: 'C\'était dur. Reste à cette charge.' } :
      last.feel === 'bien' ? { kg: last.kg, t: 'C\'était bien. Vise une répétition de plus.' } : { kg: last.kg, t: '' };
  }
  const repTxt = (n, r) => (r && n < r.lo) ? 'moins de ' + r.lo : String(n);
  const exName = (() => {
    const m = {};
    Object.keys(C.LIEUX).forEach(l => C.LIEUX[l].ordre.forEach(p => C.LIEUX[l].seances[p].blocs.forEach(b => b.ex.forEach(ex => {
      [ex, ex.v2 ? Object.assign({}, ex, ex.v2) : null].forEach(e => { if (e && e.unit) m[e.id] = { nom: e.nom, unit: e.unit }; });
    }))));
    return m;
  })();

  return { toDate: toDate, addDays: addDays, diffDays: diffDays, mondayOf: mondayOf, hotelJour: hotelJour, hotelProg: hotelProg, entreDeux: entreDeux, prochaine: prochaine, phases: phases, phaseOf: phaseOf, isV2: isV2, variant: variant, weekNo: weekNo, planned: planned, setsFor: setsFor, sortedDays: sortedDays, nextSalle: nextSalle, defaultLieu: defaultLieu, sessionKey: sessionKey, exos: exos, stats: stats, isDone: isDone, repRange: repRange, repsOf: repsOf, conseil: conseil, repTxt: repTxt, lastLoad: lastLoad, exName: exName };
})();
