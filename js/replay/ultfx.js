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
  } else if (e.k === "holyfire") { // Eruption of Holy Fire: blazing golden-orange flame plumes + radiant sun pillar + burning rune
    const p = age / 2.0, q = 1 - p; c.globalCompositeOperation = "lighter";
    glow(x, y - ts * .2, R * (.7 + .35 * ease(Math.min(1, age / .45))), "#ff9a2a", .42 * q);
    rune(R * (.58 + .42 * ease(Math.min(1, age / .4))), age * 1.4, "#ffd34d", q, 12);
    ell(x, y, R * ease(Math.min(1, age / .5)), A("#ff7a2a", .22 * q), A("#fff4c2", .9 * q), ts * .07);
    if (age < 1.2) {
      const k = age / 1.2, w = ts * (1.25 * (1 - k * .55) + .3), g = c.createLinearGradient(0, y - ts * 4.2, 0, y);
      g.addColorStop(0, A("#ff9a2a", 0)); g.addColorStop(.6, A("#ffd34d", .55 * (1 - k * .65))); g.addColorStop(1, A("#fff8d6", .95 * (1 - k * .6)));
      c.fillStyle = g; c.fillRect(x - w / 2, y - ts * 4.2, w, ts * 4.2);
    }
    // 10 erupting holy flame plumes around the ring
    const flameA = Math.sin(Math.min(1, p * 1.4) * Math.PI);
    for (let i = 0; i < 10; i++) {
      const a = i * Math.PI * 2 / 10 + age * .4, rr = R * (.65 + .22 * Hh(i, 4)), fx = x + Math.cos(a) * rr, fy = y + Math.sin(a) * rr * .72;
      const fh = ts * (.75 + .55 * Math.abs(Math.sin(age * 9 + i))) * Math.max(.25, q);
      const fg = c.createRadialGradient(fx, fy - fh * .35, 0, fx, fy - fh * .35, fh * .65);
      fg.addColorStop(0, A("#fff8d6", .85 * flameA)); fg.addColorStop(.45, A("#ffb830", .65 * flameA)); fg.addColorStop(1, A("#ff5a1a", 0));
      c.fillStyle = fg; c.beginPath(); c.ellipse(fx, fy - fh * .35, ts * .24, fh * .6, 0, 0, 7); c.fill();
    }
    for (let i = 0; i < 24; i++) { const st = Hh(i, 1) * .5, k = (age - st) / 1.4; if (k < 0 || k > 1) continue; const a = Hh(i, 2) * 6.28, d = R * (.15 + Hh(i, 3) * .85); spark(x + Math.cos(a) * d, y + Math.sin(a) * d * .72 - k * ts * 2.5, ts * .1 * (1 - k) + 1, A(i % 3 === 0 ? "#ffffff" : i % 2 ? "#ffd34d" : "#ff8a2a", 1 - k)); }
  } else if (e.k === "judgmentfall") { // Judgment from Above warning: ornate giant golden warhammer plummeting with light streaks
    const p = Math.min(1, age / 1.0), kk = p * p;
    ell(x, y, R * (.35 + .65 * p), A("#120c04", .28 + .22 * p), null);
    rune(R * (.85 + .15 * Math.sin(age * 10)), age * 2.2, "#ffd34d", .55 + .35 * p, 8);
    c.globalCompositeOperation = "lighter";
    const hy = y - ts * 2.8 * (1 - kk) - ts * .2;
    // vertical speed streaks trailing above hammer
    for (let i = -2; i <= 2; i++) {
      const sx = x + i * ts * .24, lg = c.createLinearGradient(sx, hy - ts * 2.4, sx, hy);
      lg.addColorStop(0, A("#ffd34d", 0)); lg.addColorStop(1, A("#fff8d6", .55 * (.3 + .7 * p)));
      c.strokeStyle = lg; c.lineWidth = ts * (i === 0 ? .12 : .05); c.beginPath(); c.moveTo(sx, hy - ts * 2.4); c.lineTo(sx, hy); c.stroke();
    }
    glow(x, hy, ts * 1.45, "#ffd34d", .65 * (.35 + .65 * p));
    c.globalCompositeOperation = "source-over";
    // ornate golden warhammer silhouette
    c.fillStyle = "#5a3414"; c.fillRect(x - ts * .11, hy - ts * 1.35, ts * .22, ts * 1.35);
    c.fillStyle = "#ffd34d"; c.fillRect(x - ts * .16, hy - ts * 1.45, ts * .32, ts * .16); // pommel
    c.fillStyle = "#c88a1e"; c.fillRect(x - ts * .72, hy - ts * .34, ts * 1.44, ts * .68); // hammer body
    c.fillStyle = "#ffe066"; c.fillRect(x - ts * .66, hy - ts * .28, ts * 1.32, ts * .52); // bright face
    c.fillStyle = "#fffbe0"; c.fillRect(x - ts * .52, hy - ts * .2, ts * 1.04, ts * .18); // specular highlight
    c.strokeStyle = "#fff8d6"; c.lineWidth = ts * .05; c.strokeRect(x - ts * .72, hy - ts * .34, ts * 1.44, ts * .68);
  } else if (e.k === "judgmenthit") { // Judgment from Above impact: blazing golden cross-burst + crater cracks + sparks
    const p = age / 1.6, q = 1 - p;
    ell(x, y, R * .88, A("#241808", .42 * q), null);
    c.globalCompositeOperation = "lighter";
    if (age < .24) { c.fillStyle = A("#fff8d6", .92 * (1 - age / .24)); c.beginPath(); c.ellipse(x, y, R * 1.2, R * .88, 0, 0, 7); c.fill(); }
    glow(x, y - ts * .3, R * (.55 + .55 * ease(Math.min(1, age / .4))), "#ffd34d", .8 * q);
    const k = Math.min(1, age / .75);
    ell(x, y, R * 1.15 * ease(k), A("#ffe082", .2 * q), A("#fff4c2", .95 * (1 - k)), ts * .11);
    ell(x, y, R * .75 * ease(k), null, A("#ffb830", .85 * (1 - k)), ts * .06);
    for (let i = 0; i < 12; i++) { const a = i * Math.PI / 6 + .15, L = R * .95 * ease(k); c.strokeStyle = A(i % 2 ? "#fff4c2" : "#ffd34d", .9 * q); c.lineWidth = ts * (i % 2 ? .055 : .035); c.beginPath(); c.moveTo(x + Math.cos(a) * ts * .18, y + Math.sin(a) * ts * .13); c.lineTo(x + Math.cos(a) * L, y + Math.sin(a) * L * .72); c.stroke(); }
    for (let i = 0; i < 24; i++) { const a = Hh(i, 1) * 6.28, v = (.4 + Hh(i, 2)) * R * 1.5; spark(x + Math.cos(a) * v * p, y + Math.sin(a) * v * p * .65 - (v * .55 * p - 2.6 * ts * p * p) * .5, ts * .11, A(i % 2 ? "#ffd34d" : "#ffffff", q)); }
  } else if (e.k === "sanctuary") { // Divine Sanctuary: 3D translucent golden barrier dome + curved ribs + rising motes
    const p = age / 2.0, q = 1 - p, grow = ease(Math.min(1, age / .35)), dr = R * grow;
    c.globalCompositeOperation = "lighter";
    // translucent golden hemisphere dome
    const dg = c.createRadialGradient(x, y - dr * .35, dr * .1, x, y, dr);
    dg.addColorStop(0, A("#fff8d6", .32 * q)); dg.addColorStop(.65, A("#ffd34d", .18 * q)); dg.addColorStop(1, A("#ffe082", .42 * q));
    c.fillStyle = dg;
    c.beginPath(); c.arc(x, y, dr, Math.PI, 0); c.ellipse(x, y, dr, dr * .42, 0, 0, Math.PI); c.closePath(); c.fill();
    // dome rim + arched barrier ribs
    c.strokeStyle = A("#fff4c2", .88 * q); c.lineWidth = ts * .06;
    c.beginPath(); c.arc(x, y, dr, Math.PI, 0); c.stroke();
    for (const rx of [.35, .7]) {
      c.strokeStyle = A("#ffd34d", .45 * q); c.lineWidth = ts * .035;
      c.beginPath(); c.ellipse(x, y, dr * rx, dr, 0, Math.PI, 0); c.stroke();
    }
    rune(dr, -age * 1.0, "#ffe082", .85 * q, 12);
    for (let i = 0; i < 16; i++) { const k = (age * .9 + Hh(i, 1)) % 1, a = Hh(i, 2) * 6.28, rr = dr * (.2 + Hh(i, 3) * .72); spark(x + Math.cos(a) * rr, y + Math.sin(a) * rr * .42 - k * dr * .85, ts * .08, A("#fff8d6", (1 - k) * q)); }
  } else if (e.k === "armydamned") { // Army of the Damned: 6-point necromantic hexagram + 6 rising emerald grave pillars + dark mist
    const p = age / 1.8, q = 1 - p, grow = ease(Math.min(1, age / .35)), rr = R * grow;
    ell(x, y, rr * .95, A("#0a1c10", .48 * q), null);
    c.globalCompositeOperation = "lighter";
    glow(x, y - ts * .2, rr * .9, "#38d868", .48 * q);
    rune(rr, -age * 1.4, "#68e882", .9 * q, 6);
    // 6-pointed necromantic star (two overlapping triangles)
    for (let tri = 0; tri < 2; tri++) {
      c.strokeStyle = A("#68e882", .7 * q); c.lineWidth = ts * .045; c.beginPath();
      for (let i = 0; i <= 3; i++) { const a = tri * Math.PI / 3 + i * Math.PI * 2 / 3 - age * .6, px = x + Math.cos(a) * rr * .85, py = y + Math.sin(a) * rr * .85 * .72; if (i === 0) c.moveTo(px, py); else c.lineTo(px, py); }
      c.stroke();
    }
    // 6 rising emerald grave pillars at skeleton spawn points
    if (age < 1.35) {
      const pk = Math.sin(Math.min(1, age / 1.35) * Math.PI);
      for (let k = 0; k < 6; k++) {
        const a = k * Math.PI / 3, px = x + Math.cos(a) * rr * .62, py = y + Math.sin(a) * rr * .62 * .72;
        const g = c.createLinearGradient(px, py - ts * 2.2, px, py);
        g.addColorStop(0, A("#68e882", 0)); g.addColorStop(1, A("#a8ffc0", .7 * pk));
        c.fillStyle = g; c.fillRect(px - ts * .18, py - ts * 2.2, ts * .36, ts * 2.2);
        ell(px, py, ts * .38, A("#68e882", .25 * pk), A("#d8ffe4", .75 * pk), ts * .035);
      }
    }
    for (let i = 0; i < 20; i++) { const st = Hh(i, 1) * .4, k = (age - st) / 1.3; if (k < 0 || k > 1) continue; const a = Hh(i, 2) * 6.28, d = rr * (.2 + Hh(i, 3) * .8); spark(x + Math.cos(a) * d, y + Math.sin(a) * d * .72 - k * ts * 2.1, ts * .11 * (1 - k) + 1, A(i % 2 ? "#68e882" : "#d8ffe4", 1 - k)); }
  } else if (e.k === "haunting") { // Haunting Legion: 5 swirling spectral ghost ribbons + teal soul vortex
    const p = age / 1.8, q = 1 - p, grow = ease(Math.min(1, age / .4));
    ell(x, y, R * .85 * grow, A("#081c18", .42 * q), null);
    c.globalCompositeOperation = "lighter";
    glow(x, y - ts * .3, R * .85 * grow, "#48e0a8", .45 * q);
    rune(R * .85 * grow, age * 2.2, "#7fe0b8", .8 * q, 5);
    // 5 spiralling spectral ribbon trails
    for (let i = 0; i < 5; i++) {
      const baseA = i * Math.PI * 2 / 5;
      c.strokeStyle = A("#7fe0b8", .82 * q); c.lineWidth = ts * .09 * q + 1;
      c.beginPath();
      for (let s = 0; s <= 10; s++) {
        const t2 = Math.max(0, p - s * .035), a = baseA + t2 * 5.2, rr = R * (.15 + .85 * ease(Math.min(1, t2 * 1.25)));
        const px = x + Math.cos(a) * rr, py = y - ts * .25 + Math.sin(a) * rr * .72 - t2 * ts * .7;
        if (s === 0) c.moveTo(px, py); else c.lineTo(px, py);
      }
      c.stroke();
      const ha = baseA + p * 5.2, hrr = R * (.15 + .85 * ease(Math.min(1, p * 1.25))), hx = x + Math.cos(ha) * hrr, hy = y - ts * .25 + Math.sin(ha) * hrr * .72 - p * ts * .7;
      glow(hx, hy, ts * .45, "#a8ffe0", .75 * q);
      spark(hx, hy, ts * .14, A("#ffffff", q));
    }
  } else if (e.k === "abom") { // Abomination Form: toxic green plague eruption + bubbling miasma clouds + bio-shockwave
    const p = age / 1.6, q = 1 - p;
    ell(x, y, R * .92, A("#10220a", .45 * q), null);
    c.globalCompositeOperation = "lighter";
    glow(x, y - ts * .3, R * (.65 + .55 * ease(Math.min(1, p * 2))), "#7ad84a", .65 * q);
    const w = ts * (1.15 * (1 - p * .45) + .28), g = c.createLinearGradient(0, y - ts * 3.8, 0, y);
    g.addColorStop(0, A("#7ad84a", 0)); g.addColorStop(.55, A("#7ad84a", .5 * q)); g.addColorStop(1, A("#c8ff90", .9 * q));
    c.fillStyle = g; c.fillRect(x - w / 2, y - ts * 3.8, w, ts * 3.8);
    ell(x, y, R * 1.05 * ease(Math.min(1, age / .45)), A("#7ad84a", .26 * q), A("#c8ff90", .95 * q), ts * .09);
    ell(x, y, R * .65 * ease(Math.min(1, age / .35)), null, A("#48b830", .8 * q), ts * .05);
    // toxic miasma bubbles erupting outward
    for (let i = 0; i < 10; i++) {
      const a = i * .63 + p * 1.2, dd = R * (.25 + .7 * ease(p)) * (.6 + .5 * Hh(i, 4)), bx = x + Math.cos(a) * dd, by = y - ts * .15 + Math.sin(a) * dd * .68 - p * ts * 1.1;
      const br = ts * (.18 + .16 * Hh(i, 2)) * (1 - p * .4);
      c.fillStyle = A(i % 2 ? "#4a9e2a" : "#8ef05a", .5 * q); c.beginPath(); c.arc(bx, by, br, 0, 7); c.fill();
      c.strokeStyle = A("#d8ffb0", .7 * q); c.lineWidth = ts * .03; c.stroke();
    }
    for (let i = 0; i < 20; i++) { const a = Hh(i, 1) * 6.28, d = R * Hh(i, 3); spark(x + Math.cos(a) * d, y + Math.sin(a) * d * .72 - p * ts * 2.2, ts * .11 * q + 1, A(i % 2 ? "#c8ff90" : "#ffffff", q)); }
  }
  c.restore();
}
