// The daily share card: after a battle, one picture plus a few lines of text for the group chat.
// It shows the day's winner, the biggest upset, any betrayal, the top killer and how the week's standings moved.
// Everything comes from the saved battle (no battle is fought again). The picture goes through the phone's share sheet,
// with the text alongside; where sharing isn't available, the picture is saved and the text copied.

// the story of one battle, as plain facts: { day, winner, team, upset, betrayals, kills, mine, table }
function shareStory(id) {
  const d = reportData(id); if (!d || !d.results || !d.results.length) return null;
  const live = isLive() && id !== "practice", b = live ? LIVE.battles[id] : null, me = live ? LIVE.uid : "you";
  const name = pid => {
    if (pid === me) return MY_NAME && MY_NAME !== "You" ? MY_NAME : "Me";
    if (live) return (LIVE.names[pid] && LIVE.names[pid].name) || "A lord";
    return (d.names && d.names[pid]) || (RIVALS.find(r => r.id === pid) || {}).name || "A lord";
  };
  const colour = pid => live ? teamColour(pid) : pid === "you" ? MY_COLOR : ((RIVALS.find(x => x.id === pid) || {}).color || "#b8322a");
  const cls = pid => { const pl = d.plans && d.plans.find(p => p.pid === pid), r = d.results.find(x => x.pid === pid); return (pl && pl.cls) || (r && r.cls) || null; };
  const lord = pid => ({ pid, name: name(pid), color: colour(pid), cls: cls(pid), me: pid === me });
  const sorted = d.results.slice().sort((a, b) => a.place - b.place || b.points - a.points);
  const out = { day: d.day, winner: lord(sorted[0].pid), team: d.team ? teamOf(sorted[0].pid, b || d, sorted).map(lord) : null, mine: null, upset: null, betrayals: [], hkills: null, ukills: null, table: [] };
  const mine = d.results.find(r => r.pid === me); if (mine) out.mine = { place: mine.place, of: d.results.length, points: mine.points };
  // biggest upset: a lord who came into the day well down the standings and finished in the top three
  const ranks = (b && b.inputs && b.inputs.ranks) || {};
  sorted.filter(r => r.place <= 3 && ranks[r.pid]).forEach(r => { const jump = ranks[r.pid] - r.place; if (jump >= 3 && (!out.upset || jump > out.upset.jump)) out.upset = Object.assign(lord(r.pid), { from: ranks[r.pid], place: r.place, jump }); });
  // betrayals: each lord whose bomb went off, and whom they betrayed (the feuds this battle started)
  const feuds0 = new Set((b && b.inputs && b.inputs.feuds) || []), feudsNew = ((b && b.feuds) || []).filter(k => !feuds0.has(k));
  sorted.filter(r => r.treachery).forEach(r => out.betrayals.push({ by: lord(r.pid), victims: feudsNew.map(k => k.split("|")).filter(p => p.includes(r.pid)).map(p => lord(p[0] === r.pid ? p[1] : p[0])) }));
  const A = d.awards;
  if (A && A.hkills && A.hkills.pid && A.hkills.n) out.hkills = Object.assign(lord(A.hkills.pid), { n: A.hkills.n });
  if (A && A.ukills && A.ukills.pid && A.ukills.n) out.ukills = Object.assign(lord(A.ukills.pid), { n: A.ukills.n });
  const byPid = Object.fromEntries(d.results.map(r => [r.pid, r]));
  const statOf = pid => { const r = byPid[pid] || {}; return { dayPts: r.points || 0, kills: r.kills || 0, deaths: r.deaths || 0, assists: r.assists || 0, ukills: r.ukills || 0, castles: r.castles || 0 }; };
  // the week's standings before and after this battle, with each lord's move
  if (live && d.week) {
    const keys = Object.keys(LIVE.battles).filter(k => LIVE.battles[k].week === d.week).sort(), before = {}, after = {};
    keys.forEach(k => (LIVE.battles[k].results || []).forEach(r => { if (k < id) before[r.pid] = (before[r.pid] || 0) + r.points; if (k <= id) after[r.pid] = (after[r.pid] || 0) + r.points; }));
    const ids = Object.keys(after), rank = pts => Object.fromEntries(ids.slice().sort((a, c) => (pts[c] || 0) - (pts[a] || 0) || (a < c ? -1 : 1)).map((p, i) => [p, i + 1]));
    const r0 = rank(before), r1 = rank(after), first = keys[0] === id;
    out.table = ids.sort((a, c) => r1[a] - r1[c]).map(p => Object.assign(lord(p), statOf(p), { rank: r1[p], pts: after[p] || 0, move: first ? 0 : r0[p] - r1[p] }));
    out.week = true;
  } else out.table = sorted.map(r => Object.assign(lord(r.pid), statOf(r.pid), { rank: r.place, pts: r.points, move: 0 }));
  return out;
}
// the lords who won together: the winner and every lord allied to them in this battle
function teamOf(pid, b, sorted) {
  const pairs = (b && b.pairs) || [], mates = new Set([pid]);
  pairs.forEach(k => { const [x, y] = k.split("|"); if (x === pid) mates.add(y); if (y === pid) mates.add(x); });
  return sorted.filter(r => mates.has(r.pid)).map(r => r.pid);
}

