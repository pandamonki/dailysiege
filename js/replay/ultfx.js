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

// Identify zone visual kind (Judgment crater emits a golden zone without an explicit k)
function zoneVisualKind(e) {
  if (e.k) return e.k;
  if (e.c === "#ffe082") return "crater";
  return "generic";
}

// Persistent ground-zone after-effects — UNDER-UNIT layer (drawn before units so fighters stand on top of craters, frost, runes, and pools)
function drawZoneGroundFx(c, e, time, ts) {
  const age = time - e.t;
  if (age < 0 || age > e.dur) return;
  const x = e.x * ts, y = e.y * ts, R = e.r * ts, Ry = R * .72;
  const fade = Math.min(1, age / .35, (e.dur - age) / .55);
  const col = e.c || "#ffffff", k = zoneVisualKind(e);
  const seed = Math.round(e.x * 37 + e.y * 53 + e.t * 17);
  const rnd = (i, s) => hash(seed + i * 19, s * 23, 11);
  const A = (hex, al) => hexA(hex, Math.max(0, Math.min(1, al)));
  const ellPath = (cx, cy, rx, ry) => { c.beginPath(); c.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2); };

  c.save();
  c.globalAlpha = fade;
  c.lineCap = "round";

  if (k === "blizzard") {
    // Glacial frost sheet + crystalline radial sheen + snowdrift patches + jagged frost edge + twinkling ice crystals
    const g = c.createRadialGradient(x, y, R * .06, x, y, R);
    g.addColorStop(0, A("#e8f8ff", .38));
    g.addColorStop(.55, A("#9ce0ff", .3));
    g.addColorStop(.88, A("#4ca8e8", .22));
    g.addColorStop(1, A("#4ca8e8", 0));
    c.fillStyle = g; ellPath(x, y, R, Ry); c.fill();
    // Soft snowdrift patches on the ground
    for (let i = 0; i < 6; i++) {
      const a = i * 1.05 + rnd(i, 6) * .4, d = R * (.22 + .5 * rnd(i, 7));
      const sx = x + Math.cos(a) * d, sy = y + Math.sin(a) * d * .72;
      c.fillStyle = A("#eefaff", .22);
      ellPath(sx, sy, ts * (.42 + .28 * rnd(i, 8)), ts * (.24 + .16 * rnd(i, 8))); c.fill();
    }
    // Pulsing crisp icy rim
    const pu = .5 + .5 * Math.sin(time * 3.5);
    c.strokeStyle = A("#d4f2ff", .68 + .22 * pu); c.lineWidth = Math.max(1.5, ts * .055);
    ellPath(x, y, R * .98, Ry * .98); c.stroke();
    // 12 radial frost crystal spikes / ice cracks jutting inward from the rim
    for (let i = 0; i < 12; i++) {
      const a = i * Math.PI / 6 + rnd(i, 1) * .18;
      const len = R * (.15 + .11 * rnd(i, 2));
      const ox = x + Math.cos(a) * R * .98, oy = y + Math.sin(a) * Ry * .98;
      const ix = x + Math.cos(a) * (R * .98 - len), iy = y + Math.sin(a) * (Ry * .98 - len * .72);
      c.strokeStyle = A(i % 2 ? "#ffffff" : "#b8ecff", .58 + .2 * pu);
      c.lineWidth = Math.max(1.2, ts * .04);
      c.beginPath(); c.moveTo(ox, oy); c.lineTo(ix, iy); c.stroke();
    }
    // Twinkling ground frost crystals
    for (let i = 0; i < 16; i++) {
      const a = rnd(i, 3) * Math.PI * 2, d = Math.sqrt(rnd(i, 4)) * .86;
      const fx = x + Math.cos(a) * R * d, fy = y + Math.sin(a) * Ry * d;
      const tw = .4 + .6 * Math.max(0, Math.sin(time * (3 + rnd(i, 5) * 3) + i * 1.7));
      const sz = Math.max(2.5, ts * .11);
      c.strokeStyle = A("#ffffff", .68 * tw); c.lineWidth = Math.max(1.2, ts * .03);
      c.beginPath(); c.moveTo(fx - sz, fy); c.lineTo(fx + sz, fy); c.moveTo(fx, fy - sz * .75); c.lineTo(fx, fy + sz * .75); c.stroke();
    }
  } else if (k === "fire") {
    // Meteor burning ground: charred obsidian crater + pulsing molten lava fissures + smoldering rim
    const pu = .5 + .5 * Math.sin(time * 4.5);
    const sc = c.createRadialGradient(x, y, R * .1, x, y, R);
    sc.addColorStop(0, A("#180a05", .62));
    sc.addColorStop(.68, A("#241008", .46));
    sc.addColorStop(.92, A("#3a1608", .22));
    sc.addColorStop(1, A("#241008", 0));
    c.fillStyle = sc; ellPath(x, y, R, Ry); c.fill();
    // Molten ember glow in crater center
    c.save(); c.globalCompositeOperation = "lighter";
    const mg = c.createRadialGradient(x, y, 0, x, y, R * .88);
    mg.addColorStop(0, A("#ff9224", .32 + .14 * pu));
    mg.addColorStop(.55, A("#ff4c14", .2 + .08 * pu));
    mg.addColorStop(1, A("#ff3808", 0));
    c.fillStyle = mg; ellPath(x, y, R * .9, Ry * .9); c.fill();
    // 8 jagged glowing lava cracks radiating from crater core
    for (let i = 0; i < 8; i++) {
      const a0 = i * Math.PI / 4 + (rnd(i, 1) - .5) * .35;
      const segs = 4, reach = R * (.62 + .3 * rnd(i, 2));
      const pts = [[x, y]];
      for (let s = 1; s <= segs; s++) {
        const f = s / segs, a = a0 + (rnd(i * 7 + s, 3) - .5) * .32;
        pts.push([x + Math.cos(a) * reach * f, y + Math.sin(a) * reach * f * .72]);
      }
      const trace = () => { c.beginPath(); c.moveTo(pts[0][0], pts[0][1]); for (let s = 1; s < pts.length; s++) c.lineTo(pts[s][0], pts[s][1]); c.stroke(); };
      c.strokeStyle = A("#ff5214", .68 + .2 * pu); c.lineWidth = Math.max(2, ts * .085); trace();
      c.strokeStyle = A("#ffe070", .72 + .25 * pu); c.lineWidth = Math.max(1, ts * .035); trace();
    }
    c.restore();
    // Smoldering outer edge ring
    c.strokeStyle = A("#ff6a22", .45 + .2 * pu); c.lineWidth = Math.max(1.5, ts * .045);
    c.setLineDash([ts * .22, ts * .14]); c.lineDashOffset = -time * ts * .25;
    ellPath(x, y, R * .96, Ry * .96); c.stroke(); c.setLineDash([]);
  } else if (k === "storm") {
    // Chrono-Storm ground: dark cloud shadow + inward-pulling spiral vortex arcs + static perimeter
    const sg = c.createRadialGradient(x, y, R * .1, x, y, R * 1.05);
    sg.addColorStop(0, A("#0b1528", .42));
    sg.addColorStop(.7, A("#12223d", .28));
    sg.addColorStop(1, A("#12223d", 0));
    c.fillStyle = sg; ellPath(x, y, R * 1.04, Ry * 1.04); c.fill();
    // Inward-pulling vortex spiral arms
    c.save(); c.globalCompositeOperation = "lighter";
    for (let arm = 0; arm < 4; arm++) {
      const baseA = arm * Math.PI / 2 - time * 2.2;
      c.strokeStyle = A("#7cc4ff", .42); c.lineWidth = Math.max(1.5, ts * .045);
      c.beginPath();
      for (let s = 0; s <= 12; s++) {
        const u = s / 12, rr = R * (.94 - u * .72), a = baseA + u * 1.55;
        const px = x + Math.cos(a) * rr, py = y + Math.sin(a) * rr * .72;
        if (s === 0) c.moveTo(px, py); else c.lineTo(px, py);
      }
      c.stroke();
    }
    // Electric rim with subtle pulsing glow
    const pu = .5 + .5 * Math.sin(time * 7);
    c.strokeStyle = A("#9fd0ff", .52 + .28 * pu); c.lineWidth = Math.max(1.5, ts * .048);
    c.setLineDash([ts * .24, ts * .12]); c.lineDashOffset = time * ts * .7;
    ellPath(x, y, R * .97, Ry * .97); c.stroke(); c.setLineDash([]);
    c.restore();
  } else if (k === "poison") {
    // Deadly Cloud / Plague Cloud / Caltrop Bomb ground: dark toxic seep + vibrant chartreuse pool + bubbling rings
    const pg = c.createRadialGradient(x, y, R * .06, x, y, R);
    pg.addColorStop(0, A("#1a3812", .52));
    pg.addColorStop(.55, A("#2e6e18", .42));
    pg.addColorStop(.88, A("#58b824", .26));
    pg.addColorStop(1, A("#1c4a10", 0));
    c.fillStyle = pg; ellPath(x, y, R, Ry); c.fill();
    c.strokeStyle = A("#9cf558", .78); c.lineWidth = Math.max(1.8, ts * .05);
    c.setLineDash([ts * .18, ts * .12]); c.lineDashOffset = -time * ts * .25;
    ellPath(x, y, R * .96, Ry * .96); c.stroke(); c.setLineDash([]);
    // Expanding toxic surface bubble rings
    const nb = e.r >= 1.7 ? 6 : 4;
    for (let i = 0; i < nb; i++) {
      const bp = (time * (.65 + .25 * rnd(i, 1)) + rnd(i, 2)) % 1;
      const a = rnd(i, 3) * Math.PI * 2, d = Math.sqrt(rnd(i, 4)) * .75;
      const bx = x + Math.cos(a) * R * d, by = y + Math.sin(a) * Ry * d;
      const br = ts * (.08 + .22 * bp);
      c.strokeStyle = A("#b8f57a", .65 * (1 - bp)); c.lineWidth = Math.max(1, ts * .03);
      ellPath(bx, by, br, br * .72); c.stroke();
    }
    // Small caltrop bomb (r <= 1.35): metallic spikes scattered on the turf
    if (e.r <= 1.35) {
      for (let i = 0; i < 8; i++) {
        const a = i * .78 + rnd(i, 5) * .4, d = R * (.28 + .55 * rnd(i, 6));
        const cx0 = x + Math.cos(a) * d, cy0 = y + Math.sin(a) * d * .72, sz = Math.max(2, ts * .1);
        c.strokeStyle = "#1e140c"; c.lineWidth = Math.max(2, ts * .05);
        c.beginPath(); c.moveTo(cx0 - sz, cy0); c.lineTo(cx0 + sz, cy0); c.moveTo(cx0, cy0 - sz); c.lineTo(cx0, cy0 + sz * .5); c.stroke();
        c.strokeStyle = "#d4dce4"; c.lineWidth = Math.max(1, ts * .025);
        c.beginPath(); c.moveTo(cx0 - sz * .85, cy0); c.lineTo(cx0 + sz * .85, cy0); c.moveTo(cx0, cy0 - sz * .9); c.lineTo(cx0, cy0 + sz * .35); c.stroke();
        c.fillStyle = "#8ef05a"; c.fillRect(cx0 - 1, cy0 - sz - 1, 2.5, 2.5);
      }
    }
  } else if (k === "warp") {
    // Time Warp: arcane violet clock-face on the ground with 12 ticks, counter-rotating hands & expanding temporal ripples
    const wg = c.createRadialGradient(x, y, R * .15, x, y, R);
    wg.addColorStop(0, A("#b68aff", .07));
    wg.addColorStop(.72, A("#9868f0", .12));
    wg.addColorStop(.94, A("#c9a0ff", .26));
    wg.addColorStop(1, A("#c9a0ff", 0));
    c.fillStyle = wg; ellPath(x, y, R, Ry); c.fill();
    c.save(); c.globalCompositeOperation = "lighter";
    // Outer & inner clock rings
    c.strokeStyle = A("#d4b4ff", .72); c.lineWidth = Math.max(1.5, ts * .05);
    ellPath(x, y, R * .98, Ry * .98); c.stroke();
    c.strokeStyle = A("#9c6ef0", .42); c.lineWidth = Math.max(1, ts * .03);
    ellPath(x, y, R * .84, Ry * .84); c.stroke();
    // 12 clock-face tick marks
    for (let i = 0; i < 12; i++) {
      const a = i * Math.PI / 6, maj = i % 3 === 0;
      const r0 = R * (maj ? .82 : .89), r1 = R * .98;
      c.strokeStyle = A(maj ? "#ffffff" : "#d4b4ff", maj ? .85 : .55);
      c.lineWidth = Math.max(1.2, ts * (maj ? .05 : .03));
      c.beginPath();
      c.moveTo(x + Math.cos(a) * r0, y + Math.sin(a) * r0 * .72);
      c.lineTo(x + Math.cos(a) * r1, y + Math.sin(a) * r1 * .72);
      c.stroke();
    }
    // Backwards-sweeping clock hands (minute + hour)
    const minA = -time * 1.45, hrA = -time * .28;
    c.strokeStyle = A("#ffffff", .68); c.lineWidth = Math.max(1.5, ts * .045);
    c.beginPath(); c.moveTo(x, y); c.lineTo(x + Math.cos(minA) * R * .74, y + Math.sin(minA) * Ry * .74); c.stroke();
    c.strokeStyle = A("#d4b4ff", .65); c.lineWidth = Math.max(2, ts * .06);
    c.beginPath(); c.moveTo(x, y); c.lineTo(x + Math.cos(hrA) * R * .48, y + Math.sin(hrA) * Ry * .48); c.stroke();
    // Expanding temporal ripple rings
    for (let i = 0; i < 2; i++) {
      const rp = (time * .55 + i * .5) % 1;
      c.strokeStyle = A("#d8bcff", .45 * (1 - rp)); c.lineWidth = Math.max(1, ts * .035);
      ellPath(x, y, R * (.12 + .85 * rp), Ry * (.12 + .85 * rp)); c.stroke();
    }
    c.restore();
  } else if (k === "dome") {
    // Fortress Wall (#7fb2ff) & Divine Sanctuary (#ffe082): luminous floor ring + subtle rotating runes
    const dg = c.createRadialGradient(x, y, R * .15, x, y, R);
    dg.addColorStop(0, A(col, .08));
    dg.addColorStop(.78, A(col, .16));
    dg.addColorStop(1, A(col, .34));
    c.fillStyle = dg; ellPath(x, y, R, Ry); c.fill();
    c.strokeStyle = A(col, .85); c.lineWidth = Math.max(2, ts * .055);
    ellPath(x, y, R, Ry); c.stroke();
    const rot = time * .5;
    c.strokeStyle = A("#ffffff", .55); c.lineWidth = Math.max(1, ts * .03);
    for (let i = 0; i < 12; i++) {
      const a = rot + i * Math.PI / 6;
      c.beginPath();
      c.moveTo(x + Math.cos(a) * R * .9, y + Math.sin(a) * Ry * .9);
      c.lineTo(x + Math.cos(a) * R * 1.0, y + Math.sin(a) * Ry * 1.0);
      c.stroke();
    }
  } else if (k === "crater" || k === "consec") {
    // Judgment from Above holy crater & Paladin Consecration sacred ground
    const pu = .5 + .5 * Math.sin(time * 4.2);
    if (k === "crater") {
      const cg = c.createRadialGradient(x, y, R * .1, x, y, R);
      cg.addColorStop(0, A("#281a08", .45));
      cg.addColorStop(.7, A("#3a240a", .24));
      cg.addColorStop(1, A("#3a240a", 0));
      c.fillStyle = cg; ellPath(x, y, R, Ry); c.fill();
    }
    c.save(); c.globalCompositeOperation = "lighter";
    const hg = c.createRadialGradient(x, y, 0, x, y, R);
    hg.addColorStop(0, A("#fff6c4", .26 + .1 * pu));
    hg.addColorStop(.6, A("#ffd34d", .18 + .06 * pu));
    hg.addColorStop(1, A("#ff9a2a", 0));
    c.fillStyle = hg; ellPath(x, y, R, Ry); c.fill();
    // 8 radiant fissures (crater) or sacred sunburst spokes (consecration)
    for (let i = 0; i < 8; i++) {
      const a = i * Math.PI / 4 + (k === "consec" ? time * .25 : rnd(i, 1) * .25);
      const len = R * (k === "crater" ? (.65 + .28 * rnd(i, 2)) : .88);
      c.strokeStyle = A(i % 2 ? "#fff6cc" : "#ffd34d", .55 + .22 * pu);
      c.lineWidth = Math.max(1.2, ts * (i % 2 ? .045 : .03));
      c.beginPath();
      c.moveTo(x + Math.cos(a) * R * .14, y + Math.sin(a) * Ry * .14);
      if (k === "crater") {
        const ma = a + (rnd(i, 3) - .5) * .25;
        c.lineTo(x + Math.cos(ma) * len * .55, y + Math.sin(ma) * len * .55 * .72);
      }
      c.lineTo(x + Math.cos(a) * len, y + Math.sin(a) * len * .72);
      c.stroke();
    }
    c.strokeStyle = A("#ffe68a", .72 + .18 * pu); c.lineWidth = Math.max(1.5, ts * .05);
    ellPath(x, y, R * .97, Ry * .97); c.stroke();
    c.restore();
  } else {
    // Banner or generic ground aura ring
    c.fillStyle = A(col, .14); ellPath(x, y, R, Ry); c.fill();
    c.setLineDash([ts * .18, ts * .12]); c.lineDashOffset = -time * ts * .35;
    c.strokeStyle = A(col, .78); c.lineWidth = Math.max(1.5, ts * .045);
    ellPath(x, y, R, Ry); c.stroke(); c.setLineDash([]);
  }
  c.restore();
}

