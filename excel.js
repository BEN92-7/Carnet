// Export Excel : tout l'historique du carnet versé dans le modèle (modele.js), feuille par feuille.
// Les graphiques du classeur pointent sur ces feuilles : leurs plages sont ajustées au nombre de lignes à chaque export.
window.Excel = (function () {
  'use strict';
  const C = window.CARNET, S = window.Store, L = window.Logic, M = window.MODELE;
  const MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
  // L'ordre des colonnes de la feuille Charges est fixé par le modèle : les graphiques visent ces colonnes
  const EXOS = ['legext', 'fentes', 'chest', 'lat', 'shoulder', 'sdt', 'squat', 'bench', 'row', 'rdl', 'latr',
    'dl', 'ohp', 'pull', 'bulg', 'incl', 'farm', 'gob', 'hip', 'dbb', 'dbrow', 'curl', 'tri',
    'latc', 'legp', 'inclb', 'fsq', 'srow', 'icurl', 'otri'];
  const MENS = ['taille', 'poitrine', 'bras', 'cuisse', 'hanches', 'epaules', 'mollet'];
  const REPAS = { midi: 'Midi', soir: 'Soir', autre: 'Autre' };

  const esc = s => String(s).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/g, '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  function col(n) { let s = ''; n++; while (n) { const m = (n - 1) % 26; s = String.fromCharCode(65 + m) + s; n = Math.floor((n - 1) / 26); } return s; }
  const serial = d => Math.round((Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10)) - Date.UTC(1899, 11, 30)) / 86400000);
  const D = d => ({ d: d });
  const num = v => (typeof v === 'number' && isFinite(v)) ? v : null;
  const restLabel = s => !s ? '' : s >= 120 ? Math.floor(s / 60) + ' min' + (s % 60 ? ' ' + (s % 60) : '') : s + ' s';

  // Une cellule : nombre, date { d }, formule { f, v } avec sa valeur déjà calculée, ou texte. Vide = pas de cellule, donc un trou dans les courbes.
  function cell(ref, style, v) {
    const s = style ? ' s="' + style + '"' : '';
    if (v === null || v === undefined || v === '') return '';
    if (typeof v === 'number') return '<c r="' + ref + '"' + s + '><v>' + v + '</v></c>';
    if (typeof v === 'object' && v.d) return '<c r="' + ref + '"' + s + '><v>' + serial(v.d) + '</v></c>';
    if (typeof v === 'object' && v.f) {
      return '<c r="' + ref + '"' + s + (typeof v.v === 'string' ? ' t="str"' : '') + '><f>' + esc(v.f) + '</f>' + (v.v === null || v.v === undefined ? '' : '<v>' + esc(v.v) + '</v>') + '</c>';
    }
    return '<c r="' + ref + '"' + s + ' t="inlineStr"><is><t xml:space="preserve">' + esc(v) + '</t></is></c>';
  }
  // Remplace les lignes d'exemple du modèle par les vraies : l'en-tête et le style de chaque colonne viennent du modèle
  function fill(xml, rows) {
    const head = (/<row r="1"[\s\S]*?<\/row>/.exec(xml) || [''])[0], r2 = (/<row r="2"[\s\S]*?<\/row>/.exec(xml) || [''])[0], styles = {};
    r2.replace(/<c r="([A-Z]+)2"([^>]*)>/g, (m, c, attrs) => { const s = /\bs="(\d+)"/.exec(attrs); if (s) styles[c] = s[1]; return m; });
    const width = (head.match(/<c /g) || []).length || 1;
    let body = '';
    rows.forEach((row, i) => {
      let cells = '';
      row.forEach((v, j) => { cells += cell(col(j) + (i + 2), styles[col(j)], v); });
      body += '<row r="' + (i + 2) + '">' + cells + '</row>';
    });
    return xml.replace(/<sheetData>[\s\S]*<\/sheetData>/, '<sheetData>' + head + body + '</sheetData>')
      .replace(/<dimension ref="[^"]*"\/>/, '<dimension ref="A1:' + col(width - 1) + Math.max(1, rows.length + 1) + '"/>');
  }

  // ----- Les tableaux, à partir de tout ce que le carnet a en mémoire -----
  function tables() {
    const A = S.all(), st = S.settings(), ds = Object.keys(A).sort(), t = S.today(), T = {};
    const info = d => {
      const x = A[d]; if (!x.seance) return null;
      const s = L.stats(x, d), se = C.LIEUX[s.key.lieu].seances[s.key.prog];
      return { nom: se.nom, lieu: s.key.lieu === 'salle' ? 'Salle' : 'Hôtel', n: s.n, total: s.total, done: L.isDone(x, d) };
    };

    T.Jours = ds.map(d => {
      const x = A[d], se = info(d), mo = x.montre || {};
      let k = 0, p = 0;
      if (x.repas) Object.keys(x.repas).forEach(m => { k += x.repas[m].k || 0; p += x.repas[m].p || 0; });
      return [D(d), se && se.nom, se && se.lieu, se && se.n, se && se.total, se && (se.done ? 'oui' : 'non'),
        x.eau ? x.eau / 100 : null, x.som ? x.som.h : null, k || null, p || null, num(x.poids), num(mo.dur), num(mo.kcal), num(mo.fc)];
    });

    const withKg = ds.filter(d => A[d].seance && Object.keys(A[d].seance.kg).length);
    T.Charges = withKg.map(d => [D(d), info(d).nom].concat(EXOS.map(e => num(A[d].seance.kg[e]))));
    T['Détail'] = [];
    // Fourchette de répétitions de chaque exercice, variantes comprises, pour écrire « moins de 6 »
    const exRange = {};
    Object.keys(C.LIEUX).forEach(l => C.LIEUX[l].ordre.forEach(p => C.LIEUX[l].seances[p].blocs.forEach(b => b.ex.forEach(ex => {
      exRange[ex.id] = L.repRange(ex);
      if (ex.v2) { const e2 = Object.assign({}, ex, ex.v2); exRange[e2.id] = L.repRange(e2); }
    }))));
    withKg.forEach(d => {
      const s = A[d].seance, nom = info(d).nom;
      EXOS.forEach(e => {
        if (typeof s.kg[e] !== 'number') return;
        const f = s.feel[e];
        const rp = L.repsOf(s, e), rg = exRange[e];
        T['Détail'].push([D(d), nom, L.exName[e].nom, s.kg[e], L.exName[e].unit, f ? f.charAt(0).toUpperCase() + f.slice(1) : null,
          rp.length ? rp.map(x => L.repTxt(x, rg)).join(', ') : null]);
      });
    });

    T.Poids = ds.filter(d => typeof A[d].poids === 'number').map(d => [D(d), A[d].poids, st.poidsObj]);
    T.Mensurations = ds.filter(d => A[d].mens).map(d => [D(d)].concat(MENS.map(m => num(A[d].mens[m]))));
    T.Repas = [];
    ds.forEach(d => { const r = A[d].repas; if (r) ['midi', 'soir', 'autre'].forEach(m => { if (r[m]) T.Repas.push([D(d), REPAS[m], r[m].n || null, num(r[m].k), num(r[m].p)]); }); });

    // Semaines : du premier lundi noté à la semaine en cours. Le nombre de séances est une formule sur la feuille Jours.
    T.Semaines = [];
    const first = ds.length ? L.mondayOf(ds[0]) : L.mondayOf(t);
    for (let w = first, i = 0; w <= t && i < 120; w = L.addDays(w, 7), i++) {
      const r = T.Semaines.length + 2, ph = L.phaseOf(w);
      let n = 0;
      for (let k = 0; k < 7; k++) { const d = L.addDays(w, k); if (A[d] && L.isDone(A[d], d)) n++; }
      T.Semaines.push([w < C.DEBUT ? 'Reprise' : 'S' + L.weekNo(w), D(w), ph ? ph.nom : (w < C.DEBUT ? 'Avant le programme' : ''),
        { f: 'COUNTIFS(Jours!$A:$A,">="&B' + r + ',Jours!$A:$A,"<"&B' + r + '+7,Jours!$F:$F,"oui")', v: n }, 3]);
    }

    // Résumé : des formules sur les autres feuilles, avec leur valeur déjà calculée pour les lecteurs qui ne recalculent pas
    const done = ds.filter(d => L.isDone(A[d], d)), w = T.Poids, now = new Date();
    const avg = (get, dec) => { const v = ds.map(d => get(A[d])).filter(x => typeof x === 'number'); return v.length ? Math.round(v.reduce((a, b) => a + b, 0) / v.length * Math.pow(10, dec)) / Math.pow(10, dec) : ''; };
    const kcalOf = x => { if (!x.repas) return null; let k = 0; Object.keys(x.repas).forEach(m => { k += x.repas[m].k || 0; }); return k || null; };
    T['Résumé'] = [
      ['Dernière mise à jour', 'Le ' + now.getDate() + ' ' + MOIS[now.getMonth()] + ' ' + now.getFullYear() + ' à ' + now.getHours() + 'h' + ('0' + now.getMinutes()).slice(-2)],
      ['Séances faites en tout', { f: 'COUNTIF(Jours!$F:$F,"oui")', v: done.length }],
      ['Séances du programme, depuis le 11 janvier 2027', { f: 'COUNTIFS(Jours!$F:$F,"oui",Jours!$A:$A,">="&DATE(2027,1,11))', v: done.filter(d => d >= C.DEBUT).length }],
      ['Poids de départ (kg)', { f: 'IF(COUNT(Poids!$B:$B)=0,"",INDEX(Poids!$B:$B,2))', v: w.length ? w[0][1] : '' }],
      ['Poids actuel (kg)', { f: 'IF(COUNT(Poids!$B:$B)=0,"",INDEX(Poids!$B:$B,COUNT(Poids!$B:$B)+1))', v: w.length ? w[w.length - 1][1] : '' }],
      ['Évolution du poids (kg)', { f: 'IF(COUNT(Poids!$B:$B)<2,"",ROUND(B6-B5,1))', v: w.length > 1 ? Math.round((w[w.length - 1][1] - w[0][1]) * 10) / 10 : '' }],
      ['Objectif de poids (kg)', st.poidsObj],
      ['Sommeil moyen (heures par nuit)', { f: 'IF(COUNT(Jours!$H:$H)=0,"",ROUND(AVERAGE(Jours!$H:$H),2))', v: avg(x => x.som ? x.som.h : null, 2) }],
      ['Eau moyenne (litres par jour)', { f: 'IF(COUNT(Jours!$G:$G)=0,"",ROUND(AVERAGE(Jours!$G:$G),2))', v: avg(x => x.eau ? x.eau / 100 : null, 2) }],
      ['Calories moyennes notées (kcal par jour)', { f: 'IF(COUNT(Jours!$I:$I)=0,"",ROUND(AVERAGE(Jours!$I:$I),0))', v: avg(kcalOf, 0) }],
      ['Repère de calories (kcal par jour)', st.kcalObj],
      ['Repère de protéines (g par jour)', st.protObj],
      ['Phase en cours', (L.phaseOf(t) || {}).nom || (t < C.DEBUT ? 'Avant le programme' : 'Programme terminé')],
      ['Entrée en phase Construction', 'Le ' + window.Auto.jour(window.Auto.etat().bascule) + ' 2027' + (window.Auto.etat().fige ? '' : ', date encore ajustable par le pilote')],
      ['Pilote automatique', window.Auto.etat().on ? 'Activé' : 'En pause']
    ];
    T.Ajustements = window.Auto.etat().journal.map(e => [D(e.d), e.m, num(e.k), num(e.p)]);

    // Programme et sources : le contenu du carnet, pour que le classeur se suffise à lui-même
    T.Programme = [];
    Object.keys(C.LIEUX).forEach(l => C.LIEUX[l].ordre.forEach(p => C.LIEUX[l].seances[p].blocs.forEach(b => b.ex.forEach(ex => {
      T.Programme.push([C.LIEUX[l].nom, C.LIEUX[l].seances[p].nom, b.titre, ex.nom, ex.sets, ex.reps || ex.dose || null, restLabel(ex.repos),
        [ex.cue, ex.alt].filter(Boolean).join(' ') || (ex.stretch ? ex.stretch.map(k => C.STRETCH[k].nom).join(', ') : null)]);
      if (ex.v2) {
        const e = L.variant(ex, { id: C.AUTO.v2[0] });
        T.Programme.push([C.LIEUX[l].nom, C.LIEUX[l].seances[p].nom, b.titre, e.nom, e.sets, e.reps || null, restLabel(e.repos),
          'À partir de la phase Construction, à la place de : ' + ex.nom + '. ' + [e.cue, e.alt].filter(Boolean).join(' ')]);
      }
    }))));
    T.Sources = C.SCIENCE.map(s => [s.t, s.d, s.s, s.u]);
    return T;
  }

  function build() {
    if (!M || !window.JSZip) return Promise.reject(new Error('modele'));
    const T = tables(), zip = new window.JSZip(), pieces = Object.assign({}, M.pieces), last = {};
    Object.keys(T).forEach(name => {
      const path = M.feuilles[name];
      if (!path || !pieces[path]) return;
      pieces[path] = fill(pieces[path], T[name]);
      last[name] = Math.max(2, T[name].length + 1);
    });
    // Les graphiques suivent : chaque plage s'arrête à la dernière ligne remplie de sa feuille
    Object.keys(pieces).forEach(path => {
      if (!/^xl\/charts\/chart\d+\.xml$/.test(path)) return;
      pieces[path] = pieces[path].replace(/<f>('?)([^'!<]+)\1!\$([A-Z]+)\$2:\$([A-Z]+)\$\d+<\/f>/g, (m, q, name, c1, c2) =>
        last[name] ? '<f>' + q + name + q + '!$' + c1 + '$2:$' + c2 + '$' + last[name] + '</f>' : m);
    });
    Object.keys(pieces).forEach(path => zip.file(path, pieces[path]));
    return zip.generateAsync({ type: 'blob', compression: 'DEFLATE', mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  }

  return { build: build, tables: tables, nom: 'Carnet de sport.xlsx' };
})();