const shareOrd = n => n + (n % 100 > 10 && n % 100 < 14 ? "th" : ["th", "st", "nd", "rd"][Math.min(n % 10, 4) % 4] || "th");
const shareList = a => (a.length <= 1 ? a.join("") : a.slice(0, -1).join(", ") + " and " + a[a.length - 1]);

// the lines that go with the picture: plain words, no emoji (they read as generic in a group chat)
function shareText(s) {
  const L = [`Daily Siege · Day ${s.day}`];
  L.push(s.team && s.team.length > 1 ? `${shareList(s.team.map(l => l.name))} won the day together` : `${s.winner.name} won the day${s.winner.cls && CLASSES[s.winner.cls] ? " (" + CLASSES[s.winner.cls].name + ")" : ""}`);
  if (s.upset) L.push(`Upset: ${s.upset.name} came in ${shareOrd(s.upset.from)} and finished ${shareOrd(s.upset.place)}`);
  s.betrayals.forEach(t => L.push(`Betrayal: ${t.by.name} betrayed ${t.victims.length ? shareList(t.victims.map(v => v.name)) : "an ally"}`));
  if (s.hkills) L.push(`Most hero kills: ${s.hkills.name}, ${s.hkills.n}`);
  if (s.ukills) L.push(`Most unit kills: ${s.ukills.name}, ${s.ukills.n}`);
  if (s.week && s.table.length) {
    const lead = s.table[0], climb = s.table.filter(l => l.move > 0).sort((a, b) => b.move - a.move)[0];
    L.push(`Leading the war: ${lead.name}, ${lead.pts} pts`);
    if (climb && climb.move >= 2) L.push(`Biggest climb: ${climb.name}, up ${climb.move} to ${shareOrd(climb.rank)}`);
  }
  if (s.mine) L.push(`Me: ${shareOrd(s.mine.place)} of ${s.mine.of}, ${s.mine.points} pts`);
  return L.join("\n");
}