// Persistent ground-zone after-effects — OVER-UNIT aerial layer (snowstorms, flames, storm clouds & lightning, miasma, 3D domes, embers)
function drawZoneAirFx(c, e, time, ts) {
  const age = time - e.t;
  if (age < 0 || age > e.dur) return;
  const x = e.x * ts, y = e.y * ts, R = e.r * ts, Ry = R * .72;
  const fade = Math.min(1, age / .3, (e.dur - age) / .55);
  const col = e.c || "#ffffff", k = zoneVisualKind(e);
  const seed = Math.round(e.x * 37 + e.y * 53 + e.t * 17);
  const rnd = (i, s) => hash(seed + i * 19, s * 23, 17);
  const A = (hex, al) => hexA(hex, Math.max(0, Math.min(1, al)));

  c.save();
  c.globalAlpha = fade;
  c.lineCap = "round";

  if (k === "blizzard") {
    // 1. Swirling translucent icy wind-gust ribbons
    c.save(); c.globalCompositeOperation = "lighter";
    for (let i = 0; i < 6; i++) {
      const ph = (time * .8 + i * .166) % 1;
      const gx = x + (1 - ph * 2) * R * .75, gy = y + (rnd(i, 1) - .5) * Ry * 1.15 - ts * (.2 + .5 * rnd(i, 2));
      const wa = Math.sin(ph * Math.PI) * .48;
      c.strokeStyle = A("#e8faff", wa); c.lineWidth = Math.max(1.8, ts * .065);
      c.beginPath();
      c.moveTo(gx + ts * .8, gy - ts * .26);
      c.quadraticCurveTo(gx, gy + ts * .14, gx - ts * .8, gy - ts * .06);
      c.stroke();
    }
    c.restore();
    // 2. Driving diagonal snow & ice-shard streaks whipping across the blizzard radius
    const nFlakes = 44;
    for (let i = 0; i < nFlakes; i++) {
      const spd = .95 + rnd(i, 3) * .9;
      const ph = (time * spd + rnd(i, 4)) % 1;
      const ang = rnd(i, 5) * Math.PI * 2, rad = Math.sqrt(rnd(i, 6)) * .94;
      const lx = x + Math.cos(ang) * R * rad, ly = y + Math.sin(ang) * Ry * rad; // landing spot
      const dropH = ts * (1.7 + rnd(i, 7) * 1.4), driftX = dropH * .5;
      const px = lx + driftX * (1 - ph), py = ly - dropH * (1 - ph);
      const vis = Math.min(1, ph * 5, (1 - ph) * 5);
      if (i % 2 === 0) {
        // Crisp ice shard streak
        const tail = ts * (.34 + rnd(i, 8) * .18);
        c.strokeStyle = A("#8fd8ff", .78 * vis); c.lineWidth = Math.max(2, ts * .065);
        c.beginPath(); c.moveTo(px + tail * .5, py - tail); c.lineTo(px, py); c.stroke();
        c.strokeStyle = A("#ffffff", .95 * vis); c.lineWidth = Math.max(1.2, ts * .03);
        c.beginPath(); c.moveTo(px + tail * .28, py - tail * .56); c.lineTo(px, py); c.stroke();
      } else {
        // Wind-blown pixel snowflake
        const sz = Math.max(2.5, ts * (i % 3 ? .105 : .08));
        c.fillStyle = A(i % 3 ? "#ffffff" : "#d4f2ff", .92 * vis);
        c.fillRect(Math.round(px - sz / 2), Math.round(py - sz / 2), Math.round(sz), Math.round(sz));
      }
      // Crisp tiny frost-puff ring right as a shard impacts the ground
      if (ph > .82) {
        const ip = (ph - .82) / .18;
        c.strokeStyle = A("#eefaff", .72 * (1 - ip)); c.lineWidth = Math.max(1.2, ts * .03);
        c.beginPath(); c.ellipse(lx, ly, ts * (.08 + .18 * ip), ts * (.05 + .13 * ip), 0, 0, Math.PI * 2); c.stroke();
      }
    }
  } else if (k === "fire") {
    // 1. Soft rising dark smoke wisps curling above the crater
    for (let i = 0; i < 6; i++) {
      const ph = (time * (.42 + rnd(i, 1) * .22) + rnd(i, 2)) % 1;
      const a = rnd(i, 3) * Math.PI * 2, d = Math.sqrt(rnd(i, 4)) * .68;
      const sx = x + Math.cos(a) * R * d + Math.sin(time * 2 + i) * ts * .14;
      const sy = y + Math.sin(a) * Ry * d - ts * (.25 + ph * 1.45);
      const sr = ts * (.18 + ph * .34);
      c.fillStyle = A("#2a201c", .32 * Math.sin(ph * Math.PI));
      c.beginPath(); c.arc(sx, sy, sr, 0, Math.PI * 2); c.fill();
    }
    // 2. Flickering layered flame tongues dancing across the burning ground
    c.save(); c.globalCompositeOperation = "lighter";
    for (let i = 0; i < 12; i++) {
      const a = i * 2.399 + rnd(i, 5) * .4, d = Math.sqrt((i + .5) / 12) * .84;
      const fx = x + Math.cos(a) * R * d, fy = y + Math.sin(a) * Ry * d;
      const flick = .68 + .32 * Math.sin(time * (11 + (i % 4) * 2.3) + i * 1.9);
      const sway = Math.sin(time * 8 + i * 1.5) * ts * .08;
      const fh = ts * (.48 + .34 * rnd(i, 6)) * flick, fw = ts * (.16 + .07 * rnd(i, 7));
      // Outer orange-red flame
      c.fillStyle = A("#ff4c12", .68);
      c.beginPath(); c.moveTo(fx - fw, fy); c.quadraticCurveTo(fx - fw * .4, fy - fh * .6, fx + sway, fy - fh); c.quadraticCurveTo(fx + fw * .4, fy - fh * .6, fx + fw, fy); c.closePath(); c.fill();
      // Mid golden-amber flame
      c.fillStyle = A("#ffa828", .8);
      c.beginPath(); c.moveTo(fx - fw * .62, fy); c.quadraticCurveTo(fx - fw * .2, fy - fh * .45, fx + sway * .7, fy - fh * .72); c.quadraticCurveTo(fx + fw * .2, fy - fh * .45, fx + fw * .62, fy); c.closePath(); c.fill();
      // Bright yellow-white core
      c.fillStyle = A("#fff5be", .88);
      c.beginPath(); c.ellipse(fx + sway * .25, fy - fh * .18, fw * .32, fh * .22, 0, 0, Math.PI * 2); c.fill();
    }
    // 3. Rising glowing embers
    for (let i = 0; i < 16; i++) {
      const ph = (time * (.72 + rnd(i, 8) * .55) + rnd(i, 9)) % 1;
      const a = rnd(i, 10) * Math.PI * 2, d = Math.sqrt(rnd(i, 11)) * .88;
      const ex = x + Math.cos(a) * R * d + Math.sin(time * 5 + i * 2) * ts * .16;
      const ey = y + Math.sin(a) * Ry * d - ph * ts * 1.9;
      const sz = Math.max(2, ts * (.085 * (1 - ph * .55)));
      c.fillStyle = A(i % 3 === 0 ? "#fff4b8" : i % 2 ? "#ffae2b" : "#ff5a1a", .92 * (1 - ph));
      c.fillRect(Math.round(ex - sz / 2), Math.round(ey - sz / 2), Math.round(sz), Math.round(sz));
    }
    c.restore();
  } else if (k === "storm") {
    // 1. Periodic jagged lightning bolts striking from hovering tempest cloud into the zone
    const cloudY = y - ts * 1.85;
    let flash = 0;
    for (let slot = 0; slot < 2; slot++) {
      const period = .72, cyc = time / period + slot * .5;
      const idx = Math.floor(cyc), local = cyc - idx;
      if (local < .28) {
        const bf = 1 - local / .28;
        flash = Math.max(flash, bf);
        const a = hash(seed + idx * 31, slot + 1, 19) * Math.PI * 2;
        const d = Math.sqrt(hash(seed + idx * 37, slot + 3, 23)) * .8;
        const tx = x + Math.cos(a) * R * d, ty = y + Math.sin(a) * Ry * d;
        const sx = x + (tx - x) * .32, sy = cloudY + ts * .18;
        const pts = [[sx, sy]];
        for (let s = 1; s < 6; s++) {
          const u = s / 6, j = (hash(idx * 13 + s, slot * 7 + Math.floor(local * 24), 29) - .5) * ts * .58;
          pts.push([sx + (tx - sx) * u + j, sy + (ty - sy) * u]);
        }
        pts.push([tx, ty]);
        c.save(); c.globalCompositeOperation = "lighter";
        const trace = () => { c.beginPath(); c.moveTo(pts[0][0], pts[0][1]); for (let s = 1; s < pts.length; s++) c.lineTo(pts[s][0], pts[s][1]); c.stroke(); };
        c.strokeStyle = A("#68b8ff", .85 * bf); c.lineWidth = Math.max(2.5, ts * .13 * bf); trace();
        c.strokeStyle = A("#ffffff", .98 * bf); c.lineWidth = Math.max(1.2, ts * .048 * bf); trace();
        // Ground impact flash ring
        const rg = c.createRadialGradient(tx, ty, 0, tx, ty, ts * .65);
        rg.addColorStop(0, A("#ffffff", .85 * bf)); rg.addColorStop(.5, A("#7ec8ff", .45 * bf)); rg.addColorStop(1, A("#7ec8ff", 0));
        c.fillStyle = rg; c.beginPath(); c.ellipse(tx, ty, ts * .65, ts * .46, 0, 0, Math.PI * 2); c.fill();
        c.restore();
      }
    }
    // 2. Hovering dark storm cloud cluster with electric under-lighting
    const cloudPuffs = [[-.82, .08, .54], [.82, .06, .56], [-.4, -.16, .66], [.42, -.14, .64], [0, -.26, .74]];
    const drift = Math.sin(time * 1.6) * ts * .14;
    cloudPuffs.forEach(([ox, oy, rr], i) => {
      const px = x + ox * R * .48 + drift, py = cloudY + oy * ts * .75, rad = ts * rr * .9;
      c.fillStyle = A(i % 2 ? "#252f46" : "#344260", .78);
      c.beginPath(); c.ellipse(px, py, rad * 1.18, rad * .72, 0, 0, Math.PI * 2); c.fill();
      // Electric blue underside flash when lightning strikes
      c.fillStyle = A("#88ceff", .14 + .42 * flash);
      c.beginPath(); c.ellipse(px, py + rad * .24, rad * .86, rad * .36, 0, 0, Math.PI * 2); c.fill();
    });
    // 3. Swirling electric static sparks
    c.save(); c.globalCompositeOperation = "lighter";
    for (let i = 0; i < 12; i++) {
      const a = i * .52 + time * (2.2 + (i % 3) * .4), rr = R * (.22 + .72 * ((i * .29 + time * .18) % 1));
      const sx = x + Math.cos(a) * rr, sy = y + Math.sin(a) * rr * .72 - ts * (.15 + .35 * Math.abs(Math.sin(time * 3 + i)));
      const sz = Math.max(2, ts * .07);
      c.fillStyle = A(i % 2 ? "#ffffff" : "#8fd8ff", .82);
      c.fillRect(Math.round(sx - sz / 2), Math.round(sy - sz / 2), Math.round(sz), Math.round(sz));
    }
    c.restore();
  } else if (k === "poison") {
    // 1. Billowing translucent toxic miasma clouds churning gently across the zone (high contrast against green turf)
    const nPuffs = e.r >= 1.7 ? 10 : 5;
    for (let i = 0; i < nPuffs; i++) {
      const a = i * (Math.PI * 2 / nPuffs) + time * (.35 + (i % 2 ? .18 : -.12));
      const d = R * (.22 + .52 * rnd(i, 1));
      const px = x + Math.cos(a) * d, py = y + Math.sin(a) * d * .72 - ts * (.2 + .12 * Math.sin(time * 2.5 + i));
      const pr = ts * (.42 + .24 * rnd(i, 2)) * (e.r >= 1.7 ? 1.2 : .75);
      const pg = c.createRadialGradient(px, py, pr * .08, px, py, pr);
      pg.addColorStop(0, A(i % 2 ? "#b4ff62" : "#7ee838", .48));
      pg.addColorStop(.55, A("#2d7a16", .36));
      pg.addColorStop(1, A("#14380a", 0));
      c.fillStyle = pg; c.beginPath(); c.ellipse(px, py, pr * 1.18, pr * .84, 0, 0, Math.PI * 2); c.fill();
    }
    // 2. Rising neon-green poison bubbles with bright specular dot
    const nBub = e.r >= 1.7 ? 12 : 7;
    for (let i = 0; i < nBub; i++) {
      const ph = (time * (.58 + rnd(i, 3) * .35) + rnd(i, 4)) % 1;
      const a = rnd(i, 5) * Math.PI * 2, d = Math.sqrt(rnd(i, 6)) * .82;
      const bx = x + Math.cos(a) * R * d + Math.sin(time * 4 + i) * ts * .08;
      const by = y + Math.sin(a) * Ry * d - ph * ts * 1.15;
      const br = ts * (.06 + .055 * rnd(i, 7)) * (1 - ph * .3);
      const ba = Math.sin(ph * Math.PI);
      c.fillStyle = A("#9ef564", .58 * ba); c.beginPath(); c.arc(bx, by, br, 0, Math.PI * 2); c.fill();
      c.strokeStyle = A("#dcffb0", .82 * ba); c.lineWidth = Math.max(1, ts * .022); c.stroke();
      c.fillStyle = A("#ffffff", .85 * ba); c.fillRect(bx - br * .35, by - br * .4, Math.max(1.2, br * .45), Math.max(1.2, br * .45));
    }
  } else if (k === "warp") {
    // Subtle rising temporal sparkles & curved chronomancy shimmer arcs (keeps 5-tile fight crystal clear)
    c.save(); c.globalCompositeOperation = "lighter";
    for (let i = 0; i < 14; i++) {
      const ph = (time * (.55 + rnd(i, 1) * .35) + rnd(i, 2)) % 1;
      const a = rnd(i, 3) * Math.PI * 2 - time * .35, d = Math.sqrt(rnd(i, 4)) * .92;
      const sx = x + Math.cos(a) * R * d, sy = y + Math.sin(a) * Ry * d - ph * ts * 1.1;
      const sz = Math.max(2, ts * .075 * Math.sin(ph * Math.PI));
      c.fillStyle = A(i % 2 ? "#ffffff" : "#d4b4ff", .82 * Math.sin(ph * Math.PI));
      c.fillRect(Math.round(sx - sz / 2), Math.round(sy - sz / 2), Math.round(sz), Math.round(sz));
    }
    c.restore();
  } else if (k === "dome") {
    // 3D translucent protective hemisphere dome (Fortress Wall blue / Divine Sanctuary gold) + meridian ribs + shimmer + healing motes
    const isGold = col === "#ffe082" || col === "#ffd34d";
    const hiCol = isGold ? "#fff8d6" : "#e8f6ff";
    const midCol = isGold ? "#ffd34d" : "#7fb2ff";
    const domeH = R * .88;
    c.save(); c.globalCompositeOperation = "lighter";
    // Translucent hemisphere dome shell (clearer center, luminous curved rim)
    const dg = c.createRadialGradient(x, y - domeH * .38, R * .12, x, y, R);
    dg.addColorStop(0, A(hiCol, .06));
    dg.addColorStop(.68, A(midCol, .12));
    dg.addColorStop(.92, A(hiCol, .28));
    dg.addColorStop(1, A(midCol, .36));
    c.fillStyle = dg;
    c.beginPath();
    c.ellipse(x, y, R, domeH, 0, Math.PI, 0);
    c.ellipse(x, y, R, Ry * .55, 0, 0, Math.PI);
    c.closePath(); c.fill();
    // Curved meridian barrier ribs
    for (const rx of [.36, .72]) {
      c.strokeStyle = A(midCol, .34); c.lineWidth = Math.max(1.2, ts * .032);
      c.beginPath(); c.ellipse(x, y, R * rx, domeH, 0, Math.PI, 0); c.stroke();
    }
    // Luminous dome arch outline
    c.strokeStyle = A(hiCol, .78); c.lineWidth = Math.max(1.8, ts * .055);
    c.beginPath(); c.ellipse(x, y, R, domeH, 0, Math.PI, 0); c.stroke();
    // Sweeping specular energy shimmer across the dome arch
    const shA = Math.PI + ((time * .75) % 1) * Math.PI;
    c.strokeStyle = A("#ffffff", .75); c.lineWidth = Math.max(2, ts * .065);
    c.beginPath(); c.ellipse(x, y, R, domeH, 0, Math.max(Math.PI, shA - .25), Math.min(Math.PI * 2, shA + .25)); c.stroke();
    // Rising protective / healing motes inside the dome
    for (let i = 0; i < 12; i++) {
      const ph = (time * (.65 + rnd(i, 1) * .3) + rnd(i, 2)) % 1;
      const a = rnd(i, 3) * Math.PI * 2, d = Math.sqrt(rnd(i, 4)) * .8;
      const mx = x + Math.cos(a) * R * d, my = y + Math.sin(a) * Ry * .5 * d - ph * domeH * .82;
      const sz = Math.max(2, ts * .075);
      c.fillStyle = A(i % 2 ? "#ffffff" : hiCol, .85 * Math.sin(ph * Math.PI));
      c.fillRect(Math.round(mx - sz / 2), Math.round(my - sz / 2), Math.round(sz), Math.round(sz));
    }
    c.restore();
  } else if (k === "crater" || k === "consec") {
    // Rising sacred golden embers & flickering holy flame wisps
    c.save(); c.globalCompositeOperation = "lighter";
    const nf = k === "crater" ? 8 : 6;
    for (let i = 0; i < nf; i++) {
      const a = i * (Math.PI * 2 / nf) + time * .3, rr = R * (.52 + .28 * rnd(i, 1));
      const fx = x + Math.cos(a) * rr, fy = y + Math.sin(a) * rr * .72;
      const fh = ts * (.36 + .24 * Math.abs(Math.sin(time * 7 + i * 1.4)));
      const fg = c.createRadialGradient(fx, fy - fh * .35, 0, fx, fy - fh * .35, fh * .65);
      fg.addColorStop(0, A("#fffbe0", .78)); fg.addColorStop(.5, A("#ffd34d", .5)); fg.addColorStop(1, A("#ff9a2a", 0));
      c.fillStyle = fg; c.beginPath(); c.ellipse(fx, fy - fh * .35, ts * .15, fh * .55, 0, 0, Math.PI * 2); c.fill();
    }
    for (let i = 0; i < 12; i++) {
      const ph = (time * (.7 + rnd(i, 2) * .4) + rnd(i, 3)) % 1;
      const a = rnd(i, 4) * Math.PI * 2, d = Math.sqrt(rnd(i, 5)) * .88;
      const sx = x + Math.cos(a) * R * d, sy = y + Math.sin(a) * Ry * d - ph * ts * 1.5;
      const sz = Math.max(2, ts * .08 * (1 - ph * .4));
      c.fillStyle = A(i % 2 ? "#ffffff" : "#ffe066", .9 * (1 - ph));
      c.fillRect(Math.round(sx - sz / 2), Math.round(sy - sz / 2), Math.round(sz), Math.round(sz));
    }
    c.restore();
  } else if (k === "banner") {
    // Planted war banner pole + waving cloth pennant + tiny rising gold buff motes
    c.strokeStyle = "#3a2210"; c.lineWidth = Math.max(2.5, ts * .09);
    c.beginPath(); c.moveTo(x, y); c.lineTo(x, y - ts * 1.05); c.stroke();
    c.strokeStyle = "#8a5a2b"; c.lineWidth = Math.max(1.5, ts * .05);
    c.beginPath(); c.moveTo(x, y); c.lineTo(x, y - ts * 1.05); c.stroke();
    const wave = Math.sin(time * 6) * ts * .07;
    c.fillStyle = col; c.strokeStyle = "#3a2210"; c.lineWidth = Math.max(1, ts * .03);
    c.beginPath(); c.moveTo(x, y - ts * 1.02); c.lineTo(x + ts * .58 + wave, y - ts * .84 + wave * .4); c.lineTo(x, y - ts * .62); c.closePath(); c.fill(); c.stroke();
    for (let i = 0; i < 4; i++) {
      const ph = (time * .8 + i * .25) % 1;
      const mx = x + (rnd(i, 1) - .5) * ts * .7, my = y - ph * ts * 1.1;
      c.fillStyle = A("#ffe68a", .8 * (1 - ph));
      c.fillRect(Math.round(mx - 1.5), Math.round(my - 1.5), 3, 3);
    }
  }
  c.restore();
}

