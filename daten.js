/* Kalorienzähler – Nährwerte (Open Food Facts), Tagebuch, Speichern. Beschreibung: SCHNITTSTELLE.md
   Alle Namen und Marken sind fremde Daten: in der Oberfläche nur per textContent anzeigen.
   Fehler sind Error mit .art: offline | server | eingabe | voll | gesperrt | version | datei; .message ist für den Nutzer lesbar. */
window.DATEN = (function () {
  'use strict';

  const V = 1, VOR = 'kal_v1_';
  const K_MONAT = VOR + 'monat_';      /* je Monat ein Schlüssel: kal_v1_monat_2026-12 */
  const K_EIGEN = VOR + 'eigen', K_ZIEL = VOR + 'ziel', K_PROFIL = VOR + 'profil', K_CACHE = VOR + 'cache', K_MIX = VOR + 'mix', K_DEFEKT = VOR + 'defekt_';
  const KENNUNG = 'kalorienzaehler-sicherung';
  const URL_OFF = 'https://world.openfoodfacts.org/api/v2/product/';
  const URL_SUCHE = 'https://search.openfoodfacts.org/search';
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
  const ewOk = x => typeof x === 'number' && x >= 0 && x <= 100;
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

  /* Eiweiß je 100 g/ml: freiwillig, leer = null (unbekannt) */
  function ewLesen(x) {
    if (x == null || x === '') return null;
    const e = zahl(x);
    if (!ewOk(e)) throw fehler('eingabe', 'Bitte das Eiweiß je 100 g oder ml eingeben (0 bis 100) oder frei lassen.');
    return e;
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
    const r = { id: e.id, code, name: text(e.name, 120) || 'Ohne Namen', menge: e.menge, einheit: e.einheit, kcal100: e.kcal100, kcal: rund(roh(e)), ew100: ewOk(e.ew100) ? e.ew100 : null, zeit: e.zeit };
    const s = stueckOk(e.stueck, e.einheit);
    if (s) r.stueck = s;
    return r;
  }
  /* Nährwerte je 100 g/ml in Gramm: {fett, kh, zucker, eiweiss, salz}, Unbekanntes null; gar nichts bekannt → null */
  const NW = ['fett', 'kh', 'zucker', 'eiweiss', 'salz'];
  function nwOk(n) {
    if (!istObj(n)) return null;
    const o = {};
    for (const k of NW) o[k] = typeof n[k] === 'number' && n[k] >= 0 && n[k] <= 100 ? Math.round(n[k] * 100) / 100 : null;
    return NW.some(k => o[k] !== null) ? o : null;
  }
  function produktOk(p) {
    if (!istObj(p)) return null;
    const code = p.code == null ? null : norm(p.code), name = text(p.name, 120);
    if ((p.code != null && !code) || !name) return null;
    if (p.kcal100 !== null && !kcalOk(p.kcal100)) return null;
    return { code, name, marke: text(p.marke, 60), kcal100: p.kcal100, einheit: p.einheit === 'ml' ? 'ml' : 'g',
      portion: typeof p.portion === 'number' && p.portion >= 1 && p.portion <= 2000 ? p.portion : null, nw: nwOk(p.nw), quelle: p.quelle === 'online' ? 'online' : 'eigen' };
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
      nw: nwOk({ fett: zahlOff(n.fat_100g), kh: zahlOff(n.carbohydrates_100g), zucker: zahlOff(n.sugars_100g), eiweiss: zahlOff(n.proteins_100g), salz: zahlOff(n.salt_100g) }),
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
    /* eigene kcal: alte Nährwerte passen nicht mehr */
    neu.nw = p.nw !== undefined ? nwOk(p.nw) : neu.kcal100 === alt.kcal100 && neu.einheit === alt.einheit ? nwOk(alt.nw) : null;
    st.m.set(eigenKey(neu), neu);
    eigeneSchreiben(st);
    melden('produkt');
    return Object.assign({}, neu);
  }

  /* ---------- Suche nach Namen ---------- */

  /* zum Vergleichen: klein, ohne Akzente und Umlautpunkte, ß = ss */
  const falt = s => String(s).toLowerCase().replace(/ß/g, 'ss').replace(/['’`´]/g, '').normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  const worte = s => falt(s).split(/[^\p{L}\p{N}]+/u).filter(Boolean);

  /* eingebaute Grundlebensmittel (grundlebensmittel.js), beim ersten Gebrauch aufbereitet */
  let grundL = null;
  function grund() {
    if (grundL) return grundL;
    return grundL = (Array.isArray(window.GRUND) ? window.GRUND : []).map(([name, syn, kcal100, fett, kh, zucker, eiweiss, salz, ml]) => ({
      p: { code: null, name, marke: '', kcal100, einheit: ml ? 'ml' : 'g', portion: null, nw: nwOk({ fett, kh, zucker, eiweiss, salz }), quelle: 'grund' },
      n: worte(name), s: worte(syn)
    }));
  }

  /* ein Suchwort gegen einen Namen (n) und seine weiteren Suchwörter (s); 0 = passt nicht */
  function wort(w, n, s) {
    let b = 0;
    n.forEach((x, i) => {
      const v = x === w ? 10 : x.startsWith(w) ? 6 + 2 * w.length / x.length : w.length > 2 && x.endsWith(w) ? 5 : w.length > 2 && x.includes(w) ? 2 : 0;
      if (v) b = Math.max(b, v + (i === 0 ? 4 : i === 1 ? 1 : 0));
    });
    for (const x of s) b = Math.max(b, x === w ? (s.length <= 4 ? 14 : 6) : x.startsWith(w) ? 5 : w.length > 2 && x.includes(w) ? 1.5 : 0);
    return b;
  }
  /* Wie gut passen die Suchwörter? 0 = gar nicht; jedes Wort muss vorkommen, auch als Mehrzahl („Möhren“) oder zusammengesetzt („Hähnchenbrust“) */
  function punkte(q, n, s) {
    let sum = 0;
    for (const w of q) {
      let b = wort(w, n, s);
      const st = w.replace(/(en|er|n|e|s)$/, '');
      if (st !== w && st.length > 3) b = Math.max(b, wort(st, n, s) - 1);
      if (b < 5) for (let i = 4; i <= w.length - 4; i++) {
        const x = w.slice(0, i), y = w.slice(i);
        if ((n.includes(x) || s.includes(x)) && n.some(z => z.startsWith(y))) { b = 9; break; }
      }
      if (b <= 0) return 0;
      sum += b;
    }
    const ersatz = /^(vegan|vegetarisch)/;
    return Math.max(.01, sum / q.length - Math.min(n.length, 12) * .12 + (n.length <= 5 && (n.includes('roh') || n.includes('natur')) ? .5 : 0)
      - (n.some(x => ersatz.test(x)) && !q.some(x => ersatz.test(x)) ? 3 : 0));
  }
  const ordnen = l => l.filter(x => x.z > 0).sort((a, b) => b.z - a.z || a.p.name.length - b.p.name.length || a.p.name.localeCompare(b.p.name, 'de')).map(x => Object.assign({}, x.p));

  /* sofort, ohne Internet → {eigene: [Produkt], grund: [Produkt]} */
  function sucheLokal(txt) {
    const q = worte(txt).slice(0, 8);
    if (!q.length) return { eigene: [], grund: [] };
    return {
      eigene: ordnen(Array.from(eigene().m.values(), p => ({ p, z: punkte(q, worte(p.name), worte(p.marke)) }))),
      grund: ordnen(grund().map(g => ({ p: g.p, z: punkte(q, g.n, g.s) })))
    };
  }

  /* Passen kcal und Nährwerte zusammen? Fängt Tippfehler und vertauschte kJ ab. Alkohol liefert Energie ohne Nährwert → nicht prüfbar. */
  function unstimmig(p, n) {
    const w = p.nw;
    if (!w || w.fett === null || w.kh === null || w.eiweiss === null || zahlOff(n.alcohol_100g) > 0) return false;
    const soll = w.fett * 9 + w.kh * 4 + w.eiweiss * 4 + (zahlOff(n.fiber_100g) || 0) * 2 - (zahlOff(n.polyols_100g) || 0) * 1.6;
    /* viel KH, kein Zucker, weniger kcal: Süßungsmittel wie Xylit, stehen meist nicht extra in den Daten */
    if (w.zucker !== null && w.zucker <= 1 && w.kh >= 40 && p.kcal100 < soll && p.kcal100 >= w.fett * 9 + w.eiweiss * 4 + w.kh * 1.9) return false;
    return w.fett + w.kh + w.eiweiss > 105 || Math.abs(soll - p.kcal100) > 5 + .17 * Math.max(soll, p.kcal100);
  }
  /* Marken kommen hier als Liste „xx:golden-toast“ */
  function markeAus(b) {
    const l = (Array.isArray(b) ? b : typeof b === 'string' ? b.split(',') : []).filter(x => typeof x === 'string').map(x => x.replace(/^[a-z]{2}:/, '').trim()).filter(Boolean);
    const m = l.find(x => /[A-ZÄÖÜ]/.test(x)) || (l[0] || '').replace(/(^|[\s-])(\p{L})/gu, (g, a, c) => a + c.toUpperCase());
    return { marke: m.replace(/,/g, ' '), alle: l.map(x => worte(x).join('')) };
  }

  /* Markenprodukte bei Open Food Facts → Promise<[Produkt & {unsicher}]>, nur solche mit kcal. signal bricht ab. */
  async function sucheOnline(txt, signal) {
    let q = String(txt).slice(0, 100).toLowerCase().replace(/['’`´]/g, '').normalize('NFC').split(/[^\p{L}\p{N}]+/u).filter(Boolean);
    if (q.some(w => w.length > 1)) q = q.filter(w => w.length > 1);
    q = q.slice(0, 6);
    if (!q.length) return [];
    const letztes = q[q.length - 1];
    const suchtext = q.slice(0, -1).concat('(' + letztes + ' OR ' + letztes + '*)').join(' ') + ' nutriments.energy-kcal_100g:[0 TO 900]';
    const ac = new AbortController(), ab = () => ac.abort();
    if (signal) { if (signal.aborted) ab(); else signal.addEventListener('abort', ab); }
    let zuLang = false;
    const uhr = setTimeout(() => { zuLang = true; ab(); }, ZEITLIMIT);
    const holen = async land => {
      const u = new URLSearchParams({ q: suchtext + land, langs: 'de', page_size: '60', sort_by: '-unique_scans_n',
        fields: 'code,product_name_de,product_name,brands,nutriments,serving_quantity,serving_size,product_quantity_unit,quantity,unique_scans_n' });
      let r, d;
      try { r = await fetch(URL_SUCHE + '?' + u, { credentials: 'omit', referrerPolicy: 'no-referrer', signal: ac.signal }); }
      catch (e) { throw fehler('offline', zuLang ? 'Keine Antwort nach 8 Sekunden.' : 'Keine Verbindung zum Internet.'); }
      if (r.status === 429) throw fehler('server', 'Zu viele Abfragen. Bitte kurz warten.');
      if (!r.ok) throw fehler('server', 'Die Produktdatenbank ist gerade gestört.');
      try { d = await r.json(); } catch (e) { d = null; }
      if (!istObj(d) || !Array.isArray(d.hits)) throw fehler('server', 'Die Produktdatenbank hat unverständlich geantwortet.');
      return d.hits;
    };
    let hits;
    try {
      hits = await holen(' countries:"en:germany"');
      if (!hits.length) hits = await holen('');      /* in Deutschland nichts: überall suchen */
    } finally { clearTimeout(uhr); if (signal) signal.removeEventListener('abort', ab); }

    const eig = eigene().m, qf = worte(q.join(' ')), l = [];
    for (const h of hits) {
      if (!istObj(h)) continue;
      const code = norm(h.code);
      if (!code || eig.has(code)) continue;      /* eigene stehen schon in sucheLokal */
      const m = markeAus(h.brands), p = ausOff(code, Object.assign({}, h, { brands: m.marke }));
      if (p.kcal100 === null || p.name === 'Produkt ohne Namen') continue;
      p.unsicher = unstimmig(p, istObj(h.nutriments) ? h.nutriments : {});
      const n = worte(p.name), gescannt = Math.max(0, zahlOff(h.unique_scans_n) || 0);
      const z = punkte(qf, n, m.alle.concat(worte(p.marke), worte(textOff(h.product_name, 80)))) || .1;
      /* dasselbe Produkt in anderer Packungsgröße nur einmal */
      const gleich = l.find(x => x.nk === n.join(' ') && Math.abs(x.p.kcal100 - p.kcal100) <= 2 && (!m.alle.length || !x.m.length || m.alle.some(a => x.m.includes(a))));
      if (gleich) continue;
      l.push({ p, nk: n.join(' '), m: m.alle, z: z + Math.log10(1 + gescannt) * 1.5 - (p.unsicher ? 8 : 0) });
    }
    return l.sort((a, b) => b.z - a.z).map(x => x.p);
  }
  /* gewähltes Markenprodukt merken, damit „Zuletzt“ Marke und Nährwerte kennt */
  function gewaehlt(p) { const q = produktOk(p); if (q && q.code && q.quelle === 'online') cacheSetzen(q); }

  /* ---------- Pulver zum Anrühren: „Womit gemischt?“ ---------- */

  /* Ist p ein trockenes Getränkepulver (Eiweiß-, Shake-, Kakaopulver)? Nach Name UND Trockenheit; an rund 2700 echten Namen von Open Food Facts geprüft.
     Bewusst nein: Milch-, Back-, Pudding-, Gewürzpulver, Puderzucker, Aromapulver, löslicher Kaffee, Cappuccino, Chai und Tee (mit Wasser), Aminosäuren, Kreatin, Kollagen.
     kcal100 null (von Hand, noch leer): nur bei eindeutigem Namen. */
  const KEIN_PULVER = /pancake|pfannkuchen|waffe?l|porridge|brei\b|mu(e)?sli|cerealien|brot|brotchen|toast|pudding|backmisch|backpulver|backkakao|milchpulver|hack|schnetzel|geschnetz|granulat|textur|crispies|crisps|chips|nacho|tortilla|pizza|wraps?\b|nudel|pasta\b|milchreis|dressing|jerky|weizengluten|weizenprotein|seitan|aufstrich|sirup|gummi|bonbon|kuchenm|am stiel|\beaas?\b|\bamino|kreatin|creatin|(mit|in) (\S+ )?(kakao|schoko\w*)pulver/;
  const FESTE_FORM = /riegel|\bbars?\b|balls?\b|cereals?\b|keks\b/;      /* bei sehr viel Eiweiß ist „Riegel“ oder „Keks“ nur der Geschmack */
  function anruehren(p) {
    if (!istObj(p) || p.einheit !== 'g') return false;
    const n = falt(p.name || ''), alles = n + ' ' + falt(p.marke || ''), k = p.kcal100, w = p.nw || {}, ew = w.eiweiss == null ? null : w.eiweiss, zu = w.zucker || 0;
    if (KEIN_PULVER.test(n) || (FESTE_FORM.test(n) && !(ew >= 65))) return false;
    const pulver = /pulver|powder/.test(n), eiweiss = /protein|eiweiss/.test(n);
    const klar = /\bw(h)?ey|[ck]asein|isoclear|flexpresso|\bcas-?\d/.test(n) || (eiweiss && pulver), gainer = /gainer/.test(n);
    const trinken = /getrankepu|trinkpulver|kakaopulver|schoko(laden)?pulver|shake ?pulver/.test(n) || (pulver && /getrank|\bdrink|shake|kakao|schoko|trink|cappu|latte|eiskaffee|smoothie|erdbeermilch|\bhuel|yfood|ovomalt|almased|slim.?fast/.test(n));
    if (k == null) return klar || gainer || trinken;
    if (!(k >= 250 && (k <= 460 || ew >= 60))) return false;
    if (klar) return ew === null || ew >= 35;
    if (gainer || trinken) return true;
    if (ew >= 60 && /protein|isola|wpc|clear/.test(n)) return true;
    if (ew >= 45 && /(hanf|mandel|reis|erbsen|soja)-?protein|vegan\w* protein|protein vegan|coffee|kaffee|ccino|latte/.test(n)) return true;
    if (k >= 320 && /shake|\bdrink\b|trunk\b|instant.?getrank|trinkschokolade|trinkmahlzeit|heisse schokolade|trink.?kakao|suchard express|^(bio )?kakao$|kakaogetrank/.test(n)) return true;
    if (/\bhuel\b|\byfood\b|\balmased\b|slim.?fast/.test(alles)) return true;
    if (/\bkaba\b/.test(alles) && k <= 400) return true;
    if (/nesqui?c?k/.test(alles)) return zu >= 70;      /* sonst Frühstücksflocken */
    return /ovomaltine/.test(alles) && k <= 390 && zu >= 40 && !/crunch/.test(n);
  }

  /* Auswahl → Getränk aus den Grundlebensmitteln */
  const GETRAENK = { milch15: 'Halbentrahmte Milch 1.5% Fett (H-Milch)', vollmilch: 'Vollmilch, standardisiert, 3.5% Fett (H-Milch)', hafer: 'Hafergetränk, natur' };
  function getraenk(w) {
    const g = Object.prototype.hasOwnProperty.call(GETRAENK, w) && grund().find(x => x.p.name === GETRAENK[w]);
    return g ? Object.assign({}, g.p) : null;
  }
  /* letzte Antwort je Produkt: {w: 'wasser'|'milch15'|'vollmilch'|'hafer'|'nichts', ml: number|null}; nur Bequemlichkeit, darf fehlen */
  const MIX_MAX = 200, mixOk = x => istObj(x) && (x.w === 'wasser' || x.w === 'nichts' || Object.prototype.hasOwnProperty.call(GETRAENK, x.w));
  function mix(p) {
    const st = lesen(K_MIX), k = eigenKey({ code: norm(p.code), name: text(p.name, 120) });
    const x = st.d && istObj(st.d.p) && Object.prototype.hasOwnProperty.call(st.d.p, k) ? st.d.p[k] : null;
    return mixOk(x) ? { w: x.w, ml: mengeOk(x.ml) ? x.ml : null } : null;
  }
  function mixMerken(p, w, ml) {
    const st = lesen(K_MIX), k = eigenKey({ code: norm(p.code), name: text(p.name, 120) }), alt = mix(p);
    if (st.neuer || !mixOk({ w })) return;
    const l = Object.entries(st.d && istObj(st.d.p) ? st.d.p : {}).filter(([a, x]) => a !== k && mixOk(x));
    l.push([k, { w, ml: mengeOk(ml) ? ml : alt ? alt.ml : null }]);      /* jüngste hinten */
    try { setzen(K_MIX, JSON.stringify({ v: V, p: Object.fromEntries(l.slice(-MIX_MAX)) })); } catch (e) { /* egal */ }
  }

  /* ---------- Stückgewichte ---------- */

  /* Was man üblicherweise stückweise isst: 'Namen' | Gramm je Stück (essbarer Anteil, Durchschnitt) | Wort | kcal je 100 g von–bis | weitere erlaubte Wörter
     Gilt nur, wenn JEDES Wort des Namens bekannt ist (Namen, erlaubte Wörter, NEBEN) und genau eine Zeile passt: „Apfel, roh“ ja, „Apfel, getrocknet“ und „Apfelsaft“ nein.
     Alles in der Form von falt() (klein, ohne Umlautpunkte). Die Gewichte müssen zu denen in teller.js passen. */
  const STUECK = `
ei eier huhnerei huhnereier spiegelei spiegeleier fruhstucksei fruhstuckseier freilandeier bioeier landeier frischeier bodenhaltungseier|55|Stück|120-200
eigelb huhnereigelb eidotter|19|Stück|280-380
huhnereiweiss eiklar|36|Stück|40-60
apfel|150|Stück|40-75
birne birnen|150|Stück|40-75
banane bananen|120|Stück|75-110
orange orangen apfelsine apfelsinen|150|Stück|35-65
mandarine mandarinen clementine clementinen|65|Stück|35-65
grapefruit grapefruits|200|Stück|30-60|oder rosa
zitrone zitronen|60|Stück|20-60
kiwi kiwis|70|Stück|40-75
pfirsich pfirsiche|120|Stück|35-65
nektarine nektarinen|125|Stück|35-65
aprikose aprikosen|45|Stück|35-65
pflaume pflaumen|35|Stück|35-65
zwetschge zwetschgen|25|Stück|35-65
kaki kakis|170|Stück|55-90
mango mangos|220|Stück|50-80
feige feigen|50|Stück|50-90
avocado avocados|150|Stück|120-230|hass
passionsfrucht passionsfruchte maracuja maracujas|18|Stück|45-110
litschi litschis|10|Stück|55-90
erdbeere erdbeeren|15|Stück|25-50
kirsche kirschen susskirsche susskirschen|7|Stück|45-80
traube trauben weintraube weintrauben|5|Stück|55-85|kernlos kernlose helle dunkle
tomate tomaten rispentomate rispentomaten strauchtomate strauchtomaten|80|Stück|12-35
kirschtomate kirschtomaten cherrytomate cherrytomaten cocktailtomate cocktailtomaten|15|Stück|12-40
karotte karotten mohre mohren mohrrube mohrruben|80|Stück|20-50
paprika paprikaschote paprikaschoten|150|Stück|15-50
gurke gurken salatgurke salatgurken|350|Stück|8-20
gewurzgurke gewurzgurken essiggurke essiggurken|40|Stück|8-60
zucchini|200|Stück|12-30
aubergine auberginen|250|Stück|15-35
kohlrabi|200|Stück|18-35
zwiebel zwiebeln|80|Stück|25-50
radieschen|10|Stück|10-25
spargel|60|Stange|12-30|und
knoblauch|3|Zehe|100-170
olive oliven|4|Stück|100-350|schwarz schwarze in salzlake abgetropft
kartoffel kartoffeln salzkartoffel salzkartoffeln pellkartoffel pellkartoffeln speisekartoffel speisekartoffeln|70|Stück|60-95|festkochend vorwiegend mehligkochend festkochende mehligkochende
ofenkartoffel ofenkartoffeln folienkartoffel folienkartoffeln backkartoffel backkartoffeln|150|Stück|70-130
susskartoffel susskartoffeln|200|Stück|60-130|im ofen
kartoffelkloss kartoffelklosse kartoffelknodel kloss klosse|100|Stück|80-160
semmelknodel|90|Stück|120-220
krokette kroketten kartoffelkrokette kartoffelkroketten|25|Stück|130-250
rosti|75|Stück|130-260
reibekuchen kartoffelpuffer|65|Stück|130-260
brot bauernbrot weissbrot mischbrot graubrot schwarzbrot roggenbrot roggenmischbrot vollkornbrot weizenvollkornbrot roggenvollkornbrot dinkelvollkornbrot roggenschrotbrot walnussbrot tessinerbrot dinkelbrot sauerteigbrot weizenbrot weizenmischbrot eiweissbrot|50|Scheibe|180-340|dunkles helles halbweissbrot ruchbrot walliser mit sauerteig
toast toastbrot buttertoast vollkorntoast weizentoast dreikorntoast|25|Scheibe|210-330|mit butter pflanzenolen dunkel
baguette ciabatta|25|Scheibe|220-310
butterzopf|40|Scheibe|260-400
knackebrot|10|Scheibe|300-420|mit leinsamen sesam
zwieback|10|Stück|350-450
reiswaffel reiswaffeln|8|Stück|350-410
brotchen semmel semmeln schrippe schrippen weizenbrotchen vollkornbrotchen dinkelbrotchen roggenbrotchen mehrkornbrotchen kornerbrotchen kaiserbrotchen aufbackbrotchen|60|Stück|210-330
laugenbrotchen laugenstange laugenstangen laugenbrezel laugenbrezeln brezel brezeln breze brezen brezn|80|Stück|220-345
laugencroissant laugencroissants|80|Stück|280-460
croissant croissants buttercroissant buttercroissants|60|Stück|330-500|hell butter
berliner krapfen|70|Stück|280-420
donut donuts|60|Stück|330-500|schokoladen glasur mit
wiener wurstchen bockwurst bockwurste frankfurter knackwurst knackwurste|60|Stück|180-380|geflugel
weisswurst weisswurste|70|Stück|200-350
bratwurst bratwurste schweinebratwurst kalbsbratwurst grillwurst rostbratwurst|120|Stück|180-380
currywurst|200|Stück|130-320
frikadelle frikadellen bulette buletten|100|Stück|130-320|rind in rapsol
fischstabchen|30|Stück|140-320|paniert und vorfrittiert in rapsol im ofen
nugget nuggets|20|Stück|150-320|hahnchen chicken
falafel falafeln|20|Stück|150-380|frittiert in holl rapsol
cevapcici|25|Stück|150-320
gemusebratling gemusebratlinge|75|Stück|100-280
schnitzel schweineschnitzel putenschnitzel hahnchenschnitzel kalbsschnitzel|150|Stück|90-320|wiener aus geflugel kalb rind schwein paniert in rapsol
cordon|180|Stück|120-320|bleu aus hahnchen kalbsschnitzel schweineschnitzel
kotelett koteletts schweinekotelett|150|Stück|110-300|schwein kalb
rinderroulade rinderrouladen|180|Stück|90-250
kohlroulade kohlrouladen|250|Stück|60-180
schaschlik|170|Stück|90-260
garnele garnelen|12|Stück|50-120|geschalt tiefgekuhlt oder
sushi|30|Stück|110-230
maultasche maultaschen|85|Stück|130-260
pfannkuchen eierkuchen|100|Stück|130-280
pizza|350|Pizza|110-320|margherita hawaii prosciutto e funghi quattro formaggi al tonno salami speciale thunfisch schinken mit gemuse mascarpone und rucola
gouda emmentaler edamer tilsiter greyerzer appenzeller|30|Scheibe|220-440|in scheiben jung junger mittelalt mittelalter alt alter vollfett viertelfett rohmilch pasteurisiert
mozzarella|125|Kugel|180-320
hinterschinken vorderschinken kochschinken|20|Scheibe|80-180
rohschinken|10|Scheibe|130-320
salami|10|Scheibe|250-520|billiglinie
raucherlachs|25|Scheibe|130-260
apfelkuchen aprikosenkuchen birnenkuchen brombeerkuchen johannisbeerkuchen kirschenkuchen pflaumenkuchen rhabarberkuchen zwetschgenkuchen|120|Stück|110-350|mit blatterteig kuchenteig sussem murbeteig
kasekuchen|130|Stück|200-400|suss
schokoladenkuchen ruhrkuchen marmorkuchen|90|Stück|250-520|feucht
apfelstrudel|150|Stück|130-320
quiche zwiebelkuchen spinatkuchen tomatenkuchen|200|Stück|120-380|lorraine kase herzhaft mit blatterteig kuchenteig`
    .trim().split('\n').map(z => {
      const [n, g, wort, k, mehr] = z.split('|'), [ab, bis] = k.split('-').map(Number), namen = n.split(' ');
      return { namen: new Set(namen), alle: new Set(namen.concat(mehr ? mehr.split(' ') : [])), g: +g, wort, ab, bis };
    });
  /* ganze Namen, die nicht in die Regel oben passen */
  const STUECK_GENAU = new Map([
    ['Kartoffel, im Ofen gebacken, ohne Fettzugabe', 150], ['Gurke, in Essig eingelegt', 40],
    ['Hart- und Halbhartkäse, vollfett (Durchschnitt)', 30, 'Scheibe'], ['Lachs, geräuchert', 25, 'Scheibe'],
    ['Schmelzkäse, Scheibe, Rahmstufe', 20, 'Scheibe'], ['Schmelzkäse, Scheibe, viertelfett', 20, 'Scheibe'], ['Schmelzkäse, Scheibe, vollfett', 20, 'Scheibe'],
    ['Hähnchen, Schenkel, mit Haut, gebraten, ohne Fettzugabe', 130], ['Forelle, ganz, gekocht, ohne Fettzugabe', 180],
    ['Gefüllte Paprika', 300], ['Hot Dog in Weißbrot mit Ketchup und Senf', 150], ['Kebab im Fladenbrot', 350], ['Schwarzwälder Kirschtorte', 130],
    ['Sahneeis, Aroma', 50, 'Kugel'], ['Sahneeis, Frucht', 50, 'Kugel'], ['Sorbet, Frucht', 50, 'Kugel']
  ].map(([n, g, wort]) => [worte(n).join(' '), { g, wort: wort || 'Stück' }]));
  /* ändern nichts am Gewicht */
  const NEBEN = new Set(('roh rohe frisch frische frischer frisches natur bio demeter ganz ganze gekocht gekochte gedampft gedunstet gebraten gebacken festgekocht hartgekocht hartgekochte ohne fettzugabe durchschnitt andere sorte'
    + ' rot rote roter grun grune gruner gelb gelbe weiss weisse reif reife aus freiland freilandhaltung bodenhaltung deutsche deutscher deutschland regional gute guteklasse klasse handelsklasse grosse a m l xl i ii'
    + ' vollkorn mehrkorn weizen dinkel roggen stuck st er pack packung x g').split(' '));
  const WORT = { 'Stück': 'Stück', Scheibe: 'Scheiben', Kugel: 'Kugeln', Zehe: 'Zehen', Stange: 'Stangen', Pizza: 'Pizzen' };
  const wortOk = w => typeof w === 'string' && Object.prototype.hasOwnProperty.call(WORT, w);

  /* → {g: Gramm je Stück, wort} oder null. Kennt das Produkt selbst eine Portion nahe am üblichen Gewicht, gilt diese. Im Zweifel null. */
  function stueck(p) {
    if (!istObj(p) || p.einheit !== 'g') return null;
    const marke = new Set(worte(p.marke || '')), alle = worte(p.name || ''), genau = STUECK_GENAU.get(alle.join(' '));
    let s = genau;
    if (!s) {
      const l = STUECK.filter(z => alle.some(w => z.namen.has(w)) && alle.every(w => z.alle.has(w) || NEBEN.has(w) || marke.has(w) || /^\d+(er|g)?$/.test(w)));
      if (l.length !== 1 || (typeof p.kcal100 === 'number' && !(p.kcal100 >= l[0].ab && p.kcal100 <= l[0].bis))) return null;
      s = l[0];
    }
    const po = p.portion;
    return { g: typeof po === 'number' && po >= s.g * .6 && po <= s.g * 1.6 ? po : s.g, wort: s.wort };
  }
  /* „2 Scheiben“ */
  const stueckText = (n, wort) => String(Math.round(n * 100) / 100).replace('.', ',') + ' ' + (n > 1 ? WORT[wort] : wort);
  /* Angabe am Eintrag {n, wort}; Unsinn → null (der Eintrag selbst bleibt gültig, es zählen die Gramm) */
  const stueckOk = (s, einheit) => istObj(s) && einheit === 'g' && typeof s.n === 'number' && s.n > 0 && s.n <= MENGE_MAX && wortOk(s.wort) ? { n: s.n, wort: s.wort } : null;

  /* ---------- Tagebuch ---------- */

  /* ältere Einträge kennen kein Eiweiß: aus dem gemerkten Produkt nehmen, wenn die kcal noch dieselben sind */
  function ewErgaenzen(l) {
    if (l.every(e => e.ew100 !== null)) return;
    const eig = eigene().m, cache = cacheLesen();
    for (const e of l) if (e.ew100 === null) {
      const p = eig.get(eigenKey(e)) || (e.code ? (cache.get(e.code) || {}).p : (grund().find(g => g.p.name === e.name) || {}).p);
      if (p && p.nw && p.kcal100 === e.kcal100 && p.einheit === e.einheit) e.ew100 = p.nw.eiweiss;
    }
  }
  function tag(datum) {
    datumPruefen(datum);
    const l = sortiert(monat(datum.slice(0, 7)).tage[datum] || []);
    ewErgaenzen(l);
    const mit = l.filter(e => e.ew100 !== null);
    return { eintraege: l, summe: summe(l), eiweiss: mit.length ? mit.reduce((s, e) => s + e.menge * e.ew100 / 100, 0) : null, eiweissFehlt: l.length - mit.length, ziel: ziel(), eiweissZiel: eiweissZiel() };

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
      einheit: o.einheit === 'ml' ? 'ml' : 'g', kcal100: kcalLesen(o.kcal100), ew100: ewLesen(o.ew100), zeit: Date.now(), stueck: o.stueck
    }));
  }
  /* → geänderter Eintrag; null, wenn es ihn nicht mehr gibt */
  function aendern(datum, id, o) {
    datumPruefen(datum);
    const m = datum.slice(0, 7), st = monat(m), l = st.tage[datum] || [], i = l.findIndex(x => x.id === id);
    if (i < 0) return null;
    const e = Object.assign({}, l[i]);
    if (o && o.menge !== undefined) {
      e.menge = mengeLesen(o.menge);
      const s = stueckOk(o.stueck, e.einheit);      /* neue Menge ohne Stückangabe: die alte gilt nicht mehr */
      if (s) e.stueck = s; else delete e.stueck;
    }
    if (o && o.kcal100 !== undefined) e.kcal100 = kcalLesen(o.kcal100);
    if (o && o.ew100 !== undefined) e.ew100 = ewLesen(o.ew100);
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
      const p = eig.get(k), c = p || (e.code && (cache.get(e.code) || {}).p) || (!e.code && grund().find(g => g.p.name === e.name) || {}).p || {};
      const gilt = p && p.kcal100 !== null ? p : e;      /* eigenes Produkt gilt, sonst was zuletzt eingetragen wurde */
      l.push({ code: e.code, name: gilt.name, marke: c.marke || '', kcal100: gilt.kcal100, einheit: gilt.einheit,
        portion: c.einheit === gilt.einheit ? c.portion : null, nw: c.nw && c.einheit === gilt.einheit && c.kcal100 === gilt.kcal100 ? c.nw : gilt === e ? nwOk({ eiweiss: e.ew100 }) : null, quelle: p || !e.code ? 'eigen' : 'online', menge: e.menge, stueck: gilt.einheit === e.einheit && e.stueck || null });
    }
    return l;
  }

  const ewZielOk = z => typeof z === 'number' && z >= 1 && z <= 500;
  const zielOk = z => typeof z === 'number' && z >= 1 && z <= 20000;
  function ziel() { const st = lesen(K_ZIEL); return st.d && zielOk(st.d.ziel) ? st.d.ziel : null; }
  function eiweissZiel() { const st = lesen(K_ZIEL); return st.d && ewZielOk(st.d.eiweiss) ? st.d.eiweiss : null; }
  /* beide Ziele liegen in einem Schlüssel: immer zusammen schreiben */
  function zieleSchreiben(z, ew) {
    schreibbar(K_ZIEL, lesen(K_ZIEL));
    schreiben(K_ZIEL, JSON.stringify({ v: V, ziel: z, eiweiss: ew }));
  }
  function setzeEiweissZiel(g) {
    let z = null;
    if (g != null && g !== '') {
      z = rund(zahl(g));
      if (!ewZielOk(z)) throw fehler('eingabe', 'Bitte ein Eiweißziel zwischen 1 und 500 g eingeben.');
    }
    zieleSchreiben(ziel(), z);
    melden('ziel');
    return z;
  }
  function setzeZiel(k) {
    let z = null;
    if (k != null && k !== '') {
      z = rund(zahl(k));
      if (!zielOk(z)) throw fehler('eingabe', 'Bitte ein Tagesziel zwischen 1 und 20.000 kcal eingeben.');
    }
    zieleSchreiben(z, eiweissZiel());
    melden('ziel');
    return z;
  }

  /* ---------- Kalorienbedarf ---------- */

  /* Grundumsatz nach Mifflin-St Jeor (1990); Aktivität = PAL-Werte der DGE, jeweils unteres Ende der Stufe */
  const PAL = { 1: 1.4, 2: 1.6, 3: 1.8, 4: 2.0 };
  const BMI_MIN = 18.5, AB_MIN = 1200;
  const eins = x => Math.round(x * 10) / 10;

  /* prüft gespeicherte oder eingelesene Angaben; ungültig → null */
  function profilOk(p) {
    const in_ = (x, a, b) => typeof x === 'number' && x >= a && x <= b;
    if (!istObj(p) || (p.geschlecht !== 'w' && p.geschlecht !== 'm') || !Number.isInteger(p.alter) || !in_(p.alter, 18, 110)) return null;
    if (!in_(p.groesse, 120, 230) || !in_(p.gewicht, 30, 300) || ![1, 2, 3, 4].includes(p.aktivitaet) || !['halten', 'ab', 'zu'].includes(p.ziel)) return null;
    return { geschlecht: p.geschlecht, alter: p.alter, groesse: eins(p.groesse), gewicht: eins(p.gewicht), aktivitaet: p.aktivitaet, ziel: p.ziel, muskel: p.muskel === true };
  }
  /* Eingabe des Nutzers (Texte mit Komma erlaubt) → geprüfte Angaben; sonst Fehler mit .feld, unter 18 zusätzlich .minder */
  function profilLesen(o) {
    const nein = (feld, t, mehr) => Object.assign(fehler('eingabe', t), { feld }, mehr);
    if (!istObj(o)) throw nein('geschlecht', 'Keine Angaben.');
    if (o.geschlecht !== 'w' && o.geschlecht !== 'm') throw nein('geschlecht', 'Bitte Frau oder Mann wählen – die Formel braucht das.');
    const z = (x, e) => zahl(typeof x === 'string' ? x.trim().replace(e, '') : x);
    const alter = z(o.alter, /jahre?$/i);
    if (Number.isInteger(alter) && alter > 0 && alter < 18) throw nein('alter', 'Unter 18 passt diese Berechnung nicht, weil der Körper noch wächst. Frag dazu am besten deine Kinder- oder Hausarztpraxis.', { minder: true });
    if (!Number.isInteger(alter) || alter < 18 || alter > 110) throw nein('alter', 'Bitte das Alter in ganzen Jahren eintragen (18 bis 110).');
    const groesse = eins(z(o.groesse, /cm$/i)), gewicht = eins(z(o.gewicht, /kg$/i));
    if (!(groesse >= 120 && groesse <= 230)) throw nein('groesse', 'Bitte die Größe in cm eintragen, zum Beispiel 172.');
    if (!(gewicht >= 30 && gewicht <= 300)) throw nein('gewicht', 'Bitte das Gewicht in kg eintragen, zum Beispiel 72,5.');
    const aktivitaet = Number(o.aktivitaet);
    if (!PAL[aktivitaet]) throw nein('aktivitaet', 'Bitte deinen Alltag auswählen.');
    if (!['halten', 'ab', 'zu'].includes(o.ziel)) throw nein('ziel', 'Bitte ein Ziel auswählen.');
    return { geschlecht: o.geschlecht, alter, groesse, gewicht, aktivitaet, ziel: o.ziel, muskel: o.muskel === true };
  }
  /* → {grundumsatz, tagesbedarf, vorschlag (kcal, auf 10 gerundet), eiweiss (g am Tag, auf 5 gerundet), ziel (wirklich gerechnet), abOk}; Schätzung, keine ärztliche Beratung */
  function bedarf(o) {
    const p = profilLesen(o), abOk = p.gewicht / Math.pow(p.groesse / 100, 2) >= BMI_MIN;
    const g = 10 * p.gewicht + 6.25 * p.groesse - 5 * p.alter + (p.geschlecht === 'm' ? 5 : -161), t = g * PAL[p.aktivitaet];
    const ziel = p.ziel === 'ab' && !abOk ? 'halten' : p.ziel;      /* Untergewicht: nie ein Defizit */
    let v = t;
    if (ziel === 'ab') v = Math.max(t - Math.min(t * .15, 500), Math.min(AB_MIN, t));
    if (ziel === 'zu') v = t + Math.min(t * .1, 300);
    /* Eiweiß: DGE 0,8 g je kg, ab 65 Jahren 1,0; Muskelaufbau 1,6 (Morton 2018). Bei BMI über 25 zählt das Gewicht bei BMI 25. */
    const kg = Math.min(p.gewicht, 25 * Math.pow(p.groesse / 100, 2));
    const eiweiss = rund(kg * (p.muskel ? 1.6 : p.alter >= 65 ? 1 : .8) / 5) * 5;
    const zehn = x => rund(x / 10) * 10;
    return { grundumsatz: zehn(g), tagesbedarf: zehn(t), vorschlag: Math.max(zehn(v), Math.ceil(g / 10) * 10), eiweiss, ziel, abOk };
  }
  function profil() { const st = lesen(K_PROFIL); return st.d ? profilOk(st.d.profil) : null; }
  /* null löscht die Angaben samt beiseitegelegter Reste; das Tagesziel bleibt */
  function setzeProfil(o) {
    let p = null;
    if (o == null) {
      try { for (const k of schluessel(K_DEFEKT).filter(k => k.endsWith('_profil')).concat(K_PROFIL)) localStorage.removeItem(k); }
      catch (e) { throw fehler('gesperrt', 'Der Browser erlaubt hier kein Löschen.'); }
    } else {
      p = profilLesen(o);
      p.ziel = bedarf(p).ziel;
      const st = lesen(K_PROFIL);
      if (st.d && !st.neuer && !profilOk(st.d.profil)) st.defekt = true;
      schreibbar(K_PROFIL, st);
      schreiben(K_PROFIL, JSON.stringify({ v: V, profil: p }));
    }
    melden('profil');
    return p;
  }

  /* ---------- Sichern ---------- */

  function sichern() {
    const tage = {};
    for (const m of monate()) Object.assign(tage, monat(m).tage);
    return JSON.stringify({ kennung: KENNUNG, version: V, erstellt: new Date().toISOString(), ziel: ziel(), eiweissZiel: eiweissZiel(), profil: profil(), eigene: Array.from(eigene().m.values()), tage }, null, 1);
  }

  /* Erst alles prüfen, dann schreiben: ganz oder gar nicht. Vorhandenes (Einträge, eigene Produkte, Ziel, Profil) bleibt immer bestehen. */
  function einlesen(txt) {
    const falsch = t => fehler('datei', t || 'Das ist keine Sicherung des Kalorienzählers oder die Datei ist beschädigt. Es wurde nichts geändert.');
    let d;
    try { d = JSON.parse(String(txt).replace(/^\ufeff/, '')); } catch (e) { throw falsch(); }
    if (!istObj(d) || d.kennung !== KENNUNG || !Number.isInteger(d.version) || d.version < 1) throw falsch();
    if (d.version > V) throw falsch('Die Sicherung stammt von einer neueren Version. Bitte die Seite neu laden. Es wurde nichts geändert.');
    if (!istObj(d.tage) || !Array.isArray(d.eigene) || !(d.ziel === null || zielOk(d.ziel)) || !(d.eiweissZiel == null || ewZielOk(d.eiweissZiel))) throw falsch();
    const prof = d.profil == null ? null : profilOk(d.profil);      /* ältere Sicherungen haben kein Profil */
    if (d.profil != null && !prof) throw falsch();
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
    const mitEigen = eig.m.size > vorher, mitZiel = (d.ziel !== null && ziel() === null) || (d.eiweissZiel != null && eiweissZiel() === null), mitProfil = !!prof && profil() === null;

    const alt = Array.from(anders, m => K_MONAT + m).concat(K_EIGEN, K_ZIEL, K_PROFIL).map(k => [k, rohLesen(k)]);
    try {
      for (const m of anders) { for (const t of Object.keys(st[m].tage)) sortiert(st[m].tage[t]); monatSchreiben(m, st[m]); }
      if (mitEigen) eigeneSchreiben(eig);
      if (mitZiel) zieleSchreiben(ziel() === null ? d.ziel : ziel(), eiweissZiel() === null ? d.eiweissZiel == null ? null : d.eiweissZiel : eiweissZiel());
      if (mitProfil) setzeProfil(prof);
    } catch (e) {
      /* erst Neues weg (schafft Platz), dann alten Stand zurück */
      try { for (const [k, r] of alt) if (r === null) localStorage.removeItem(k); } catch (x) { /* gesperrt */ }
      for (const [k, r] of alt) if (r !== null && rohLesen(k) !== r) {
        try { localStorage.removeItem(k); localStorage.setItem(k, r); } catch (x) { /* passte vorher, passt wieder */ }
      }
      throw e;
    }
    if (anzahl || mitEigen || mitZiel || mitProfil) melden('einlesen');
    return anzahl;
  }

  /* anderer Tab hat geändert (key === null: alles gelöscht); gelesen wird ohnehin immer frisch */
  window.addEventListener('storage', e => {
    if (e.key === null || (e.key.startsWith(VOR) && e.key !== K_CACHE && !e.key.startsWith(K_DEFEKT))) melden('anderer-tab');
  });

  return {
    produkt, merken, heute, tag, hinzu, aendern, loeschen, zurueck, verlauf, zuletzt, ziel, setzeZiel, eiweissZiel, setzeEiweissZiel, profil, setzeProfil, bedarf, sichern, einlesen,
    sucheLokal, sucheOnline, gewaehlt, anruehren, getraenk, mix, mixMerken, stueck, stueckText,
    kcal: (menge, kcal100) => {
      const m = zahl(menge), k = zahl(kcal100);
      return mengeOk(m) && kcalOk(k) ? rund(m * k / 100) : 0;
    }
  };
})();