// shared canvas drawing helpers so daily and war share cards match the main scoreboard look
function shareCardHelpers(c, W, H) {
  const DISP = '"IM Fell English SC", "Palatino Linotype", Georgia, serif', BODY = '"Alegreya", Georgia, serif';
  const INK = "#352010", SOFT = "#6e5538", WAX = "#9c2b20", GOLD = "#d6a43c", GOLD_DARK = "#8b6318", PARCH = "#f3e6c4", CARD = "#fffaf0", WOOD = "#2d1d11";
  const rr = (x, y, w, h, r) => { c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath(); };
  const fit = (txt, font, size, max) => { let z = size; c.font = font.replace("@", z + "px"); while (c.measureText(txt).width > max && z > 18) { z -= 2; c.font = font.replace("@", z + "px"); } return z; };
  const text = (txt, x, y, font, size, col, align = "left", max = W - 200) => { fit(txt, font, size, max); c.fillStyle = col; c.textAlign = align; c.textBaseline = "alphabetic"; c.fillText(txt, x, y); };
  const heroSpr = (cls, col) => (cls && typeof spr === "function" ? (() => { try { return spr("c-" + cls, col); } catch (e) { return null; } })() : null);
  const drawFrame = (title, sub) => {
    c.fillStyle = "#1c120a"; c.fillRect(0, 0, W, H);
    rr(34, 34, W - 68, H - 68, 24); c.fillStyle = PARCH; c.fill(); c.lineWidth = 5; c.strokeStyle = GOLD; c.stroke();
    // wood header bar matching .sheet header
    c.save(); rr(37, 37, W - 74, 152, 21); c.clip();
    const hg = c.createLinearGradient(0, 37, 0, 189); hg.addColorStop(0, "#3f2918"); hg.addColorStop(1, WOOD);
    c.fillStyle = hg; c.fillRect(37, 37, W - 74, 152);
    c.restore();
    c.strokeStyle = GOLD; c.lineWidth = 3; c.beginPath(); c.moveTo(37, 189); c.lineTo(W - 37, 189); c.stroke();
    text(title, W / 2, 118, "@ " + DISP, 68, "#f5d782", "center", W - 140);
    text(sub, W / 2, 162, "italic @ " + BODY, 30, "#d7c197", "center", W - 140);
  };
  const drawMedal = (x, y, rk) => {
    const fills = { 1: ["#f6d055", "#9d7012"], 2: ["#dfe5ec", "#75808d"], 3: ["#d8975c", "#7c491d"] };
    const f = fills[rk];
    if (f) {
      c.beginPath(); c.arc(x, y, 22, 0, Math.PI * 2); c.fillStyle = f[0]; c.fill(); c.lineWidth = 3; c.strokeStyle = f[1]; c.stroke();
      c.fillStyle = "#2b1909"; c.font = `700 26px ${BODY}`; c.textAlign = "center"; c.textBaseline = "middle"; c.fillText(String(rk), x, y + 1);
    } else {
      c.fillStyle = SOFT; c.font = `700 28px ${BODY}`; c.textAlign = "center"; c.textBaseline = "middle"; c.fillText(String(rk), x, y + 1);
    }
    c.textAlign = "left"; c.textBaseline = "alphabetic";
  };
  const drawCrest = (x, y, col, r = 16) => {
    c.beginPath(); c.moveTo(x - r, y - r); c.lineTo(x + r, y - r); c.lineTo(x + r, y + r * .35); c.lineTo(x, y + r * 1.15); c.lineTo(x - r, y + r * .35); c.closePath();
    c.fillStyle = col || "#888"; c.fill(); c.lineWidth = 2.5; c.strokeStyle = "#3a2210"; c.stroke();
  };
  const drawPills = (px, py, pills) => {
    let x = px;
    pills.forEach(([txt, bg, bd, fg]) => {
      c.font = `800 19px ${BODY}`; const pw = c.measureText(txt).width + 18, ph = 26;
      rr(x, py - 21, pw, ph, 6); c.fillStyle = bg; c.fill(); c.lineWidth = 2; c.strokeStyle = bd; c.stroke();
      c.fillStyle = fg; c.textAlign = "center"; c.textBaseline = "middle"; c.fillText(txt, x + pw / 2, py - 8);
      x += pw + 6;
    });
    c.textAlign = "left"; c.textBaseline = "alphabetic";
  };
  const drawStoryPill = (x, y, w, label, body) => {
    rr(x, y, w, 52, 12); c.fillStyle = "rgba(255,250,236,.78)"; c.fill(); c.lineWidth = 2; c.strokeStyle = "rgba(139,99,24,.35)"; c.stroke();
    rr(x + 10, y + 9, 178, 34, 8); c.fillStyle = "rgba(156,43,32,.14)"; c.fill();
    text(label.toUpperCase(), x + 99, y + 32, "700 @ " + BODY, 20, WAX, "center", 168);
    text(body, x + 206, y + 34, "@ " + BODY, 28, INK, "left", w - 224);
  };
  return { DISP, BODY, INK, SOFT, WAX, GOLD, GOLD_DARK, PARCH, CARD, WOOD, rr, fit, text, heroSpr, drawFrame, drawMedal, drawCrest, drawPills, drawStoryPill };
}

