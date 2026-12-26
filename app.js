// Interface du carnet : cinq rubriques, une seule colonne. Chaque saisie passe par Store, qui garde et synchronise.
(function () {
  'use strict';
  const C = window.CARNET, S = window.Store, Ch = window.Charts;
  const $ = id => document.getElementById(id);
  const all = (sel, root) => Array.from((root || document).querySelectorAll(sel));
  const JOURS = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'];
  const MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
  const VIEWS = { aujourdhui: 'Aujourd\'hui', seance: 'Séance', corps: 'Corps', progres: 'Progrès', reglages: 'Réglages' };
  const REPRISE = '2026-12-24';                 // premier jour noté, à l'hôtel

  // ----- Règles du programme, voir logic.js -----
  const { toDate, addDays, diffDays, mondayOf, hotelJour, hotelProg, entreDeux, prochaine, phases, phaseOf, isV2, variant, weekNo, planned, setsFor, sortedDays, nextSalle, defaultLieu, sessionKey, exos, stats, isDone, repRange, repsOf, conseil, repTxt, lastLoad, exName } = window.Logic;

  // ----- Affichage des dates et des nombres -----
  const cap = s => s.charAt(0).toUpperCase() + s.slice(1);
  const longDay = d => { const x = toDate(d); return cap(JOURS[x.getDay()]) + ' ' + x.getDate() + ' ' + MOIS[x.getMonth()]; };
  const fr = (v, dec) => Ch.fmt(v, dec === undefined ? 1 : dec);
  const litres = cl => fr(cl / 100, 2) + ' L';
  const hm = h => { const m = Math.round(h * 60); return Math.floor(m / 60) + ' h ' + ('0' + (m % 60)).slice(-2); };
  const signed = (v, dec) => (v > 0 ? '+' : v < 0 ? '−' : '') + fr(Math.abs(v), dec);
  function parseNum(s) { const t = String(s).replace(',', '.').replace(/\s/g, ''); if (t === '') return null; const n = Number(t); return isFinite(n) ? n : NaN; }
  function h(tag, cls, text) { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; }
  const restLabel = s => s >= 120 ? Math.floor(s / 60) + ' min' + (s % 60 ? ' ' + (s % 60) : '') : s + ' s';

  // ----- Sonnerie de fin de repos -----
  // Les trois notes sont programmées au moment où tu coches la série, seul instant où le navigateur autorise le son.
  let actx = null, beeps = [];
  function cancelBeep() { beeps.forEach(o => { try { o.stop(0); o.disconnect(); } catch (e) {} }); beeps = []; }
  function armBeep(sec, force) {
    cancelBeep();
    if (!S.settings().son && !force) return;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      actx = actx || new AC();
      if (actx.state === 'suspended') actx.resume();
      const t0 = actx.currentTime + sec;
      [[0, 880], [0.26, 880], [0.52, 1175]].forEach(n => {
        const o = actx.createOscillator(), g = actx.createGain();
        o.type = 'sine'; o.frequency.value = n[1];
        g.gain.setValueAtTime(0.0001, t0 + n[0]);
        g.gain.exponentialRampToValueAtTime(0.6, t0 + n[0] + 0.02);
        g.gain.exponentialRampToValueAtTime(0.0001, t0 + n[0] + 0.22);
        o.connect(g); g.connect(actx.destination);
        o.start(t0 + n[0]); o.stop(t0 + n[0] + 0.25);
        beeps.push(o);
      });
    } catch (e) {}
  }

  // ----- Minuteur de repos, calé sur l'horloge -----
  const rest = $('rest'), restT = $('rest-t'), restL = $('rest-l'), restFill = $('rest-fill');
  let endAt = 0, total = 0, tick = null, hideT = null, wake = null;
  const fmtRest = s => Math.floor(s / 60) + ':' + ('0' + (s % 60)).slice(-2);
  function stopRest() {
    clearInterval(tick); clearTimeout(hideT); tick = null; cancelBeep();
    rest.hidden = true; rest.classList.remove('go');
    if (wake) { try { wake.release(); } catch (e) {} wake = null; }
  }
  function stepRest() {
    const left = Math.max(0, Math.ceil((endAt - Date.now()) / 1000));
    restT.textContent = fmtRest(left);
    restFill.style.width = (100 * Math.max(0, endAt - Date.now()) / (total * 1000)) + '%';
    if (left <= 0) {
      clearInterval(tick); tick = null;
      rest.classList.add('go'); restL.textContent = 'Repos terminé'; restT.textContent = 'Go';
      hideT = setTimeout(stopRest, 5000);
    }
  }
  function startRest(sec) {
    stopRest();
    total = sec; endAt = Date.now() + sec * 1000;
    restL.textContent = 'Repos'; rest.hidden = false;
    armBeep(sec);
    // Garder l'écran allumé pendant le repos, quand le téléphone l'accepte
    try { if (navigator.wakeLock) navigator.wakeLock.request('screen').then(w => { wake = w; }, () => {}); } catch (e) {}
    stepRest(); tick = setInterval(stepRest, 250);
  }
  $('rest-skip').addEventListener('click', stopRest);
  $('rest-plus').addEventListener('click', () => {
    if (!tick) return;
    endAt += 30000; total += 30;
    armBeep(Math.max(0, (endAt - Date.now()) / 1000));
    stepRest();
  });

  // ----- Séance -----
  let built = '', curEx = {};
  // Le programme affiché (shown) est distinct de la séance enregistrée : feuilleter une autre séance ne touche pas à la fiche du jour.
  let shown = null;
  const recorded = doc => { const s = doc.seance; return !!(s && (s.fini || Object.keys(s.done).length || Object.keys(s.kg).length)); };
  function viewKey() {
    const d = S.today();
    if (!shown || shown.d !== d) { const k = sessionKey(S.day(d), d); shown = { d: d, lieu: k.lieu, prog: k.prog }; }
    return shown;
  }
  function consulting() {
    const doc = S.day(S.today()), v = viewKey();
    return recorded(doc) && (doc.seance.lieu !== v.lieu || doc.seance.prog !== v.prog);
  }
  function upSeance(fn) {
    const d = S.today(), v = viewKey();
    if (consulting()) return;
    S.update(d, doc => {
      if (!doc.seance) doc.seance = { lieu: v.lieu, prog: v.prog, done: {}, kg: {}, feel: {} };
      else if (!recorded(doc)) { doc.seance.lieu = v.lieu; doc.seance.prog = v.prog; }
      fn(doc.seance);
    });
  }
  function card(ex, sets) {
    const art = h('article', 'ex'); art.dataset.ex = ex.id;
    if (ex.img) {
      const b = h('button', 'ph'), im = document.createElement('img');
      b.type = 'button'; b.dataset.full = ex.img + '-grand.jpg'; b.setAttribute('aria-label', 'Agrandir la photo, ' + ex.nom);
      im.src = ex.img + '.jpg'; im.width = 360; im.height = 480; im.alt = 'Machine : ' + ex.nom;
      b.appendChild(im); art.appendChild(b);
    }
    const tx = h('div', 'tx'), dose = h('p', 'dose');
    tx.appendChild(h('h3', '', ex.nom));
    dose.appendChild(h('b', 'num', ex.dose || (sets + ' × ' + ex.reps)));
    if (ex.pill) dose.appendChild(h('span', 'pill num', ex.pill));
    const sub = [ex.sub, ex.repos ? 'repos ' + restLabel(ex.repos) : ''].filter(Boolean).join(' · ');
    if (sub) dose.appendChild(h('span', '', sub));
    tx.appendChild(dose);
    if (ex.cue) tx.appendChild(h('p', 'cue', ex.cue));
    if (ex.alt) tx.appendChild(h('p', 'alt', ex.alt));
    if (ex.stretch) {
      const ul = h('ul', 'stretch');
      ex.stretch.forEach(k => {
        const s = C.STRETCH[k], li = h('li'), div = h('div');
        li.insertAdjacentHTML('beforeend', s.svg);          // schéma fourni par le carnet lui-même
        div.append(h('b', '', s.nom), h('span', 't num', s.dur), h('span', 'c', s.cue));
        li.appendChild(div); ul.appendChild(li);
      });
      tx.appendChild(ul);
    }
    if (ex.unit) {
      const ld = h('div', 'load'), lab = h('label', '', 'Charge'), inp = document.createElement('input'), use = h('button', 'use');
      lab.htmlFor = 'kg-' + ex.id;
      inp.type = 'text'; inp.className = 'n kg'; inp.id = 'kg-' + ex.id; inp.dataset.ex = ex.id;
      inp.inputMode = 'decimal'; inp.autocomplete = 'off'; inp.maxLength = 6; inp.placeholder = '0';
      use.type = 'button'; use.dataset.ex = ex.id; use.hidden = true;
      ld.append(lab, inp, h('span', 'u', ex.unit), use, h('span', 'last'));
      tx.appendChild(ld);
    }
    const sw = h('div', 'sets'); sw.setAttribute('role', 'group'); sw.setAttribute('aria-label', 'Séries');
    const rr = repRange(ex);
    if (rr) sw.classList.add('suivi');
    for (let i = 0; i < sets; i++) {
      if (rr) {
        // Série comptée : on touche le nombre de répétitions atteint
        const row = h('div', 'serie'); row.dataset.key = ex.id + ':' + i;
        row.appendChild(h('span', 'sn num', String(i + 1)));
        for (let n = rr.lo - 1; n <= rr.hi; n++) {
          const b = h('button', 'rep num' + (n < rr.lo ? ' moins' : ''), n < rr.lo ? '< ' + rr.lo : String(n));
          b.type = 'button'; b.dataset.n = String(n); b.setAttribute('aria-pressed', 'false');
          b.setAttribute('aria-label', 'Série ' + (i + 1) + ', ' + (n < rr.lo ? 'moins de ' + rr.lo : n) + ' répétitions');
          row.appendChild(b);
        }
        sw.appendChild(row);
        continue;
      }
      const b = h('button', 'set num', sets === 1 && !ex.reps ? 'Fait' : String(i + 1));
      b.type = 'button'; b.dataset.key = ex.id + ':' + i; b.setAttribute('aria-pressed', 'false');
      sw.appendChild(b);
    }
    tx.appendChild(sw);
    if (ex.unit) {
      const fl = h('div', 'feel'); fl.hidden = true;
      fl.appendChild(h('span', '', 'C\'était'));
      ['facile', 'bien', 'dur'].forEach(f => {
        const b = h('button', '', cap(f)); b.type = 'button'; b.dataset.feel = f; b.dataset.ex = ex.id; b.setAttribute('aria-pressed', 'false');
        fl.appendChild(b);
      });
      tx.appendChild(fl);
    }
    art.appendChild(tx);
    return art;
  }
  function buildSeance() {
    const d = S.today(), k = viewKey(), ph = k.lieu === 'salle' ? phaseOf(d) : null;
    const sig = [d, k.lieu, k.prog, ph ? ph.id : ''].join('|');
    if (sig === built) return;
    built = sig; curEx = {};
    const L = C.LIEUX[k.lieu], seg = $('prog-seg'), list = $('seance-list'), plan = k.lieu === 'salle' ? planned(d) : null;
    seg.textContent = '';
    L.ordre.forEach(p => {
      const b = h('button', '', L.seances[p].court); b.type = 'button'; b.dataset.prog = p;
      b.appendChild(h('small', '', p === plan ? 'aujourd\'hui' : (L.seances[p].jour || L.seances[p].duree)));
      seg.appendChild(b);
    });
    const note = $('phase-note');
    note.hidden = !ph;
    if (ph) note.textContent = 'Phase ' + ph.nom.toLowerCase() + ', semaine ' + weekNo(d) + ' sur 50. ' + ph.note;
    list.textContent = '';
    L.seances[k.prog].blocs.forEach((b, bi) => {
      const sec = h('section', 'bloc'), h2 = h('h2');
      h2.append(h('span', 'k num', String(bi + 1)), document.createTextNode(b.titre), h('span', 't num', b.min + ' min'));
      sec.appendChild(h2);
      if (b.regle) sec.appendChild(h('p', 'rule', b.regle));
      b.ex.forEach(x => { const ex = variant(x, ph); curEx[ex.id] = ex; sec.appendChild(card(ex, setsFor(ex, ph))); });
      list.appendChild(sec);
    });
  }
  function paintSeance() {
    buildSeance();
    const d = S.today(), doc = S.day(d), k = viewKey(), cons = consulting();
    const s = (!cons && doc.seance) || { done: {}, kg: {}, feel: {} };
    $('cons-card').hidden = !cons;
    if (cons) {
      const rec = C.LIEUX[doc.seance.lieu].seances[doc.seance.prog], st = stats(doc, d);
      $('cons-txt').textContent = 'Ta séance enregistrée aujourd\'hui : ' + rec.nom + (doc.seance.lieu === 'salle' ? ', à la salle' : ', à l\'hôtel') +
        (st.fini ? ', terminée.' : ', ' + st.n + ' sur ' + st.total + '.') + ' Ici tu peux lire le programme, rien n\'est modifié.';
    }
    all('#seance-list .set, #seance-list .rep, #seance-list .kg, #seance-list .use, #seance-list .feel button').forEach(b => { b.disabled = cons; });
    all('#lieu-seg button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.lieu === k.lieu)));
    all('#prog-seg button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.prog === k.prog)));
    let tot = 0, n = 0;
    all('#seance-list .ex').forEach(art => {
      const ex = curEx[art.dataset.ex];
      let ok = true;
      all('.set, .serie', art).forEach(b => {
        const on = !!s.done[b.dataset.key];
        tot++;
        if (on) n++; else ok = false;
        if (b.classList.contains('set')) { b.setAttribute('aria-pressed', String(on)); return; }
        const got = on && s.reps ? s.reps[b.dataset.key] : undefined;
        b.classList.toggle('ok', on);
        all('.rep', b).forEach(c => c.setAttribute('aria-pressed', String(typeof got === 'number' && +c.dataset.n === got)));
      });
      art.classList.toggle('all', ok);
      if (!ex.unit) return;
      const inp = art.querySelector('.kg'), v = s.kg[ex.id], last = lastLoad(ex.id, d), use = art.querySelector('.use');
      if (document.activeElement !== inp) { inp.value = typeof v === 'number' ? fr(v, 2) : ''; inp.removeAttribute('aria-invalid'); }
      let txt = 'Première fois, note ta charge de départ.', sug = null;
      if (last) {
        const cs = conseil(ex, last), rg = repRange(ex);
        sug = cs.kg;
        const tete = 'Dernière fois : ' + fr(last.kg, 2) + ' kg le ' + Ch.shortDay(last.d) + (last.reps.length ? ', ' + last.reps.map(x => repTxt(x, rg)).join(', ') + ' répétitions' : '');
        txt = tete + (/\.$/.test(tete) ? '' : '.') + (cs.t ? ' ' + cs.t : '');
      }
      art.querySelector('.last').textContent = txt;
      use.hidden = !(sug !== null && typeof v !== 'number');
      if (sug !== null) { use.textContent = 'Mettre ' + fr(sug, 2) + ' kg'; use.dataset.v = String(sug); }
      const fl = art.querySelector('.feel');
      fl.hidden = !ok;
      all('button', fl).forEach(b => b.setAttribute('aria-pressed', String(s.feel[ex.id] === b.dataset.feel)));
    });
    $('prog-nom').textContent = C.LIEUX[k.lieu].seances[k.prog].nom;
    $('prog-count').textContent = n + ' sur ' + tot;
    $('prog-fill').style.width = (tot ? 100 * n / tot : 0) + '%';
    $('fin-card').hidden = !s.fini;
    $('fin-btn').hidden = cons || !!s.fini || n === 0;
    $('reset-btn').hidden = cons || n === 0;
    $('prog-count').parentElement.parentElement.hidden = cons;
    if (s.fini) {
      const nk = Object.keys(s.kg).length;
      $('fin-txt').textContent = n + ' séries sur ' + tot + (nk ? ', ' + nk + (nk > 1 ? ' charges notées' : ' charge notée') : '') + '. C\'est dans le carnet.';
    }
  }
  $('lieu-seg').addEventListener('click', e => {
    const b = e.target.closest('button[data-lieu]'); if (!b) return;
    const lieu = b.dataset.lieu, d = S.today(), doc = S.day(d);
    if (viewKey().lieu === lieu) return;
    shown = { d: d, lieu: lieu, prog: (recorded(doc) && doc.seance.lieu === lieu) ? doc.seance.prog : lieu === 'salle' ? (planned(d) || nextSalle(d)) : hotelProg(d) };
    paintSeance();
  });
  $('prog-seg').addEventListener('click', e => {
    const b = e.target.closest('button[data-prog]'); if (!b) return;
    shown = { d: S.today(), lieu: viewKey().lieu, prog: b.dataset.prog };
    paintSeance();
  });
  $('seance-list').addEventListener('click', e => {
    const set = e.target.closest('.set'), use = e.target.closest('.use'), feel = e.target.closest('.feel button'), ph = e.target.closest('.ph');
    const rep = e.target.closest('.rep');
    if ((set || rep || use || feel) && consulting()) return;
    if (rep) {
      const key = rep.parentElement.dataset.key, ex = curEx[key.split(':')[0]], nb = +rep.dataset.n;
      let etat = '';                                   // 'nouveau' : série tout juste faite ; 'corrige' : nombre modifié ; 'retire' : série décochée
      upSeance(s => {
        s.reps = s.reps || {};
        if (s.done[key] && s.reps[key] === nb) { delete s.done[key]; delete s.reps[key]; etat = 'retire'; }
        else { etat = s.done[key] ? 'corrige' : 'nouveau'; s.done[key] = true; s.reps[key] = nb; }
      });
      const st = stats(S.day(S.today()), S.today());
      if (etat === 'nouveau' && st.n === st.total) { upSeance(s => { s.fini = true; }); stopRest(); }
      else if (etat === 'nouveau' && ex && ex.repos) startRest(ex.repos);
      else if (etat === 'retire') stopRest();
    } else if (set) {
      const key = set.dataset.key, ex = curEx[key.split(':')[0]];
      let on = false;
      upSeance(s => { on = !s.done[key]; if (on) s.done[key] = true; else delete s.done[key]; });
      const st = stats(S.day(S.today()), S.today());
      if (on && st.n === st.total) { upSeance(s => { s.fini = true; }); stopRest(); }
      else if (on && ex && ex.repos) startRest(ex.repos);
      else if (!on) stopRest();
    } else if (use) {
      upSeance(s => { s.kg[use.dataset.ex] = Number(use.dataset.v); });
    } else if (feel) {
      upSeance(s => { if (s.feel[feel.dataset.ex] === feel.dataset.feel) delete s.feel[feel.dataset.ex]; else s.feel[feel.dataset.ex] = feel.dataset.feel; });
    } else if (ph) {
      const im = ph.querySelector('img');
      opener = ph; zoomImg.src = ph.dataset.full || im.src; zoomImg.alt = im.alt;
      zoomCap.textContent = ph.closest('.ex').querySelector('h3').textContent;
      zoom.hidden = false; $('zoom-close').focus();
    }
  });
  $('seance-list').addEventListener('input', e => {
    const inp = e.target.closest('.kg'); if (!inp || consulting()) return;
    const n = parseNum(inp.value);
    if (n !== null && !(n >= 0 && n <= 600)) { inp.setAttribute('aria-invalid', 'true'); return; }
    inp.removeAttribute('aria-invalid');
    upSeance(s => { if (n === null) delete s.kg[inp.dataset.ex]; else s.kg[inp.dataset.ex] = Math.round(n * 100) / 100; });
  });
  $('seance-list').addEventListener('focusout', e => { if (e.target.closest('.kg')) paintSeance(); });
  $('fin-btn').addEventListener('click', () => { upSeance(s => { s.fini = true; }); stopRest(); });
  $('cons-back').addEventListener('click', () => { const d = S.today(), s = S.day(d).seance; if (s) shown = { d: d, lieu: s.lieu, prog: s.prog }; paintSeance(); window.scrollTo(0, 0); });
  let swapT = null;
  $('cons-swap').addEventListener('click', () => {
    const b = $('cons-swap'), d = S.today(), v = viewKey();
    if (!b.classList.contains('arm')) {
      b.classList.add('arm'); b.textContent = 'Touche encore : les séries cochées aujourd\'hui seront effacées';
      swapT = setTimeout(() => { b.classList.remove('arm'); b.textContent = 'Faire celle-ci à la place'; }, 5000);
      return;
    }
    clearTimeout(swapT); b.classList.remove('arm'); b.textContent = 'Faire celle-ci à la place';
    S.update(d, doc => { if (!doc.seance) return; doc.seance.lieu = v.lieu; doc.seance.prog = v.prog; doc.seance.done = {}; delete doc.seance.reps; delete doc.seance.fini; });
    stopRest(); paintSeance();
  });
  let armT = null;
  $('reset-btn').addEventListener('click', () => {
    const b = $('reset-btn');
    if (!b.classList.contains('arm')) {
      b.classList.add('arm'); b.textContent = 'Touche encore pour tout décocher';
      armT = setTimeout(() => { b.classList.remove('arm'); b.textContent = 'Décocher toute la séance'; }, 4000);
      return;
    }
    clearTimeout(armT); b.classList.remove('arm'); b.textContent = 'Décocher toute la séance';
    upSeance(s => { s.done = {}; delete s.reps; delete s.fini; });
    stopRest(); window.scrollTo(0, 0);
  });

  // Photo en grand
  const zoom = $('zoom'), zoomImg = $('zoom-img'), zoomCap = $('zoom-cap');
  let opener = null;
  function closeZoom() { zoom.hidden = true; zoomImg.removeAttribute('src'); if (opener) opener.focus(); opener = null; }
  zoom.addEventListener('click', closeZoom);
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && !zoom.hidden) closeZoom(); });

  // ----- Aujourd'hui -----
  let cur = S.today();
  function facts(d) {
    const out = [], ds = sortedDays(), ws = ds.filter(x => typeof S.all()[x].poids === 'number');
    const mon = mondayOf(d);
    let wk = 0;
    for (let i = 0; i < 7; i++) { const x = addDays(mon, i); if (x <= d && isDone(S.all()[x], x)) wk++; }
    if (wk) out.push(wk + (wk > 1 ? ' séances faites' : ' séance faite') + ' cette semaine.');
    if (ws.length > 1) {
      const delta = S.all()[ws[ws.length - 1]].poids - S.all()[ws[0]].poids;
      if (delta < -0.2) out.push(fr(-delta) + ' kg de moins depuis ta première pesée.');
    }
    const total = ds.filter(x => isDone(S.all()[x], x)).length;
    if (total > 1) out.push(total + ' séances dans le carnet depuis la reprise.');
    if (d < C.DEBUT) out.push('Le programme à la salle démarre dans ' + diffDays(C.DEBUT, d) + ' jours.');
    return out;
  }
  function paintHome() {
    const t = S.today(); if (cur > t) cur = t;
    const doc = S.day(cur), st = S.settings(), i = Math.max(0, diffDays(cur, REPRISE));
    $('day-label').textContent = cur === t ? 'Aujourd\'hui, ' + longDay(cur).toLowerCase() : cur === addDays(t, -1) ? 'Hier, ' + longDay(cur).toLowerCase() : longDay(cur);
    $('day-next').disabled = cur >= t;
    const f = facts(cur);
    $('mot').textContent = C.OUV[i % C.OUV.length];
    $('mot2').textContent = C.SUITE[i % C.SUITE.length] + (f.length ? ' ' + f[i % f.length] : '');

    // Rappel de sauvegarde, version autonome seulement
    const rs = cur === t ? rappelSauvegarde() : null;
    $('sauv-card').hidden = !rs;
    if (rs) $('sauv-txt').textContent = (rs.jamais ? 'Aucune sauvegarde depuis ' + rs.jours + ' jours.' : 'Dernière sauvegarde il y a ' + rs.jours + ' jours.') +
      ' Tes données ne vivent que sur cet appareil : enregistre ce fichier dans Fichiers ou iCloud, ou mets ton Excel à jour.';

    // Bilan du pilote : visible toute la semaine du lundi où il a été fait
    const au = st.auto || {}, bl = (au.on !== false && au.bilan && au.bilan.l.length && au.bilan.d === mondayOf(t) && cur >= au.bilan.d) ? au.bilan : null;
    $('bilan-card').hidden = !bl;
    if (bl && $('bilan-list').dataset.sig !== bl.d + bl.l.join('|')) {
      $('bilan-list').dataset.sig = bl.d + bl.l.join('|'); $('bilan-list').textContent = '';
      $('bilan-quand').textContent = 'du lundi ' + Ch.shortDay(bl.d);
      bl.l.forEach(m => $('bilan-list').appendChild(h('li', '', m)));
    }

    // Séance du jour
    const s = stats(doc, cur), se = C.LIEUX[s.key.lieu].seances[s.key.prog], isToday = cur === t;
    const libre = !doc.seance && s.key.lieu === 'hotel' && entreDeux(cur);          // séjour fini, programme pas encore commencé
    const repos = libre || (!doc.seance && s.key.lieu === 'salle' && !planned(cur));
    $('hs-quand').textContent = isToday ? 'du jour' : 'de ce jour';
    $('hs-nom').textContent = repos ? 'Repos' : se.nom;
    $('hs-etat').textContent = repos ? '' : s.fini ? 'terminée' : s.n ? s.n + ' sur ' + s.total : isToday ? 'à faire' : 'pas faite';
    $('hs-detail').textContent = libre ? 'Le séjour est fini. Le programme à la salle démarre le lundi 11 janvier : d\'ici là, marche et dors bien.' :
      repos ? 'Jour de récupération : marche, eau, sommeil. Prochaines séances lundi, mercredi et vendredi.' :
      (se.resume ? ((se.resume2 && s.key.lieu === 'salle' && isV2(phaseOf(cur))) ? se.resume2 : se.resume) + ', ' : '') + se.duree + (s.key.lieu === 'salle' ? ', à la salle' : ', à l\'hôtel');
    // Ce qui t'attend ensuite : demain, ou la prochaine séance prévue
    const nx = isToday ? prochaine(t) : null;
    $('hs-demain').hidden = !nx;
    if (nx) {
      const sx = C.LIEUX[nx.lieu].seances[nx.prog], quoi = sx.nom + ', ' + sx.duree + (nx.lieu === 'salle' ? ', à la salle' : '') + '.';
      $('hs-demain').textContent = nx.d === addDays(t, 1) ? 'Demain : ' + quoi : 'Demain : repos. Prochaine séance ' + longDay(nx.d).toLowerCase() + ' : ' + quoi;
    }
    $('hs-go').hidden = !isToday;
    $('hs-go').textContent = repos ? 'Faire une séance quand même' : s.fini ? 'Revoir la séance' : s.n ? 'Reprendre la séance' : 'Ouvrir la séance';

    // Eau
    const eau = doc.eau || 0;
    $('eau-v').textContent = litres(eau); $('eau-o').textContent = litres(st.eauObj);
    $('eau-bar').style.width = Math.min(100, 100 * eau / st.eauObj) + '%';
    $('eau-meter').classList.toggle('full', eau >= st.eauObj);

    // Sommeil
    $('som-v').textContent = doc.som ? hm(doc.som.h) : 'À noter';
    $('som-clear').hidden = !doc.som;
    const nights = sortedDays().filter(x => x <= cur && S.all()[x].som).slice(-7).map(x => S.all()[x].som.h);
    $('som-moy').textContent = nights.length > 1 ? 'Moyenne de tes ' + nights.length + ' dernières nuits : ' + hm(nights.reduce((a, b) => a + b, 0) / nights.length) + '.' :
      'Touche + ou − pour noter ta nuit, par pas de 15 minutes.';

    // Repas
    let k = 0, p = 0, any = false;
    all('input[data-meal]').forEach(inp => {
      const e = (doc.repas || {})[inp.dataset.meal] || {}, v = e[inp.dataset.f];
      if (document.activeElement !== inp) { inp.value = v === undefined ? '' : String(v); inp.removeAttribute('aria-invalid'); }
    });
    ['midi', 'soir', 'autre'].forEach(m => { const e = (doc.repas || {})[m]; if (e) { any = true; k += e.k || 0; p += e.p || 0; } });
    $('repas-tot').textContent = any ? k + ' kcal notées sur ' + st.kcalObj + ', ' + p + ' g de protéines sur ' + st.protObj + ' g.' :
      'Les calories sont sur l\'étiquette de tes plats Seazon et sur la fiche des recettes HelloFresh.';

    // Poids
    const pin = $('poids-in');
    if (document.activeElement !== pin) { pin.value = typeof doc.poids === 'number' ? fr(doc.poids, 1) : ''; pin.removeAttribute('aria-invalid'); }
    const prev = sortedDays().filter(x => x < cur && typeof S.all()[x].poids === 'number').pop();
    $('poids-hint').textContent = prev ? 'Dernière pesée : ' + fr(S.all()[prev].poids, 1) + ' kg le ' + Ch.shortDay(prev) + '.' : '';

    // Montre
    all('input[data-w]').forEach(inp => {
      const v = (doc.montre || {})[inp.dataset.w];
      if (document.activeElement !== inp) { inp.value = v === undefined ? '' : String(v); inp.removeAttribute('aria-invalid'); }
    });
  }
  $('day-prev').addEventListener('click', () => { cur = addDays(cur, -1); paintHome(); });
  $('day-next').addEventListener('click', () => { if (cur < S.today()) { cur = addDays(cur, 1); paintHome(); } });
  $('v-aujourdhui').addEventListener('click', e => {
    const b = e.target.closest('[data-eau]'); if (!b) return;
    S.update(cur, doc => { doc.eau = Math.max(0, (doc.eau || 0) + Number(b.dataset.eau)); });
  });
  function stepSleep(delta) { S.update(cur, doc => { doc.som = { h: Math.min(16, Math.max(0.25, doc.som ? doc.som.h + delta : 7)) }; }); }
  $('som-plus').addEventListener('click', () => stepSleep(0.25));
  $('som-moins').addEventListener('click', () => stepSleep(-0.25));
  $('som-clear').addEventListener('click', () => S.update(cur, doc => { delete doc.som; }));
  all('input[data-meal]').forEach(inp => inp.addEventListener('input', () => {
    const m = inp.dataset.meal, f = inp.dataset.f;
    let v;
    if (f === 'n') v = inp.value.trim() ? inp.value : null;
    else { v = parseNum(inp.value); if (v !== null && !(v >= 0 && v <= (f === 'k' ? 6000 : 500))) { inp.setAttribute('aria-invalid', 'true'); return; } }
    inp.removeAttribute('aria-invalid');
    S.update(cur, doc => {
      doc.repas = doc.repas || {}; doc.repas[m] = doc.repas[m] || {};
      if (v === null) delete doc.repas[m][f]; else doc.repas[m][f] = v;
    });
  }));
  $('poids-in').addEventListener('input', () => {
    const inp = $('poids-in'), v = parseNum(inp.value);
    if (v !== null && !(v >= 30 && v <= 300)) { inp.setAttribute('aria-invalid', 'true'); return; }
    inp.removeAttribute('aria-invalid');
    S.update(cur, doc => { if (v === null) delete doc.poids; else doc.poids = Math.round(v * 10) / 10; });
  });
  const WLIM = { dur: [1, 600], kcal: [1, 5000], fc: [30, 230] };
  all('input[data-w]').forEach(inp => inp.addEventListener('input', () => {
    const f = inp.dataset.w, v = parseNum(inp.value);
    if (v !== null && !(v >= WLIM[f][0] && v <= WLIM[f][1])) { inp.setAttribute('aria-invalid', 'true'); return; }
    inp.removeAttribute('aria-invalid');
    S.update(cur, doc => { doc.montre = doc.montre || {}; if (v === null) delete doc.montre[f]; else doc.montre[f] = Math.round(v); });
  }));
  all('#v-aujourdhui input, #v-corps input, #v-reglages input').forEach(inp => inp.addEventListener('keydown', e => { if (e.key === 'Enter' && inp.form == null) inp.blur(); }));

  // Lecture d'une capture d'écran de l'app Forme ou Santé, quand le carnet peut demander à Claude de lire une image
  let sampler = null;
  const PROMPT = 'Tu lis une capture d\'écran de l\'app Forme d\'Apple (résumé d\'un exercice Apple Watch) ou de l\'app Santé (sommeil). ' +
    'Réponds uniquement par un objet JSON avec ces clés, et null quand l\'information n\'apparaît pas : ' +
    '{"date":"AAAA-MM-JJ","duree_min":nombre,"kcal_actives":nombre,"fc_moyenne":nombre,"sommeil_h":nombre}. ' +
    'duree_min est la durée de l\'exercice arrondie à la minute, sommeil_h la durée de sommeil en heures décimales. N\'invente aucune valeur.';
  function initSample() {
    if (!window.claude || typeof window.claude.use !== 'function') return;
    Promise.resolve(window.claude.use('sample')).then(s => {
      if (!s) return null;
      return Promise.resolve(typeof s.limits === 'function' ? s.limits() : null).then(l => {
        if (!l || !l.images) return;
        sampler = s; $('import-zone').hidden = false;
        $('import-msg').textContent = 'Fais une capture du résumé de ta séance dans l\'app Forme : le carnet lit les chiffres, tu vérifies.';
      });
    }).catch(() => {});
  }
  function shrink(file) {
    if (!window.createImageBitmap) return Promise.resolve(file);
    return createImageBitmap(file).then(bmp => {
      const k = Math.min(1, 1500 / Math.max(bmp.width, bmp.height)), cv = document.createElement('canvas');
      cv.width = Math.round(bmp.width * k); cv.height = Math.round(bmp.height * k);
      cv.getContext('2d').drawImage(bmp, 0, 0, cv.width, cv.height);
      return new Promise(res => cv.toBlob(b => res(b || file), 'image/jpeg', 0.85));
    }).catch(() => file);
  }
  function ask(prompt, opts) {
    if (typeof sampler.json === 'function') return Promise.resolve(sampler.json(prompt, opts));
    return Promise.resolve(sampler(prompt, opts)).then(r => { const m = /\{[\s\S]*\}/.exec((r && r.text) || ''); return m ? JSON.parse(m[0]) : null; });
  }
  $('import-btn').addEventListener('click', () => $('import-file').click());
  $('import-file').addEventListener('change', e => {
    const file = e.target.files && e.target.files[0], msg = $('import-msg');
    e.target.value = '';
    if (!file || !sampler) return;
    msg.textContent = 'Lecture de la capture…';
    shrink(file).then(blob => ask(PROMPT, { images: [blob] })).then(o => {
      o = (o && typeof o === 'object') ? o : {};
      const t = S.today(), d = (S.isDay(o.date) && o.date <= t && o.date >= addDays(t, -60)) ? o.date : cur, got = [];
      const ok = (v, lo, hi) => typeof v === 'number' && isFinite(v) && v >= lo && v <= hi;
      S.update(d, doc => {
        doc.montre = doc.montre || {};
        if (ok(o.duree_min, 1, 600)) { doc.montre.dur = Math.round(o.duree_min); got.push(doc.montre.dur + ' min'); }
        if (ok(o.kcal_actives, 1, 5000)) { doc.montre.kcal = Math.round(o.kcal_actives); got.push(doc.montre.kcal + ' kcal'); }
        if (ok(o.fc_moyenne, 30, 230)) { doc.montre.fc = Math.round(o.fc_moyenne); got.push(doc.montre.fc + ' bpm'); }
        if (ok(o.sommeil_h, 0.25, 16)) { doc.som = { h: Math.round(o.sommeil_h * 4) / 4 }; got.push(hm(doc.som.h) + ' de sommeil'); }
      });
      if (got.length) { cur = d; paintHome(); }
      msg.textContent = got.length ? 'Lu pour le ' + Ch.shortDay(d) + ' : ' + got.join(', ') + '. Vérifie et corrige si besoin.' : 'Aucun chiffre reconnu sur cette capture. Recopie-les à la main.';
    }).catch(() => { msg.textContent = 'Lecture impossible pour l\'instant. Recopie les chiffres à la main.'; });
  });

  // ----- Corps -----
  let mensSel = null, mensBuilt = '';
  const weights = () => sortedDays().filter(d => typeof S.all()[d].poids === 'number').map(d => ({ d: d, v: S.all()[d].poids }));
  function paintCorps() {
    const st = S.settings(), w = weights(), t = S.today();
    if (w.length) {
      const last = w[w.length - 1], delta = last.v - w[0].v;
      $('pw-v').textContent = fr(last.v, 1) + ' kg';
      $('pw-d').textContent = (w.length > 1 ? signed(delta, 1) + ' kg depuis le ' + Ch.shortDay(w[0].d) + ', ' : '') + 'objectif ' + fr(st.poidsObj, 1) + ' kg';
    } else { $('pw-v').textContent = 'Pas encore noté'; $('pw-d').textContent = 'objectif ' + fr(st.poidsObj, 1) + ' kg'; }
    Ch.line($('ch-poids'), { pts: w, unit: 'kg', dec: 1, label: 'Évolution du poids', ref: { v: st.poidsObj, label: 'Objectif ' + fr(st.poidsObj, 1) + ' kg' }, empty: 'Note ton poids une ou deux fois par semaine, la courbe apparaît ici.' });
    if (!$('pw-date').value) $('pw-date').value = t;
    $('pw-date').max = t;
    const ul = $('pw-list'); ul.textContent = '';
    w.slice(-6).reverse().forEach(p => {
      const li = h('li'), x = h('button', 'x', '×');
      x.type = 'button'; x.dataset.del = p.d; x.setAttribute('aria-label', 'Supprimer la pesée du ' + Ch.shortDay(p.d));
      const right = h('span'); right.style.cssText = 'display:flex;align-items:center;gap:6px'; right.append(h('b', '', fr(p.v, 1) + ' kg'), x);
      li.append(h('span', '', longDay(p.d)), right); ul.appendChild(li);
    });

    // Mensurations
    const defs = C.MENS.filter(m => st.mens.indexOf(m.id) >= 0);
    if (!mensSel || st.mens.indexOf(mensSel) < 0) mensSel = defs[0].id;
    const tiles = $('mens-tiles'); tiles.textContent = '';
    defs.forEach(m => {
      const pts = sortedDays().filter(d => S.all()[d].mens && typeof S.all()[d].mens[m.id] === 'number').map(d => S.all()[d].mens[m.id]);
      const b = h('button'); b.type = 'button'; b.dataset.mens = m.id; b.setAttribute('aria-pressed', String(m.id === mensSel));
      b.append(h('span', '', m.nom), h('b', '', pts.length ? fr(pts[pts.length - 1], 1) + ' cm' : 'À mesurer'),
        h('i', '', pts.length > 1 ? signed(pts[pts.length - 1] - pts[0], 1) + ' cm depuis le départ' : pts.length ? 'première mesure' : ''));
      tiles.appendChild(b);
    });
    const def = defs.find(m => m.id === mensSel);
    Ch.line($('ch-mens'), { pts: sortedDays().filter(d => S.all()[d].mens && typeof S.all()[d].mens[mensSel] === 'number').map(d => ({ d: d, v: S.all()[d].mens[mensSel] })),
      unit: 'cm', dec: 1, label: 'Évolution, ' + def.nom, empty: def.nom + ' : pas encore de mesure.' });
    if (mensBuilt !== st.mens.join()) {
      mensBuilt = st.mens.join();
      const host = $('mens-fields'); host.textContent = '';
      defs.forEach(m => {
        const lab = h('label', '', m.nom), inp = document.createElement('input');
        lab.htmlFor = 'm-' + m.id; inp.type = 'text'; inp.className = 'n'; inp.id = 'm-' + m.id; inp.dataset.m = m.id;
        inp.inputMode = 'decimal'; inp.autocomplete = 'off'; inp.maxLength = 5; inp.placeholder = 'cm';
        lab.appendChild(inp); host.appendChild(lab);
      });
    }
    if (!$('mens-date').value) $('mens-date').value = t;
    $('mens-date').max = t;
    fillMens();
  }
  function fillMens() {
    const d = $('mens-date').value, m = (S.isDay(d) && S.day(d).mens) || {};
    all('#mens-fields input').forEach(inp => { if (document.activeElement !== inp) inp.value = typeof m[inp.dataset.m] === 'number' ? fr(m[inp.dataset.m], 1) : ''; });
  }
  $('mens-date').addEventListener('change', fillMens);
  $('mens-tiles').addEventListener('click', e => { const b = e.target.closest('button[data-mens]'); if (b) { mensSel = b.dataset.mens; paintCorps(); } });
  $('pw-list').addEventListener('click', e => { const b = e.target.closest('[data-del]'); if (b) S.update(b.dataset.del, doc => { delete doc.poids; }); });
  $('f-poids').addEventListener('submit', e => {
    e.preventDefault();
    const d = $('pw-date').value, inp = $('pw-kg'), v = parseNum(inp.value);
    if (!S.isDay(d) || d > S.today() || v === null || !(v >= 30 && v <= 300)) { inp.setAttribute('aria-invalid', 'true'); return; }
    inp.removeAttribute('aria-invalid'); inp.value = '';
    S.update(d, doc => { doc.poids = Math.round(v * 10) / 10; });
  });
  $('f-mens').addEventListener('submit', e => {
    e.preventDefault();
    const d = $('mens-date').value; if (!S.isDay(d) || d > S.today()) return;
    let bad = false; const vals = {};
    all('#mens-fields input').forEach(inp => {
      const v = parseNum(inp.value);
      if (v !== null && !(v >= 5 && v <= 300)) { inp.setAttribute('aria-invalid', 'true'); bad = true; } else { inp.removeAttribute('aria-invalid'); vals[inp.dataset.m] = v; }
    });
    if (bad) return;
    if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
    S.update(d, doc => {
      doc.mens = doc.mens || {};
      Object.keys(vals).forEach(k => { if (vals[k] === null) delete doc.mens[k]; else doc.mens[k] = Math.round(vals[k] * 10) / 10; });
    });
  });

  // ----- Progrès -----
  let range = 30, exSel = null;
  function serie(get) {
    const t = S.today(), from = addDays(t, -(range - 1)), A = S.all(), pts = [];
    if (range <= 31) {
      for (let i = 0; i < range; i++) { const d = addDays(from, i), v = A[d] ? get(A[d]) : null; pts.push({ d: d, v: typeof v === 'number' ? v : 0, has: typeof v === 'number' }); }
      return pts;
    }
    for (let d = mondayOf(from); d <= t; d = addDays(d, 7)) {
      let sum = 0, n = 0;
      for (let i = 0; i < 7; i++) { const x = A[addDays(d, i)], v = x ? get(x) : null; if (typeof v === 'number') { sum += v; n++; } }
      pts.push({ d: d, v: n ? sum / n : 0, has: n > 0, lab: 'sem. du ' + Ch.shortDay(d) });
    }
    return pts;
  }
  function paintProgres() {
    const A = S.all(), t = S.today(), st = S.settings(), ds = sortedDays();
    // L'année : 50 semaines de 3 séances
    const year = $('year');
    if (!year.childElementCount) for (let i = 0; i < 150; i++) year.appendChild(h('i'));
    const cells = year.children, weeks = [];
    let done = 0;
    for (let w = 0; w < 50; w++) {
      const ws = addDays(C.DEBUT, 7 * w);
      let n = 0;
      for (let i = 0; i < 7; i++) { const d = addDays(ws, i); if (A[d] && isDone(A[d], d)) n++; }
      done += n; weeks.push(n);
      for (let r = 0; r < 3; r++) { const c = cells[w * 3 + r]; c.className = (r < Math.min(3, n) ? 'on' : '') + (t >= ws && t <= addDays(ws, 6) ? ' now' : ''); }
    }
    $('an-n').textContent = String(done);
    $('an-sub').textContent = (done > 1 ? 'séances faites' : 'séance faite') + ' sur ' + C.SEANCES_AN;
    let wNow = Math.min(49, Math.max(-1, weekNo(t) - 1)), streak = 0;
    if (wNow >= 0 && weeks[wNow] < 3) wNow--;                       // la semaine en cours ne casse pas la série tant qu'elle n'est pas finie
    for (let w = wNow; w >= 0 && weeks[w] >= 3; w--) streak++;
    $('k-serie').textContent = String(streak);
    const w = weights();
    $('k-poids').textContent = w.length > 1 ? signed(w[w.length - 1].v - w[0].v, 1) + ' kg' : '0 kg';
    $('k-hotel').textContent = String(ds.filter(d => d < C.DEBUT && isDone(A[d], d)).length);

    all('#range-seg button').forEach(b => b.setAttribute('aria-pressed', String(Number(b.dataset.range) === range)));
    const weekly = range > 31, from = addDays(t, -(range - 1));

    // Charges
    const sel = $('ex-sel'), have = {};
    ds.forEach(d => { const s = A[d].seance; if (s) Object.keys(s.kg).forEach(k => { if (exName[k]) have[k] = true; }); });
    const ids = Object.keys(exName).filter(k => have[k]);
    if (sel.dataset.sig !== ids.join()) {
      sel.dataset.sig = ids.join(); sel.textContent = '';
      ids.forEach(k => { const o = h('option', '', exName[k].nom); o.value = k; sel.appendChild(o); });
    }
    if (!exSel || ids.indexOf(exSel) < 0) exSel = ids[ids.length - 1] || null;
    sel.hidden = !ids.length;
    if (exSel) sel.value = exSel;
    const kp = exSel ? ds.filter(d => d >= from && A[d].seance && typeof A[d].seance.kg[exSel] === 'number').map(d => ({ d: d, v: A[d].seance.kg[exSel] })) : [];
    const allKp = exSel ? ds.filter(d => A[d].seance && typeof A[d].seance.kg[exSel] === 'number').map(d => A[d].seance.kg[exSel]) : [];
    $('kg-txt').textContent = allKp.length > 1 ? 'Départ ' + fr(allKp[0], 2) + ' kg, dernière séance ' + fr(allKp[allKp.length - 1], 2) + ' kg' +
      (allKp[0] > 0 ? ', soit ' + signed(100 * (allKp[allKp.length - 1] - allKp[0]) / allKp[0], 0) + ' %.' : '.') : '';
    Ch.line($('ch-kg'), { pts: kp, unit: exSel ? exName[exSel].unit : 'kg', dec: 2, label: 'Charge par séance', empty: 'Note tes charges pendant la séance, ta progression apparaît ici.' });

    // Sommeil, eau, calories, dépense
    $('som-sub').textContent = weekly ? 'moyenne par semaine, en heures' : 'heures par nuit';
    Ch.line($('ch-som'), { pts: serie(x => x.som ? x.som.h : null).filter(p => p.has), show: hm, pad: 0.8, label: 'Sommeil', ref: { v: 7, label: 'Repère 7 h' }, empty: 'Note tes nuits dans Aujourd\'hui.' });
    $('eau-sub').textContent = weekly ? 'moyenne par semaine, en litres' : 'litres par jour';
    Ch.bars($('ch-eau'), { pts: serie(x => x.eau ? x.eau / 100 : null), unit: 'L', dec: 2, label: 'Eau bue', ref: { v: st.eauObj / 100, label: 'Objectif ' + litres(st.eauObj) }, empty: 'Compte tes verres dans Aujourd\'hui.' });
    $('kcal-sub').textContent = weekly ? 'moyenne par semaine, kcal par jour' : 'kcal par jour';
    Ch.bars($('ch-kcal'), { pts: serie(x => { if (!x.repas) return null; let k = 0; Object.keys(x.repas).forEach(m => { k += x.repas[m].k || 0; }); return k || null; }),
      unit: 'kcal', dec: 0, label: 'Calories des repas', ref: { v: st.kcalObj, label: 'Repère ' + st.kcalObj + ' kcal' }, empty: 'Note tes repas dans Aujourd\'hui.' });
    Ch.bars($('ch-montre'), { pts: serie(x => x.montre && x.montre.kcal ? x.montre.kcal : null), unit: 'kcal', dec: 0, label: 'Calories actives en séance', empty: 'Recopie les chiffres de ta montre après la séance.' });
  }
  $('range-seg').addEventListener('click', e => { const b = e.target.closest('button[data-range]'); if (b) { range = Number(b.dataset.range); paintProgres(); } });
  $('ex-sel').addEventListener('change', () => { exSel = $('ex-sel').value; paintProgres(); });

  // ----- Réglages -----
  let reglBuilt = false;
  function paintReglages() {
    const st = S.settings(), t = S.today();
    const show = { poidsObj: fr(st.poidsObj, 1), eauObj: fr(st.eauObj / 100, 2), kcalObj: String(st.kcalObj), protObj: String(st.protObj) };
    all('input[data-set]').forEach(inp => { if (document.activeElement !== inp) { inp.value = show[inp.dataset.set]; inp.removeAttribute('aria-invalid'); } });
    $('son-btn').setAttribute('aria-pressed', String(st.son));
    $('son-btn').textContent = st.son ? 'Sonnerie activée' : 'Sonnerie coupée';
    all('#mens-checks button').forEach(b => b.setAttribute('aria-pressed', String(st.mens.indexOf(b.dataset.m) >= 0)));
    const sigP = phases().map(p => p.from + p.to).join('|') + t;
    if ($('phases').dataset.sig !== sigP) {
      $('phases').dataset.sig = sigP; $('phases').textContent = '';
      phases().forEach(p => {
        const li = h('li'); li.classList.toggle('now', t >= p.from && t <= p.to);
        li.append(h('b', '', p.nom), h('span', 'num', 'Du ' + Ch.shortDay(p.from) + ' au ' + Ch.shortDay(p.to)), h('span', '', p.note));
        $('phases').appendChild(li);
      });
    }
    const ls = lire(K_SAUV);
    $('sauv-date').textContent = inClaude ? '' : ls ? 'Dernière sauvegarde ou mise à jour de l\'Excel : le ' + window.Auto.jour(ls) + '. Le carnet te la rappelle au bout d\'une semaine.' : 'Aucune sauvegarde pour l\'instant. Le carnet te la rappelle au bout d\'une semaine.';
    const E = window.Auto.etat();
    $('auto-btn').setAttribute('aria-pressed', String(E.on));
    $('auto-btn').textContent = E.on ? 'Pilote activé' : 'Pilote en pause';
    $('auto-etat').textContent = !E.on ? 'En pause : tes repères et les dates des phases ne bougent plus tout seuls.' :
      E.fige ? 'Entrée en phase Construction : le ' + window.Auto.jour(E.bascule) + '.' :
      'Entrée en phase Construction : ' + (E.bascule > E.prevue ? 'repoussée au ' : 'prévue le ') + window.Auto.jour(E.bascule) + '. Dès le ' + window.Auto.jour(E.tot) + ' si tu atteins ' + fr(st.poidsObj, 1) + ' kg, au plus tard le ' + window.Auto.jour(E.tard) + '.';
    const sigJ = E.journal.length + '|' + (E.journal.length ? E.journal[E.journal.length - 1].d + E.journal[E.journal.length - 1].m : '');
    if ($('auto-journal').dataset.sig !== sigJ) {
      $('auto-journal').dataset.sig = sigJ; $('auto-journal').textContent = '';
      E.journal.slice(-8).reverse().forEach(e => { const li = h('li'); li.append(h('time', 'num', Ch.shortDay(e.d)), document.createTextNode(e.m)); $('auto-journal').appendChild(li); });
      $('auto-vide').hidden = E.journal.length > 0;
    }
    if (reglBuilt) return;
    reglBuilt = true;
    C.MENS.forEach(m => { const b = h('button', 'chip', m.nom); b.type = 'button'; b.dataset.m = m.id; b.setAttribute('aria-pressed', String(st.mens.indexOf(m.id) >= 0)); $('mens-checks').appendChild(b); });
    C.SCIENCE.forEach(s => {
      const li = h('li'), a = h('a', '', s.s);
      a.href = s.u; a.rel = 'noopener';
      li.append(h('b', '', s.t), h('span', '', s.d), a);
      $('sci').appendChild(li);
    });
  }
  const SLIM = { poidsObj: [40, 200, 1], eauObj: [0.5, 8, 100], kcalObj: [800, 6000, 1], protObj: [20, 400, 1] };
  all('input[data-set]').forEach(inp => inp.addEventListener('change', () => {
    const k = inp.dataset.set, v = parseNum(inp.value), lim = SLIM[k];
    if (v === null || !(v >= lim[0] && v <= lim[1])) { inp.setAttribute('aria-invalid', 'true'); return; }
    inp.removeAttribute('aria-invalid');
    const patch = {}; patch[k] = v * lim[2];
    if (k === 'kcalObj' && Math.round(patch[k]) !== S.settings().kcalObj) patch.auto = Object.assign({}, S.settings().auto, { kcalDate: mondayOf(S.today()) });
    S.setSettings(patch);
  }));
  $('son-btn').addEventListener('click', () => S.setSettings({ son: !S.settings().son }));
  $('auto-btn').addEventListener('click', () => { const a = S.settings().auto || {}; S.setSettings({ auto: Object.assign({}, a, { on: a.on === false }) }); });
  $('son-test').addEventListener('click', () => armBeep(0.05, true));
  $('mens-checks').addEventListener('click', e => {
    const b = e.target.closest('button[data-m]'); if (!b) return;
    const cur2 = S.settings().mens.slice(), i = cur2.indexOf(b.dataset.m);
    if (i >= 0) { if (cur2.length > 1) cur2.splice(i, 1); } else cur2.push(b.dataset.m);
    S.setSettings({ mens: cur2 });
  });
  $('export-btn').addEventListener('click', () => {
    const msg = $('export-msg'), txt = JSON.stringify(S.exportAll(), null, 1);
    try {
      navigator.clipboard.writeText(txt).then(() => { msg.textContent = 'Copié. Colle-le dans une note ou un message pour le garder.'; },
        () => { msg.textContent = 'La copie a été refusée par le téléphone.'; });
    } catch (e) { msg.textContent = 'La copie n\'est pas possible ici.'; }
  });

  // ----- Fichiers : le classeur Excel et la sauvegarde -----
  let saver = null;
  const inClaude = !!(window.claude && typeof window.claude.use === 'function');
  const XLSX = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
  function initDownloads() { if (inClaude) Promise.resolve(window.claude.use('downloads')).then(d => { saver = d || null; }).catch(() => {}); }
  // Hors de Claude : feuille de partage sur téléphone et tablette (« Enregistrer dans Fichiers »), téléchargement ailleurs.
  function canShareFile(file) {
    try { return navigator.maxTouchPoints > 0 && !!navigator.canShare && navigator.canShare({ files: [file] }); } catch (e) { return false; }
  }
  function download(file) {
    const a = document.createElement('a'), url = URL.createObjectURL(file);
    a.href = url; a.download = file.name; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 30000);
  }
  // Un bouton qui fabrique un fichier puis le remet. Si l'appareil refuse le partage après l'attente, un second appui suffit.
  function fileButton(btn, msg, make, done, after) {
    const label = btn.textContent;
    let held = null;
    const end = t => { msg.textContent = t; btn.disabled = false; };
    const reset = () => { held = null; btn.textContent = label; };
    const ok = () => { reset(); end(done); if (after) after(); };
    const give = file => {
      if (saver) return saver.save({ filename: file.name, data: file }).then(() => { ok(); });
      if (inClaude) return Promise.reject({ code: 'unavailable' });
      if (!canShareFile(file)) { download(file); ok(); return Promise.resolve(); }
      return navigator.share({ files: [file] }).then(() => { ok(); }, e => {
        if (e && e.name === 'NotAllowedError' && held !== file) {
          held = file; btn.textContent = 'Enregistrer le fichier'; end('Fichier prêt. Touche encore le bouton pour l\'enregistrer.');
        } else if (e && e.name === 'AbortError') { reset(); end('Enregistrement annulé.'); }
        else throw e;
      });
    };
    const fail = e => {
      const code = e && e.code;
      reset();
      end(code === 'declined' ? 'Enregistrement annulé.' : code === 'rate_limited' ? 'Une demande est déjà ouverte, réessaie dans un instant.' : 'Le fichier n\'a pas pu être enregistré ici.');
    };
    btn.addEventListener('click', () => {
      btn.disabled = true;
      if (held) { give(held).catch(fail); return; }
      msg.textContent = 'Préparation du fichier…';
      Promise.resolve().then(make).then(give).catch(fail);
    });
  }
  // Hors de Claude, les données ne vivent que sur l'appareil : le carnet retient la date de la dernière copie mise à l'abri
  const K_SAUV = 'carnet-sauvegarde-v1', K_DEBUT = 'carnet-debut-v1';
  const lire = k => { try { const v = localStorage.getItem(k); return S.isDay(v) ? v : null; } catch (e) { return null; } };
  const sauvee = () => { try { localStorage.setItem(K_SAUV, S.today()); } catch (e) {} paint(); };
  const copie = () => new File([JSON.stringify(Object.assign({ carnet: 1, date: new Date().toISOString() }, S.exportAll()))], 'Carnet de sport - sauvegarde.json', { type: 'application/json' });
  // Rappel : une semaine sans sauvegarde ni mise à jour de l'Excel
  function rappelSauvegarde() {
    if (inClaude || !Object.keys(S.all()).length) return null;
    const t = S.today(), last = lire(K_SAUV), ref = last || lire(K_DEBUT);
    if (!ref) { try { localStorage.setItem(K_DEBUT, t); } catch (e) {} return null; }
    const n = diffDays(t, ref);
    return n >= 7 ? { jours: n, jamais: !last } : null;
  }
  fileButton($('xl-btn'), $('xl-msg'),
    () => window.Excel.build().then(blob => new File([blob], window.Excel.nom, { type: XLSX })),
    'Classeur prêt. Enregistre-le toujours au même endroit, il remplace la version précédente.', sauvee);
  fileButton($('sauv-btn'), $('sauv-msg'), copie, 'Sauvegarde prête. Garde-la dans Fichiers ou iCloud.', sauvee);
  fileButton($('backup-btn'), $('backup-msg'), copie, 'Sauvegarde prête. Garde-la dans Fichiers ou iCloud.', sauvee);
  $('restore-btn').addEventListener('click', () => $('restore-file').click());
  $('restore-file').addEventListener('change', e => {
    const file = e.target.files && e.target.files[0], msg = $('backup-msg');
    if (!file) return;
    file.text().then(t => {
      e.target.value = '';
      const o = JSON.parse(t);
      if (!o || typeof o !== 'object' || !o.jours || typeof o.jours !== 'object') throw new Error('forme');
      const n = S.importAll(o);
      msg.textContent = n ? n + (n > 1 ? ' jours restaurés.' : ' jour restauré.') + ' Ce qui était déjà noté ici est conservé.' : 'Cette sauvegarde ne contient aucun jour.';
    }).catch(() => { msg.textContent = 'Ce fichier n\'est pas une sauvegarde du carnet.'; });
  });
  // Version autonome, hors de Claude : tout vit sur l'appareil
  function initAutonome() {
    if (inClaude) return;
    $('backup-zone').hidden = false; $('export-btn').hidden = true;
    $('donnees-txt').textContent = 'Tout est gardé sur cet appareil, rien ne part sur internet, et le carnet marche sans réseau. Mets ton Excel à jour ou fais une sauvegarde de temps en temps : si les données de Safari sont effacées ou le carnet supprimé de l\'écran d\'accueil, c\'est le seul moyen de tout retrouver.';
    $('xl-msg').textContent = 'Marche aussi sans réseau.';
    const installed = navigator.standalone === true || (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches);
    if (!installed && navigator.maxTouchPoints > 0) $('install-card').hidden = false;
    if (window.CARNET_VERSION) { $('version').hidden = false; $('version').textContent = 'Version du ' + window.CARNET_VERSION + '.'; }
    try { if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {}); } catch (e) {}
  }

  // ----- Rubriques et en-tête -----
  let view = 'aujourdhui';
  function paintHeader() {
    const t = S.today(), ph = phaseOf(t);
    $('phase').textContent = ph ? ph.nom + ' · semaine ' + weekNo(t) + ' sur 50' : t < C.DEBUT ? 'Reprise · salle dans ' + diffDays(C.DEBUT, t) + ' jours' : 'Carnet de sport';
  }
  function paint() {
    paintHeader();
    if (view === 'aujourdhui') paintHome();
    else if (view === 'seance') paintSeance();
    else if (view === 'corps') paintCorps();
    else if (view === 'progres') paintProgres();
    else paintReglages();
  }
  function route() {
    let v = location.hash.replace('#', '');
    if (!VIEWS[v]) v = 'aujourdhui';
    const changed = v !== view;
    view = v;
    all('.view').forEach(s => { s.hidden = s.id !== 'v-' + v; });
    all('.tabs a').forEach(a => { if (a.getAttribute('href') === '#' + v) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
    $('titre').textContent = VIEWS[v];
    paint();
    if (changed) window.scrollTo(0, 0);
  }
  window.addEventListener('hashchange', route);
  let lastDay = S.today();
  document.addEventListener('visibilitychange', () => {
    if (document.hidden || S.today() === lastDay) return;
    lastDay = S.today(); cur = lastDay; built = ''; pilote(); paint();       // minuit est passé : on repart sur la fiche du jour
  });

  // Le bilan du lundi : fait une fois par semaine, à la première ouverture, quand le carnet a fini de charger
  let enBilan = false;
  function pilote() {
    if (enBilan || S.status().code === 'wait') return;
    enBilan = true;
    try { window.Auto.run(); } finally { enBilan = false; }
  }
  S.onChange(() => { pilote(); paint(); });
  const hot = window.claude && window.claude.hot;
  if (hot && hot.snapshot) hot.snapshot(() => S.dump());
  function start(data) { S.init(data || {}); pilote(); route(); initSample(); initDownloads(); initAutonome(); }
  if (hot && hot.ready) hot.ready(start); else start((hot && hot.data) || {});
})();