// Lingering hero-attached ultimate auras while self-buff / transformation ultimates are active (Avatar of War, Holy Fire, Abomination, Rallying Charge)
function drawHeroUltAura(c, kind, x, y, ts, time, fade, Rtiles) {
  if (fade <= 0) return;
  const A = (hex, al) => hexA(hex, Math.max(0, Math.min(1, al)));
  const R = (Rtiles || 1.1) * ts, Ry = R * .72;
  c.save();
  c.globalAlpha = fade;
  c.globalCompositeOperation = "lighter";

  if (kind === "avatar") {
    // Avatar of War: blazing crimson-gold battle aura + flickering flame tongues + rising embers
    const pu = .5 + .5 * Math.sin(time * 9);
    const g = c.createRadialGradient(x, y - ts * .2, 0, x, y - ts * .2, R * 1.25);
    g.addColorStop(0, A("#ffe082", .4 + .14 * pu)); g.addColorStop(.52, A("#ff4c14", .36)); g.addColorStop(1, A("#c41c0c", 0));
    c.fillStyle = g; c.beginPath(); c.ellipse(x, y - ts * .1, R * 1.18, Ry * 1.15, 0, 0, Math.PI * 2); c.fill();
    c.strokeStyle = A("#ff8a2a", .8 + .18 * pu); c.lineWidth = Math.max(1.8, ts * .055);
    c.beginPath(); c.ellipse(x, y, R * .92, Ry * .62, 0, 0, Math.PI * 2); c.stroke();
    // 6 flickering crimson-gold flames ringing the enlarged Warrior
    for (let i = 0; i < 6; i++) {
      const a = i * Math.PI / 3 + time * 1.1;
      const fx = x + Math.cos(a) * R * .72, fy = y + Math.sin(a) * Ry * .48;
      const fh = ts * (.48 + .22 * Math.abs(Math.sin(time * 10 + i * 1.7))), fw = ts * .17;
      const sway = Math.sin(time * 9 + i) * ts * .06;
      c.fillStyle = A("#ff3c12", .75);
      c.beginPath(); c.moveTo(fx - fw, fy); c.quadraticCurveTo(fx - fw * .4, fy - fh * .55, fx + sway, fy - fh); c.quadraticCurveTo(fx + fw * .4, fy - fh * .55, fx + fw, fy); c.closePath(); c.fill();
      c.fillStyle = A("#ffd34d", .85);
      c.beginPath(); c.moveTo(fx - fw * .52, fy); c.quadraticCurveTo(fx, fy - fh * .45, fx + sway * .7, fy - fh * .68); c.quadraticCurveTo(fx + fw * .52, fy - fh * .45, fx + fw * .52, fy); c.closePath(); c.fill();
    }
    for (let i = 0; i < 10; i++) {
      const ph = (time * 1.2 + i * .1) % 1, a = i * .628 + time * 2.6;
      const sx = x + Math.cos(a) * R * .78, sy = y + Math.sin(a) * Ry * .48 - ph * ts * 1.35;
      const sz = Math.max(2.5, ts * .09 * (1 - ph * .5));
      c.fillStyle = A(i % 2 ? "#fff0a8" : "#ff6a22", .92 * (1 - ph));
      c.fillRect(Math.round(sx - sz / 2), Math.round(sy - sz / 2), Math.round(sz), Math.round(sz));
    }
  } else if (kind === "holyfire") {
    // Eruption of Holy Fire: radiant golden sun-ring + 8 orbiting sacred flame plumes + rising holy sparks
    const pu = .5 + .5 * Math.sin(time * 5.5);
    const g = c.createRadialGradient(x, y, R * .1, x, y, R);
    g.addColorStop(0, A("#fff4b8", .14)); g.addColorStop(.72, A("#ffb830", .14 + .06 * pu)); g.addColorStop(1, A("#ff7a1a", 0));
    c.fillStyle = g; c.beginPath(); c.ellipse(x, y, R, Ry, 0, 0, Math.PI * 2); c.fill();
    c.strokeStyle = A("#ffe066", .62 + .2 * pu); c.lineWidth = Math.max(1.5, ts * .05);
    c.beginPath(); c.ellipse(x, y, R * .96, Ry * .96, 0, 0, Math.PI * 2); c.stroke();
    for (let i = 0; i < 8; i++) {
      const a = i * Math.PI / 4 + time * .9;
      const fx = x + Math.cos(a) * R * .88, fy = y + Math.sin(a) * Ry * .88;
      const fh = ts * (.42 + .22 * Math.abs(Math.sin(time * 8 + i * 1.3)));
      const fg = c.createRadialGradient(fx, fy - fh * .35, 0, fx, fy - fh * .35, fh * .62);
      fg.addColorStop(0, A("#fffbe0", .82)); fg.addColorStop(.5, A("#ffb830", .55)); fg.addColorStop(1, A("#ff5a1a", 0));
      c.fillStyle = fg; c.beginPath(); c.ellipse(fx, fy - fh * .35, ts * .17, fh * .58, 0, 0, Math.PI * 2); c.fill();
    }
    for (let i = 0; i < 10; i++) {
      const ph = (time * .9 + i * .1) % 1, a = i * 2.4 + time * .5, rr = R * (.25 + .65 * ((i * .31) % 1));
      const sx = x + Math.cos(a) * rr, sy = y + Math.sin(a) * rr * .72 - ph * ts * 1.4;
      const sz = Math.max(2, ts * .08 * (1 - ph * .4));
      c.fillStyle = A(i % 2 ? "#ffffff" : "#ffd34d", .88 * (1 - ph));
      c.fillRect(Math.round(sx - sz / 2), Math.round(sy - sz / 2), Math.round(sz), Math.round(sz));
    }
  } else if (kind === "abom") {
    // Abomination Form: churning toxic green Rot aura ring + rising plague spores
    const pu = .5 + .5 * Math.sin(time * 5);
    const g = c.createRadialGradient(x, y, R * .15, x, y, R);
    g.addColorStop(0, A("#7ad84a", .2)); g.addColorStop(.7, A("#4ca828", .16 + .06 * pu)); g.addColorStop(1, A("#2a6814", 0));
    c.fillStyle = g; c.beginPath(); c.ellipse(x, y, R, Ry, 0, 0, Math.PI * 2); c.fill();
    c.strokeStyle = A("#9ef564", .58 + .2 * pu); c.lineWidth = Math.max(1.5, ts * .045);
    c.setLineDash([ts * .18, ts * .12]); c.lineDashOffset = -time * ts * .45;
    c.beginPath(); c.ellipse(x, y, R * .95, Ry * .95, 0, 0, Math.PI * 2); c.stroke(); c.setLineDash([]);
    for (let i = 0; i < 8; i++) {
      const ph = (time * .85 + i * .125) % 1, a = i * .785 - time * 1.1;
      const rr = R * (.3 + .58 * ((i * .37) % 1));
      const bx = x + Math.cos(a) * rr, by = y + Math.sin(a) * rr * .72 - ph * ts * 1.15;
      const br = ts * (.055 + .04 * (i % 2)) * (1 - ph * .35);
      c.fillStyle = A("#b8ff80", .72 * Math.sin(ph * Math.PI));
      c.beginPath(); c.arc(bx, by, br, 0, Math.PI * 2); c.fill();
    }
  } else if (kind === "rally") {
    // Rallying Charge: golden speed aura ring + swirling wind streaks
    const pu = .5 + .5 * Math.sin(time * 7);
    c.strokeStyle = A("#ffd34d", .65 + .2 * pu); c.lineWidth = Math.max(1.5, ts * .045);
    c.beginPath(); c.ellipse(x, y, R * .85, Ry * .55, 0, 0, Math.PI * 2); c.stroke();
    for (let i = 0; i < 4; i++) {
      const a0 = time * 3.8 + i * Math.PI / 2;
      c.strokeStyle = A("#fff3b8", .7); c.lineWidth = Math.max(1.2, ts * .035);
      c.beginPath(); c.ellipse(x, y - ts * .25, R * .7, Ry * .42, 0, a0, a0 + .85); c.stroke();
    }
  } else if (kind === "bladefury") {
    // Blade Fury: whirling crimson-silver crescent blade arcs + evasive dodge shimmer + steel sparks
    const pu = .5 + .5 * Math.sin(time * 12);
    const g = c.createRadialGradient(x, y - ts * .25, 0, x, y - ts * .25, R * 1.1);
    g.addColorStop(0, A("#ff4a7a", .22 + .1 * pu)); g.addColorStop(.65, A("#b02a5a", .16)); g.addColorStop(1, A("#b02a5a", 0));
    c.fillStyle = g; c.beginPath(); c.ellipse(x, y - ts * .2, R * 1.05, Ry * 1.05, 0, 0, Math.PI * 2); c.fill();
    // Evasive dodge shimmer ring at feet
    c.strokeStyle = A("#ff8ab0", .65 + .2 * pu); c.lineWidth = Math.max(1.5, ts * .042);
    c.setLineDash([ts * .14, ts * .1]); c.lineDashOffset = -time * ts * 1.6;
    c.beginPath(); c.ellipse(x, y, R * .88, Ry * .55, 0, 0, Math.PI * 2); c.stroke(); c.setLineDash([]);
    // 3 rapidly spinning crescent blade arcs at staggered heights
    for (let i = 0; i < 3; i++) {
      const a0 = time * (9.5 + i * 1.4) + i * 2.094, span = 1.45;
      const by = y - ts * (.18 + i * .22), rx = R * (.76 + i * .1), ry = Ry * (.46 + i * .06);
      c.strokeStyle = A("#e0306a", .75); c.lineWidth = Math.max(2.5, ts * .095);
      c.beginPath(); c.ellipse(x, by, rx, ry, 0, a0, a0 + span); c.stroke();
      c.strokeStyle = A("#ffffff", .95); c.lineWidth = Math.max(1.2, ts * .038);
      c.beginPath(); c.ellipse(x, by, rx, ry, 0, a0 + span * .35, a0 + span); c.stroke();
    }
    // Rapid steel-crimson sparks flicking off the spinning blades
    for (let i = 0; i < 8; i++) {
      const ph = (time * 2.1 + i * .125) % 1, a = i * .785 + time * 4.5;
      const sx = x + Math.cos(a) * R * (.55 + .5 * ph), sy = y - ts * .3 + Math.sin(a) * Ry * (.4 + .35 * ph);
      const sz = Math.max(2, ts * .075 * (1 - ph * .4));
      c.fillStyle = A(i % 2 ? "#ffffff" : "#ff5a8a", .92 * (1 - ph));
      c.fillRect(Math.round(sx - sz / 2), Math.round(sy - sz / 2), Math.round(sz), Math.round(sz));
    }
  }
  c.restore();
}