// the picture: 1080 × 1350, styled to match the in-game scoreboards
async function shareCanvas(s) {
  try { await Promise.all([document.fonts.load('60px "IM Fell English SC"'), document.fonts.load('700 40px "Alegreya"'), document.fonts.load('40px "Alegreya"')]); } catch (e) {}
  const W = 1080, H = 1350, cv = document.createElement("canvas"); cv.width = W; cv.height = H; const c = cv.getContext("2d");
  const u = shareCardHelpers(c, W, H);
  u.drawFrame("Daily Siege", `Day ${s.day} Battle Report`);
  let y = 216;
  // winner card
  const sp = u.heroSpr(s.winner.cls, s.winner.color);
  u.rr(76, y, W - 152, 224, 16); c.fillStyle = "rgba(255,248,224,.88)"; c.fill(); c.lineWidth = 3; c.strokeStyle = u.GOLD; c.stroke();
  if (sp) { c.imageSmoothingEnabled = false; const k = Math.floor(176 / Math.max(sp.width, sp.height)); c.drawImage(sp, 102 + (176 - sp.width * k) / 2, y + 24 + (176 - sp.height * k) / 2, sp.width * k, sp.height * k); }
  const tx = sp ? 304 : 114, tw = W - 76 - tx - 28;
  u.rr(tx, y + 28, 224, 34, 999); c.fillStyle = "rgba(214,164,60,.26)"; c.fill();
  u.text(s.team && s.team.length > 1 ? "VICTORY, TOGETHER" : "DAY WINNER", tx + 112, y + 51, "700 @ " + u.BODY, 20, u.GOLD_DARK, "center", 210);
  u.text(s.team && s.team.length > 1 ? shareList(s.team.map(l => l.name)) : s.winner.name, tx, y + 124, "@ " + u.DISP, 64, u.INK, "left", tw);
  u.drawCrest(tx + 14, y + 168, s.winner.color, 13);
  const wSub = (s.winner.cls && CLASSES[s.winner.cls] ? CLASSES[s.winner.cls].name : "Lord") + (s.mine ? ` · You placed ${shareOrd(s.mine.place)} of ${s.mine.of}` : "");
  u.text(wSub, tx + 38, y + 176, "@ " + u.BODY, 28, u.SOFT, "left", tw - 38);
  y += 248;
  // highlights / stories
  const lines = [];
  if (s.upset) lines.push(["Upset", `${s.upset.name} climbed from ${shareOrd(s.upset.from)} to ${shareOrd(s.upset.place)}`]);
  s.betrayals.slice(0, 2).forEach(t => lines.push(["Betrayal", `${t.by.name} betrayed ${t.victims.length ? shareList(t.victims.map(v => v.name)) : "an ally"}`]));
  if (s.hkills) lines.push(["Hero kills", `${s.hkills.name} · ${s.hkills.n}`]);
  if (s.ukills) lines.push(["Unit kills", `${s.ukills.name} · ${s.ukills.n}`]);
  lines.slice(0, 3).forEach(([label, body]) => { u.drawStoryPill(76, y, W - 152, label, body); y += 62; });
  if (lines.length) y += 8;
  // scoreboard table
  u.text(s.week ? "Week Standings" : "Today's Scoreboard", 76, y + 36, "@ " + u.DISP, 42, u.WAX);
  u.text("K/D/A · Units · Castles", W - 76, y + 34, "italic @ " + u.BODY, 24, u.SOFT, "right", 360);
  y += 54;
  const rows = s.table.slice(0, 7), meRow = s.table.find(l => l.me); if (meRow && !rows.includes(meRow)) rows.push(meRow);
  const rowH = Math.min(84, Math.floor((H - 84 - y) / Math.max(1, rows.length)));
  const kingPid = typeof campaignKing === "function" && isLive() ? campaignKing() : null;
  const bronPid = s.table.length >= 2 && s.table.some(l => l.pts > 0) ? s.table[s.table.length - 1].pid : null;
  rows.forEach(l => {
    const ch = rowH - 8;
    u.rr(76, y, W - 152, ch, 12);
    c.fillStyle = l.me ? "rgba(214,164,60,.26)" : "rgba(255,250,236,.74)"; c.fill();
    c.lineWidth = l.me ? 2.5 : 1.5; c.strokeStyle = l.me ? u.GOLD : "rgba(92,61,32,.25)"; c.stroke();
    const cy = y + ch / 2;
    u.drawMedal(118, cy, l.rank);
    const rsp = u.heroSpr(l.cls, l.color);
    if (rsp) { c.imageSmoothingEnabled = false; const k = Math.max(1, Math.floor((ch - 14) / Math.max(rsp.width, rsp.height))); c.drawImage(rsp, 152 + (46 - rsp.width * k) / 2, cy - (rsp.height * k) / 2, rsp.width * k, rsp.height * k); }
    else u.drawCrest(174, cy, l.color, 14);
    const pills = [];
    if (l.pid && l.pid === kingPid) pills.push(["KING", "#f4c430", "#7a5208", "#3a2204"]);
    if (l.pid && l.pid === bronPid) pills.push(["BRONSON", "#a96428", "#5e3310", "#ffffff"]);
    const nameX = 214, maxW = pills.length ? 360 : 500;
    u.text(l.name, nameX, y + 32, (l.me ? "700 " : "") + "@ " + u.BODY, 32, u.INK, "left", maxW);
    if (pills.length) u.drawPills(nameX + Math.min(maxW, c.measureText(l.name).width) + 12, y + 32, pills);
    const sub = `${l.kills || 0}/${l.deaths || 0}/${l.assists || 0} KDA · ${l.ukills || 0} units${l.castles ? ` · ${l.castles} castle${l.castles === 1 ? "" : "s"}` : ""}`;
    u.text(sub, nameX, y + ch - 13, "@ " + u.BODY, 22, u.SOFT, "left", 520);
    if (l.move) u.text(l.move > 0 ? `▲${l.move}` : `▼${-l.move}`, W - 224, cy + 9, "700 @ " + u.BODY, 26, l.move > 0 ? "#4f7a2e" : u.WAX, "center");
    u.text(`${l.pts} pts`, W - 96, cy + 10, "700 @ " + u.BODY, 34, u.INK, "right");
    y += rowH;
  });
  return cv;
}

