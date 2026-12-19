/* Kalorienzähler – Nährwerte (Open Food Facts), Tagebuch, Speichern. Beschreibung: SCHNITTSTELLE.md
   Alle Namen und Marken sind fremde Daten: in der Oberfläche nur per textContent anzeigen.
   Fehler sind Error mit .art: offline | server | eingabe | voll | gesperrt | version | datei; .message ist für den Nutzer lesbar. */
window.DATEN = (function () {
  'use strict';

  const V = 1, VOR = 'kal_v1_';
  const K_MONAT = VOR + 'monat_';      /* je Monat ein Schlüssel: kal_v1_monat_2026-12 */
  const K_EIGEN = VOR + 'eigen', K_ZIEL = VOR + 'ziel', K_CACHE = VOR + 'cache', K_DEFEKT = VOR + 'defekt_';
  const KENNUNG = 'kalorienzaehler-sicherung';
  const URL_OFF = 'https://world.openfoodfacts.org/api/v2/product/';
  const FELDER = 'code,product_name_de,product_name,generic_name_de,brands,nutriments,serving_quantity,serving_size,product_quantity_unit,quantity';
  const ZEITLIMIT = 8000, CACHE_MAX = 500, TAG_MS = 864e5;
  const MENGE_MAX = 10000, KCAL_MAX = 900;

  function fehler(art, text) { const e = new Error(text); e.art = art; return e; }
  const istObj = o => !!o && typeof o === 'object' && !Array.isArray(o);

  /* ---------- Zahlen, Texte, Codes, Datum ---------- */

  /* Eingabe des Nutzers: 12.5 | "12,5" | "1.250" (Tausenderpunkt) | "250 g"; sonst NaN */
  function zahl(x) {
    if (typeof x === 'number') return Number.isFinite(x) ? x : NaN;
    if (typeof x !== 'string') return NaN;
    let s = x.replace(/[\s\u00a0\u202f]+/g, '').replace(/(g|ml|kcal)$/i, '');
    if (/^[1-9]\d{0,2}(\.\d{3})+(,\d*)?$/.test(s)) s = s.replace(/\./g, '');
    s = s.replace(',', '.');
    return /^(\d+\.?\d*|\.\d+)$/.test(s) ? parseFloat(s) : NaN;
  }
  /* Zahl aus Open Food Facts (Punkt = Dezimalzeichen); fehlt oder Unsinn → null */
  function zahlOff(x) {
    if (typeof x === 'string') {
      const s = x.trim().replace(',', '.');
      x = /^-?\d+(\.\d+)?(e[+-]?\d+)?$/i.test(s) ? parseFloat(s) : null;
    }
    return typeof x === 'number' && Number.isFinite(x) ? x : null;
  }
  const mengeOk = m => typeof m === 'number' && m > 0 && m <= MENGE_MAX;
  const kcalOk = k => typeof k === 'number' && k >= 0 && k <= KCAL_MAX;
  const rund = x => Math.round(x + 1e-9);
  const roh = e => e.menge * e.kcal100 / 100;
  function mengeLesen(x) {
    const m = zahl(x);
    if (!mengeOk(m)) throw fehler('eingabe', 'Bitte eine Menge über 0 und bis 10.000 eingeben.');
    return m;
  }
  function kcalLesen(x) {
    const k = zahl(x);
    if (!kcalOk(k)) throw fehler('eingabe', 'Bitte die Kalorien je 100 g oder ml eingeben (0 bis 900).');
    return k;
  }

  /* Steuer- und unsichtbare Richtungszeichen weg, Leerraum zusammenfassen, Länge begrenzen */
  function text(s, max) {
    if (typeof s !== 'string') return '';
    s = s.slice(0, 2000).replace(/[\u0000-\u001f\u007f-\u009f\u2028\u2029]/g, ' ')
      .replace(/[\u00ad\u200b-\u200f\u202a-\u202e\u2060-\u2069\ufeff\ufffd]/g, '').replace(/\s+/g, ' ').trim();
    const z = Array.from(s);
    return z.length > max ? z.slice(0, max - 1).join('').trim() + '…' : s;
  }
  const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', auml: 'ä', ouml: 'ö', uuml: 'ü', Auml: 'Ä', Ouml: 'Ö', Uuml: 'Ü',
    szlig: 'ß', eacute: 'é', egrave: 'è', ecirc: 'ê', agrave: 'à', aacute: 'á', acirc: 'â', ccedil: 'ç', ntilde: 'ñ', iacute: 'í', icirc: 'î',
    oacute: 'ó', ocirc: 'ô', uacute: 'ú', ucirc: 'û', reg: '®', trade: '™', copy: '©', deg: '°', ndash: '–', mdash: '—', hellip: '…',
    lsquo: '‘', rsquo: '’', ldquo: '“', rdquo: '”', bdquo: '„', sbquo: '‚', laquo: '«', raquo: '»', frac12: '½', frac14: '¼', times: '×', euro: '€' };
  function entities(s) {
    return s.replace(/&(?:#(\d{1,7})|#x([0-9a-f]{1,6})|([a-z][a-z0-9]{1,8}));/gi, (g, d, h, n) => {
      if (n) return Object.prototype.hasOwnProperty.call(ENT, n) ? ENT[n] : g;
      const c = d ? parseInt(d, 10) : parseInt(h, 16);
      return c > 0 && c <= 0x10ffff && !(c >= 0xd800 && c <= 0xdfff) ? String.fromCodePoint(c) : ' ';
    });
  }
  /* zweimal, weil manche Einträge doppelt kodiert sind („&amp;quot;“); HTML-Reste entfernen */
  function textOff(s, max) {
    if (typeof s !== 'string') return '';
    s = entities(entities(s.slice(0, 2000))).replace(/<\/?[a-z][^>]*>/gi, ' ').replace(/[<>]/g, '');
    return text(s.normalize('NFC'), max);
  }

  /* EAN mit/ohne führende Nullen = dasselbe Produkt: 8-, 13- oder 14-stellig; ungültig → null */
  function norm(code) {
    const s = String(code == null ? '' : code).replace(/[\s-]/g, '');
    if (!/^\d{6,14}$/.test(s)) return null;
    const k = s.replace(/^0+/, '');
    if (!k) return null;
    return k.length <= 8 ? k.padStart(8, '0') : k.padStart(13, '0');
  }

  const zwei = n => String(n).padStart(2, '0');
  const datumVon = d => String(d.getFullYear()).padStart(4, '0') + '-' + zwei(d.getMonth() + 1) + '-' + zwei(d.getDate());
  const heute = () => datumVon(new Date());
  function datumOk(s) {
    const m = typeof s === 'string' && /^(\d{4})-(\d\d)-(\d\d)$/.exec(s);
    if (!m || +m[1] < 1970) return false;
    return datumVon(new Date(+m[1], m[2] - 1, +m[3], 12)) === s;
  }
  function datumPruefen(s) { if (!datumOk(s)) throw fehler('eingabe', 'Ungültiges Datum.'); return s; }

  /* ---------- Speicher ---------- */

  function melden(grund) { window.dispatchEvent(new CustomEvent('kal-geaendert', { detail: { grund } })); }

  function rohLesen(key) { try { return localStorage.getItem(key); } catch (e) { return null; } }
  function schluessel(vorsatz) {
    const l = [];
    try { for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k && k.startsWith(vorsatz)) l.push(k); } } catch (e) { /* gesperrt */ }
    return l.sort();
  }
  function setzen(key, wert) { localStorage.setItem(key, wert); if (localStorage.getItem(key) !== wert) throw new Error('nicht gespeichert'); }
  /* Schlägt das Schreiben fehl, bleibt der alte Stand erhalten. Bei vollem Speicher wird zuerst der Zwischenspeicher geopfert. */
  function schreiben(key, wert) {
    try { setzen(key, wert); return; } catch (e) { /* unten weiter */ }
    try { localStorage.removeItem(K_CACHE); } catch (e) {
      throw fehler('gesperrt', 'Der Browser erlaubt hier kein Speichern (privater Modus oder Websitedaten gesperrt).');
    }
    try { setzen(key, wert); } catch (e) {
      throw fehler('voll', 'Der Speicher ist voll – nicht gespeichert. Deine bisherigen Einträge sind noch da. Bitte sichere sie.');
    }
  }
  /* → {d: Inhalt|null, defekt, neuer} */
  function lesen(key) {
    const r = rohLesen(key);
    if (r === null) return { d: null };
    try {
      const d = JSON.parse(r);
      if (istObj(d) && Number.isInteger(d.v) && d.v >= 1) return { d, neuer: d.v > V };
    } catch (e) { /* defekt */ }
    return { d: null, defekt: true };
  }
  /* Vor dem Überschreiben: Daten einer neueren Fassung nie anfassen, Unlesbares vorher beiseitelegen */
  function schreibbar(key, st) {
    if (st.neuer) throw fehler('version', 'Die Daten stammen von einer neueren Version. Bitte die Seite neu laden.');
    if (st.defekt) schreiben(K_DEFEKT + Date.now() + '_' + key.slice(VOR.length), rohLesen(key) || '');
  }

  let gefragt = false;
  function dauerhaft() {
    if (gefragt) return;
    gefragt = true;
    try { if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {}); } catch (e) { /* egal */ }
  }

  function neueId() {
    const a = new Uint32Array(3);
    crypto.getRandomValues(a);
    return Date.now().toString(36) + '-' + Array.from(a, x => x.toString(36)).join('');
  }

  /* prüft und bereinigt einen Eintrag; ungültig → null */
  function eintragOk(e) {
    if (!istObj(e) || typeof e.id !== 'string' || !/^[\w-]{1,64}$/.test(e.id)) return null;
    if (!mengeOk(e.menge) || !kcalOk(e.kcal100) || typeof e.name !== 'string') return null;
    if (e.einheit !== 'g' && e.einheit !== 'ml') return null;
    if (typeof e.zeit !== 'number' || !(e.zeit >= 0 && e.zeit <= 8.64e15)) return null;
    const code = e.code == null ? null : norm(e.code);
    if (e.code != null && !code) return null;
    return { id: e.id, code, name: text(e.name, 120) || 'Ohne Namen', menge: e.menge, einheit: e.einheit, kcal100: e.kcal100, kcal: rund(roh(e)), zeit: e.zeit };
  }
  function produktOk(p) {
    if (!istObj(p)) return null;
    const code = p.code == null ? null : norm(p.code), name = text(p.name, 120);
    if ((p.code != null && !code) || !name) return null;
    if (p.kcal100 !== null && !kcalOk(p.kcal100)) return null;
    return { code, name, marke: text(p.marke, 60), kcal100: p.kcal100, einheit: p.einheit === 'ml' ? 'ml' : 'g',
      portion: typeof p.portion === 'number' && p.portion >= 1 && p.portion <= 2000 ? p.portion : null, quelle: p.quelle === 'online' ? 'online' : 'eigen' };
  }

  /* Monat 'JJJJ-MM' → {tage: {datum: [Eintrag]}, defekt, neuer} */
  function monat(m) {
    const st = lesen(K_MONAT + m), tage = {};
    if (st.d && !istObj(st.d.tage)) st.defekt = true;
    else if (st.d) for (const t of Object.keys(st.d.tage)) {
      const l = st.d.tage[t];
      if (!datumOk(t) || t.slice(0, 7) !== m || !Array.isArray(l)) { st.defekt = true; continue; }
      tage[t] = l.map(eintragOk).filter(Boolean);
      if (tage[t].length !== l.length) st.defekt = true;
    }
    return { tage, defekt: st.defekt, neuer: st.neuer };
  }
  function monatSchreiben(m, st) {
    const key = K_MONAT + m;
    schreibbar(key, st);
    for (const t of Object.keys(st.tage)) if (!st.tage[t].length) delete st.tage[t];
    schreiben(key, JSON.stringify({ v: V, tage: st.tage }));
    dauerhaft();
  }
  const monate = () => schluessel(K_MONAT).map(k => k.slice(K_MONAT.length)).filter(m => /^\d{4}-\d\d$/.test(m));
  const sortiert = l => l.sort((a, b) => a.zeit - b.zeit);
  const summe = l => rund(l.reduce((s, e) => s + roh(e), 0));

  /* ---------- Produkte ---------- */

  const eigenKey = p => p.code || 'n:' + p.name.toLowerCase();
  function eigene() {
    const st = lesen(K_EIGEN), m = new Map();
    if (st.d && !istObj(st.d.p)) st.defekt = true;
    else if (st.d) for (const k of Object.keys(st.d.p)) {
      const p = produktOk(st.d.p[k]);
      if (p) m.set(eigenKey(p), Object.assign(p, { quelle: 'eigen' })); else st.defekt = true;
    }
    return { m, defekt: st.defekt, neuer: st.neuer };
  }
  function eigeneSchreiben(st) {
    schreibbar(K_EIGEN, st);
    schreiben(K_EIGEN, JSON.stringify({ v: V, p: Object.fromEntries(st.m) }));
  }

  function cacheLesen() {
    const st = lesen(K_CACHE), m = new Map();
    if (st.d && !st.neuer && istObj(st.d.p)) for (const k of Object.keys(st.d.p)) {
      const c = st.d.p[k], p = istObj(c) && typeof c.t === 'number' ? produktOk(c.p) : null;
      if (p && p.code === k) m.set(k, { p: Object.assign(p, { quelle: 'online' }), t: c.t });
    }
    return m;
  }
  /* nur Bequemlichkeit: geht es nicht, läuft alles ohne Zwischenspeicher weiter */
  function cacheSetzen(p) {
    const m = cacheLesen();
    m.set(p.code, { p, t: Date.now() });
    const l = Array.from(m).sort((a, b) => b[1].t - a[1].t);
    for (const n of [CACHE_MAX, 50]) {
      try { setzen(K_CACHE, JSON.stringify({ v: V, p: Object.fromEntries(l.slice(0, n)) })); return; } catch (e) { /* kleiner versuchen */ }
    }
  }

  /* erste Angabe „Zahl + Einheit“ im Text → 'g' | 'ml' | null */
  function einheitAus(s) {
    if (typeof s !== 'string') return null;
    const m = /\d\s*(ml|cl|dl|fl\.?\s*oz|lt?|liter|litres?|liters?|litros?|litri|kg|mg|gr?|gramm|grammes?|grams?|oz)(?![a-zà-ÿ])/i.exec(s.slice(0, 300));
    return m ? (/^(ml|cl|dl|fl|l)/i.test(m[1]) ? 'ml' : 'g') : null;
  }

  function ausOff(code, p) {
    const n = istObj(p.nutriments) ? p.nutriments : {};
    const pu = typeof p.product_quantity_unit === 'string' ? einheitAus('1 ' + p.product_quantity_unit) : null;
    const hat100ml = ['energy-kcal_100ml', 'energy-kj_100ml', 'energy_100ml'].some(k => zahlOff(n[k]) !== null);
    const ps = einheitAus(p.serving_size);
    const einheit = pu || einheitAus(p.quantity) || (hat100ml ? 'ml' : null) || ps || 'g';

    const wert = e => {
      const kc = zahlOff(n['energy-kcal_' + e]);
      let kj = zahlOff(n['energy-kj_' + e]);
      if (kj === null) kj = zahlOff(n['energy_' + e]);
      /* „0 kcal“ bei deutlich vorhandenen kJ ist ein Eingabefehler, kein Wasser */
      if (kc !== null) return kc === 0 && kj !== null && kj > 20 ? -1 : kc;
      return kj === null ? null : Math.round(kj / 4.184 * 10) / 10;
    };
    let k = einheit === 'ml' ? wert('100ml') : null;
    if (k === null) k = wert('100g');
    k = k !== null && kcalOk(k) ? Math.round(k * 10) / 10 : null;

    const por = zahlOff(p.serving_quantity);
    return {
      code,
      name: textOff(p.product_name_de, 80) || textOff(p.product_name, 80) || textOff(p.generic_name_de, 80) || 'Produkt ohne Namen',
      marke: textOff(typeof p.brands === 'string' ? p.brands.split(',')[0] : '', 40),
      kcal100: k, einheit,
      portion: por !== null && por >= 1 && por <= 2000 && (!ps || ps === einheit) ? por : null,
      quelle: 'online'
    };
  }

  async function abfrage(code, signal) {
    let r;
    try {
      r = await fetch(URL_OFF + code + '.json?fields=' + FELDER, { credentials: 'omit', referrerPolicy: 'no-referrer', signal });
    } catch (e) { throw fehler('offline', 'Keine Verbindung zum Internet.'); }
    if (r.status === 404) return null;
    if (r.status === 429) throw fehler('server', 'Zu viele Abfragen. Bitte kurz warten und noch einmal versuchen.');
    if (!r.ok) throw fehler('server', 'Die Produktdatenbank ist gerade gestört. Bitte später noch einmal versuchen.');
    let t, d;
    try { t = await r.text(); } catch (e) { throw fehler('offline', 'Die Verbindung wurde unterbrochen.'); }
    try { d = JSON.parse(t); } catch (e) { d = null; }
    if (!istObj(d)) throw fehler('server', 'Die Produktdatenbank hat unverständlich geantwortet. Bitte später noch einmal versuchen.');
    if (!istObj(d.product) || d.status === 0 || d.status === '0') return null;
    const c = d.product.code || d.code;
    if (c && norm(c) !== norm(code)) return null;      /* anderes Produkt geliefert: nie übernehmen */
    return ausOff(norm(code), d.product);
  }

  const laufend = new Map();
  function online(code) {
    if (laufend.has(code)) return laufend.get(code);
    const ac = new AbortController();
    let uhr;
    const limit = new Promise((_, nein) => {
      uhr = setTimeout(() => { nein(fehler('offline', 'Keine Antwort nach 8 Sekunden. Bitte die Verbindung prüfen.')); ac.abort(); }, ZEITLIMIT);
    });
    const holen = (async () => {
      let p = await abfrage(code, ac.signal);
      if (!p && code.length === 13 && code[0] === '0') p = await abfrage(code.slice(1), ac.signal);
      return p;
    })();
    const v = Promise.race([holen, limit]).finally(() => { clearTimeout(uhr); laufend.delete(code); });
    laufend.set(code, v);
    return v;
  }

  const aufgefrischt = new Set();      /* je Sitzung höchstens ein Versuch */
  function auffrischen(code, alt) {
    if (aufgefrischt.has(code)) return;
    aufgefrischt.add(code);
    online(code).then(p => {
      if (!p) return;
      if (p.kcal100 === null && alt.kcal100 !== null) p = alt;      /* Wert nicht verlieren */
      cacheSetzen(p);
    }).catch(() => {});
  }

  async function produkt(code) {
    const c = norm(code);
    if (!c) return null;
    const e = eigene().m.get(c);
    if (e) return e;
    const g = cacheLesen().get(c);
    if (g) {
      const alter = Date.now() - g.t;
      if (alter < 0 || alter > (g.p.kcal100 === null ? 1 : 30) * TAG_MS) auffrischen(c, g.p);
      return g.p;
    }
    const p = await online(c);
    if (p) cacheSetzen(p);
    return p && Object.assign({}, p);
  }

  function merken(p) {
    if (!istObj(p)) throw fehler('eingabe', 'Kein Produkt angegeben.');
    const code = p.code == null || p.code === '' ? null : norm(p.code);
    if (p.code && !code) throw fehler('eingabe', 'Ungültiger Barcode.');
    const st = eigene();
    const alt = (code && (st.m.get(code) || (cacheLesen().get(code) || {}).p)) || {};
    const w = k => p[k] === undefined ? alt[k] : p[k];
    const name = text(w('name'), 120);
    if (!name) throw fehler('eingabe', 'Bitte einen Namen eingeben.');
    const k = w('kcal100'), po = zahl(w('portion'));
    const neu = {
      code, name, marke: text(w('marke'), 60), kcal100: k == null || k === '' ? null : kcalLesen(k),
      einheit: w('einheit') === 'ml' ? 'ml' : 'g', portion: po >= 1 && po <= 2000 ? po : null, quelle: 'eigen'
    };
    st.m.set(eigenKey(neu), neu);
    eigeneSchreiben(st);
    melden('produkt');
    return Object.assign({}, neu);
  }

  /* ---------- Tagebuch ---------- */

  function tag(datum) {
    datumPruefen(datum);
    const l = sortiert(monat(datum.slice(0, 7)).tage[datum] || []);
    return { eintraege: l, summe: summe(l), ziel: ziel() };
  }
  function einfuegen(datum, e) {
    const m = datum.slice(0, 7), st = monat(m), l = st.tage[datum] || (st.tage[datum] = []);
    const da = l.find(x => x.id === e.id);
    if (da) return da;
    l.push(e);
    sortiert(l);
    monatSchreiben(m, st);
    melden('tagebuch');
    return Object.assign({}, e);
  }
  function hinzu(datum, o) {
    datumPruefen(datum);
    if (!istObj(o)) throw fehler('eingabe', 'Kein Eintrag angegeben.');
    return einfuegen(datum, eintragOk({
      id: neueId(), code: norm(o.code), name: typeof o.name === 'string' ? o.name : '', menge: mengeLesen(o.menge),
      einheit: o.einheit === 'ml' ? 'ml' : 'g', kcal100: kcalLesen(o.kcal100), zeit: Date.now()
    }));
  }
  /* → geänderter Eintrag; null, wenn es ihn nicht mehr gibt */
  function aendern(datum, id, o) {
    datumPruefen(datum);
    const m = datum.slice(0, 7), st = monat(m), l = st.tage[datum] || [], i = l.findIndex(x => x.id === id);
    if (i < 0) return null;
    const e = Object.assign({}, l[i]);
    if (o && o.menge !== undefined) e.menge = mengeLesen(o.menge);
    if (o && o.kcal100 !== undefined) e.kcal100 = kcalLesen(o.kcal100);
    if (o && o.name !== undefined) e.name = text(o.name, 120) || e.name;
    e.kcal = rund(roh(e));
    l[i] = e;
    monatSchreiben(m, st);
    melden('tagebuch');
    return Object.assign({}, e);
  }
  function loeschen(datum, id) {
    datumPruefen(datum);
    const m = datum.slice(0, 7), st = monat(m), l = st.tage[datum] || [], i = l.findIndex(x => x.id === id);
    if (i < 0) return null;
    const e = l.splice(i, 1)[0];
    monatSchreiben(m, st);
    melden('tagebuch');
    return e;
  }
  function zurueck(datum, eintrag) {
    datumPruefen(datum);
    const e = eintragOk(eintrag);
    if (!e) throw fehler('eingabe', 'Der Eintrag lässt sich nicht wiederherstellen.');
    return einfuegen(datum, e);
  }
  function verlauf(n) {
    n = Math.min(3660, Math.max(0, Math.floor(zahl(n)) || 0));
    const j = new Date(), mem = {}, l = [];
    for (let i = n - 1; i >= 0; i--) {
      const d = datumVon(new Date(j.getFullYear(), j.getMonth(), j.getDate() - i, 12)), m = d.slice(0, 7);
      const t = (mem[m] || (mem[m] = monat(m).tage))[d];
      l.push({ datum: d, summe: t ? summe(t) : 0 });
    }
    return l;
  }
  function zuletzt(n) {
    n = Math.max(0, Math.floor(zahl(n)) || 0);
    /* die jüngsten 4 Monate mit Einträgen genügen; nach Zeitpunkt des Eintragens, nicht nach Tag */
    const alle = [];
    for (const m of monate().slice(-4)) { const t = monat(m).tage; for (const d of Object.keys(t)) alle.push(...t[d]); }
    alle.sort((a, b) => b.zeit - a.zeit);
    const eig = eigene().m, cache = cacheLesen(), da = new Set(), l = [];
    for (const e of alle) {
      if (l.length >= n) break;
      const k = eigenKey(e);
      if (da.has(k)) continue;
      da.add(k);
      const p = eig.get(k), c = p || (e.code && (cache.get(e.code) || {}).p) || {};
      const gilt = p && p.kcal100 !== null ? p : e;      /* eigenes Produkt gilt, sonst was zuletzt eingetragen wurde */
      l.push({ code: e.code, name: gilt.name, marke: c.marke || '', kcal100: gilt.kcal100, einheit: gilt.einheit,
        portion: c.einheit === gilt.einheit ? c.portion : null, quelle: p || !e.code ? 'eigen' : 'online', menge: e.menge });
    }
    return l;
  }

  const zielOk = z => typeof z === 'number' && z >= 1 && z <= 20000;
  function ziel() { const st = lesen(K_ZIEL); return st.d && zielOk(st.d.ziel) ? st.d.ziel : null; }
  function setzeZiel(k) {
    let z = null;
    if (k != null && k !== '') {
      z = rund(zahl(k));
      if (!zielOk(z)) throw fehler('eingabe', 'Bitte ein Tagesziel zwischen 1 und 20.000 kcal eingeben.');
    }
    const st = lesen(K_ZIEL);
    schreibbar(K_ZIEL, st);
    schreiben(K_ZIEL, JSON.stringify({ v: V, ziel: z }));
    melden('ziel');
    return z;
  }

  /* ---------- Sichern ---------- */

  function sichern() {
    const tage = {};
    for (const m of monate()) Object.assign(tage, monat(m).tage);
    return JSON.stringify({ kennung: KENNUNG, version: V, erstellt: new Date().toISOString(), ziel: ziel(), eigene: Array.from(eigene().m.values()), tage }, null, 1);
  }

  /* Erst alles prüfen, dann schreiben: ganz oder gar nicht. Vorhandenes (Einträge, eigene Produkte, Ziel) bleibt immer bestehen. */
  function einlesen(txt) {
    const falsch = t => fehler('datei', t || 'Das ist keine Sicherung des Kalorienzählers oder die Datei ist beschädigt. Es wurde nichts geändert.');
    let d;
    try { d = JSON.parse(String(txt).replace(/^\ufeff/, '')); } catch (e) { throw falsch(); }
    if (!istObj(d) || d.kennung !== KENNUNG || !Number.isInteger(d.version) || d.version < 1) throw falsch();
    if (d.version > V) throw falsch('Die Sicherung stammt von einer neueren Version. Bitte die Seite neu laden. Es wurde nichts geändert.');
    if (!istObj(d.tage) || !Array.isArray(d.eigene) || !(d.ziel === null || zielOk(d.ziel))) throw falsch();
    const prod = d.eigene.map(produktOk);
    if (prod.includes(null)) throw falsch();
    const neu = [];
    for (const t of Object.keys(d.tage)) {
      if (!datumOk(t) || !Array.isArray(d.tage[t])) throw falsch();
      for (const x of d.tage[t]) { const e = eintragOk(x); if (!e) throw falsch(); neu.push([t, e]); }
    }

    const st = {}, ids = new Set(), anders = new Set();
    for (const m of monate()) { st[m] = monat(m); for (const t of Object.keys(st[m].tage)) for (const e of st[m].tage[t]) ids.add(e.id); }
    let anzahl = 0;
    for (const [t, e] of neu) {
      if (ids.has(e.id)) continue;
      ids.add(e.id);
      const m = t.slice(0, 7);
      if (!st[m]) st[m] = monat(m);
      (st[m].tage[t] || (st[m].tage[t] = [])).push(e);
      anders.add(m);
      anzahl++;
    }
    const eig = eigene(), vorher = eig.m.size;
    for (const p of prod) if (!eig.m.has(eigenKey(p))) eig.m.set(eigenKey(p), Object.assign(p, { quelle: 'eigen' }));
    const mitEigen = eig.m.size > vorher, mitZiel = d.ziel !== null && ziel() === null;

    const alt = Array.from(anders, m => K_MONAT + m).concat(K_EIGEN, K_ZIEL).map(k => [k, rohLesen(k)]);
    try {
      for (const m of anders) { for (const t of Object.keys(st[m].tage)) sortiert(st[m].tage[t]); monatSchreiben(m, st[m]); }
      if (mitEigen) eigeneSchreiben(eig);
      if (mitZiel) { schreibbar(K_ZIEL, lesen(K_ZIEL)); schreiben(K_ZIEL, JSON.stringify({ v: V, ziel: d.ziel })); }
    } catch (e) {
      /* erst Neues weg (schafft Platz), dann alten Stand zurück */
      try { for (const [k, r] of alt) if (r === null) localStorage.removeItem(k); } catch (x) { /* gesperrt */ }
      for (const [k, r] of alt) if (r !== null && rohLesen(k) !== r) {
        try { localStorage.removeItem(k); localStorage.setItem(k, r); } catch (x) { /* passte vorher, passt wieder */ }
      }
      throw e;
    }
    if (anzahl || mitEigen || mitZiel) melden('einlesen');
    return anzahl;
  }

  /* anderer Tab hat geändert (key === null: alles gelöscht); gelesen wird ohnehin immer frisch */
  window.addEventListener('storage', e => {
    if (e.key === null || (e.key.startsWith(VOR) && e.key !== K_CACHE && !e.key.startsWith(K_DEFEKT))) melden('anderer-tab');
  });

  return {
    produkt, merken, heute, tag, hinzu, aendern, loeschen, zurueck, verlauf, zuletzt, ziel, setzeZiel, sichern, einlesen,
    kcal: (menge, kcal100) => {
      const m = zahl(menge), k = zahl(kcal100);
      return mengeOk(m) && kcalOk(k) ? rund(m * k / 100) : 0;
    }
  };
})();