// Dragon-Slayer Shot: blazing golden-crimson rail beam with muzzle flare, 4 sonic shockwave rings, Mach arrowhead, and fiery sparks
function drawDragonSlayerFx(c, e, age, ts) {
  const dur = .58;
  if (age < 0 || age > dur) return;
  const p = age / dur, fade = p < .42 ? 1 : Math.max(0, 1 - (p - .42) / .58);
  const x1 = e.x1 * ts, y1 = e.y1 * ts, x2 = e.x2 * ts, y2 = e.y2 * ts;
  const dx = x2 - x1, dy = y2 - y1, L = Math.hypot(dx, dy) || 1, ang = Math.atan2(dy, dx);
  const nx = -dy / L, ny = dx / L;
  const headP = Math.min(1, p * 3.4), tailP = p < .38 ? 0 : Math.min(.75, (p - .38) / .62 * .75);
  const hx = x1 + dx * headP, hy = y1 + dy * headP, tx0 = x1 + dx * tailP, ty0 = y1 + dy * tailP;
  const A = (hex, al) => hexA(hex, Math.max(0, Math.min(1, al)));
  const rnd = (i, s) => hash(Math.round(e.x1 * 41) + i * 17, Math.round(e.y2 * 37) + s * 13, 43);

  c.save();
  c.globalCompositeOperation = "lighter";
  c.lineCap = "round";

  // 1. Fiery bow-release muzzle flare at the Sniper
  if (age < .26) {
    const mf = 1 - age / .26;
    const mg = c.createRadialGradient(x1, y1, 0, x1, y1, ts * (.55 + .4 * (1 - mf)));
    mg.addColorStop(0, A("#ffffff", .95 * mf)); mg.addColorStop(.4, A("#ffd34d", .75 * mf)); mg.addColorStop(1, A("#ff4c14", 0));
    c.fillStyle = mg; c.beginPath(); c.arc(x1, y1, ts * (.55 + .4 * (1 - mf)), 0, Math.PI * 2); c.fill();
    c.save(); c.translate(x1, y1); c.rotate(ang);
    c.strokeStyle = A("#ffe69a", .88 * mf); c.lineWidth = Math.max(1.5, ts * .055 * mf);
    c.beginPath(); c.ellipse(ts * .1, 0, ts * .09, ts * (.2 + .34 * (1 - mf)), 0, 0, Math.PI * 2); c.stroke();
    c.restore();
  }

  // 2. Layered blazing dragon-piercing rail beam (crimson-orange outer halo -> gold mid -> white-hot core)
  const trace = () => { c.beginPath(); c.moveTo(tx0, ty0); c.lineTo(hx, hy); c.stroke(); };
  c.strokeStyle = A("#ff4814", .48 * fade); c.lineWidth = Math.max(5, ts * .46 * fade); trace();
  c.strokeStyle = A("#ff9c24", .72 * fade); c.lineWidth = Math.max(3.5, ts * .26 * fade); trace();
  c.strokeStyle = A("#ffe682", .9 * fade); c.lineWidth = Math.max(2.5, ts * .14 * fade); trace();
  c.strokeStyle = A("#ffffff", .98 * fade); c.lineWidth = Math.max(1.5, ts * .065 * fade); trace();

  // 3. Four expanding sonic shockwave rings along the bolt trajectory
  for (let i = 0; i < 4; i++) {
    const cp = .2 + i * .22, hitAt = (cp / 3.4) * dur, rAge = age - hitAt;
    if (rAge <= 0 || rAge >= .36) continue;
    const rf = 1 - rAge / .36, rx = x1 + dx * cp, ry = y1 + dy * cp;
    c.save(); c.translate(rx, ry); c.rotate(ang);
    c.strokeStyle = A(i % 2 ? "#ffd34d" : "#ff7a22", .88 * rf); c.lineWidth = Math.max(1.5, ts * .06 * rf);
    c.beginPath(); c.ellipse(0, 0, ts * (.07 + .07 * (1 - rf)), ts * (.18 + .42 * (1 - rf)), 0, 0, Math.PI * 2); c.stroke();
    c.strokeStyle = A("#ffffff", .85 * rf); c.lineWidth = Math.max(1, ts * .025 * rf);
    c.beginPath(); c.ellipse(0, 0, ts * (.05 + .05 * (1 - rf)), ts * (.12 + .32 * (1 - rf)), 0, 0, Math.PI * 2); c.stroke();
    c.restore();
  }

  // 4. Swept-back golden-crimson Mach arrowhead & glow at the leading tip
  if (headP < 1 || p < .6) {
    const tf = headP < 1 ? 1 : Math.max(0, 1 - (p - .29) / .31);
    const tg = c.createRadialGradient(hx, hy, 0, hx, hy, ts * .52);
    tg.addColorStop(0, A("#ffffff", .95 * tf)); tg.addColorStop(.45, A("#ffd34d", .7 * tf)); tg.addColorStop(1, A("#ff4814", 0));
    c.fillStyle = tg; c.beginPath(); c.arc(hx, hy, ts * .52, 0, Math.PI * 2); c.fill();
    c.save(); c.translate(hx, hy); c.rotate(ang);
    c.fillStyle = A("#ffffff", tf);
    c.beginPath(); c.moveTo(ts * .4, 0); c.lineTo(-ts * .1, -ts * .18); c.lineTo(0, 0); c.lineTo(-ts * .1, ts * .18); c.closePath(); c.fill();
    c.strokeStyle = A("#ff8a24", .92 * tf); c.lineWidth = Math.max(1.8, ts * .055);
    c.beginPath(); c.moveTo(-ts * .22, -ts * .28); c.lineTo(ts * .32, 0); c.lineTo(-ts * .22, ts * .28); c.stroke();
    c.restore();
  }

  // 5. Crackling fiery embers drifting off the beam
  for (let i = 0; i < 14; i++) {
    const sp = tailP + (headP - tailP) * ((i + .5) / 14);
    const drift = (rnd(i, 1) - .5) * ts * (.28 + p * .62);
    const sx = x1 + dx * sp + nx * drift, sy = y1 + dy * sp + ny * drift - p * ts * .18;
    const sz = Math.max(2, ts * (.09 * fade + .02));
    c.fillStyle = A(i % 3 === 0 ? "#ffffff" : i % 2 ? "#ffd34d" : "#ff5a1a", .92 * fade);
    c.fillRect(Math.round(sx - sz / 2), Math.round(sy - sz / 2), Math.round(sz), Math.round(sz));
  }
  c.restore();
}

