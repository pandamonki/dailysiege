// Ultimate spell effects. drawUltFx(c, e, age, ts): e = {k, x, y, x0, y0, r, col, seed}, positions in tiles, c = 2d context
function drawUltFx(c, e, age, ts) {
  const A = (hex, a) => hexA(hex, Math.max(0, Math.min(1, a))), Hh = (i, s) => hash(i, s, 7), x = e.x * ts, y = e.y * ts, R = (e.r || 2) * ts, lerp = (a, b, k) => a + (b - a) * k, ease = k => 1 - (1 - k) * (1 - k);
  c.save(); c.lineCap = "round";
  const glow = (gx, gy, rr, col, al) => { const g = c.createRadialGradient(gx, gy, 0, gx, gy, rr); g.addColorStop(0, A(col, al)); g.addColorStop(1, A(col, 0)); c.fillStyle = g; c.beginPath(); c.arc(gx, gy, rr, 0, 7); c.fill(); };
  const ell = (gx, gy, rr, fill, stroke, w) => { c.beginPath(); c.ellipse(gx, gy, rr, rr * .72, 0, 0, 7); if (fill) { c.fillStyle = fill; c.fill(); } if (stroke) { c.strokeStyle = stroke; c.lineWidth = w; c.stroke(); } };
  const spark = (px, py, s, col) => { c.fillStyle = col; c.fillRect(Math.round(px - s / 2), Math.round(py - s / 2), Math.max(1, Math.round(s)), Math.max(1, Math.round(s))); };
  const rune = (rr, rot, col, al, n) => { ell(x, y, rr, null, A(col, al), ts * .05); for (let i = 0; i < n; i++) { const a = rot + i * Math.PI * 2 / n, ix = x + Math.cos(a) * rr, iy = y + Math.sin(a) * rr * .72, ox = x + Math.cos(a) * (rr + ts * .16), oy = y + Math.sin(a) * (rr + ts * .16) * .72; c.strokeStyle = A(col, al); c.lineWidth = ts * .045; c.beginPath(); c.moveTo(ix, iy); c.lineTo(ox, oy); c.stroke(); } };
  if (e.k === "laststand") { // charge, pillar of light, shockwave with cracks, rising sparks
    const p = age / 1.8, q = 1 - p;
    c.globalCompositeOperation = "lighter";
    rune(R * (.55 + .45 * ease(Math.min(1, age / .35))), age * 1.6, "#ffd86b", q, 12);
    if (age < .35) for (let i = 0; i < 14; i++) { const a = i * .45 + 1, d = R * 1.1 * (1 - age / .35) + ts * .1; spark(x + Math.cos(a) * d, y + Math.sin(a) * d * .72 - ts * .3, ts * .09, A("#fff0b0", .9)); }
    if (age > .12 && age < 1.0) { const k = (age - .12) / .88, w = ts * (1.1 * (1 - k) + .25), g = c.createLinearGradient(0, y - ts * 5, 0, y); g.addColorStop(0, A("#ffd86b", 0)); g.addColorStop(1, A("#ffe9a0", .95 * (1 - k * .6)));
      c.fillStyle = g; c.fillRect(x - w / 2, y - ts * 5, w, ts * 5); c.fillStyle = A("#ffffff", .9 * (1 - k)); c.fillRect(x - w * .18, y - ts * 5, w * .36, ts * 5); glow(x, y - ts * .2, ts * 1.6 * (1 - k * .5), "#ffe082", .7 * (1 - k)); }
    if (age > .3) { const k = Math.min(1, (age - .3) / .7), f = 1 - k; ell(x, y, R * ease(k), A("#ffe082", .22 * f), A("#fff3c0", .95 * f), ts * .08); ell(x, y, R * ease(Math.max(0, k - .15)) * .8, null, A("#ffb43a", .7 * f), ts * .05);
      for (let i = 0; i < 9; i++) { const a = i * .7 + .3, L = R * .85 * ease(k); c.strokeStyle = A("#fff0b0", .8 * f); c.lineWidth = ts * .035; c.beginPath(); c.moveTo(x + Math.cos(a) * ts * .3, y + Math.sin(a) * ts * .22); c.lineTo(x + Math.cos(a) * L, y + Math.sin(a) * L * .72); c.stroke(); } }
    for (let i = 0; i < 22; i++) { const st = Hh(i, 1) * .6, k = (age - .25 - st) / 1.1; if (k < 0 || k > 1) continue; const a = Hh(i, 2) * 6.28, d = R * Hh(i, 3) * .9; spark(x + Math.cos(a) * d, y + Math.sin(a) * d * .72 - k * ts * 2.2, ts * .08 * (1 - k) + 1, A("#fff0b0", 1 - k)); }
  } else if (e.k === "meteorfall") { // ground shadow grows, fireball streaks in with a flame trail
    const p = age / 1.6, tx = x, ty = y;
    ell(tx, ty, R * (.35 + .65 * p), A("#000", .22 + .22 * p), null);
    ell(tx, ty, R, null, A("#ff5a2a", .35 + .4 * Math.abs(Math.sin(age * 10))), ts * .05);
    const k = Math.max(0, (age - .6) / 1), kk = k * k, sx = tx + ts * 4.5 * (1 - kk), sy = ty - ts * 7 * (1 - kk);
    if (age > .6) { c.globalCompositeOperation = "lighter";
      for (let i = 0; i < 18; i++) { const b = i / 18, px = lerp(sx, sx + ts * 2.6, b) + (Hh(i, Math.floor(age * 20)) - .5) * ts * .3, py = lerp(sy, sy - ts * 4.1, b) + (Hh(i, 5) - .5) * ts * .3; glow(px, py, ts * (.5 - b * .35), b < .4 ? "#ffb43a" : "#ff5a2a", .7 * (1 - b)); }
      glow(sx, sy, ts * .95, "#ff7a2a", .8); c.globalCompositeOperation = "source-over"; ell(sx, sy, 0, null, null, 0); c.fillStyle = "#3a2218"; c.beginPath(); c.arc(sx, sy, ts * .42, 0, 7); c.fill(); c.fillStyle = "#ff8a3a"; c.beginPath(); c.arc(sx - ts * .1, sy - ts * .08, ts * .3, 0, 7); c.fill(); c.fillStyle = "#fff0b0"; c.beginPath(); c.arc(sx - ts * .16, sy - ts * .14, ts * .15, 0, 7); c.fill(); }
  } else if (e.k === "meteorhit") { // white flash, fireball, shockwave, scorch, flying embers and smoke
    const p = age / 2.2, q = 1 - p;
    ell(x, y, R * .95, A("#120a08", .5 * Math.max(0, 1 - Math.max(0, p - .5) * 2)), null);
    c.globalCompositeOperation = "lighter";
    if (age < .18) { c.fillStyle = A("#fff4d0", .9 * (1 - age / .18)); c.beginPath(); c.ellipse(x, y, R * 1.2, R * .9, 0, 0, 7); c.fill(); }
    const fb = Math.min(1, age / .45); if (age < 1) glow(x, y - ts * .4, R * (.5 + .6 * ease(fb)), "#ff7a2a", .85 * (1 - age));
    if (age < .9) glow(x, y - ts * .5, R * .5 * (1 - age / .9), "#fff0b0", 1 - age / .9);
    { const k = Math.min(1, age / .8); ell(x, y, R * 1.15 * ease(k), null, A("#ffb43a", 1 - k), ts * .12); ell(x, y, R * .8 * ease(k), null, A("#ff5a2a", .8 * (1 - k)), ts * .07); }
    for (let i = 0; i < 26; i++) { const a = Hh(i, 1) * 6.28, v = (.5 + Hh(i, 2)) * R * 1.6, k = age; if (k > 1.3) continue; const px = x + Math.cos(a) * v * k, py = y + Math.sin(a) * v * k * .6 - (v * .7 * k - 3.2 * ts * k * k) * .5; spark(px, py, ts * .1, A(i % 3 ? "#ffb43a" : "#fff0b0", 1 - k / 1.3)); }
    c.globalCompositeOperation = "source-over";
    for (let i = 0; i < 8; i++) { const k = Math.min(1, Math.max(0, (age - .15 - i * .04) / 1.6)); if (k <= 0 || k >= 1) continue; const a = i * .8 + .2, d = R * .5 * Hh(i, 4); c.fillStyle = A("#3a3430", .5 * (1 - k)); c.beginPath(); c.arc(x + Math.cos(a) * d, y + Math.sin(a) * d * .6 - k * ts * 1.8, ts * (.3 + .5 * k), 0, 7); c.fill(); }
  } else if (e.k === "arrowwave") { // Rain of Arrows: overcast shadow ring + 22 golden-tipped streaking arrows, impact bursts & lingering shafts
    const D = .85, fade = Math.min(1, age / .1, (D - age) / .2);
    ell(x, y, R, A("#1a140c", .14 * fade), A("#ffd36a", .42 * fade), ts * .04);
    for (let i = 0; i < 22; i++) {
      const st = Hh(i, 1) * .36, k = (age - st) / .26, a = Hh(i, 2) * 6.28, d = R * Math.sqrt(Hh(i, 3)), ax = x + Math.cos(a) * d, ay = y + Math.sin(a) * d * .72;
      if (k > 0 && k < 1) {
        ell(ax, ay, ts * .1 + ts * .12 * k, A("#000", .28 * k), null);
        const hy = ay - ts * 4.2 * (1 - k), hx = ax - ts * .55 * (1 - k);
        c.strokeStyle = A("#fff4cc", .45); c.lineWidth = ts * .065; c.beginPath(); c.moveTo(hx - ts * .22, hy - ts * 1.05); c.lineTo(hx, hy); c.stroke();
        c.strokeStyle = "#f2dca0"; c.lineWidth = ts * .048; c.beginPath(); c.moveTo(hx - ts * .14, hy - ts * .72); c.lineTo(hx, hy); c.stroke();
        c.strokeStyle = "#e0443a"; c.lineWidth = ts * .055; c.beginPath(); c.moveTo(hx - ts * .14, hy - ts * .72); c.lineTo(hx - ts * .07, hy - ts * .52); c.stroke();
        spark(hx, hy, ts * .11, "#ffffff");
      } else if (k >= 1 && age < D) {
        const m = (age - st - .26) / (D - st - .26);
        if (m < 1) {
          c.strokeStyle = A("#d9b468", 1 - m); c.lineWidth = ts * .042; c.beginPath(); c.moveTo(ax, ay); c.lineTo(ax - ts * .09, ay - ts * .46); c.stroke();
          c.strokeStyle = A("#e0443a", 1 - m); c.lineWidth = ts * .045; c.beginPath(); c.moveTo(ax - ts * .09, ay - ts * .46); c.lineTo(ax - ts * .06, ay - ts * .36); c.stroke();
          if (m < .45) { const bm = m / .45; ell(ax, ay, ts * .1 + ts * .32 * bm, null, A("#fff0c0", .85 * (1 - bm)), ts * .035); spark(ax, ay - ts * .08 * bm, ts * .08, A("#ffffff", 1 - bm)); }
        }
      }
    }
  } else if (e.k === "spirit") { // sigil, wisps spiralling in then bursting out, howl ring
    const p = age / 1.8, q = 1 - p, col = e.col || "#8fd8ff"; c.globalCompositeOperation = "lighter";
    glow(x, y - ts * .3, R * (.6 + .5 * Math.sin(Math.min(1, p * 2) * 1.57)), col, .35 * q);
    rune(R * (.5 + .5 * ease(Math.min(1, age / .3))), -age * 1.8, col, q, 8); rune(R * .55, age * 2.4, "#ffffff", q * .6, 5);
    for (let i = 0; i < 16; i++) { const k = Math.min(1, age / .55), a = i * .39 + age * 5 * (1 - k * .6), d = R * 1.2 * (1 - ease(k)) + ts * .2; if (age < .55) { spark(x + Math.cos(a) * d, y - ts * .3 + Math.sin(a) * d * .72, ts * .1, A("#ffffff", .9)); } else { const kk = (age - .55) / 1.2; if (kk < 1) { const aa = i * .39, dd = R * ease(kk) * (.5 + Hh(i, 2) * .6); spark(x + Math.cos(aa) * dd, y - ts * .3 + Math.sin(aa) * dd * .72 - kk * ts * 1.1, ts * .12 * (1 - kk) + 1, A(i % 2 ? col : "#ffffff", 1 - kk)); } } }
    if (age > .5) { const k = Math.min(1, (age - .5) / .8), f = 1 - k; ell(x, y, R * 1.05 * ease(k), A(col, .14 * f), A("#ffffff", .9 * f), ts * .07); ell(x, y, R * .7 * ease(k), null, A(col, .8 * f), ts * .05); }
  } else if (e.k === "assassin") { // vanish puff, shadow trail with afterimages, crossed cuts, blood spray
    const ox = e.x0 * ts, oy = e.y0 * ts, p = age / 1.2;
    if (age < .6) { const k = age / .6; for (let i = 0; i < 7; i++) { const a = i * .9, d = ts * .5 * k * (.6 + Hh(i, 1)); c.fillStyle = A(i % 2 ? "#2a2433" : "#52405e", .7 * (1 - k)); c.beginPath(); c.arc(ox + Math.cos(a) * d, oy - ts * .3 + Math.sin(a) * d * .6 - k * ts * .5, ts * (.22 + .25 * k), 0, 7); c.fill(); } }
    if (age < .45) { const k = age / .45; c.strokeStyle = A("#1a1020", .8 * (1 - k)); c.lineWidth = ts * .5 * (1 - k * .6); c.beginPath(); c.moveTo(ox, oy - ts * .4); c.lineTo(x, y - ts * .4); c.stroke(); c.strokeStyle = A("#d04a8a", .9 * (1 - k)); c.lineWidth = ts * .06; c.beginPath(); c.moveTo(ox, oy - ts * .4); c.lineTo(x, y - ts * .4); c.stroke();
      for (let i = 1; i < 4; i++) { const b = i / 4 * Math.min(1, k * 2.2); c.fillStyle = A("#241a30", .55 * (1 - k)); c.fillRect(lerp(ox, x, b) - ts * .13, lerp(oy, y, b) - ts * .62, ts * .26, ts * .5); } }
    const s = age - .12; if (s > 0 && s < .5) { const k = s / .5, f = 1 - k; c.globalCompositeOperation = "lighter"; glow(x, y - ts * .4, ts * 1.3 * f + ts * .3, "#ff4a7a", .7 * f);
      [[1, 1], [1, -1]].forEach(([dx, dy], j) => { const g = Math.min(1, Math.max(0, (s - j * .05) / .12)), L = ts * 1.4 * ease(g); c.strokeStyle = A("#ffffff", f); c.lineWidth = ts * .07 * f + 1; c.beginPath(); c.moveTo(x - dx * L * .5, y - ts * .4 - dy * L * .5); c.lineTo(x + dx * L * .5, y - ts * .4 + dy * L * .5); c.stroke(); c.strokeStyle = A("#e0306a", .8 * f); c.lineWidth = ts * .16 * f + 1; c.globalAlpha = .5; c.stroke(); c.globalAlpha = 1; });
      for (let i = 0; i < 12; i++) { const a = Hh(i, 1) * 6.28, v = ts * (1 + Hh(i, 2) * 1.6); spark(x + Math.cos(a) * v * k, y - ts * .4 + Math.sin(a) * v * k * .7 + k * k * ts * .8, ts * .1, A("#c0204a", f)); }
      c.globalCompositeOperation = "source-over"; ell(x, y, R * .9 * ease(k), null, A("#ff4a7a", .9 * f), ts * .05); }
  } else if (e.k === "hammer") { // Blessed Hammer: spinning golden hammers spiralling outward
    const p = age / .7, f = 1 - p; c.globalCompositeOperation = "lighter";
    ell(x, y, R * (.3 + .7 * ease(p)), null, A("#ffd34d", .5 * f), ts * .04);
    for (let h = 0; h < 2; h++) {
      const a = h * Math.PI + p * 8.5, rr = R * (.22 + .78 * p), hx = x + Math.cos(a) * rr, hy = y - ts * .25 + Math.sin(a) * rr * .72;
      glow(hx, hy, ts * .38, "#ffd34d", .55 * f);
      c.save(); c.translate(hx, hy); c.rotate(a * 2.5);
      c.fillStyle = A("#8a5a2b", f); c.fillRect(-ts * .04, -ts * .02, ts * .08, ts * .22);
      c.fillStyle = A("#ffe082", f); c.fillRect(-ts * .14, -ts * .14, ts * .28, ts * .14);
      c.fillStyle = A("#ffffff", .85 * f); c.fillRect(-ts * .08, -ts * .11, ts * .16, ts * .05);
      c.restore();
      spark(hx - Math.cos(a - .3) * ts * .15, hy - Math.sin(a - .3) * ts * .1, ts * .08, A("#fff4c2", .8 * f));
    }
  } else if (e.k === "holyfire") { // Eruption of Holy Fire: radiant golden rune + sun pillar + rising embers
    const p = age / 2.0, q = 1 - p; c.globalCompositeOperation = "lighter";
    rune(R * (.55 + .45 * ease(Math.min(1, age / .4))), age * 1.4, "#ffd34d", q, 10);
    if (age < 1.1) { const k = age / 1.1, w = ts * (1.2 * (1 - k * .6) + .3), g = c.createLinearGradient(0, y - ts * 4.5, 0, y); g.addColorStop(0, A("#ffd34d", 0)); g.addColorStop(1, A("#fff0b0", .85 * (1 - k * .7)));
      c.fillStyle = g; c.fillRect(x - w / 2, y - ts * 4.5, w, ts * 4.5); glow(x, y - ts * .3, R * .85 * (1 - k * .3), "#ffd34d", .5 * (1 - k * .5)); }
    ell(x, y, R * ease(Math.min(1, age / .6)), A("#ffd34d", .18 * q), A("#fff4c2", .85 * q), ts * .07);
    for (let i = 0; i < 20; i++) { const st = Hh(i, 1) * .5, k = (age - st) / 1.4; if (k < 0 || k > 1) continue; const a = Hh(i, 2) * 6.28, d = R * (.2 + Hh(i, 3) * .8); spark(x + Math.cos(a) * d, y + Math.sin(a) * d * .72 - k * ts * 2.4, ts * .09 * (1 - k) + 1, A(i % 2 ? "#ffd34d" : "#ffffff", 1 - k)); }
  } else if (e.k === "judgmentfall") { // Judgment from Above warning: giant golden hammer descending from the sky
    const p = age / 1.0, kk = p * p;
    ell(x, y, R * (.3 + .7 * p), A("#120c04", .2 + .2 * p), A("#ffd34d", .4 + .45 * Math.abs(Math.sin(age * 12))), ts * .05);
    c.globalCompositeOperation = "lighter";
    const hy = y - ts * 5.8 * (1 - kk);
    glow(x, hy, ts * 1.1, "#ffd34d", .55 * p);
    c.fillStyle = A("#8a5a2b", .9); c.fillRect(x - ts * .12, hy - ts * .9, ts * .24, ts * 1.1);
    c.fillStyle = A("#ffd34d", .95); c.fillRect(x - ts * .55, hy - ts * .15, ts * 1.1, ts * .5);
    c.fillStyle = A("#fff8d6", .9); c.fillRect(x - ts * .38, hy - ts * .05, ts * .76, ts * .18);
  } else if (e.k === "judgmenthit") { // Judgment from Above impact: radiant shockwave + golden cracks
    const p = age / 1.6, q = 1 - p; c.globalCompositeOperation = "lighter";
    if (age < .22) { c.fillStyle = A("#fff8d6", .9 * (1 - age / .22)); c.beginPath(); c.ellipse(x, y, R * 1.15, R * .85, 0, 0, 7); c.fill(); }
    glow(x, y - ts * .3, R * (.5 + .55 * ease(Math.min(1, age / .4))), "#ffd34d", .75 * q);
    const k = Math.min(1, age / .75); ell(x, y, R * 1.1 * ease(k), A("#ffe082", .16 * q), A("#fff4c2", .95 * (1 - k)), ts * .1);
    for (let i = 0; i < 10; i++) { const a = i * .63 + .2, L = R * .9 * ease(k); c.strokeStyle = A("#ffd34d", .85 * q); c.lineWidth = ts * .045; c.beginPath(); c.moveTo(x + Math.cos(a) * ts * .2, y + Math.sin(a) * ts * .15); c.lineTo(x + Math.cos(a) * L, y + Math.sin(a) * L * .72); c.stroke(); }
    for (let i = 0; i < 20; i++) { const a = Hh(i, 1) * 6.28, v = (.4 + Hh(i, 2)) * R * 1.4; spark(x + Math.cos(a) * v * p, y + Math.sin(a) * v * p * .65 - (v * .5 * p - 2.6 * ts * p * p) * .5, ts * .1, A(i % 2 ? "#ffd34d" : "#ffffff", q)); }
  } else if (e.k === "sanctuary") { // Divine Sanctuary: golden dome formation + sunbeams
    const p = age / 2.0, q = 1 - p; c.globalCompositeOperation = "lighter";
    rune(R * (.7 + .3 * ease(Math.min(1, age / .4))), -age * 1.2, "#ffe082", q, 12);
    ell(x, y, R * ease(Math.min(1, age / .45)), A("#ffe082", .16 * q), A("#fff4c2", .85 * q), ts * .06);
    for (let i = 0; i < 6; i++) { const a = i * Math.PI / 3 + age * .5, bx = x + Math.cos(a) * R * .65, by = y + Math.sin(a) * R * .45; c.fillStyle = A("#fff4c2", .25 * q); c.fillRect(bx - ts * .08, by - ts * 2.6, ts * .16, ts * 2.6); }
  } else if (e.k === "armydamned") { // Army of the Damned: necrotic emerald sigil + rising undead mist
    const p = age / 1.8, q = 1 - p; c.globalCompositeOperation = "lighter";
    glow(x, y - ts * .2, R * (.5 + .5 * ease(Math.min(1, p * 2))), "#68e882", .4 * q);
    rune(R * (.5 + .5 * ease(Math.min(1, age / .35))), -age * 1.8, "#68e882", q, 6);
    ell(x, y, R * ease(Math.min(1, age / .6)), A("#2a6a38", .22 * q), A("#68e882", .9 * q), ts * .07);
    for (let i = 0; i < 18; i++) { const st = Hh(i, 1) * .45, k = (age - st) / 1.2; if (k < 0 || k > 1) continue; const a = Hh(i, 2) * 6.28, d = R * (.3 + Hh(i, 3) * .7); spark(x + Math.cos(a) * d, y + Math.sin(a) * d * .72 - k * ts * 1.8, ts * .11 * (1 - k) + 1, A(i % 2 ? "#68e882" : "#d8ffe4", 1 - k)); }
  } else if (e.k === "haunting") { // Haunting Legion: swirling emerald spirit wisps bursting outward
    const p = age / 1.8, q = 1 - p; c.globalCompositeOperation = "lighter";
    rune(R * .65, age * 2.4, "#7fe0b8", q, 5);
    for (let i = 0; i < 15; i++) { const a = i * .42 + p * 4.5, rr = R * ease(p) * (.35 + Hh(i, 2) * .75), px = x + Math.cos(a) * rr, py = y - ts * .35 + Math.sin(a) * rr * .72 - p * ts * .9;
      glow(px, py, ts * .28 * q + 1, "#68e882", .5 * q); spark(px, py, ts * .09, A("#d8ffe4", q)); }
  } else if (e.k === "abom") { // Abomination Form: toxic green transformation burst
    const p = age / 1.6, q = 1 - p; c.globalCompositeOperation = "lighter";
    glow(x, y - ts * .3, R * (.6 + .5 * ease(Math.min(1, p * 2))), "#7ad84a", .6 * q);
    const w = ts * (1.0 * (1 - p * .5) + .25), g = c.createLinearGradient(0, y - ts * 3.8, 0, y); g.addColorStop(0, A("#7ad84a", 0)); g.addColorStop(1, A("#a8ff78", .8 * q));
    c.fillStyle = g; c.fillRect(x - w / 2, y - ts * 3.8, w, ts * 3.8);
    ell(x, y, R * ease(Math.min(1, age / .5)), A("#7ad84a", .22 * q), A("#b8ff90", .9 * q), ts * .08);
    for (let i = 0; i < 16; i++) { const a = Hh(i, 1) * 6.28, d = R * Hh(i, 3); spark(x + Math.cos(a) * d, y + Math.sin(a) * d * .72 - p * ts * 2.0, ts * .1 * q + 1, A("#a8ff78", q)); }
  }
  c.restore();
}
