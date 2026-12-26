// Données du carnet : une fiche par jour, gardée sur le téléphone et recopiée dans le carnet en ligne dès qu'il répond.
// Les saisies locales pas encore envoyées gardent toujours la main sur ce qui arrive du réseau.
window.Store = (function () {
  var K_DAYS = 'carnet-jours-v1', K_SET = 'carnet-reglages-v1', K_WAIT = 'carnet-attente-v1';
  var MENS = ['taille', 'poitrine', 'bras', 'cuisse', 'hanches', 'epaules', 'mollet'];
  var PROGS = ['full', 'cardio', 'A', 'B', 'C'];
  var DEFAULTS = { lieu: 'hotel', eauObj: 250, poidsObj: 85, kcalObj: 2300, protObj: 150, son: true, mens: ['taille', 'poitrine', 'bras', 'cuisse'], auto: { on: true, journal: [] } };
  var PHASES = ['reprise', 'seche', 'construction', 'affutage'];

  var days = {}, dirty = {}, remote = {}, settings = clone(DEFAULTS), setDirty = false;
  var listeners = [], db = null, ready = false, writing = false, readOnly = false, timer = null, loadT = null, started = false;
  var status = { code: 'local', text: 'Gardé sur cet appareil' };

  function clone(o) { return JSON.parse(JSON.stringify(o)); }
  function count(o) { return Object.keys(o).length; }
  function isDay(s) { return typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s); }
  function pad(n) { return ('0' + n).slice(-2); }
  function iso(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  function today() { return iso(new Date()); }
  function clock() { var d = new Date(); return d.getHours() + ':' + pad(d.getMinutes()); }
  function num(v, lo, hi) { return (typeof v === 'number' && isFinite(v) && v >= lo && v <= hi) ? v : undefined; }
  function str(v, n) { return (typeof v === 'string' && v.trim()) ? v.slice(0, n) : undefined; }

  // Tout ce qui vient du stockage ou du réseau passe par ce filtre : champs connus, types et bornes vérifiés.
  function cleanDay(d, o) {
    var r = { day: d }, x;
    if (!o || typeof o !== 'object') return r;
    if ((x = num(o.eau, 1, 2000)) !== undefined) r.eau = Math.round(x);
    if (o.som && typeof o.som === 'object' && (x = num(o.som.h, 0.25, 24)) !== undefined) r.som = { h: x };
    if ((x = num(o.poids, 30, 300)) !== undefined) r.poids = x;
    if (o.mens && typeof o.mens === 'object') {
      var m = {};
      MENS.forEach(function (k) { var v = num(o.mens[k], 5, 300); if (v !== undefined) m[k] = v; });
      if (count(m)) r.mens = m;
    }
    if (o.repas && typeof o.repas === 'object') {
      var rp = {};
      ['midi', 'soir', 'autre'].forEach(function (k) {
        var e = o.repas[k], c = {}, v;
        if (!e || typeof e !== 'object') return;
        if ((v = str(e.n, 80)) !== undefined) c.n = v;
        if ((v = num(e.k, 0, 6000)) !== undefined) c.k = Math.round(v);
        if ((v = num(e.p, 0, 500)) !== undefined) c.p = Math.round(v);
        if (count(c)) rp[k] = c;
      });
      if (count(rp)) r.repas = rp;
    }
    if (o.seance && typeof o.seance === 'object') {
      var s = o.seance, c = { lieu: s.lieu === 'salle' ? 'salle' : 'hotel', done: {}, kg: {}, feel: {} }, n = 0;
      c.prog = PROGS.indexOf(s.prog) >= 0 ? s.prog : (c.lieu === 'salle' ? 'A' : 'full');
      if (s.done && typeof s.done === 'object') Object.keys(s.done).forEach(function (k) {
        if (n < 90 && /^[a-z0-9-]{1,16}:\d{1,2}$/.test(k) && s.done[k] === true) { c.done[k] = true; n++; }
      });
      if (s.kg && typeof s.kg === 'object') Object.keys(s.kg).forEach(function (k) {
        var v = num(s.kg[k], 0, 600); if (/^[a-z0-9-]{1,16}$/.test(k) && v !== undefined) c.kg[k] = v;
      });
      if (s.feel && typeof s.feel === 'object') Object.keys(s.feel).forEach(function (k) {
        if (/^[a-z0-9-]{1,16}$/.test(k) && ['facile', 'bien', 'dur'].indexOf(s.feel[k]) >= 0) c.feel[k] = s.feel[k];
      });
      if (s.reps && typeof s.reps === 'object') {
        var rp2 = {}, nr = 0;
        Object.keys(s.reps).forEach(function (k) {
          var v = num(s.reps[k], 0, 200);
          if (nr < 90 && /^[a-z0-9-]{1,16}:\d{1,2}$/.test(k) && v !== undefined && c.done[k]) { rp2[k] = Math.round(v); nr++; }
        });
        if (nr) c.reps = rp2;
      }
      if (s.fini === true) c.fini = true;
      if (s.choisi === true) c.choisi = true;
      if (count(c.done) || count(c.kg) || c.fini || c.choisi) r.seance = c;
    }
    if (o.montre && typeof o.montre === 'object') {
      var w = {}, mo = o.montre;
      if ((x = num(mo.dur, 1, 600)) !== undefined) w.dur = Math.round(x);
      if ((x = num(mo.kcal, 1, 5000)) !== undefined) w.kcal = Math.round(x);
      if ((x = num(mo.fc, 30, 230)) !== undefined) w.fc = Math.round(x);
      if (count(w)) r.montre = w;
    }
    return r;
  }
  // État du pilote automatique : dernier bilan, date de bascule en Construction, journal des décisions
  function cleanAuto(a) {
    var r = { on: true, journal: [] }, x;
    if (!a || typeof a !== 'object') return r;
    if (a.on === false) r.on = false;
    ['last', 'kcalDate', 'bascule'].forEach(function (k) { if (isDay(a[k])) r[k] = a[k]; });
    if (a.fige === true) r.fige = true;
    if (PHASES.indexOf(a.ph) >= 0) r.ph = a.ph;
    if (PHASES.indexOf(a.nutri) >= 0) r.nutri = a.nutri;
    if (a.bilan && typeof a.bilan === 'object' && isDay(a.bilan.d) && Array.isArray(a.bilan.l)) {
      r.bilan = { d: a.bilan.d, l: a.bilan.l.filter(function (s) { return typeof s === 'string' && s; }).slice(0, 6).map(function (s) { return s.slice(0, 320); }) };
    }
    if (Array.isArray(a.journal)) a.journal.slice(-60).forEach(function (e) {
      if (!e || typeof e !== 'object' || !isDay(e.d) || typeof e.m !== 'string' || !e.m) return;
      var c = { d: e.d, m: e.m.slice(0, 320) };
      if ((x = num(e.k, 800, 6000)) !== undefined) c.k = Math.round(x);
      if ((x = num(e.p, 20, 400)) !== undefined) c.p = Math.round(x);
      r.journal.push(c);
    });
    return r;
  }
  function cleanSettings(o) {
    var r = clone(DEFAULTS), x;
    if (!o || typeof o !== 'object') return r;
    if (o.lieu === 'salle' || o.lieu === 'hotel') r.lieu = o.lieu;
    if ((x = num(o.eauObj, 50, 800)) !== undefined) r.eauObj = Math.round(x);
    if ((x = num(o.poidsObj, 40, 200)) !== undefined) r.poidsObj = x;
    if ((x = num(o.kcalObj, 800, 6000)) !== undefined) r.kcalObj = Math.round(x);
    if ((x = num(o.protObj, 20, 400)) !== undefined) r.protObj = Math.round(x);
    if (typeof o.son === 'boolean') r.son = o.son;
    if (Array.isArray(o.mens)) { var m = MENS.filter(function (k) { return o.mens.indexOf(k) >= 0; }); if (m.length) r.mens = m; }
    r.auto = cleanAuto(o.auto);
    return r;
  }
  function isEmpty(doc) { return count(doc) <= 1; }
  function obj(o) { return (o && typeof o === 'object') ? o : {}; }
  function merge(rem, loc) {
    var r = clone(obj(rem)), l = obj(loc);
    Object.keys(l).forEach(function (k) {
      if (k === 'repas') {
        r.repas = obj(r.repas);
        Object.keys(l.repas).forEach(function (m) { r.repas[m] = Object.assign({}, obj(r.repas[m]), l.repas[m]); });
      } else if (k === 'mens' || k === 'montre') r[k] = Object.assign({}, obj(r[k]), l[k]);
      else if (k === 'seance' && r.seance && typeof r.seance === 'object') {
        var s = clone(l.seance);
        ['done', 'kg', 'feel'].forEach(function (f) { s[f] = Object.assign({}, obj(r.seance[f]), obj(l.seance[f])); });
        var rr = Object.assign({}, obj(r.seance.reps), obj(l.seance.reps));
        if (count(rr)) s.reps = rr;
        if (r.seance.fini === true) s.fini = true;
        r.seance = s;
      } else r[k] = l[k];
    });
    return r;
  }

  function readJSON(k) { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch (e) { return null; } }
  function save() {
    try {
      localStorage.setItem(K_DAYS, JSON.stringify(days));
      localStorage.setItem(K_SET, JSON.stringify(settings));
      localStorage.setItem(K_WAIT, JSON.stringify({ d: Object.keys(dirty), s: setDirty }));
    } catch (e) {}
  }
  function emit() { listeners.forEach(function (f) { try { f(); } catch (e) { setTimeout(function () { throw e; }); } }); }
  function say(code, text) { status = { code: code, text: text }; var el = document.getElementById('sync'); if (el) { el.textContent = text; el.dataset.code = code; } }
  function pending() { return count(dirty) > 0 || setDirty; }

  // ----- Lecture et écriture locales -----
  function day(d) { return days[d] || { day: d }; }
  function update(d, fn) {
    if (!isDay(d)) return;
    var doc = clone(day(d));
    fn(doc);
    doc = cleanDay(d, doc);
    if (JSON.stringify(doc) === JSON.stringify(day(d))) return;
    if (isEmpty(doc) && !remote[d]) { delete days[d]; delete dirty[d]; }
    else { days[d] = doc; dirty[d] = true; }
    save(); emit(); queue();
  }
  function setSettings(patch) {
    var next = cleanSettings(Object.assign({}, settings, patch));
    if (JSON.stringify(next) === JSON.stringify(settings)) return;
    settings = next; setDirty = true;
    save(); emit(); queue();
  }

  // ----- Carnet en ligne -----
  function queue() {
    if (!db || !ready || readOnly) { if (!db || readOnly) say('local', 'Gardé sur cet appareil'); return; }
    clearTimeout(timer);
    timer = setTimeout(flush, 900);          // une écriture par pause de saisie
  }
  function fail(e, retry) {
    writing = false;
    var code = e && e.code;
    if (code === 'unavailable' && retry) { timer = setTimeout(retry, 1500 + Math.random() * 2000); return; }
    if (code && code !== 'unavailable' && code !== 'resource_exhausted') readOnly = true;
    say('local', code === 'quota_exceeded' ? 'Carnet en ligne plein, gardé sur cet appareil' : 'Pas envoyé, gardé sur cet appareil');
  }
  function flush(retried) {
    clearTimeout(timer); timer = null;
    if (!db || !ready || readOnly || writing) return;
    var d = Object.keys(dirty).sort().pop();           // le jour le plus récent d'abord
    if (!d) {
      if (!setDirty) return;
      var sentS = JSON.stringify(settings);
      writing = true; say('saving', 'Enregistrement…');
      db.doc('reglages/moi').set(JSON.parse(sentS)).then(function () {
        writing = false;
        if (JSON.stringify(settings) === sentS) setDirty = false;
        save(); say('ok', 'Enregistré à ' + clock());
        if (pending()) flush();
      }, function (e) { fail(e, retried === true ? null : function () { flush(true); }); });
      return;
    }
    var sent = JSON.stringify(day(d));
    writing = true; say('saving', 'Enregistrement…');
    db.doc('jours/' + d).set(JSON.parse(sent)).then(function () {
      writing = false; remote[d] = true;
      if (JSON.stringify(day(d)) === sent) delete dirty[d];
      save(); say('ok', 'Enregistré à ' + clock());
      if (pending()) flush();
    }, function (e) { fail(e, retried === true ? null : function () { flush(true); }); });
  }
  function onDays(snap) {
    var fresh = !(snap.metadata && snap.metadata.fromCache), seen = {};
    snap.docs.forEach(function (ds) {
      if (!ds.exists || !isDay(ds.id)) return;
      seen[ds.id] = true;
      if (dirty[ds.id]) {
        // Première réponse du carnet : ce qui s'y trouve déjà complète la saisie locale au lieu d'être écrasé
        if (fresh && !ready) days[ds.id] = cleanDay(ds.id, merge(ds.data(), days[ds.id]));
        return;
      }
      days[ds.id] = cleanDay(ds.id, ds.data());
    });
    if (fresh) {
      remote = seen;
      Object.keys(days).forEach(function (d) { if (!seen[d] && !dirty[d]) delete days[d]; });
      if (!ready) { ready = true; clearTimeout(loadT); }
      if (pending()) flush(); else if (status.code !== 'ok') say('ok', 'Carnet à jour');
    }
    save(); emit();
  }
  function onSettings(snap) {
    if (snap.exists && !setDirty) { settings = cleanSettings(snap.data()); save(); emit(); }
  }
  function dead() { clearTimeout(loadT); db = null; ready = false; say('local', 'Gardé sur cet appareil'); }
  function connect() {
    if (!window.claude || typeof window.claude.use !== 'function') { say('local', 'Gardé sur cet appareil'); return; }
    say('wait', 'Connexion…');
    loadT = setTimeout(function () { if (!ready) say('local', 'Hors réseau, gardé sur cet appareil'); }, 10000);
    Promise.resolve(window.claude.use('db')).then(function (d) {
      if (!d) { dead(); return; }
      db = d;
      db.collection('jours').orderBy('day', 'desc').limit(420).onSnapshot(onDays, dead);
      db.doc('reglages/moi').onSnapshot(onSettings, function () {});
    }).catch(dead);
  }

  function init(hot) {
    if (started) return;
    started = true;
    var stored = readJSON(K_DAYS) || {}, wait = readJSON(K_WAIT) || {};
    Object.keys(stored).forEach(function (d) { if (isDay(d)) { var c = cleanDay(d, stored[d]); if (!isEmpty(c)) days[d] = c; } });
    settings = cleanSettings(readJSON(K_SET));
    (Array.isArray(wait.d) ? wait.d : []).forEach(function (d) { if (isDay(d)) dirty[d] = true; });
    setDirty = wait.s === true;
    // Ce que la page gardait en main juste avant une mise à jour
    if (hot && hot.jours && typeof hot.jours === 'object') Object.keys(hot.jours).forEach(function (d) {
      if (isDay(d)) { days[d] = cleanDay(d, hot.jours[d]); dirty[d] = true; }
    });
    if (hot && hot.reglages) { settings = cleanSettings(hot.reglages); setDirty = true; }
    save(); emit(); connect();
    window.addEventListener('online', function () { if (pending()) flush(); });
    document.addEventListener('visibilitychange', function () { if (document.hidden && timer) flush(); });
  }
  // Restaurer une sauvegarde : elle complète l'appareil, ce qui s'y trouve déjà garde la main.
  function importAll(o) {
    var j = obj(o && o.jours), n = 0;
    Object.keys(j).forEach(function (d) {
      if (!isDay(d)) return;
      var c = cleanDay(d, merge(j[d], days[d]));
      if (isEmpty(c)) return;
      n++;
      if (JSON.stringify(c) === JSON.stringify(days[d])) return;
      days[d] = c; dirty[d] = true;
    });
    if (o && o.reglages && typeof o.reglages === 'object') { settings = cleanSettings(o.reglages); setDirty = true; }
    save(); emit(); queue();
    return n;
  }
  function dump() {
    var j = {};
    Object.keys(dirty).forEach(function (d) { j[d] = day(d); });
    return { jours: j, reglages: setDirty ? settings : null };
  }

  return {
    init: init, dump: dump, today: today, iso: iso, isDay: isDay,
    day: day, update: update, all: function () { return days; },
    settings: function () { return settings; }, setSettings: setSettings,
    onChange: function (f) { listeners.push(f); },
    status: function () { return status; },
    exportAll: function () { return { jours: days, reglages: settings }; }, importAll: importAll
  };
})();