// Abomination Form expiry blast: toxic plague detonation with chartreuse flash, double shockwave, billowing miasma, and flying spores
function drawAbomBlastFx(c, e, age, ts) {
  const dur = e.dur || .7, p = Math.min(1, age / dur), fade = 1 - p, ease = 1 - (1 - p) * (1 - p);
  const x = e.x * ts, y = e.y * ts, R = (e.r || 2.4) * ts, Ry = R * .72;
  const A = (hex, al) => hexA(hex, Math.max(0, Math.min(1, al)));
  const rnd = (i, s) => hash(Math.round(e.x * 31) + i * 19, Math.round(e.y * 29) + s * 11, 59);

  c.save();
  // Dark toxic splat underneath
  const sg = c.createRadialGradient(x, y, 0, x, y, R * ease);
  sg.addColorStop(0, A("#1e4a10", .48 * fade)); sg.addColorStop(.7, A("#3a8a1e", .28 * fade)); sg.addColorStop(1, A("#1e4a10", 0));
  c.fillStyle = sg; c.beginPath(); c.ellipse(x, y, R * ease, Ry * ease, 0, 0, Math.PI * 2); c.fill();

  // Billowing toxic explosion clouds
  for (let i = 0; i < 8; i++) {
    const a = i * Math.PI / 4 + rnd(i, 1) * .35, d = R * (.18 + .58 * ease) * (.7 + .3 * rnd(i, 2));
    const px = x + Math.cos(a) * d, py = y + Math.sin(a) * d * .72 - p * ts * .45;
    const pr = ts * (.32 + .24 * ease);
    c.fillStyle = A(i % 2 ? "#6ee838" : "#3a9a1e", .5 * fade);
    c.beginPath(); c.arc(px, py, pr, 0, Math.PI * 2); c.fill();
  }

  c.globalCompositeOperation = "lighter";
  // Initial bright chartreuse flash
  if (p < .32) {
    const ff = 1 - p / .32;
    const fg = c.createRadialGradient(x, y, 0, x, y, R * .85);
    fg.addColorStop(0, A("#eeffca", .92 * ff)); fg.addColorStop(.5, A("#8ef54a", .6 * ff)); fg.addColorStop(1, A("#4ab820", 0));
    c.fillStyle = fg; c.beginPath(); c.ellipse(x, y, R * .85, Ry * .85, 0, 0, Math.PI * 2); c.fill();
  }
  // Expanding double plague shockwave rings
  c.strokeStyle = A("#c8ff80", .95 * fade); c.lineWidth = Math.max(2, ts * .1 * fade);
  c.beginPath(); c.ellipse(x, y, R * ease, Ry * ease, 0, 0, Math.PI * 2); c.stroke();
  c.strokeStyle = A("#68d838", .75 * fade); c.lineWidth = Math.max(1.5, ts * .055 * fade);
  c.beginPath(); c.ellipse(x, y, R * .68 * ease, Ry * .68 * ease, 0, 0, Math.PI * 2); c.stroke();
  // Flying toxic droplets & spores
  for (let i = 0; i < 14; i++) {
    const a = rnd(i, 3) * Math.PI * 2, d = R * (.25 + .9 * ease) * (.6 + .45 * rnd(i, 4));
    const sx = x + Math.cos(a) * d, sy = y + Math.sin(a) * d * .72 - Math.sin(p * Math.PI) * ts * .55;
    const sz = Math.max(2, ts * .1 * (1 - p * .45));
    c.fillStyle = A(i % 2 ? "#dcff9a" : "#7ad84a", .92 * fade);
    c.fillRect(Math.round(sx - sz / 2), Math.round(sy - sz / 2), Math.round(sz), Math.round(sz));
  }
  c.restore();
}

