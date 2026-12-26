// Pilote automatique. Chaque lundi, le carnet relit les pesées et les repas notés, puis décide seul :
// la date d'entrée en phase Construction, le repère de calories, le repère de protéines.
// Les règles et leurs limites sont dans data.js (CARNET.AUTO). Chaque décision est écrite en clair dans le journal.
window.Auto = (function () {
  'use strict';
  const C = window.CARNET, S = window.Store, L = window.Logic, R = C.AUTO;
  const ORDER = C.PHASES.map(p => p.id);
  const MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
  const jour = d => (+d.slice(8, 10) === 1 ? '1er' : +d.slice(8, 10)) + ' ' + MOIS[+d.slice(5, 7) - 1];
  const fr = (n, dec) => String(+n.toFixed(dec)).replace('.', ',');
  const kc = n => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, '\u202F');
  const signe = v => { const a = +Math.abs(v).toFixed(1); return (a === 0 ? '' : v > 0 ? '+' : '−') + fr(a, 1); };
  const clone = o => JSON.parse(JSON.stringify(o));
  const phase = id => C.PHASES.find(p => p.id === id);

  // ----- Ce que le carnet sait -----
  function pesees(from, to) {
    const A = S.all(), out = [];
    Object.keys(A).sort().forEach(d => { if (d >= from && d <= to && typeof A[d].poids === 'number') out.push({ d: d, v: A[d].poids }); });
    return out;
  }
  const moyenne = p => p.reduce((a, q) => a + q.v, 0) / p.length;
  // Poids moyen des jours précédant le lundi M, ou null s'il y a trop peu de pesées
  function poidsMoyen(M, jours, min) {
    const p = pesees(L.addDays(M, -jours), L.addDays(M, -1));
    return p.length >= min ? moyenne(p) : null;
  }
  // Tendance en kilos par semaine : droite ajustée sur les pesées depuis le dernier réglage, sur six semaines au plus.
  // Elle vient avec sa marge d'incertitude (se) : peu de pesées ou des pesées qui dansent donnent une marge large, et le pilote attend.
  // Il faut au moins 5 pesées étalées sur 12 jours.
  function tendance(M, depuis) {
    let from = L.addDays(M, -42);
    if (depuis && depuis > from) from = depuis;
    const p = pesees(from, L.addDays(M, -1));
    if (p.length < 5 || L.diffDays(p[p.length - 1].d, p[0].d) < 12) return null;
    const x = p.map(q => L.diffDays(q.d, p[0].d)), mx = x.reduce((a, b) => a + b, 0) / x.length, my = moyenne(p);
    let sxy = 0, sxx = 0, sr = 0;
    p.forEach((q, i) => { sxy += (x[i] - mx) * (q.v - my); sxx += (x[i] - mx) * (x[i] - mx); });
    if (!sxx) return null;
    const pente = sxy / sxx;
    p.forEach((q, i) => { const r = q.v - (my + pente * (x[i] - mx)); sr += r * r; });
    const bruit = Math.max(Math.sqrt(sr / (p.length - 2)), 0.3);       // une balance et un corps varient d'au moins 300 g d'un jour à l'autre
    return { v: pente * 7, se: bruit / Math.sqrt(sxx) * 7, n: p.length };
  }
  // Calories réellement notées sur 14 jours : seuls comptent les jours où midi et soir sont remplis
  function repas(M) {
    const A = S.all();
    let n = 0, sum = 0;
    for (let i = 1; i <= 14; i++) {
      const x = A[L.addDays(M, -i)], r = x && x.repas;
      if (r && r.midi && r.soir && typeof r.midi.k === 'number' && typeof r.soir.k === 'number') { n++; sum += r.midi.k + r.soir.k + ((r.autre && r.autre.k) || 0); }
    }
    return { n: n, moy: n ? sum / n : null };
  }

  // ----- Le bilan du lundi -----
  function run(today) {
    const st = S.settings(), a0 = st.auto || {}, t = today || S.today();
    if (a0.on === false || t < C.DEBUT) return false;
    const M = L.mondayOf(t);
    if (a0.last === M) return false;
    const a = clone(a0), lignes = [], decisions = [];
    let kcal = st.kcalObj, prot = st.protObj;
    const dit = (m, decision) => { lignes.push(m); if (decision) decisions.push(m); };
    if (!a.journal) a.journal = [];
    if (!a0.last) dit('Le pilote automatique est en route : chaque lundi, il relit tes pesées et tes repas et ajuste tes repères.');

    // 1. Entrée en phase Construction : avancée si l'objectif de poids est atteint, repoussée d'une semaine à la fois sinon
    const prevue = phase('construction').from;
    let w7 = poidsMoyen(M, 7, 3);
    if (w7 === null) w7 = poidsMoyen(M, 14, 2);
    const atteint = w7 !== null && w7 <= st.poidsObj + R.marge;
    if (!a.fige) {
      const p = a.bascule || prevue;
      if (M < prevue) {
        if (atteint && M >= R.tot) {
          a.bascule = M; a.fige = true;
          const sem = Math.round(L.diffDays(prevue, M) / 7);
          dit('Objectif atteint à un demi-kilo près : ' + fr(w7, 1) + ' kg de moyenne pour ' + fr(st.poidsObj, 1) + ' visés. La phase Construction commence aujourd\'hui, ' + sem + (sem > 1 ? ' semaines' : ' semaine') + ' plus tôt que prévu.', true);
        }
      } else if (atteint || w7 === null || M >= R.tard) {
        a.bascule = p; a.fige = true;
        if (p > prevue) {
          dit(atteint ? 'Objectif atteint à un demi-kilo près : ' + fr(w7, 1) + ' kg de moyenne pour ' + fr(st.poidsObj, 1) + ' visés. La phase Construction commence.' :
            w7 === null ? 'Pas assez de pesées pour juger de ton poids : la phase Construction commence sans attendre davantage.' :
            'La perte de gras a été prolongée au maximum, tu es à ' + fr(w7, 1) + ' kg de moyenne. L\'entraînement passe en phase Construction pour garder le temps de construire avant décembre.', true);
        }
      } else {
        a.bascule = L.addDays(M, 7);
        dit('Tu es à ' + fr(w7, 1) + ' kg de moyenne pour ' + fr(st.poidsObj, 1) + ' visés : la perte de gras continue une semaine de plus. La phase Construction commencera au plus tard le ' + jour(R.tard) + '.', true);
      }
    }

    // 2. Changement de phase : l'entraînement suit le calendrier, l'assiette suit le poids.
    //    a.nutri dit sur quelle cible de poids le pilote règle les calories : tant que l'objectif n'est pas atteint, il reste en perte de gras.
    const ph = L.phaseOf(M, a.bascule || null);
    let regle = false;                                  // un réglage de calories ce lundi : pas de second réglage dans le même bilan
    if (ph) {
      const i0 = a.ph ? ORDER.indexOf(a.ph) : -1, i1 = ORDER.indexOf(ph.id), avant = kcal;
      if (i0 < 0) { a.kcalDate = M; a.nutri = ph.id === 'reprise' ? 'seche' : ph.id; }
      else if (i1 > i0) {
        for (let i = i0 + 1; i <= i1; i++) {
          const id = ORDER[i];
          if (id === 'seche') a.nutri = 'seche';
          else if (id === 'construction') { if (atteint || w7 === null) { kcal += R.entree.construction; a.nutri = 'construction'; } }
          else if (id === 'affutage' && a.nutri === 'construction') { kcal += R.entree.affutage; a.nutri = 'affutage'; }
        }
        kcal = Math.min(R.plafond, Math.max(R.plancher, kcal));
        dit('Phase ' + ph.nom + ' : ' + R.entrainement[ph.id] + '.' +
          (kcal !== avant ? ' Ton repère passe de ' + kc(avant) + ' à ' + kc(kcal) + ' kcal par jour.' :
            (ph.id !== 'seche' && a.nutri === 'seche') ? ' Côté assiette, tu restes en perte de gras jusqu\'à ' + fr(st.poidsObj, 1) + ' kg : ton repère de calories ne change pas.' : ''), true);
        if (kcal !== avant) { a.kcalDate = M; regle = true; }
      } else if (a.nutri === 'seche' && atteint && (ph.id === 'construction' || ph.id === 'affutage')) {
        // L'objectif de poids arrive après le changement de phase : l'assiette rattrape l'entraînement
        a.nutri = ph.id;
        if (ph.id === 'construction') {
          kcal = Math.min(R.plafond, kcal + R.entree.construction); a.kcalDate = M; regle = true;
          dit('Objectif atteint à un demi-kilo près : ' + fr(w7, 1) + ' kg de moyenne pour ' + fr(st.poidsObj, 1) + ' visés. Tu passes en alimentation de construction, ton repère monte de ' + kc(avant) + ' à ' + kc(kcal) + ' kcal par jour.', true);
        } else {
          dit('Objectif atteint à un demi-kilo près : ' + fr(w7, 1) + ' kg de moyenne pour ' + fr(st.poidsObj, 1) + ' visés. Le pilote passe sur le déficit léger de la phase Affûtage.', true);
        }
      }
      a.ph = ph.id;
    }

    // 3. Calories : un cran de plus ou de moins quand la tendance du poids sort nettement de la cible.
    //    Monter protège le muscle, une marge d'incertitude suffit. Baisser demande deux marges et des repas notés qui suivent le repère.
    const cible = ph && R.cible[ph.id === 'reprise' ? 'reprise' : (a.nutri || ph.id)];
    if (cible && !regle && (!a.kcalDate || L.diffDays(M, a.kcalDate) >= R.attente)) {
      const tr = tendance(M, a.kcalDate), lo = cible[0], hi = cible[1];
      if (tr === null) {
        dit('Pas assez de pesées pour régler tes calories : il en faut 5 depuis le dernier réglage, étalées sur 12 jours. Pèse-toi au moins deux fois par semaine, le matin à jeun.');
      } else if (lo !== null && tr.v + tr.se < lo) {
        // Très loin de la cible (plus de 400 g par semaine d'écart) : deux crans d'un coup, le muscle n'attend pas
        const avant = kcal; kcal = Math.min(R.plafond, kcal + R.pas * (lo - tr.v > 0.4 ? 2 : 1));
        dit((lo < 0 ? 'Tu perds ' + fr(-tr.v, 1) + ' kg par semaine, c\'est trop rapide pour garder ton muscle.' : 'Ton poids baisse de ' + fr(-tr.v, 1) + ' kg par semaine alors que cette phase demande de manger assez.') +
          (kcal !== avant ? ' Ton repère monte de ' + kc(avant) + ' à ' + kc(kcal) + ' kcal par jour.' : ''), kcal !== avant);
        if (kcal !== avant) a.kcalDate = M;
      } else if (hi !== null && tr.v - 2 * tr.se > hi) {
        const r = repas(M), constat = hi > 0 ? 'Tu prends ' + fr(tr.v, 1) + ' kg par semaine, plus vite que la cible.' :
          +tr.v.toFixed(1) >= 0 ? 'Ton poids évolue de ' + signe(tr.v) + ' kg par semaine au lieu de baisser.' : 'Tu perds ' + fr(-tr.v, 1) + ' kg par semaine, plus lentement que prévu.';
        if (r.n < 5) {
          dit(constat + ' Tes repas sont trop peu notés pour savoir si le repère est trop haut : note midi et soir au moins 5 jours sur 14, le pilote décidera ensuite.');
        } else if (r.moy > kcal + 150) {
          dit(constat + ' Tu notes en moyenne ' + kc(r.moy) + ' kcal par jour pour un repère de ' + kc(kcal) + ' : le repère ne bouge pas, c\'est cet écart qu\'il faut réduire.');
        } else if (kcal <= R.plancher) {
          dit(constat + ' Ton repère est déjà au plancher de ' + kc(R.plancher) + ' kcal, le pilote ne descend pas plus bas. Gagne plutôt en dépense : marche, pas quotidiens, séances tenues.');
        } else {
          const avant = kcal; kcal = Math.max(R.plancher, kcal - R.pas);
          dit(constat + ' Tes repas notés suivent le repère, il baisse donc de ' + kc(avant) + ' à ' + kc(kcal) + ' kcal par jour.', true);
          a.kcalDate = M;
        }
      } else if ((lo !== null && tr.v < lo) || (hi !== null && tr.v > hi)) {
        dit('Ton poids évolue de ' + signe(tr.v) + ' kg par semaine, un peu hors de la cible, mais la tendance n\'est pas encore assez nette pour toucher à tes calories. Le pilote regarde de nouveau lundi prochain.');
      } else if (hi !== null) {
        dit('Ton poids évolue de ' + signe(tr.v) + ' kg par semaine, dans la cible. Tes calories ne changent pas.');
      }
    }

    // 4. Protéines : 1,6 g par kilo du poids actuel, sans descendre sous ce que demande le poids visé
    const w14 = poidsMoyen(M, 14, 2);
    if (ph && w14 !== null) {
      const vise = Math.min(250, Math.max(80, Math.round(1.6 * Math.max(w14, st.poidsObj) / 5) * 5));
      if (Math.abs(vise - prot) >= 10) {
        dit('Protéines : ton repère passe de ' + prot + ' à ' + vise + ' g par jour, soit 1,6 g par kilo pour ' + fr(Math.max(w14, st.poidsObj), 1) + ' kg.', true);
        prot = vise;
      }
    }

    decisions.forEach(m => a.journal.push({ d: M, m: m, k: kcal, p: prot }));
    a.journal = a.journal.slice(-60);
    a.last = M;
    a.bilan = { d: M, l: lignes };
    S.setSettings({ kcalObj: kcal, protObj: prot, auto: a });
    return true;
  }

  // Ce que l'écran des réglages affiche du pilote
  function etat() {
    const st = S.settings(), a = st.auto || {}, prevue = phase('construction').from, b = a.bascule || prevue;
    return { on: a.on !== false, bascule: b, prevue: prevue, fige: !!a.fige, tot: R.tot, tard: R.tard, journal: a.journal || [], bilan: a.bilan || null };
  }

  return { run: run, etat: etat, tendance: tendance, repas: repas, poidsMoyen: poidsMoyen, jour: jour };
})();
