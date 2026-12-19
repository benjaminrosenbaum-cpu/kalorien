/* Kalorienzähler – Barcode live lesen (EAN-13, EAN-8, UPC-A). Ohne fremde Bibliotheken.
   Schnittstelle: siehe SCHNITTSTELLE.md → window.BARCODE = {starten, lesen, gueltig} */
(function (welt) {
'use strict';

/* ---------------------------------------------------------------- Leser ---
   kern() ist in sich abgeschlossen: läuft als Worker (Quelltext aus kern.toString()) und als Rückfall im Hauptfaden.
   Ablauf je Bild: Graubild → Richtungsfeld (Strukturtensor) findet Flächen mit parallelen Strichen → Messlinien quer
   über die Striche → Kanten → Muster, Randzeichen, Ruhezonen, Prüfziffer. */
function kern() {
  var L = ['3211', '2221', '2122', '1411', '1132', '1231', '1114', '1312', '1213', '3112'].map(function (s) {
    return s.split('').map(Number);
  });
  var G = L.map(function (a) { return a.slice().reverse(); });
  var PAR = ['LLLLLL', 'LLGLGG', 'LLGGLG', 'LLGGGL', 'LGLLGG', 'LGGLLG', 'LGGGLL', 'LGLGLG', 'LGLGGL', 'LGGLGL'];
  var MUSTER = L.concat(G);

  function pruef(c) {
    var s = 0, n = c.length;
    for (var i = 0; i < n - 1; i++) s += (c.charCodeAt(i) - 48) * ((n - i) % 2 ? 1 : 3);
    return (10 - s % 10) % 10 === c.charCodeAt(n - 1) - 48;
  }

  function grau(px, w, h, kanal) {
    var n = w * h, g = new Uint8Array(n), i, j;
    if (kanal === 1) for (i = 0, j = 0; i < n; i++, j += 4) g[i] = px[j];                  /* nur Rot (wie Kassenscanner) */
    else for (i = 0, j = 0; i < n; i++, j += 4) g[i] = (px[j] * 77 + px[j + 1] * 150 + px[j + 2] * 29) >> 8;
    return g;
  }

  /* Flächen mit parallelen Strichen suchen */
  function flaechen(g, w, h, max) {
    var B = 8, bw = (w / B) | 0, bh = (h / B) | 0, n = bw * bh;
    if (bw < 6 || bh < 3) return [];
    var xx = new Float32Array(n), yy = new Float32Array(n), xy = new Float32Array(n), x, y, i;
    for (y = 1; y < bh * B - 1; y += 2) {
      var z = (y >> 3) * bw, p = y * w;
      for (x = 1 + ((y >> 1) & 1); x < bw * B - 1; x += 2) {
        var dx = g[p + x + 1] - g[p + x - 1], dy = g[p + x + w] - g[p + x - w];
        i = z + (x >> 3);
        xx[i] += dx * dx; yy[i] += dy * dy; xy[i] += dx * dy;
      }
    }
    function weich(a) {
      var t = new Float32Array(n), o = new Float32Array(n), R = 2, x, y, k, s;
      for (y = 0; y < bh; y++) for (x = 0; x < bw; x++) {
        s = 0; for (k = -R; k <= R; k++) { var q = x + k; if (q >= 0 && q < bw) s += a[y * bw + q]; }
        t[y * bw + x] = s;
      }
      for (y = 0; y < bh; y++) for (x = 0; x < bw; x++) {
        s = 0; for (k = -R; k <= R; k++) { var r = y + k; if (r >= 0 && r < bh) s += t[r * bw + x]; }
        o[y * bw + x] = s / 400;
      }
      return o;
    }
    xx = weich(xx); yy = weich(yy); xy = weich(xy);
    var l1 = new Float32Array(n), l2 = new Float32Array(n), win = new Float32Array(n), koh = new Float32Array(n), wert = new Float32Array(n);
    for (i = 0; i < n; i++) {
      var d = xx[i] - yy[i], e = Math.sqrt(d * d + 4 * xy[i] * xy[i]), su = xx[i] + yy[i];
      l1[i] = (su + e) / 2; l2[i] = (su - e) / 2; win[i] = Math.atan2(2 * xy[i], d) / 2;
    }
    var rausch = new Float32Array(l2).sort()[(n * 0.1) | 0];
    for (i = 0; i < n; i++) {
      var a1 = l1[i] - rausch, a2 = Math.max(0, l2[i] - rausch);
      koh[i] = a1 > 4 ? (a1 - a2) / (a1 + a2 + 2) : 0;
      wert[i] = koh[i] > 0.35 ? koh[i] * koh[i] * Math.sqrt(a1) : 0;
    }
    var weg = new Uint8Array(n), liste = [], stapel = new Int32Array(n);
    for (var v = 0; v < max * 3 && liste.length < max; v++) {
      var b = -1, bv = 1;
      for (i = 0; i < n; i++) if (!weg[i] && wert[i] > bv) { bv = wert[i]; b = i; }
      if (b < 0) break;
      var sp = 0, t0 = win[b], em = l1[b] * 0.06, zahl = 0, sx = 0, sy = 0, c2 = 0, s2 = 0, teile = [];
      stapel[sp++] = b; weg[b] = 1;
      while (sp) {
        i = stapel[--sp]; teile.push(i); zahl++;
        var bx = i % bw, by = (i / bw) | 0, g1 = l1[i];
        sx += bx; sy += by; c2 += g1 * Math.cos(2 * win[i]); s2 += g1 * Math.sin(2 * win[i]);
        for (var r = 0; r < 4; r++) {
          var nx = bx + (r === 0 ? 1 : r === 1 ? -1 : 0), ny = by + (r === 2 ? 1 : r === 3 ? -1 : 0);
          if (nx < 0 || ny < 0 || nx >= bw || ny >= bh) continue;
          var q = ny * bw + nx;
          if (weg[q] || koh[q] < 0.35 || l1[q] < em) continue;
          var dw = Math.abs(win[q] - t0); if (dw > Math.PI / 2) dw = Math.PI - dw;
          if (dw > 0.3) continue;
          weg[q] = 1; stapel[sp++] = q;
        }
      }
      if (zahl < 12) continue;
      var th = Math.atan2(s2, c2) / 2, c = Math.cos(th), s = Math.sin(th), mx = sx / zahl, my = sy / zahl;
      var us = [], vs = [];
      for (i = 0; i < teile.length; i++) {
        var ux = teile[i] % bw - mx, uy = ((teile[i] / bw) | 0) - my;
        us.push(ux * c + uy * s); vs.push(uy * c - ux * s);
      }
      us.sort(function (a, b) { return a - b; }); vs.sort(function (a, b) { return a - b; });
      var q0 = (us.length * 0.01) | 0, q1 = us.length - 1 - q0;
      liste.push({ x: (mx + 0.5) * B, y: (my + 0.5) * B, t: th, u0: (us[q0] - 0.5) * B, u1: (us[q1] + 0.5) * B, v0: (vs[q0] - 0.5) * B, v1: (vs[q1] + 0.5) * B, n: zahl });
    }
    return liste;
  }

  /* Messlinie: ab (x,y) in Richtung (c,s), Länge len, quer über K Zeilen gemittelt, danach auf halbe Pixel verfeinert */
  var lin = new Float32Array(8192), fein = new Float32Array(16384), hilf = new Float32Array(16384), linA = 0;
  function messen(g, w, h, x, y, c, s, len, K) {
    /* auf das Bild begrenzen */
    var a = 0, b = len, hk = (K - 1) / 2, m = hk + 2;
    function grenze(p, d, lo, hi) {
      if (Math.abs(d) < 1e-6) { if (p < lo || p > hi) b = -1; return; }
      var t1 = (lo - p) / d, t2 = (hi - p) / d; if (t1 > t2) { var t = t1; t1 = t2; t2 = t; }
      if (t1 > a) a = t1; if (t2 < b) b = t2;
    }
    var mx = Math.abs(s) * m + 1, my = Math.abs(c) * m + 1;
    grenze(x, c, mx, w - 2 - mx); grenze(y, s, my, h - 2 - my);
    var n = Math.min(8000, (b - a) | 0);
    if (n < 60) return 0;
    var i, k;
    for (i = 0; i < n; i++) lin[i] = 0;
    for (k = 0; k < K; k++) {
      var px = x + a * c - (k - hk) * s, py = y + a * s + (k - hk) * c;
      for (i = 0; i < n; i++) {
        var ix = px | 0, iy = py | 0, fx = px - ix, fy = py - iy, o = iy * w + ix;
        var o1 = g[o] + (g[o + 1] - g[o]) * fx, o2 = g[o + w] + (g[o + w + 1] - g[o + w]) * fx;
        lin[i] += o1 + (o2 - o1) * fy;
        px += c; py += s;
      }
    }
    for (i = 0; i < n; i++) lin[i] /= K;
    for (i = 0; i < n; i++) {
      fein[2 * i] = lin[i];
      var p0 = lin[i ? i - 1 : 0], p1 = lin[i], p2 = lin[i + 1 < n ? i + 1 : n - 1], p3 = lin[i + 2 < n ? i + 2 : n - 1];
      fein[2 * i + 1] = (9 * (p1 + p2) - p0 - p3) / 16;
    }
    linA = a;
    return 2 * n;
  }

  /* Schärfen (umgekehrte Unschärfe) mit Schrittweite d */
  function schaerfen(q, n, d, st) {
    for (var i = 0; i < n; i++) {
      var l = q[i >= d ? i - d : 0], r = q[i + d < n ? i + d : n - 1];
      hilf[i] = q[i] + st * (2 * q[i] - l - r);
    }
    return hilf;
  }

  /* Signal → Kantenlagen; beginnt mit einer Kante hell→dunkel. Schwelle je Kante = Mitte der beiden Nachbar-Extremwerte */
  var ex = new Int32Array(4096), kant = new Float64Array(4096);
  function kanten(q, n, anteil, mind) {
    var i, st = [], sch = Math.max(1, (n / 200) | 0);
    for (i = (n * 0.12) | 0; i < n * 0.88; i += sch) st.push(q[i]);
    st.sort(function (a, b) { return a - b; });
    var R = st[(st.length * 0.94) | 0] - st[(st.length * 0.06) | 0];
    if (R < 7) return 0;
    var P = Math.max(2.5, R * anteil), ne = 0, mi = 0, ma = 0, richt = 0;
    for (i = 1; i < n; i++) {
      if (q[i] > q[ma]) ma = i;
      if (q[i] < q[mi]) mi = i;
      if (richt >= 0 && q[i] < q[ma] - P) { ex[ne++] = ma; richt = -1; mi = i; }
      else if (richt <= 0 && q[i] > q[mi] + P) { ex[ne++] = mi; richt = 1; ma = i; }
      if (ne > 4000) return 0;
    }
    ex[ne++] = richt < 0 ? mi : ma;
    if (ne < (mind || 44)) return 0;
    var i0 = q[ex[0]] > q[ex[1]] ? 0 : 1, m = 0;
    for (var e = i0; e + 1 < ne; e++) {
      var a = ex[e], b = ex[e + 1], mitte = (q[a] + q[b]) / 2, faellt = q[a] > q[b];
      /* erste und letzte Überschreitung mitteln → unempfindlich gegen Zacken */
      var l = a, r = b;
      while (l < b - 1 && (faellt ? q[l + 1] > mitte : q[l + 1] < mitte)) l++;
      while (r > a + 1 && (faellt ? q[r - 1] <= mitte : q[r - 1] >= mitte)) r--;
      var d1 = q[l + 1] - q[l], d2 = q[r] - q[r - 1];
      kant[m++] = ((l + (d1 ? (mitte - q[l]) / d1 : 0)) + (r - 1 + (d2 ? (mitte - q[r - 1]) / d2 : 0))) / 2;
    }
    return m;
  }

  /* 59 (EAN-13) bzw. 43 (EAN-8) Balken/Lücken ab Kante i lesen. z = halbe Ziffernzahl */
  var zw = new Float64Array(12);
  function versuch(k, m, i, z, ende) {
    var N = 8 * z + 11, mod = 14 * z + 11;
    if (i + N >= m) return null;
    var T = k[i + N] - k[i], M = T / mod, j, q;
    if (M < 1.8) return null;                                      /* < 0,9 Pixel je Strich: zu klein */
    for (j = 0; j < 3; j++) { q = k[i + j + 1] - k[i + j]; if (q < M * 0.35 || q > M * 1.9) return null; }
    for (j = N - 3; j < N; j++) { q = k[i + j + 1] - k[i + j]; if (q < M * 0.35 || q > M * 1.9) return null; }
    var mi = 3 + 4 * z, MG = (k[i + mi + 5] - k[i + mi]) / 5;
    if (MG < M * 0.7 || MG > M * 1.4) return null;
    for (j = mi; j < mi + 5; j++) { q = k[i + j + 1] - k[i + j]; if (q < MG * 0.4 || q > MG * 1.7) return null; }
    /* Ziffernbreiten: gleichmäßig, dürfen sich nur langsam ändern (Wölbung, Schräge) */
    var d;
    for (d = 0; d < 2 * z; d++) {
      var s = i + 3 + 4 * d + (d >= z ? 5 : 0);
      q = (k[s + 4] - k[s]) / 7;
      if (q < M * 0.62 || q > M * 1.45) return null;
      if (d && Math.abs(q - zw[d - 1]) > 0.17 * M) return null;
      zw[d] = q;
    }
    var m1 = zw[0], m2 = zw[2 * z - 1];
    /* Ruhezonen: Norm 11/7 Striche, verlangt mindestens 5 */
    var r1 = k[i] - (i ? k[i - 1] : 0), r2 = (i + N + 1 < m ? k[i + N + 1] : ende) - k[i + N];
    if (r1 < 5 * m1 || r2 < 5 * m2) return null;
    /* Balkenzuwachs (Druck, Belichtung) aus den Randzeichen */
    function B(j) { return k[i + j + 1] - k[i + j]; }
    var dl = ((B(0) + B(2)) / 2 - B(1)) / m1, dr = ((B(N - 3) + B(N - 1)) / 2 - B(N - 2)) / m2,
        dm = ((B(mi + 1) + B(mi + 3)) / 2 - (B(mi) + B(mi + 2) + B(mi + 4)) / 3) / MG;
    var zu = (dl + dr + dm) / 6;
    if (Math.abs(zu) > 0.5) return null;
    var code, par, ges;
    for (var runde = 0; runde < 2; runde++) {
      code = ''; par = ''; ges = 0;
      var vz = 0;
      for (d = 0; d < 2 * z; d++) {
        var s0 = i + 3 + 4 * d + (d >= z ? 5 : 0), re = d >= z;
        var e1 = 9, e2 = 9, w1 = -1, f0, f1, f2, f3, mm = zw[d], b = re ? 1 : -1;       /* rechts beginnt die Ziffer mit einem Balken */
        f0 = (k[s0 + 1] - k[s0]) / mm - b * zu; f1 = (k[s0 + 2] - k[s0 + 1]) / mm + b * zu;
        f2 = (k[s0 + 3] - k[s0 + 2]) / mm - b * zu; f3 = (k[s0 + 4] - k[s0 + 3]) / mm + b * zu;
        for (j = 0; j < (re || z === 4 ? 10 : 20); j++) {
          var t = MUSTER[j], a0 = f0 - t[0], a1 = f1 - t[1], a2 = f2 - t[2], a3 = f3 - t[3], c = a0 * a0 + a1 * a1 + a2 * a2 + a3 * a3;
          if (c < e1) { e2 = e1; e1 = c; w1 = j; } else if (c < e2) e2 = c;
        }
        if (runde && (e1 > 0.42 || e2 - e1 < 0.55)) return null;
        if (!runde && e1 > 1.2) return null;
        var t1 = MUSTER[w1];
        vz += b * ((f0 - t1[0]) - (f1 - t1[1]) + (f2 - t1[2]) - (f3 - t1[3])) / 4;
        ges += e1;
        code += w1 % 10; if (!re) par += w1 < 10 ? 'L' : 'G';
      }
      if (!runde) { vz /= 2 * z; if (Math.abs(vz) > 0.4) return null; zu += vz * 0.8; }
    }
    if (ges / (2 * z) > (z === 4 ? 0.12 : 0.17)) return null;
    if (z === 6) { var p = PAR.indexOf(par); if (p < 0) return null; code = p + code; }
    if (!pruef(code)) return null;
    return { code: code, guete: ges / (2 * z), a: k[i], b: k[i + N] };
  }

  var rueck = new Float64Array(4096);
  function entziffern(m, ende) {
    var i, r, lauf, erg = null;
    for (i = 0; i < m; i++) rueck[i] = ende - kant[m - 1 - i];
    /* rückwärts (auf dem Kopf): muss ebenfalls mit hell→dunkel beginnen */
    for (lauf = 0; lauf < 2; lauf++) {
      var k = lauf ? rueck : kant;
      for (i = lauf ? m % 2 : 0; i + 43 < m; i += 2) {
        r = versuch(k, m, i, 6, ende) || versuch(k, m, i, 4, ende);
        if (!r) continue;
        if (lauf) { var t = ende - r.a; r.a = ende - r.b; r.b = t; }
        if (erg && erg.code !== r.code) return null;                /* widersprüchlich → verwerfen */
        erg = r;
      }
    }
    return erg;
  }

  /* ---- Zweites Verfahren für unscharfe Bilder (Naheinstellgrenze) ----
     Das ganze Signal wird mit dem gerechneten Aussehen aller Ziffern bei Unschärfe verglichen (beste Kette über alle
     Stellen), Lage/Helligkeit/Unschärfe werden nachgestellt. Gilt nur mit klarem Abstand zur zweitbesten Ziffer je Stelle. */
  var SIG = [0.3, 0.42, 0.54, 0.66, 0.78, 0.9], TAB = [], AB = 3.5;
  function Phi(x) { var t = 1 / (1 + 0.2316419 * Math.abs(x)), d = 0.39894228 * Math.exp(-x * x / 2) * t * (0.31938153 + t * (-0.356563782 + t * (1.781477937 + t * (-1.821255978 + t * 1.330274429)))); return x > 0 ? 1 - d : d; }
  function bitsAus(a, erst) { var o = [], b = erst; a.forEach(function (n) { while (n--) o.push(b); b = 1 - b; }); return o; }
  var EL = [];                                                        /* 0–9 L, 10–19 G, 20–29 R, 30 Anfang, 31 Mitte, 32 Ende */
  MUSTER.forEach(function (a) { EL.push(bitsAus(a, 0)); });
  L.forEach(function (a) { EL.push(bitsAus(a, 1)); });
  EL.push([0, 0, 0, 0, 1, 0, 1], [0, 1, 0, 1, 0], [1, 0, 1, 0, 0, 0, 0]);
  function tab(si) {                                                  /* Beitrag jedes Musters an halben Strichstellen ab −3,5 */
    if (TAB[si]) return TAB[si];
    var s = SIG[si], T = EL.map(function (b) {
      var n = 2 * (b.length + 7), w = new Float32Array(n);
      for (var i = 0; i < n; i++) { var t = i / 2 + 0.25 - AB; for (var k = 0; k < b.length; k++) if (b[k]) w[i] += Phi((t - k) / s) - Phi((t - k - 1) / s); }
      return w;
    });
    return TAB[si] = T;
  }
  var yy0 = new Float32Array(232), mod0 = new Float32Array(232), FW = [], BW = [], KO = [], WAHL = [];
  for (var q9 = 0; q9 < 16; q9++) { FW.push(new Float64Array(20)); BW.push(new Float64Array(20)); KO.push(new Float32Array(400)); WAHL.push(0); }
  /* beste Musterkette; Elemente: Anfang, z Ziffern, Mitte, z Ziffern, Ende. y beginnt bei −0,5 Strich */
  function kette(y, z, si, rand) {
    var T = tab(si), E = 2 * z + 3, e, i, a, b, pos = 0;
    function satz(e) { return e === 0 ? [30, 1] : e === z + 1 ? [31, 1] : e === E - 1 ? [32, 1] : e <= z ? [0, z === 4 ? 10 : 20] : [20, 10]; }
    FW[0][0] = 0;
    var tmp = kette.tmp;
    for (e = 1; e < E; e++) {
      var A = satz(e - 1), B = satz(e), la = EL[A[0]].length, lb = EL[B[0]].length, n = la + lb, ko = KO[e];
      for (b = 0; b < B[1]; b++) FW[e][b] = 1e9;
      for (a = 0; a < A[1]; a++) {
        var ta = T[A[0] + a], oa = 7 + la, fa = FW[e - 1][a];
        for (i = 0; i < n; i++) tmp[i] = y[pos + i] - ta[oa + i];
        for (b = 0; b < B[1]; b++) {
          var tb = T[B[0] + b], ob = 7 - la, c = 0;
          for (i = 0; i < n; i++) { var d = tmp[i] - (ob + i >= 0 ? tb[ob + i] : 0); c += d * d; }
          ko[a * 20 + b] = c;
          if (fa + c < FW[e][b]) FW[e][b] = fa + c;
        }
      }
      pos += n;
    }
    var ges = FW[E - 1][0];
    if (!rand) return ges;
    BW[E - 1][0] = 0;
    for (e = E - 2; e >= 0; e--) {
      var A1 = satz(e), B1 = satz(e + 1);
      for (a = 0; a < A1[1]; a++) { var m = 1e9; for (b = 0; b < B1[1]; b++) { var v = KO[e + 1][a * 20 + b] + BW[e + 1][b]; if (v < m) m = v; } BW[e][a] = m; }
    }
    var ab = 1e9;
    for (e = 0; e < E; e++) {
      var S = satz(e), m1 = 1e9, m2 = 1e9, w = 0;
      for (a = 0; a < S[1]; a++) { var g = FW[e][a] + BW[e][a]; if (g < m1) { m2 = m1; m1 = g; w = a; } else if (g < m2) m2 = g; }
      WAHL[e] = S[0] + w; if (m2 - m1 < ab) ab = m2 - m1;
    }
    kette.ab = ab;
    return ges;
  }
  kette.tmp = new Float32Array(32);
  function modell(z, si) {                                            /* gerechnetes Signal der gewählten Kette */
    var T = tab(si), E = 2 * z + 3, pos = -7, e, i, n = 2 * (14 * z + 12);
    for (i = 0; i < n; i++) mod0[i] = 0;
    for (e = 0; e < E; e++) { var t = T[WAHL[e]], l = EL[WAHL[e]].length; for (i = 0; i < t.length; i++) { var p = pos - 7 + i; if (p >= 0 && p < n) mod0[p] += t[i]; } pos += 2 * l; }
    return n;
  }
  function loesen(M, r, n) {
    for (var i = 0; i < n; i++) {
      var p = i; for (var j = i + 1; j < n; j++) if (Math.abs(M[j][i]) > Math.abs(M[p][i])) p = j;
      if (Math.abs(M[p][i]) < 1e-9) return null;
      var t = M[i]; M[i] = M[p]; M[p] = t; t = r[i]; r[i] = r[p]; r[p] = t;
      for (j = i + 1; j < n; j++) { var f = M[j][i] / M[i][i]; for (var k = i; k < n; k++) M[j][k] -= f * M[i][k]; r[j] -= f * r[i]; }
    }
    for (i = n - 1; i >= 0; i--) { for (k = i + 1; k < n; k++) r[i] -= M[i][k] * r[k]; r[i] /= M[i][i]; }
    return r;
  }
  function holeY(q, n, g, u) {                                        /* Signal an halben Strichstellen; u = auf dem Kopf */
    var N = g.n, hm = (N - 2) / 4, mitte = hm;
    for (var i = 0; i < N; i++) {
      var ta = ((u ? N - 1 - i : i) / 2 - 0.25 - mitte + 0) / mitte, x = g.c + g.h * ta + g.k * (ta * ta - 1), s = 0, b = g.h / mitte / 4;
      for (var j = -1; j <= 1; j++) { var p = x + j * b * 0.67; if (p < 0 || p >= n - 1) return false; var o = p | 0; s += q[o] + (q[o + 1] - q[o]) * (p - o); }
      yy0[i] = (g.w + g.w1 * ta - s / 3) / g.a;
    }
    return true;
  }
  function unscharfAn(q, n, x0, x1, z) {
    var mod = 14 * z + 11, N = 2 * (mod + 1), m = (x1 - x0) / mod, i, r, u, be = 1e9, bs = 0, bu = 0, g;
    if (m < 2) return null;
    var st = [];
    for (i = 0; i < 80; i++) st.push(q[(x0 + (x1 - x0) * i / 80) | 0]);
    st.sort(function (a, b) { return a - b; });
    function mittel(a, b) { var s = 0, c = 0; for (var p = Math.max(0, a | 0); p < b && p < n; p++) { s += q[p]; c++; } return c ? s / c : 0; }
    var wl = mittel(x0 - 5 * m, x0 - 1.2 * m), wr = mittel(x1 + 1.2 * m, x1 + 5 * m), w = (wl + wr) / 2;
    g = { n: N, c: (x0 + x1) / 2, h: (x1 - x0) / 2, k: 0, w: w, w1: (wr - wl) / 2, a: w - st[3] };
    if (g.a < 12) return null;
    for (u = 0; u < 2; u++) { if (!holeY(q, n, g, u)) return null; r = kette(yy0, z, 2); if (r < be) { be = r; bs = 2; bu = u; } }
    if (be / N > 0.09) return null;
    holeY(q, n, g, bu);
    for (i = 0; i < 6; i += 4) { r = kette(yy0, z, i); if (r < be) { be = r; bs = i; } }
    if (be / N > 0.06) return null;
    for (var lauf = 0; lauf < 4; lauf++) {
      if (!holeY(q, n, g, bu)) return null;
      be = 1e9; var b0 = bs;
      for (i = Math.max(0, b0 - 1); i <= Math.min(5, b0 + 1); i++) { r = kette(yy0, z, i); if (r < be) { be = r; bs = i; } }
      be = kette(yy0, z, bs, 1);
      if (lauf === 3) break;
      modell(z, bs);
      /* Nachstellen: Helligkeit (2), Hub, Lage (Verschiebung, Dehnung, Wölbung) – kleinste Quadrate */
      var M = [], R = [], k, l;
      for (k = 0; k < 6; k++) { M.push([0, 0, 0, 0, 0, 0]); R.push(0); }
      for (i = 1; i < N - 1; i++) {
        var ta = (i / 2 - 0.25 - mod / 2) / (mod / 2), dm = mod0[i + 1] - mod0[i - 1], v = [1, ta, mod0[i], dm, dm * ta, dm * (ta * ta - 1)];
        for (k = 0; k < 6; k++) { R[k] += v[k] * yy0[i]; for (l = 0; l < 6; l++) M[k][l] += v[k] * v[l]; }
      }
      for (k = 0; k < 6; k++) M[k][k] += 1e-3;
      R = loesen(M, R, 6); if (!R || R[2] < 0.4 || R[2] > 1.8) return null;
      var sg = bu ? -1 : 1, ms = g.h / (mod / 2), hb = R[2];
      g.w -= g.a * R[0]; g.w1 -= sg * g.a * R[1];
      g.c -= sg * grenz(R[3] / hb) * ms; g.h -= grenz(R[4] / hb) * ms; g.k -= sg * grenz(R[5] / hb) * ms;
      g.a *= hb;
      if (g.a < 12) return null;
    }
    function grenz(x) { return Math.max(-0.6, Math.min(0.6, x)); }
    /* Ruhezonen müssen hell und glatt sein */
    var ru = 0, rn = 0; ms = g.h / (mod / 2);
    [[-5, -1], [1, 5]].forEach(function (t, j) {
      for (var d = t[0]; d <= t[1]; d += 0.5) { var p = g.c + (j ? g.h : -g.h) + d * ms * 1; if (p < 0 || p > n - 1) { ru = 99; return; } var f = (g.w + (j ? g.w1 : -g.w1) - q[p | 0]) / g.a; ru = Math.max(ru, Math.abs(f)); rn++; }
    });
    var rms = be / N, code = '', par = '';
    for (i = 1; i <= 2 * z + 1; i++) { if (i === z + 1) continue; code += WAHL[i] % 10; if (i <= z) par += WAHL[i] < 10 ? 'L' : 'G'; }
    var e = { code: code, par: par, rms: rms, ab: kette.ab, ruhe: ru, sig: SIG[bs], a: g.c - g.h, b: g.c + g.h, hub: g.a, kr: Math.abs(g.k) / ms };
    if (z === 6) { var p = PAR.indexOf(par); e.ok = p >= 0; e.code = (p < 0 ? 'x' : p) + code; } else e.ok = true;
    e.ok = e.ok && pruef(e.code);
    e.guete = rms * 10;
    return e;
  }
  /* schwache Randstriche (kleiner Hub) zuerst, dann nur kräftige Kanten */
  function unscharf(q, n) { return unscharfMit(q, n, 0.13) || unscharfMit(q, n, 0.3); }
  function unscharfMit(q, n, hub) {
    var m = kanten(q, n, hub, 12), i, j, paare = [];
    for (i = 0; i < m; i += 2) {
      var l0 = kant[i] - (i ? kant[i - 1] : 0);
      for (j = i + 11; j < m; j += 2) {
        var T = kant[j] - kant[i], r0 = (j + 1 < m ? kant[j + 1] : n - 1) - kant[j];
        if (T < 150 || j - i > 59 || l0 < T * 0.05 || r0 < T * 0.05) continue;
        paare.push([kant[i], kant[j], j - i]);
      }
    }
    paare.sort(function (a, b) { return b[2] - a[2]; });
    var erg = null;
    for (i = 0; i < paare.length && i < 3; i++) for (var z = 6; z >= 4; z -= 2) {
      if (paare[i][2] > 8 * z + 13 || paare[i][2] < 3 * z) continue;
      if (unscharf.rest-- <= 0) return erg;
      var e = unscharfAn(q, n, paare[i][0], paare[i][1], z);
      if (!e) continue;
      if (unscharf.pruefer) unscharf.pruefer(e);
      if (!e.ok || e.rms > GR.rms || e.ab < GR.ab || e.ab / e.rms < GR.verh || e.ruhe > GR.ruhe || (z === 4 && (e.rms > GR.rms / 2 || e.ab < GR.ab * 1.5))) continue;
      if (erg && erg.code !== e.code) return null;
      erg = e;
    }
    return erg;
  }
  unscharf.rest = 0;
  var GR = { rms: 0.006, ab: 0.12, verh: 25, ruhe: 0.3 };

  var ARTEN = [                                                      /* [Schärfen-Schritt, Stärke, Mindesthub] */
    [0, 0, 0.16], [2, 0.5, 0.2], [3, 0.8, 0.22], [1, 1.2, 0.16], [5, 0.8, 0.24], [0, 0, 0.32]
  ];
  /* Durchgänge: [Zeilen gemittelt, Winkelzusatz, Arten von, bis]; von = -1: Verfahren für unscharfe Bilder */
  var PASS = [[5, 0, 0, 3], [7, 0, -1, 0], [3, 0, 0, 6], [9, 0, 0, 4], [5, 0.045, 0, 3], [5, -0.045, 0, 3], [1, 0, 0, 4], [3, 0.09, 0, 3], [3, -0.09, 0, 3]];
  /* Live reicht die Zeit je Bild nicht für alles: aufeinanderfolgende Bilder beginnen mit anderen Durchgängen */
  var FOLGE = [[0, 1, 2, 3, 4, 5, 6, 7, 8], [2, 1, 4, 5, 0, 3, 6, 7, 8], [1, 3, 0, 7, 8, 6, 2, 4, 5]];

  /* Bild lesen → [{code, stimmen, x, y, guete}], am nächsten zur Bildmitte zuerst. streng: Anzahl übereinstimmender Linien */
  function bild(g, w, h, opt) {
    opt = opt || {};
    var t0 = Date.now(), zeit = opt.zeit || 90, streng = opt.streng || 2, treffer = [], i;
    function merken(r, x, y, c, s, v) {
      var u = linA + (r.a + r.b) / 4, px = x + u * c, py = y + u * s, hl = (r.b - r.a) / 4, i, t = null;
      for (i = 0; i < treffer.length; i++) {
        var q = treffer[i];
        if (q.code === r.code && Math.hypot(q.x - px, q.y - py) < Math.max(hl, q.hl) * 1.5) { t = q; break; }
      }
      if (!t) { t = { code: r.code, x: px, y: py, hl: hl, vs: [], g: 0, n: 0 }; treffer.push(t); }
      t.n++; t.g += r.guete;
      for (i = 0; i < t.vs.length; i++) if (Math.abs(t.vs[i] - v) < 2.5) return t;   /* nur getrennte Linien zählen */
      t.vs.push(v);
      return t;
    }
    function braucht(t) { return t.code.length === 8 ? streng + 2 : streng; }
    function linie(x, y, c, s, len, K, von, bis, v) {
      var n = messen(g, w, h, x, y, c, s, len, K), r;
      if (!n) return null;
      if (von < 0) return (r = unscharf(fein, n)) ? merken(r, x, y, c, s, v) : null;
      for (var a = von; a < bis; a++) {
        var A = ARTEN[a], q = A[0] ? schaerfen(fein, n, A[0], A[1]) : fein, m = kanten(q, n, A[2]);
        if (m < 44) continue;
        r = entziffern(m, n - 1);
        if (r) return merken(r, x, y, c, s, v);
      }
      return null;
    }
    var fl = flaechen(g, w, h, opt.flaechen || 5), fertig = [];
    t0 = Date.now();                                                  /* die Zeitgrenze gilt für das Lesen der Linien */
    var folge = FOLGE[(opt.gruppe || 0) % 3];
    unscharf.rest = opt.weich || 40;
    for (var p = 0; p < PASS.length; p++) {
      for (var f = 0; f < fl.length; f++) {
        if (fertig[f]) continue;
        var F = fl[f], P = PASS[folge[p]], th = F.t + P[1], c = Math.cos(th), s = Math.sin(th);
        var la = F.u1 - F.u0, hv = F.v1 - F.v0, ext = Math.max(20, la * 0.3), zahl = P[2] < 0 ? 5 : Math.min(13, Math.max(5, (hv / 5) | 0));
        if (la < 60) { fertig[f] = 1; continue; }
        for (var j = 0; j < zahl; j++) {
          var jj = (j % 2 ? -1 : 1) * ((j + 1) >> 1), v = (F.v0 + F.v1) / 2 + jj / zahl * hv * 0.92;
          var x = F.x + (F.u0 - ext) * c - v * s, y = F.y + (F.u0 - ext) * s + v * c;
          var t = linie(x, y, c, s, la + 2 * ext, P[0], P[2], P[3], v);
          if (t && t.vs.length >= braucht(t) + 1) { fertig[f] = 1; break; }
          if (Date.now() - t0 > zeit) { p = 99; f = 99; break; }
        }
      }
    }
    /* Zusatz: feste Linien durch die Bildmitte, falls das Richtungsfeld nichts brachte */
    if (!treffer.length && Date.now() - t0 < zeit) {
      for (i = 0; i < 18; i++) {
        var o = ((i >> 1) - 4) / 9;
        if (i % 2) linie(w / 2 + o * w * 0.8, 1, 0, 1, h, 3, 0, 1, i * 10);
        else linie(1, h / 2 + o * h * 0.8, 1, 0, w, 3, 0, 1, i * 10);
      }
    }
    /* Auswerten: genug getrennte Linien, kein Widerspruch an derselben Stelle */
    var gut = [];
    for (i = 0; i < treffer.length; i++) {
      var A = treffer[i], ok = A.vs.length >= braucht(A);
      for (var b = 0; b < treffer.length && ok; b++) {
        var C = treffer[b];
        if (C !== A && C.code !== A.code && Math.hypot(C.x - A.x, C.y - A.y) < Math.max(A.hl, C.hl) * 1.5) ok = false;
      }
      if (ok) gut.push({ code: A.code, stimmen: A.vs.length, guete: A.g / A.n, x: A.x, y: A.y, mitte: Math.hypot(A.x - w / 2, A.y - h / 2) });
    }
    gut.sort(function (a, b) { return a.mitte - b.mitte; });
    return gut;
  }
  /* Warmlaufen, während die Kamera noch öffnet: die ersten echten Bilder sind sonst deutlich langsamer */
  function warm() {
    var w = 480, h = 240, g = new Uint8Array(w * h), b = [], t0 = Date.now(), i, x, y;
    [30, 4, 0, 16, 13, 18, 11, 31, 23, 23, 23, 29, 23, 21, 32].forEach(function (e) { b = b.concat(EL[e]); });
    for (i = 0; i < 12 && Date.now() - t0 < 300; i++) {
      for (y = 0; y < h; y++) for (x = 0; x < w; x++) {
        var m = (x - 90) / 3, k = m | 0, f = m - k, a = m > 0 && b[k] ? 1 : 0, c = m > 0 && b[k + 1] ? 1 : 0;
        g[y * w + x] = y < 40 || y > 200 ? 150 : 230 - 190 * (i % 2 ? a + (c - a) * f : a) + (x * 7 + y * 13) % 5;
      }
      bild(g, w, h, { streng: i % 3 ? 99 : 2, zeit: 60, gruppe: i, weich: 10 });
    }
  }
  return { warm: warm, grau: grau, bild: bild, pruef: pruef, _u: unscharf, _g: GR };
}

/* ----------------------------------------------------------- Hilfen ------ */
var K = kern();

function gueltig(code) {
  code = String(code == null ? '' : code);
  return /^(\d{8}|\d{12}|\d{13})$/.test(code) && K.pruef(code);
}
/* → {code, art}; UPC-A immer 13-stellig mit führender 0 */
function einheitlich(code) {
  code = String(code);
  if (!gueltig(code)) return null;
  if (code.length === 12) code = '0' + code;
  return { code: code, art: code.length === 8 ? 'EAN-8' : code.charAt(0) === '0' ? 'UPC-A' : 'EAN-13' };
}

/* Rechner: Worker, sonst (z. B. durch die Seitenrichtlinie gesperrt) Hauptfaden */
var fest = null;
function rechner() { return fest || (fest = neuerRechner()); }           /* einer für die ganze Seite, bleibt warm */
function neuerRechner() {
  var w = null, url = null, offen = {}, nr = 0, lebt = false, uhr = 0;
  function direkt(a) {
    return new Promise(function (ok) {
      setTimeout(function () {
        try { ok(K.bild(K.grau(a.px, a.w, a.h, a.kanal), a.w, a.h, a.opt)); } catch (e) { ok([]); }
      }, 0);
    });
  }
  function rueckfall() {
    if (!w) return;
    try { w.terminate(); } catch (e) {}
    w = null;
    /* Das Bild liegt schon beim Worker – offene Aufträge leer beantworten, das nächste Bild läuft direkt */
    for (var k in offen) offen[k]([]);
    offen = {};
  }
  try {
    var q = 'var K=(' + kern.toString() + ')();onmessage=function(e){var a=e.data,r=[];' +
      'if(a.da){postMessage({da:1});try{K.warm()}catch(x){}return}' +
      'try{r=K.bild(K.grau(new Uint8ClampedArray(a.px),a.w,a.h,a.kanal),a.w,a.h,a.opt)}catch(x){}postMessage({nr:a.nr,r:r})};';
    url = URL.createObjectURL(new Blob([q], { type: 'text/javascript' }));
    w = new Worker(url);
    w.onmessage = function (e) {
      if (e.data.da) { lebt = true; clearTimeout(uhr); URL.revokeObjectURL(url); return; }
      var f = offen[e.data.nr]; delete offen[e.data.nr]; if (f) f(e.data.r);
    };
    w.onerror = function (e) { if (e && e.preventDefault) e.preventDefault(); rueckfall(); };
    w.postMessage({ da: 1 });
    uhr = setTimeout(function () { if (!lebt) rueckfall(); }, 4000);
  } catch (e) { w = null; }
  return {
    /* bild = ImageData */
    lies: function (bild, kanal, opt) {
      var a = { px: bild.data, w: bild.width, h: bild.height, kanal: kanal, opt: opt };
      if (!w || !lebt) return direkt(a);                             /* bis der Worker antwortet, selbst rechnen */
      return new Promise(function (ok) {
        var n = ++nr, u = setTimeout(rueckfall, 8000);                /* Worker antwortet nicht mehr → selbst rechnen */
        offen[n] = function (r) { clearTimeout(u); ok(r); };
        w.postMessage({ nr: n, px: a.px.buffer, w: a.w, h: a.h, kanal: kanal, opt: opt }, [a.px.buffer]);
      });
    },
    worker: function () { return !!w && lebt; }
  };
}

/* Eingebauter Leser (Chrome/Android), nur als Zusatz */
var bdp = null;
function eingebaut() {
  if (bdp) return bdp;
  bdp = Promise.resolve().then(function () {
    if (!welt.BarcodeDetector || !welt.BarcodeDetector.getSupportedFormats) return null;
    return welt.BarcodeDetector.getSupportedFormats().then(function (f) {
      if (f.indexOf('ean_13') < 0) return null;
      return new welt.BarcodeDetector({ formats: ['ean_13', 'ean_8', 'upc_a'].filter(function (x) { return f.indexOf(x) >= 0; }) });
    });
  }).catch(function () { return null; });
  return bdp;
}
function eingebautLesen(bd, quelle) {
  return bd.detect(quelle).then(function (l) {
    var r = [];
    l.forEach(function (c) { var e = einheitlich(c.rawValue); if (e && r.indexOf(e.code) < 0) r.push(e.code); });
    return r;
  }).catch(function () { return []; });
}
function leinwand(w, h) { var c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
function stift(c) { return c.getContext('2d', { willReadFrequently: true }) || c.getContext('2d'); }

/* ---------------------------------------------------- Einzelbild (Notlösung) */
function alsBild(q) {
  if (!(typeof Blob !== 'undefined' && q instanceof Blob)) {
    if (typeof HTMLImageElement !== 'undefined' && q instanceof HTMLImageElement && !(q.complete && q.naturalWidth))
      return new Promise(function (ok, nein) {
        if (q.complete && q.src && !q.naturalWidth) return nein(new Error('Bild nicht lesbar'));
        q.addEventListener('load', function () { ok(q); }, { once: true });
        q.addEventListener('error', function () { nein(new Error('Bild nicht lesbar')); }, { once: true });
      });
    return Promise.resolve(q);
  }
  return new Promise(function (ok, nein) {
    var u = URL.createObjectURL(q), i = new Image();
    i.onload = function () { ok(i); setTimeout(function () { URL.revokeObjectURL(u); }, 10000); };
    i.onerror = function () { URL.revokeObjectURL(u); nein(new Error('Bild nicht lesbar')); };
    i.src = u;
  });
}
function lesen(quelle) {
  var R = null;
  return Promise.resolve().then(function () { return alsBild(quelle); }).then(function (b) {
    var w = b.naturalWidth || b.videoWidth || b.width, h = b.naturalHeight || b.videoHeight || b.height;
    if (!w || !h) return null;
    R = rechner();
    var g = Math.max(w, h), stufen = [], gefunden = {};
    [2000, 1200, 3200, 700].forEach(function (s) {
      s = Math.min(s, g);
      if (s >= 160 && !stufen.some(function (x) { return x / s < 1.15 && s / x < 1.15; })) stufen.push(s);
    });
    if (!stufen.length) stufen.push(g);
    var plan = []; stufen.forEach(function (s) { plan.push([s, 0]); }); stufen.slice(0, 2).forEach(function (s) { plan.push([s, 1]); });
    function weiter(i) {
      if (i >= plan.length) return null;
      var f = plan[i][0] / g, c = leinwand(Math.max(1, Math.round(w * f)), Math.max(1, Math.round(h * f))), x = stift(c);
      x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height);
      x.imageSmoothingQuality = 'high'; x.drawImage(b, 0, 0, c.width, c.height);
      var d = x.getImageData(0, 0, c.width, c.height); c.width = c.height = 0;
      return R.lies(d, plan[i][1], { streng: 3, zeit: 900, flaechen: 10 }).then(function (r) {
        r.forEach(function (t) { gefunden[t.code] = 1; });
        var l = Object.keys(gefunden);
        if (l.length > 1) return null;                               /* mehrere verschiedene Codes → nicht raten */
        if (l.length === 1) return einheitlich(l[0]);
        return weiter(i + 1);
      });
    }
    return Promise.resolve(weiter(0)).then(function (e) {
      if (e || Object.keys(gefunden).length) return e;
      return eingebaut().then(function (bd) {
        return bd ? eingebautLesen(bd, b).then(function (l) { return l.length === 1 ? einheitlich(l[0]) : null; }) : null;
      });
    });
  }).catch(function () { return null; });
}

/* ------------------------------------------------------------- Kamera ----- */
var TEXTE = {
  erlaubnis: 'Die Kamera ist nicht erlaubt. Bitte erlaube den Kamerazugriff in den Einstellungen.',
  keine: 'Es wurde keine Kamera gefunden.',
  https: 'Die Kamera geht nur auf einer sicheren Seite (https).',
  sonst: 'Die Kamera konnte nicht gestartet werden. Bitte versuche es noch einmal.'
};
function fehlerArt(e) {
  var n = e && e.name || '';
  if (n === 'NotAllowedError' || n === 'PermissionDeniedError' || n === 'SecurityError') return 'erlaubnis';
  if (n === 'NotFoundError' || n === 'DevicesNotFoundError' || n === 'OverconstrainedError') return 'keine';
  return 'sonst';
}
/* Mehrere Rückkameras: bekam man Ultraweit/Tele/Makro, die normale Weitwinkelkamera suchen → deviceId oder null.
   iPhone: „Rückkamera“/„Back Camera“; Android-Chrome: „camera2 0, facing back“ ist die Hauptkamera */
function bessereKamera(geraete, spur) {
  var name = String(spur.label || ''), eigene = '';
  try { eigene = spur.getSettings().deviceId || ''; } catch (e) {}
  var sonder = /ultra|tele|makro|macro|tiefe|depth|infrar/i, nr = /camera2?\s*(\d+),\s*facing back/i, m = nr.exec(name);
  if (!sonder.test(name) && !(m && m[1] !== '0')) return null;
  var l = geraete.filter(function (g) {
    return g.kind === 'videoinput' && g.deviceId && g.deviceId !== eigene && !sonder.test(g.label) &&
      (/r(ü|ue)ck|hinten|hintere|back|rear/i.test(g.label));
  });
  if (m) l = l.filter(function (g) { var x = nr.exec(g.label); return x && x[1] === '0'; });
  /* Einzelkamera vor zusammengesetzter (Dual/Triple) */
  l.sort(function (a, b) { return /dual|triple|dreifach|doppel/i.test(a.label) - /dual|triple|dreifach|doppel/i.test(b.label); });
  return l.length ? l[0].deviceId : null;
}
function aus(s) { if (s) s.getTracks().forEach(function (t) { t.onended = null; try { t.stop(); } catch (e) {} }); }
var aktiv = null;                                                    /* immer höchstens eine offene Kamera */

function starten(video, rufe, optionen) {
  rufe = rufe || {}; optionen = optionen || {};
  if (aktiv) aktiv();
  var zu = false, strom = null, spur = null, R = null, uhr = 0, lauf = 0, pause = false, gemeldet = false;
  var lw = null, st = null, bildNr = 0, letzte = -1, stimmen = {}, oeffnet = false, wahl = null;
  var griff = { stopp: stopp, licht: licht, kannLicht: false };

  function kameraAus() {
    lauf++;                                                          /* laufende Auswertungen und Öffnungen verfallen */
    clearTimeout(uhr); uhr = 0; oeffnet = false;
    var s = strom; strom = null; spur = null;
    aus(s);
    if (s && video && video.srcObject === s) {
      try { video.pause(); } catch (e) {}
      video.srcObject = null;
    }
  }
  function stopp() {
    if (zu) return;
    zu = true; kameraAus();
    R = null;
    if (lw) { lw.width = lw.height = 0; lw = st = null; }
    document.removeEventListener('visibilitychange', sicht);
    welt.removeEventListener('pagehide', stopp);
    if (optionen.signal) optionen.signal.removeEventListener('abort', stopp);
    if (aktiv === stopp) aktiv = null;
  }
  function fehler(art) {
    if (zu || gemeldet) return;
    gemeldet = true; stopp();
    if (rufe.fehler) rufe.fehler(art, TEXTE[art]);
  }
  function licht(an) {
    if (!spur || !griff.kannLicht) return Promise.resolve(false);
    return spur.applyConstraints({ advanced: [{ torch: !!an }] }).then(function () { return true; }, function () { return false; });
  }
  /* Verdeckte Seite: Kamera freigeben, beim Zurückkommen selbst wieder öffnen */
  function sicht() {
    if (zu) return;
    if (document.hidden) { if (strom || oeffnet) { pause = true; kameraAus(); } }
    else if (pause) { pause = false; oeffnen(); }
  }

  function anfordern(id) {
    var v = { width: { ideal: 1920 }, height: { ideal: 1080 } };
    if (id) v.deviceId = { exact: id }; else v.facingMode = { ideal: 'environment' };
    return navigator.mediaDevices.getUserMedia({ audio: false, video: v });
  }
  function holen(gilt) {
    if (wahl) return anfordern(wahl).catch(function (e) { wahl = null; if (!gilt()) throw e; return anfordern(); });
    return anfordern().then(function (s) {
      var t = s.getVideoTracks()[0];
      if (!gilt() || !t || !navigator.mediaDevices.enumerateDevices) return s;
      strom = s;                                                     /* damit stopp() sie auch während der Suche freigibt */
      return navigator.mediaDevices.enumerateDevices().catch(function () { return []; }).then(function (l) {
        var id = gilt() ? bessereKamera(l, t) : null;
        if (!id) return s;
        aus(s); strom = null;
        return anfordern(id).then(function (n) { wahl = id; return n; }, function (e) { if (!gilt()) throw e; return anfordern(); });
      });
    });
  }
  function oeffnen() {
    var meins = ++lauf; oeffnet = true;
    function gilt() { return !zu && meins === lauf; }
    return holen(gilt).then(function (s) {
      if (!gilt()) { aus(s); return; }
      strom = s; spur = s.getVideoTracks()[0];
      if (!spur) throw { name: 'NotFoundError' };
      spur.onended = function () { fehler('sonst'); };
      video.setAttribute('playsinline', ''); video.setAttribute('webkit-playsinline', ''); video.setAttribute('muted', '');
      video.playsInline = true; video.muted = true; video.autoplay = true;
      video.srcObject = s;
      return Promise.resolve(video.play()).then(function () {
        if (!gilt()) return;
        oeffnet = false;
        var f = {};
        try { f = spur.getCapabilities ? spur.getCapabilities() : {}; } catch (e) {}
        griff.kannLicht = !!f.torch;
        if (f.focusMode && f.focusMode.indexOf && f.focusMode.indexOf('continuous') >= 0)
          spur.applyConstraints({ advanced: [{ focusMode: 'continuous' }] }).catch(function () {});
        stimmen = {}; letzte = -1;
        uhr = setTimeout(function () { runde(meins); }, 30);
      });
    }).catch(function (e) {
      if (!gilt()) return;                                           /* durch stopp() oder Pause abgebrochen */
      fehler(fehlerArt(e));
    });
  }

  function stimme(code, jetzt) {
    var andere = 0;
    for (var k in stimmen) {
      stimmen[k] = stimmen[k].filter(function (t) { return jetzt - t < 2500; });
      if (k !== code) andere = Math.max(andere, stimmen[k].length);
    }
    var s = stimmen[code] = stimmen[code] || [];
    s.push(jetzt);
    return s.length >= (code.length === 8 ? 3 : 2) + andere;         /* EAN-8 ist kürzer → ein Bild mehr */
  }

  function runde(meins) {
    if (zu || meins !== lauf) return;
    var t0 = Date.now();
    function naechste() {
      if (zu || meins !== lauf) return;
      var d = Date.now() - t0;
      /* 12 Bilder/s; ohne Worker bleibt mindestens die halbe Zeit für die Oberfläche */
      uhr = setTimeout(function () { runde(meins); }, Math.max(R && R.worker() ? 5 : d, 80 - d, 5));
    }
    var vw = video.videoWidth, vh = video.videoHeight, vt = video.currentTime;
    if (!vw || !vh || video.readyState < 2 || vt === letzte) { uhr = setTimeout(function () { runde(meins); }, 25); return; }
    letzte = vt;
    var nr = bildNr++, ganz = nr % 4 === 3, w, h, sx, sy, sw, sh;
    if (ganz) {                                                      /* jedes 4. Bild: ganzes Bild, verkleinert */
      var f = Math.min(1, 1200 / Math.max(vw, vh));
      sx = sy = 0; sw = vw; sh = vh; w = Math.round(vw * f); h = Math.round(vh * f);
    } else {                                                         /* sonst Mitte in voller Auflösung */
      sw = w = Math.min(vw, 1152); sh = h = Math.min(vh, 720);
      sx = (vw - w) >> 1; sy = (vh - h) >> 1;
    }
    var d, p;
    try {
      if (!lw) { lw = leinwand(w, h); st = stift(lw); }
      if (lw.width !== w || lw.height !== h) { lw.width = w; lw.height = h; }
      st.drawImage(video, sx, sy, sw, sh, 0, 0, w, h);
      d = st.getImageData(0, 0, w, h);
    } catch (e) { return naechste(); }
    if (!R) R = rechner();
    p = [R.lies(d, nr % 3 === 2 ? 1 : 0, { streng: 2, zeit: 28, gruppe: nr, weich: 10 }),
      nr % 2 ? null : eingebaut().then(function (bd) { return bd && !zu && meins === lauf ? eingebautLesen(bd, lw) : []; })];
    Promise.all(p).then(function (e) {
      if (zu || meins !== lauf) return;
      var eigene = e[0] || [], fremde = e[1] || [], jetzt = Date.now();
      /* eigener Leser: Code am nächsten zur Bildmitte; je Bild höchstens eine Stimme */
      var r = eigene.length ? einheitlich(eigene[0].code) : fremde.length === 1 ? einheitlich(fremde[0]) : null;
      if (r && stimme(r.code, jetzt)) {
        gemeldet = true; stopp();
        if (rufe.gefunden) setTimeout(function () { rufe.gefunden(r.code, r.art); }, 0);
        return;
      }
      naechste();
    }).catch(naechste);
  }

  var md = navigator.mediaDevices, fertig;
  if (!md || !md.getUserMedia || welt.isSecureContext === false) {
    fertig = Promise.resolve().then(function () { fehler(welt.isSecureContext === false ? 'https' : 'sonst'); return griff; });
  } else {
    aktiv = stopp;
    document.addEventListener('visibilitychange', sicht);
    welt.addEventListener('pagehide', stopp);
    if (optionen.signal) {
      if (optionen.signal.aborted) stopp(); else optionen.signal.addEventListener('abort', stopp);
    }
    R = zu ? null : rechner();
    fertig = zu ? Promise.resolve(griff) : oeffnen().then(function () { return griff; });
  }
  fertig.stopp = stopp;                                              /* Abbruch schon während des Startens möglich */
  return fertig;
}

welt.BARCODE = { starten: starten, lesen: lesen, gueltig: gueltig, _kern: K };
})(typeof window !== 'undefined' ? window : globalThis);