// Totem of the Titan periodic stun pulse: golden-emerald seismic shockwave + 8 radiating rune rays + rising sparks
function drawTitanPulseFx(c, e, age, ts) {
  const dur = e.dur || .5, p = Math.min(1, age / dur), fade = 1 - p, ease = 1 - (1 - p) * (1 - p);
  const x = e.x * ts, y = e.y * ts, R = (e.r || 2.5) * ts, Ry = R * .72;
  const A = (hex, al) => hexA(hex, Math.max(0, Math.min(1, al)));

  c.save();
  c.globalCompositeOperation = "lighter";
  c.lineCap = "round";
  // Warm golden-emerald radial pulse fill
  const g = c.createRadialGradient(x, y, R * .15 * ease, x, y, R * ease);
  g.addColorStop(0, A("#fff6b8", .1 * fade));
  g.addColorStop(.72, A("#ffd34d", .24 * fade));
  g.addColorStop(.92, A("#7fe08a", .34 * fade));
  g.addColorStop(1, A("#7fe08a", 0));
  c.fillStyle = g; c.beginPath(); c.ellipse(x, y, R * ease, Ry * ease, 0, 0, Math.PI * 2); c.fill();
  // Double seismic shockwave rings (outer gold, inner emerald)
  c.strokeStyle = A("#ffe682", .95 * fade); c.lineWidth = Math.max(2, ts * .095 * fade);
  c.beginPath(); c.ellipse(x, y, R * ease, Ry * ease, 0, 0, Math.PI * 2); c.stroke();
  c.strokeStyle = A("#7fe08a", .85 * fade); c.lineWidth = Math.max(1.5, ts * .05 * fade);
  c.beginPath(); c.ellipse(x, y, R * .74 * ease, Ry * .74 * ease, 0, 0, Math.PI * 2); c.stroke();
  // 8 golden rune shock rays radiating from the Titan
  for (let i = 0; i < 8; i++) {
    const a = i * Math.PI / 4 + .2, r0 = R * .22 * ease, r1 = R * .92 * ease;
    c.strokeStyle = A(i % 2 ? "#ffffff" : "#ffd34d", .82 * fade); c.lineWidth = Math.max(1.5, ts * .045 * fade);
    c.beginPath();
    c.moveTo(x + Math.cos(a) * r0, y + Math.sin(a) * r0 * .72);
    c.lineTo(x + Math.cos(a) * r1, y + Math.sin(a) * r1 * .72);
    c.stroke();
  }
  // Rising golden-emerald sparks
  for (let i = 0; i < 10; i++) {
    const a = i * .628 + p * .8, rr = R * (.35 + .58 * ease);
    const sx = x + Math.cos(a) * rr, sy = y + Math.sin(a) * rr * .72 - p * ts * .75;
    const sz = Math.max(2, ts * .085 * fade + 1);
    c.fillStyle = A(i % 2 ? "#fff6c4" : "#8eff9a", .92 * fade);
    c.fillRect(Math.round(sx - sz / 2), Math.round(sy - sz / 2), Math.round(sz), Math.round(sz));
  }
  c.restore();
}