async function shareDay(id) {
  const s = shareStory(id); if (!s) { toast("Nothing to share yet."); return; }
  const txt = shareText(s); let blob = null;
  try { const cv = await shareCanvas(s); blob = await new Promise(ok => cv.toBlob(ok, "image/png")); } catch (e) { blob = null; }
  const file = blob ? new File([blob], `daily-siege-day-${s.day}.png`, { type: "image/png" }) : null;
  try {
    if (file && navigator.canShare && navigator.canShare({ files: [file] })) { await navigator.share({ files: [file], text: txt }); return; }
    if (navigator.share) { await navigator.share({ text: txt }); return; }
  } catch (e) { if (e && e.name === "AbortError") return; }
  // no share sheet: save the picture and copy the text
  if (file) { const a = document.createElement("a"); a.href = URL.createObjectURL(file); a.download = file.name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 30000); }
  try { await navigator.clipboard.writeText(txt); toast(file ? "Picture saved and text copied. Paste it into your chat." : "Copied. Paste it into your chat."); } catch (e) { toast(file ? "Picture saved." : "Couldn't share here."); }
}

// Share the war: final podium, war prizes and standings for the group chat
function warShareText(W, mePid) {
  const nm = p => (p.pid === mePid ? (MY_NAME && MY_NAME !== "You" ? MY_NAME : "Me") : lordName(p));
  const L = [`Daily Siege · ${W.practice ? "Practice War" : "War " + W.war} Final Results`];
  if (W.rank[0]) L.push(`Champion: ${nm(W.rank[0])} (${W.rank[0].pts} pts${W.rank[0].cls && CLASSES[W.rank[0].cls] ? ", " + CLASSES[W.rank[0].cls].name : ""})`);
  if (W.rank.length >= 2) L.push(`Podium: ${W.rank.slice(0, 3).map((p, i) => `${shareOrd(i + 1)} ${nm(p)} (${p.pts})`).join(" · ")}`);
  W.prizes.slice(0, 3).forEach(([, t, p, f]) => L.push(`${t}: ${nm(p)} (${f(p)})`));
  const mi = W.rank.findIndex(p => p.pid === mePid);
  if (mi >= 0) L.push(`Me: ${shareOrd(mi + 1)} of ${W.rank.length}, ${W.rank[mi].pts} pts`);
  return L.join("\n");
}
async function warShareCanvas(W, mePid) {
  try { await Promise.all([document.fonts.load('60px "IM Fell English SC"'), document.fonts.load('700 40px "Alegreya"'), document.fonts.load('40px "Alegreya"')]); } catch (e) {}
  const W0 = 1080, H = 1350, cv = document.createElement("canvas"); cv.width = W0; cv.height = H; const c = cv.getContext("2d");
  const u = shareCardHelpers(c, W0, H);
  const nm = p => (p.pid === mePid ? (MY_NAME && MY_NAME !== "You" ? MY_NAME : "You") : lordName(p));
  u.drawFrame("Daily Siege", W.practice ? "Practice War · Final Results" : `War ${W.war} · Final Results`);
  let y = 216;
  const champ = W.rank[0];
  if (champ) {
    const sp = u.heroSpr(champ.cls, champ.color);
    u.rr(76, y, W0 - 152, 224, 16); c.fillStyle = "rgba(255,248,224,.88)"; c.fill(); c.lineWidth = 3; c.strokeStyle = u.GOLD; c.stroke();
    if (sp) { c.imageSmoothingEnabled = false; const k = Math.floor(176 / Math.max(sp.width, sp.height)); c.drawImage(sp, 102 + (176 - sp.width * k) / 2, y + 24 + (176 - sp.height * k) / 2, sp.width * k, sp.height * k); }
    const tx = sp ? 304 : 114, tw = W0 - 76 - tx - 28;
    u.rr(tx, y + 28, 224, 34, 999); c.fillStyle = "rgba(214,164,60,.26)"; c.fill();
    u.text("WAR CHAMPION", tx + 112, y + 51, "700 @ " + u.BODY, 20, u.GOLD_DARK, "center", 210);
    u.text(nm(champ), tx, y + 124, "@ " + u.DISP, 64, u.INK, "left", tw);
    u.drawCrest(tx + 14, y + 168, champ.color, 13);
    u.text(`${champ.pts} pts${champ.cls && CLASSES[champ.cls] ? " · " + CLASSES[champ.cls].name : ""}`, tx + 38, y + 176, "@ " + u.BODY, 28, u.SOFT, "left", tw - 38);
    y += 248;
  }
  W.prizes.slice(0, 3).forEach(([, title, p, f]) => { u.drawStoryPill(76, y, W0 - 152, title, `${nm(p)} · ${f(p)}`); y += 62; });
  if (W.prizes.length) y += 8;
  u.text("Final Standings", 76, y + 36, "@ " + u.DISP, 42, u.WAX);
  u.text("Wins · Hero Kills · Castles", W0 - 76, y + 34, "italic @ " + u.BODY, 24, u.SOFT, "right", 380);
  y += 54;
  const rows = W.rank.slice(0, 7), meRow = W.rank.find(p => p.pid === mePid); if (meRow && !rows.includes(meRow)) rows.push(meRow);
  const rowH = Math.min(84, Math.floor((H - 84 - y) / Math.max(1, rows.length)));
  const kingPid = typeof campaignKing === "function" && isLive() ? campaignKing() : (champ && champ.pid);
  const bronPid = W.rank.length >= 2 && W.rank.some(p => p.pts > 0) ? W.rank[W.rank.length - 1].pid : null;
  rows.forEach(p => {
    const rk = W.rank.indexOf(p) + 1, isMe = p.pid === mePid, ch = rowH - 8;
    u.rr(76, y, W0 - 152, ch, 12);
    c.fillStyle = isMe ? "rgba(214,164,60,.26)" : "rgba(255,250,236,.74)"; c.fill();
    c.lineWidth = isMe ? 2.5 : 1.5; c.strokeStyle = isMe ? u.GOLD : "rgba(92,61,32,.25)"; c.stroke();
    const cy = y + ch / 2;
    u.drawMedal(118, cy, rk);
    const rsp = u.heroSpr(p.cls, p.color);
    if (rsp) { c.imageSmoothingEnabled = false; const k = Math.max(1, Math.floor((ch - 14) / Math.max(rsp.width, rsp.height))); c.drawImage(rsp, 152 + (46 - rsp.width * k) / 2, cy - (rsp.height * k) / 2, rsp.width * k, rsp.height * k); }
    else u.drawCrest(174, cy, p.color, 14);
    const pills = [];
    if (p.pid && p.pid === kingPid) pills.push(["KING", "#f4c430", "#7a5208", "#3a2204"]);
    if (p.pid && p.pid === bronPid) pills.push(["BRONSON", "#a96428", "#5e3310", "#ffffff"]);
    const nameX = 214, maxW = pills.length ? 360 : 500;
    u.text(nm(p), nameX, y + 32, (isMe ? "700 " : "") + "@ " + u.BODY, 32, u.INK, "left", maxW);
    if (pills.length) u.drawPills(nameX + Math.min(maxW, c.measureText(nm(p)).width) + 12, y + 32, pills);
    const sub = `${p.wins || 0} win${p.wins === 1 ? "" : "s"} · ${p.kills || 0} hero kills · ${p.castles || 0} castles`;
    u.text(sub, nameX, y + ch - 13, "@ " + u.BODY, 22, u.SOFT, "left", 520);
    u.text(`${p.pts} pts`, W0 - 96, cy + 10, "700 @ " + u.BODY, 34, u.INK, "right");
    y += rowH;
  });
  return cv;
}
async function shareWar() {
  const pw = typeof prevWar === "function" && prevWar(); if (!pw) { toast("Nothing to share yet."); return; }
  const W = Object.assign(warSummary(pw), { practice: !!pw.practice }), mePid = pw.practice ? "you" : LIVE.uid;
  const txt = warShareText(W, mePid); let blob = null;
  try { const cv = await warShareCanvas(W, mePid); blob = await new Promise(ok => cv.toBlob(ok, "image/png")); } catch (e) { blob = null; }
  const file = blob ? new File([blob], `daily-siege-war-${W.war}.png`, { type: "image/png" }) : null;
  try {
    if (file && navigator.canShare && navigator.canShare({ files: [file] })) { await navigator.share({ files: [file], text: txt }); return; }
    if (navigator.share) { await navigator.share({ text: txt }); return; }
  } catch (e) { if (e && e.name === "AbortError") return; }
  if (file) { const a = document.createElement("a"); a.href = URL.createObjectURL(file); a.download = file.name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 30000); }
  try { await navigator.clipboard.writeText(txt); toast(file ? "Picture saved and text copied. Paste it into your chat." : "Copied. Paste it into your chat."); } catch (e) { toast(file ? "Picture saved." : "Couldn't share here."); }
}
