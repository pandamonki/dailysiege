// From a game's saved data to a battle, with nothing read from the page.
//
// Every function here takes the "world" it works on as its first argument:
//   W = { config, players: { uid: { fromWeek, joinedAt, nick, real, pending, left, state, plans: { day: orders } } }, battles: { day: doc } }
// so the same code turns orders into a battle on a phone (W is the live game) and on the server
// (W is read straight from the database). Nothing in this file may touch the DOM, the clock or the
// page's own state; `npm test` loads it headlessly to make sure.

// ----- names -----
// players can register a nickname and their actual name; everyone sees them as "Nickname (Actual name)"
const NICK_MAX = 16, REAL_MAX = 20;
const cleanName = (v, max) => String(v || "").replace(/\s+/g, " ").trim().slice(0, max);
function lordLabel(p) { const n = cleanName(p && p.nick, NICK_MAX), r = cleanName(p && p.real, REAL_MAX); return n && r && n.toLowerCase() !== r.toLowerCase() ? `${n} (${r})` : n || r || ""; }

// ----- roster, standings, hero levels -----
const wWeekOf = (W, dayKey) => addDays(dayKey, -(wWeekdayOf(dayKey, W.config) - 1));
function wCap(W, week) { const c = W.config || {}; return Math.min(MAX_LORDS, (c.capFrom && week < c.capFrom ? c.capPrev : c.maxPlayers) || 8); } // games made before seats were configurable hold 8
// Seats are shuffled once registration closes (wars starting on or after SEAT_SHUFFLE_FROM): who gets a seat is still decided by sign-up order
// (bots give way to people), but where each lord sits round the map is a draw keyed to the war's first day, the same on every phone and the server.
let SEAT_SHUFFLE_FROM = "2026-11-18";
const seatDraw = (week, uid) => { let h = 2166136261; const s = week + "|" + uid; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } h ^= h >>> 16; h = Math.imul(h, 0x85ebca6b); h ^= h >>> 13; h = Math.imul(h, 0xc2b2ae35); h ^= h >>> 16; return h >>> 0; }; // FNV-1a, then a full avalanche so every war draws a fresh order
// The war's lords, locked when registration closed (game config `roster`, written by the server): from then on they are the lords,
// whatever later happens to their sign-up records. Wars without a locked roster (before it existed) work it out from the records.
const wLocked = (W, week) => { const c = W.config || {}, r = c.roster; return r && (r.war || 1) === (c.war || 1) && r.week === week && Array.isArray(r.uids) ? r.uids : null; };
const wOrdered = (W, week) => { const c = W.config || {}, r = c.roster; return !!(r && (r.war || 1) === (c.war || 1) && r.week === week && r.ordered); };
function wRoster(W, week) {
  // bots take the seats that people leave free: when the war is full, it is the bots that give way
  const lk = wLocked(W, week);
  if (lk && wOrdered(W, week)) {
    return lk.filter(uid => W.players[uid] && !W.players[uid].left).slice(0, wCap(W, week)).map(uid => ({ uid, ...W.players[uid] }));
  }
  const war = (W.config && W.config.war) || 1;
  const r = Object.entries(W.players).filter(([uid, p]) => lk ? lk.includes(uid) && !p.left : p.fromWeek && p.fromWeek <= week && !p.left && !p.pending && Number(p.sitOutWar) !== war)
    .sort((a, b) => (!!a[1].bot - !!b[1].bot) || (a[1].joinedAt - b[1].joinedAt) || (a[0] < b[0] ? -1 : 1)).slice(0, wCap(W, week)).map(([uid, p]) => ({ uid, ...p }));
  if (String(week) >= SEAT_SHUFFLE_FROM) r.sort((a, b) => seatDraw(week, a.uid) - seatDraw(week, b.uid) || (a.uid < b.uid ? -1 : 1));
  return r;
}
function wStandings(W, week, through) {
  const pts = {};
  Object.entries(W.battles).forEach(([k, b]) => { if (b.week !== week || (through && k > through)) return; (b.results || []).forEach(r => { pts[r.pid] = (pts[r.pid] || 0) + r.points; }); });
  return pts;
}
function wStandingsStats(W, week, through) {
  const st = {};
  const ensure = pid => (st[pid] || (st[pid] = { pts: 0, wins: 0, castles: 0, kills: 0, dmg: 0 }));
  Object.entries(W.battles || {}).forEach(([k, b]) => {
    if (b.week !== week || (through && k > through)) return;
    (b.results || []).forEach(r => {
      const s = ensure(r.pid);
      s.pts += r.points || 0;
      if (r.place === 1) s.wins += 1;
      s.castles += r.castles || 0;
      s.kills += r.kills || 0;
      s.dmg += r.dmg || 0;
    });
  });
  return st;
}
function compareStandings(a, b, stats, seedKey) {
  const sa = (stats && stats[a]) || {}, sb = (stats && stats[b]) || {};
  return ((sb.pts || 0) - (sa.pts || 0)) || ((sb.wins || 0) - (sa.wins || 0)) || ((sb.castles || 0) - (sa.castles || 0))
    || ((sb.kills || 0) - (sa.kills || 0)) || ((sb.dmg || 0) - (sa.dmg || 0))
    || (seedKey != null ? (seatDraw(String(seedKey), a) - seatDraw(String(seedKey), b)) : 0) || (a < b ? -1 : a > b ? 1 : 0);
}
function rankMap(pts, pids, stats, seedKey) {
  if (!pids.some(p => (pts[p] || 0) > 0)) return {};
  const o = pids.slice().sort((a, b) => {
    const dp = (pts[b] || 0) - (pts[a] || 0);
    if (dp) return dp;
    if (stats) return compareStandings(a, b, stats, seedKey);
    return 0;
  });
  return Object.fromEntries(o.map((p, i) => [p, i + 1]));
}
// Frozen war awards computed from full-war standings so past war prizes never drift if battle recordings
// expire or future prize rules change.
function buildWarPrizes(rank) {
  if (!Array.isArray(rank) || !rank.length) return [];
  const hasAfter3 = rank.some(p => (p.daily || []).length > 3);
  const through3 = {};
  rank.forEach(p => { through3[p.pid] = (p.daily || []).slice(0, 3).reduce((a, b) => a + b, 0); });
  const r3 = Object.keys(through3).sort((a, b) => through3[b] - through3[a]);
  const moved = {};
  rank.forEach((p, i) => { moved[p.pid] = hasAfter3 ? r3.indexOf(p.pid) - i : 0; });
  const top = (f, min = 1) => {
    const p = rank.slice().sort((a, b) => f(b) - f(a) || rank.indexOf(a) - rank.indexOf(b))[0];
    return p && f(p) >= min ? p : null;
  };
  const specs = [
    ["kingslayer", "👑", "Kingslayer", p => p.castles || 0, 1, n => `${n} castle${n === 1 ? "" : "s"} taken`],
    ["herohunter", "🎯", "Hero hunter", p => p.kills || 0, 1, n => `${n} hero kill${n === 1 ? "" : "s"}`],
    ["butcher", "⚔", "Butcher", p => p.ukills || 0, 1, n => `${n} unit kill${n === 1 ? "" : "s"}`],
    ["oathbreaker", "🗡", "Oathbreaker", p => p.treachery || 0, 1, n => `${n} betrayal${n === 1 ? "" : "s"}`],
    ["daywinner", "🏆", "Day winner", p => p.wins || 0, 1, n => `${n} day${n === 1 ? "" : "s"} won`],
    ["bestday", "⭐", "Best day", p => p.best || 0, 1, n => `${n} points in one battle`],
    ["survivor", "🛡", "Survivor", p => p.survived || 0, 1, n => `hero alive at the end ${n} time${n === 1 ? "" : "s"}`],
    ["treasurer", "💰", "Treasurer", p => p.gold || 0, 50, n => `${n} gold from battles, contracts and bets`],
    ["improved", "📈", "Most improved", p => moved[p.pid] || 0, 1, n => `up ${n} place${n === 1 ? "" : "s"} since day 3`],
  ];
  const out = [];
  for (const [id, glyph, title, valFn, min, fmt] of specs) {
    const p = top(valFn, min);
    if (!p) continue;
    const value = valFn(p);
    out.push({ id, glyph, title, pid: p.pid, name: p.name || "A lord", value, text: fmt(value) });
  }
  return out;
}
function freezeHallBanner(banner, color) {
  const b = banner && typeof banner === "object" ? banner : null;
  if (!b && !color) return null;
  const out = {
    pat: (b && b.pat) || "solid",
    em: (b && b.em) || "none",
    c1: color || (b && b.c1) || null,
    c2: (b && b.c2) || "#ecdcb4",
  };
  if (b && b.tv) out.tv = b.tv;
  return out;
}
// Frozen full-war standings, banners & awards saved into game.hall when a war completes so scores,
// colours, banners, names and war prizes are locked forever once the war ends.
function buildWarHallSummary(warBattles, names, war, modeId = null) {
  const days = Object.keys(warBattles || {}).sort();
  if (!days.length) return null;
  const per = {}, stats = {};
  let detectedMode = modeId || null;
  days.forEach((d, di) => {
    const b = warBattles[d] || {};
    if (!detectedMode && b.modeId) detectedMode = b.modeId;
    (b.results || []).forEach(r => {
      const p = per[r.pid] || (per[r.pid] = {
        pid: r.pid,
        name: (names && names[r.pid]) || r.name || "A lord",
        color: r.color || null,
        cls: r.cls || null,
        daily: days.map(() => 0),
        pts: 0,
        matches: 0,
        kills: 0,
        deaths: 0,
        assists: 0,
        ukills: 0,
        castles: 0,
        gold: 0,
        wins: 0,
        best: 0,
        treachery: 0,
        survived: 0,
        dmgH: 0,
        dmgU: 0,
        dmgC: 0,
        hasDmg: false,
      });
      const pts = r.points || 0;
      p.daily[di] = pts;
      p.pts += pts;
      p.matches += 1;
      p.kills += r.kills || 0;
      p.deaths += r.deaths || 0;
      p.assists += r.assists || 0;
      p.ukills += r.ukills || 0;
      p.castles += r.castles || 0;
      p.gold += b.gold?.[r.pid] ?? r.gold ?? 0;
      if (r.dmg != null) {
        p.hasDmg = true;
        const h = r.dmgH || 0, c = r.dmgC || 0;
        p.dmgH += h;
        p.dmgC += c;
        p.dmgU += Math.max(0, r.dmg - h - c);
      }
      if (r.place === 1) p.wins += 1;
      if (pts > p.best) p.best = pts;
      p.treachery += r.treachery || 0;
      if (r.survivor) p.survived += 1;
      if (r.color) p.color = r.color;
      if (r.cls) p.cls = r.cls;
      const s = stats[r.pid] || (stats[r.pid] = { pts: 0, wins: 0, castles: 0, kills: 0, dmg: 0 });
      s.pts += pts;
      if (r.place === 1) s.wins += 1;
      s.castles += r.castles || 0;
      s.kills += r.kills || 0;
      s.dmg += r.dmg || 0;
    });
  });
  days.forEach(d => {
    const plans = warBattles[d]?.inputs?.plans || [];
    plans.forEach(q => {
      const p = per[q.pid];
      if (!p) return;
      if (q.color) p.color = q.color;
      if (q.cls) p.cls = q.cls;
      // Prefer the battle-time frozen lord label over current live nicknames so later renames never alter past wars.
      if (q.name && q.name !== "A lord") p.name = q.name;
      const ban = freezeHallBanner(q.banner, q.color || p.color);
      if (ban) p.banner = ban;
    });
  });
  Object.values(per).forEach(p => {
    if (!p.banner && p.color) p.banner = freezeHallBanner(null, p.color);
  });
  const rank = Object.values(per).sort((a, b) => compareStandings(a.pid, b.pid, stats, "war" + (war || 1)));
  if (!rank.length) return null;
  const lastDay = warBattles[days[days.length - 1]]?.day || days.length;
  return { day: lastDay, days, rank, prizes: buildWarPrizes(rank), ...(detectedMode ? { modeId: detectedMode } : {}) };
}
// a champion's level and spare experience on a given day, rebuilt from the week's battles (every device and the server get the same answer)
function wHeroState(W, uid, week, dayKey) {
  const p = W.players && W.players[uid];
  const mid = !!(p && p.startLvl > 1 && p.startLvlWeek === week);
  let lvl = mid ? Math.floor(p.startLvl) : 1, xp = 0;
  Object.keys(W.battles).filter(k => W.battles[k].week === week && k < dayKey && (!mid || !p.startDay || k >= p.startDay)).sort().forEach(k => { const b = W.battles[k]; lvl += b.gain ? Math.min(xpCapFor(k), b.gain[uid] || 0) : 1; xp = (b.xp && b.xp[uid]) || 0; });
  return { lvl: Math.min(heroMaxLvl(heroV3For(dayKey), lvlV2For(dayKey)), lvl), xp };
}
// Carry-forward: if a lord has not sealed orders for the day, their latest sealed orders of the week are fought again.
function wPlanSource(W, p, dayKey, inclusive) {
  const week = wWeekOf(W, dayKey);
  const keys = Object.keys(p.plans || {}).filter(k => (inclusive ? k <= dayKey : k < dayKey) && k >= week).sort();
  // The latest sealed orders stand until new ones are sealed. A lord who sealed and then reopened the orders to draft changes is fought on the copy they sealed (`sealedPlan`), not the draft.
  // From BAL_V2_FROM a lord who has never sealed anything this week is fought on their latest draft, so the lock seals it for them; before it, drafts were never fought.
  const v2 = balV2For(dayKey), standing = q => (q && q.sealed ? q : q && v2 && q.sealedPlan ? q.sealedPlan : null);
  const sealed = keys.filter(k => standing(p.plans[k]));
  const day = sealed.length ? sealed[sealed.length - 1] : v2 && keys.reverse().find(k => p.plans[k]);
  return day ? { day, plan: standing(p.plans[day]) || p.plans[day] } : null;
}
function wLatestPlan(W, p, dayKey, inclusive) {
  const source = wPlanSource(W, p, dayKey, inclusive);
  return source && source.plan;
}
function wCarriedPairs(W, dayKey) {
  const week = wWeekOf(W, dayKey); if (dayKey === week) return [];
  const b = W.battles[addDays(dayKey, -1)]; return b && b.week === week && b.pairsEnd ? b.pairsEnd : [];
}
function wActivePairs(W, dayKey) {
  const left = (W.diplomacy || []).filter(d => d.day === dayKey && d.type === "split").map(d => d.leaver);
  return pairsAfterDepartures(wCarriedPairs(W, dayKey), left);
}
// Consecutive prior battles in this war where each active pair started and ended allied (server-computed, cannot be manipulated).
function wPactAge(W, dayKey, week) {
  const norm = s => (Array.isArray(s) ? s : String(s).split("|")).slice().sort().join("|");
  const active = new Set(wActivePairs(W, dayKey).map(norm)), age = {};
  if (!active.size) return age;
  const prevDays = Object.keys(W.battles || {}).filter(k => k < dayKey && W.battles[k].week === week).sort().reverse();
  active.forEach(pair => {
    let n = 0;
    for (const d of prevDays) {
      const b = W.battles[d];
      const start = new Set((b.pairs || []).map(norm)), end = new Set((b.pairsEnd || []).map(norm));
      if (start.has(pair) && end.has(pair)) n++;
      else break;
    }
    if (n > 0) age[pair] = n;
  });
  return age;
}
function wPactDays(W, dayKey) {
  const week = wWeekOf(W, dayKey), out = {};
  const ks = Object.keys(W.battles || {}).filter(k => W.battles[k].week === week && k < dayKey).sort();
  wActivePairs(W, dayKey).forEach(s => {
    const key = Array.isArray(s) ? s.slice().sort().join("|") : String(s).split("|").sort().join("|");
    let days = 0;
    for (let i = ks.length - 1; i >= 0; i--) {
      const b = W.battles[ks[i]], pe = (b && b.pairsEnd) || [];
      if (pe.some(p => (Array.isArray(p) ? p.slice().sort().join("|") : String(p).split("|").sort().join("|")) === key)) days++;
      else break;
    }
    out[key] = Math.max(1, days);
  });
  return out;
}
const wFeudsBefore = (W, dayKey, week) => Array.from(new Set(Object.keys(W.battles).filter(k => k < dayKey && W.battles[k].week === week).flatMap(k => W.battles[k].feuds || [])));
// A fresh seal already includes past rewards. Only apply battles since the
// inventory was saved. Bots rebuild from scratch, so they need the whole week.
function wApplyDailyOrders(W, uid, plan, week, dayKey, sourceDay) {
  const carried = sourceDay !== dayKey;
  if (carried) Object.assign(plan, { blessing: null, bets: {}, bids: {}, contract: null, pbetray: {}, betrayAll: false });
  plan.ultArm = true;
  applyBattleInventory(plan, settleRapierItems(plan.items, uid, [], plan.rapierPack));
  for (const k of Object.keys(W.battles).sort()) {
    const b = W.battles[k];
    if (b.week !== week || k >= dayKey) continue;
    if (plan.blessing && b.inputs && (b.inputs.plans || []).some(p => p.pid === uid && p.blessing)) plan.blessing = null;
    const pending = Array.isArray(plan.inventoryPending) && plan.inventoryPending.includes(k);
    if (W.players[uid].bot) {
      // Bots buy a new kit daily. Only sword ownership follows them into the new kit.
      if (b.rapiers?.length) applyBattleInventory(plan, settleRapierItems(plan.items, uid, b.rapiers, plan.rapierPack));
    } else if ((k >= sourceDay || pending) && (b.rapiers?.length || b.santaKill?.pid === uid)) {
      applyBattleInventory(plan, settleBattleItems(plan.items, uid, b, plan.rapierPack));
    }
  }
}
// Each lord's main banner colour is their team colour. One lord per colour: the earlier sign-up keeps a contested colour.
function wTeamColours(pool, bannerOf) { // pool: [uid, player] in sign-up order
  const out = {}, used = new Set(), later = [];
  pool.forEach(([uid, p]) => { const c = (bannerOf(uid, p) || {}).c1; if (c && SEAT_COLORS.includes(c) && !used.has(c)) { out[uid] = c; used.add(c); } else later.push(uid); });
  later.forEach(uid => { const c = SEAT_COLORS.find(x => !used.has(x)) || SEAT_COLORS[0]; out[uid] = c; used.add(c); });
  return out;
}

// ----- daily twist and contracts (battles from CONTRACTS_FROM; see config/contracts.js) -----
const wTwist = (W, dayKey) => contractsFor(dayKey) ? dayTwist(wWeekOf(W, dayKey), wWeekdayOf(dayKey, W.config)) : null;
// the three contracts offered to a lord for a day: one aimed at a rival, chosen from the board and from who hurt them last battle
function wContractOffers(W, dayKey, uid) {
  if (!contractsFor(dayKey)) return [];
  const week = wWeekOf(W, dayKey), ids = wRoster(W, week).map(p => p.uid); if (!ids.includes(uid)) return [];
  const allies = new Set();
  wActivePairs(W, dayKey).forEach(s => {
    const [a, b] = Array.isArray(s) ? s : String(s).split("|");
    if (a === uid) allies.add(b); else if (b === uid) allies.add(a);
  });
  const nonAllies = ids.filter(id => id !== uid && !allies.has(id));
  const rivals = nonAllies.length ? nonAllies : ids.filter(id => id !== uid);
  const pts = wStandings(W, week, addDays(dayKey, -1)), lead = Object.entries(pts).filter(([p, v]) => v > 0 && ids.includes(p)).sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1))[0];
  const prev = W.battles[addDays(dayKey, -1)], nemesis = prev && prev.week === week && prev.foes ? prev.foes[uid] || null : null;
  return contractOffers({ uid, dayKey, rivals, leader: lead ? lead[0] : null, nemesis });
}
// who hurt each lord most in a battle: whoever took their castle, else whoever slew their hero most often (tomorrow's Revenge contract)
function battleFoes(res) {
  const out = {}; Object.entries(res.stats || {}).forEach(([pid, s]) => { let f = s.fellTo; if (!f) { const e = Object.entries(s.heroBy || {}).sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1))[0]; f = e ? e[0] : null; } if (f && f !== pid) out[pid] = f; });
  return out;
}

// ----- bot lords and alliances (alliances v2) -----
// Each day a bot has a BOT_INVITE chance to invite one lord. It accepts invitations based on standing (always if behind,
// or half the time if ahead). A bot in the bottom half of the board plans to betray about BOT_BETRAY of its pacts.
const BOT_INVITE = .3, BOT_BETRAY = .2;
function wBotDiplomacy(uid, dayKey, ids, rkm, feuds) {
  const h = (d, k) => cxHash(d + "|" + uid + "|" + k), n = ids.length, rank = rkm[uid] || n, behind = rank > Math.ceil(n / 2);
  const others = ids.filter(q => q !== uid && !(feuds || []).includes([uid, q].sort().join("|")));
  const offerOn = d => { if (!others.length || h(d, "inv") >= BOT_INVITE) return null; const to = others[Math.floor(h(d, "to") * others.length)];
    return [to, { day: d, gold: 0, ...(behind && h(d, "rig") < BOT_BETRAY ? { rigged: true } : {}) }]; };
  const offers = {}; [addDays(dayKey, -1), dayKey].forEach(d => { const o = offerOn(d); if (o) offers[o[0]] = o[1]; }); // yesterday's invitation is the one answered today
  const terms = Object.fromEntries(others.map(q => {
    const mode = behind
      ? (h(dayKey, "tb" + q) < BOT_BETRAY ? "betray" : "accept")
      : (h(dayKey, "acc" + q) < .5 ? "accept" : "refuse");
    return [q, { mode, min: 0, bmode: h(dayKey, "bm" + q) < .35 ? "hero" : "base" }];
  }));
  const pbetray = behind ? Object.fromEntries(others.filter(q => h(dayKey, "pb" + q) < BOT_BETRAY).map(q => [q, "base"])) : {};
  return { offers, terms, auto: true, pbetray };
}

// ----- turning everyone's orders into a battle -----
function wProfileTaunts(banner) {
  const text = s => typeof s === "string" ? cleanTaunt(s) : "";
  // Copy each override into the locked battle. Roster order, hero class and nickname can all change.
  const th = [];
  for (const row of Array.isArray(banner?.th) ? banner.th : []) {
    const uid = row?.uid;
    if (typeof uid !== "string" || !uid.trim() || uid.length > 128 || th.some(v => v.uid === uid)) continue;
    const line = text(row.line);
    if (line) th.push({ uid, line });
    if (th.length === MAX_LORDS - 1) break;
  }
  return { tv: text(banner?.tv), te: text(banner?.te), tc: text(banner?.tc), th };
}
// opts (phones only): uid = whose device this is; nameOf, colours = how this device shows names and colours;
// test = { mine } builds a practice fight from my unsaved orders against what is publicly known of my rivals.
const wModeId = W => (typeof normModeId === "function" ? normModeId(W && W.config && W.config.modeId) : "classic");
const wMapId = W => (typeof validMapForMode === "function" ? validMapForMode(W && W.config && W.config.mapId, wModeId(W)) : "classic");
function wTeamChoices(W) {
  const out = {};
  if (!W || !W.players) return out;
  Object.entries(W.players).forEach(([uid, p]) => { if (p && typeof p.team === "string" && p.team) out[uid] = p.team; });
  return out;
}
function wSeatRoster(W, week, dayKey) {
  const base = wRoster(W, week), mId = wModeId(W);
  const mDef = typeof modeDef === "function" ? modeDef(mId) : {};
  if (mDef.fixedTeams && typeof modeTeams === "function" && base.length >= 2) {
    const choices = wTeamChoices(W);
    if (Object.keys(choices).length) {
      const teams = modeTeams(base.map(p => p.uid), mId, choices);
      if (teams && teams.length) {
        const byUid = Object.fromEntries(base.map(p => [p.uid, p]));
        return teams.flatMap(t => t.pids.map(u => byUid[u]).filter(Boolean));
      }
    }
  }
  if (typeof rankOrderedRoster !== "function" || !mDef.rankedSeats) return base;
  const dayNo = wWeekdayOf(dayKey, W.config);
  if (dayNo <= 1) return base;
  const prevKey = addDays(dayKey, -1);
  return rankOrderedRoster(base, dayNo, wStandings(W, week, prevKey), wStandingsStats(W, week, prevKey), week, mId);
}
function wModeTeams(W, week) {
  const mId = wModeId(W);
  if (typeof modeTeams !== "function") return null;
  return modeTeams(wRoster(W, week).map(p => p.uid), mId, wTeamChoices(W));
}
function wModeEconomy(W, week, uid) {
  const mId = wModeId(W);
  if (typeof modeEconomyFor !== "function") return { startMul: 1, baseMul: 1, role: null, label: "" };
  return modeEconomyFor(uid, wRoster(W, week).map(p => p.uid), mId);
}
function buildBattleInputs(W, dayKey, opts = {}) {
  const week = wWeekOf(W, dayKey), modeId = wModeId(W), mapId = wMapId(W), mDef = typeof modeDef === "function" ? modeDef(modeId) : {};
  const roster = wSeatRoster(W, week, dayKey), L = seatLayout(roster.length, mapV2For(week), mapId), dayNo = wWeekdayOf(dayKey, W.config), final = dayNo === 7;
  const fixedTeams = wModeTeams(W, week);
  const TC = opts.colours || wTeamColours(roster.map(p => [p.uid, p]), (uid, p) => p.state && p.state.banner);
  const nameOf = opts.nameOf || (uid => lordLabel(W.players[uid]) || "A lord");
  const prevKey = addDays(dayKey, -1);
  const rkm = rankMap(dayNo > 1 ? wStandings(W, week, prevKey) : {}, roster.map(q => q.uid), dayNo > 1 ? wStandingsStats(W, week, prevKey) : null, week);
  const raw = roster.map((p, i) => {
    let plan, sourceDay = dayKey;
    const hs = wHeroState(W, p.uid, week, dayKey), lvl = hs.lvl, z = zoneFor(L.castles[i], L.N, L.castles, L.v2, mapId), sp = armySpots(L.castles[i], L.N, mapId);
    const myTeam = fixedTeams ? fixedTeams.find(t => t.pids.includes(p.uid)) : null;
    const allyIds = myTeam ? myTeam.pids.filter(id => id !== p.uid) : null;
    const econ = mDef.richPoor ? wModeEconomy(W, week, p.uid) : null;
    const botDay = n => lordBotPlan({ uid: p.uid, cls: (p.state && p.state.cls) || "warrior", i, ids: roster.map(q => q.uid), L, zone: z, dayNo: n, lvl: wHeroState(W, p.uid, week, addDays(week, n - 1)).lvl, v2: balV3For(dayKey), sup: supplyV2For(dayKey), fair: fairV1For(dayKey), pick: pickV1For(dayKey), ranks: rkm, v3: heroV3For(dayKey), defV2: suddenV2For(dayKey), zv: zoneV1For(dayKey), mapId, econ, allyIds });
    if (opts.test && p.uid === opts.uid) plan = opts.test.mine;
    else if (p.bot) plan = opts.test ? (dayNo > 1 ? botDay(dayNo - 1) : null) : botDay(dayNo); // bots have no saved orders: theirs are worked out. In a test only yesterday's are known
    else if (opts.test && opts.test.sharedPlans && opts.test.sharedPlans[p.uid]) plan = opts.test.sharedPlans[p.uid]; // ally's voluntarily shared rehearsal plan (betrayals/secret fields already stripped)
    else {
      const source = opts.test && lvl <= 1 ? null : wPlanSource(W, p, dayKey, !opts.test); // rehearsals see only past orders
      plan = source && source.plan;
      sourceDay = source ? source.day : week;
    }
    const noOrders = !plan;
    if (plan) plan = JSON.parse(JSON.stringify(plan)); // the battle must never change the saved orders it reads, or replaying it later gives a different fight
    const registered = p.state && CLASSES[p.state.cls] ? p.state.cls : "warrior";
    plan = plan || { cls: registered, banner: (p.state && p.state.banner) || null, ranks: autoRanks(lvl, i + 1), ...(heroV3For(dayKey) ? { tree: autoTree(lvl, i + 1, registered) } : {}), picks: {}, triggers: { a1: TRIGGERS[1], a2: TRIGGERS[2], a3: TRIGGERS[0], ult: TRIGGERS[1] },
      gear: {}, defences: {}, unitUp: {}, stance: "aggressive", prio: PRIORITIES.slice(), rules: [], pieces: [], pacts: [], hostile: [], betray: {} };
    // Taunts stay editable after sealing. Freeze the profile's lines (including clears) in
    // this battle's copy, keeping the orders and all earlier replays as they were.
    if (!p.bot && p.state?.banner) plan.banner = { ...(plan.banner || p.state.banner), ...wProfileTaunts(p.state.banner) };
    wApplyDailyOrders(W, p.uid, plan, week, dayKey, sourceDay);
    // A rehearsal sees the bot's published kit, even when today's generated
    // shopping list or yesterday's ranking would give it different equipment.
    if (opts.test && p.bot && dayNo > 1) {
      const prior = W.battles[addDays(dayKey, -1)];
      const fought = prior?.inputs?.plans?.find(q => q.pid === p.uid);
      if (fought) applyBattleInventory(plan, settleBattleItems(fought.items, p.uid, prior, fought.rapierPack));
    }
    let champSeen = false; const unitSeen = new Set();
    let rawPieces = plan.pieces || [];
    if (rawPieces.length && typeof remapPiecesToCastle === "function") {
      let oc = plan.castle || null, oN = plan.mapN || null;
      if (!oc && rawPieces.some(pc => pc.kind === "wall" ? !wallTiles(pc.r, pc.c, pc.dir).every(([a, b]) => z.has(`${a},${b}`)) : !z.has(`${pc.r},${pc.c}`))) {
        const prevKey = Object.keys(W.battles).filter(k => W.battles[k].week === week && k < dayKey).sort().pop();
        const prevB = prevKey && W.battles[prevKey];
        const prevPl = prevB && prevB.inputs && (prevB.inputs.plans || []).find(q => q.pid === p.uid);
        if (prevPl && prevPl.castle) { oc = prevPl.castle; oN = prevB.inputs.N || null; }
      }
      if (oc && (oc[0] !== L.castles[i][0] || oc[1] !== L.castles[i][1] || (oN && oN !== L.N))) {
        rawPieces = remapPiecesToCastle(rawPieces, oc, oN || L.N, L.castles[i], L.N, z);
      }
    }
    let pieces = rawPieces.slice().reverse().filter(pc => { if (pc.kind === "champ") { if (champSeen) return false; champSeen = true; } else if (pc.id) { if (unitSeen.has(pc.id)) return false; unitSeen.add(pc.id); } return true; }).reverse().filter(pc => pc.kind === "wall" ? wallTiles(pc.r, pc.c, pc.dir).every(([a, b]) => z.has(`${a},${b}`)) : z.has(`${pc.r},${pc.c}`));
    if (!p.bot) ({ pieces, waves: plan.waves } = limitFormation(pieces, plan.waves));
    if (!pieces.some(pc => pc.kind === "champ")) pieces = [{ kind: "champ", r: sp.champ[0], c: sp.champ[1] }, ...pieces];
    return { uid: p.uid, i, plan, pieces, hs, noOrders };
  });
  const plans = raw.map(({ uid, i, plan, pieces, hs, noOrders }) => ({
    pid: uid, me: uid === opts.uid, name: nameOf(uid), color: TC[uid] || SEAT_COLORS[i], cls: plan.cls, level: hs.lvl, xp0: hs.xp, ultArm: plan.ultArm, shellAt: plan.shellAt, blessing: plan.blessing || null, items: plan.items, ...(plan.rapierPack ? { rapierPack: plan.rapierPack } : {}), castleTier: plan.castleTier || 1, banner: plan.banner || null, pbetray: plan.pbetray || {}, ...(plan.pbetrayTaunt ? { pbetrayTaunt: plan.pbetrayTaunt } : {}), castle: L.castles[i], leader: rkm[uid] === 1,
    ranks: heroV3For(dayKey) ? { a1: 0, a2: 0, a3: 0, ult: 0 } : plan.ranks || { a1: 0, a2: 0, a3: 0, ult: 0 }, ...(heroV3For(dayKey) ? { tree: cleanTree(plan.tree) } : {}), picks: plan.picks || {}, triggers: plan.triggers || {}, gear: plan.gear || {}, defences: plan.defences || {}, unitUp: plan.unitUp || {},
    ...(itemsV5For(dayKey) ? { itemV5: true } : {}), ...(trapsV2For(dayKey) ? { trapV2: true } : {}), ...(suddenV2For(dayKey) ? { sdV2: true, wallV2: true, engV2: true } : {}), ...(survFor(dayKey) ? { survV1: true } : {}), ...(shellV2For(dayKey) ? { shellV2: true } : {}), ...(itemsV6For(dayKey) ? { itemV6: true } : {}), ...(auraV2For(dayKey) ? { auraV2: true } : {}), ...(placeV2For(dayKey) ? { placeV2: true } : {}), ...(waveV2For(dayKey) ? { waveV2: true } : {}), ...(waveV3For(dayKey) ? { waveV3: true } : {}), ...(waveV4For(dayKey) ? { waveV4: true } : {}), ...(balV5For(dayKey) ? { balV5: true } : {}), ...(finV2For(dayKey) ? { finV2: true } : {}), ...(lvlV2For(dayKey) ? { lvlV2: true } : {}), ...(L.v2 ? { siegeV1: true } : {}), formation: plan.formation !== false, stance: plan.stance || "aggressive", gprio: plan.gprio || null, engage: plan.engage || 0, waves: plan.waves || null, prio: plan.prio || PRIORITIES.slice(), rules: plan.rules || [], pieces,
    targets: (plan.targets || []).filter(q => raw.some(x => x.uid === q) || (pickV1For(dayKey) && !!PICK_ROLES[q])), tmode: plan.tmode || "list", heading: plan.heading || "near", armyPlan: plan.armyPlan || null, fallback: plan.fallback || null, ...(plan.lane ? { lane: plan.lane } : {}), ...(timeV1For(dayKey) ? { timeV1: true } : {}), ...(tuneV1For(dayKey) ? { tuneV1: true } : {}), ...(zoneV1For(dayKey) ? { zoneV1: true, front: plan.front || "assault", temper: plan.temper || "steady" } : {}), ...(ordersV2For(dayKey) ? { ordV2: true } : {}), ...(skillsV2For(dayKey) ? { skV2: true } : {}), rank: rkm[uid], offers: plan.offers || {}, replies: plan.replies || {}, terms: plan.terms || {}, bids: plan.bids || {}, bets: cleanBets(plan.bets, uid, roster.map(q => q.uid), dayKey, final),
    ...(noOrders && !opts.test ? { noOrders: true } : {}) })); // noOrders: this lord sealed nothing all week, so these are the stand-in orders, not theirs
  const feuds0 = wFeudsBefore(W, dayKey, week), AV2 = allyV2For(dayKey);
  if (AV2) plans.forEach(q => { q.allyV2 = true; if ((roster.find(x => x.uid === q.pid) || {}).bot) Object.assign(q, wBotDiplomacy(q.pid, dayKey, roster.map(x => x.uid), rkm, feuds0)); }); // bots join the diplomacy from alliances v2
  const diplomacy = (W.diplomacy || []).filter(d => d.day === dayKey);
  const livePacts = diplomacy.filter(d => d.type === "pact");
  const endedPairs = diplomacy.filter(d => d.type === "left").flatMap(d => d.partners.map(id => [id, d.leaver].sort().join("|")));
  // Only public departures from yesterday's alliances belong in the replay.
  for (const p of plans) if (diplomacy.some(d => d.type === "split" && d.leaver === p.pid)) p.leftAlliance = true;
  const { pairs, transfers } = resolveAlliances(plans, { persist: wActivePairs(W, dayKey), livePacts, endedPairs, backing: diplomacy, final: final && !finV2For(dayKey), prevDay: addDays(dayKey, -1), feuds: feuds0, blocMax: balV2For(dayKey) ? BLOC_MAX : 0, v2: AV2, ...(fixedTeams ? { fixedTeams } : {}) });
  plans.feuds = feuds0;
  let mercs = {}; if (dayNo >= MERC_DAY) { const mer = resolveMercs(plans, { day: dayKey, dayNo, v2: mercV2For(dayKey), N: L.N, cool: id => mercCool(id, null, k => { const b = W.battles[addDays(dayKey, -k)]; return b && b.week === week ? b : null; }) }); plans.notes = (plans.notes || []).concat(mer.notes); mercs = mer.hires; }
  plans.mercs = mercs;
  const twist = wTwist(W, dayKey), offers = {}, picks = {};
  if (contractsFor(dayKey)) raw.forEach(({ uid, plan }) => { const o = wContractOffers(W, dayKey, uid); offers[uid] = o; const bot = W.players[uid] && W.players[uid].bot;
    const k = bot && !opts.test ? o[Math.floor(cxHash(dayKey + uid + "bot") * o.length)] : plan && plan.contract; if (k && o.includes(k)) picks[uid] = k; });
  const pactAge = wPactAge(W, dayKey, week);
  const santaRapier = wSantaHasRapier(W, week, dayKey);
  const centerRapiers = wCenterRapiers(W, week, dayKey);
  const streakInfo = fixedTeams ? wTeamWinStreak(W, week, dayKey, fixedTeams) : null;
  const teamBounties = streakInfo ? Object.fromEntries(streakInfo.pids.map(pid => [pid, streakInfo.streak])) : null;
  return { N: L.N, mapId, modeId, fixedTeams: !!fixedTeams, climbBonus: !!mDef.climbBonus, plans, pairs, transfers, final, mercs, feuds: plans.feuds, pactAge, week, dayNo, lords: roster.length, ranks: rkm, twist, offers, picks, santaRapier, centerRapiers, ...(teamBounties ? { teamBounties } : {}) };
}
// Consecutive day win streak for fixed-team modes going into dayKey.
// Returns { teamId, pids, streak } for the team currently on a 1+ day winning streak, or null.
function wTeamWinStreak(W, week, dayKey, fixedTeams) {
  if (!fixedTeams || fixedTeams.length < 2 || !W || !W.battles) return null;
  const keys = Object.keys(W.battles).filter(k => k < dayKey && W.battles[k] && W.battles[k].week === week).sort();
  if (!keys.length) return null;
  let winTeam = null, streak = 0;
  for (const k of keys) {
    const res = W.battles[k].results || [];
    if (!res.length) continue;
    const byPid = Object.fromEntries(res.map(r => [r.pid, r]));
    const scores = fixedTeams.map(t => {
      let pts = 0, castles = 0;
      t.pids.forEach(pid => { const r = byPid[pid]; if (r) { pts += r.points || 0; castles += r.castles || 0; } });
      return { team: t, pts, castles };
    }).sort((a, b) => b.pts - a.pts || b.castles - a.castles);
    if (scores.length < 2 || (scores[0].pts === scores[1].pts && scores[0].castles === scores[1].castles)) {
      winTeam = null; streak = 0;
    } else if (winTeam && winTeam.id === scores[0].team.id) {
      streak++;
    } else {
      winTeam = scores[0].team; streak = 1;
    }
  }
  return winTeam && streak > 0 ? { teamId: winTeam.id, pids: winTeam.pids.slice(), streak } : null;
}
function wSantaHasRapier(W, week, dayKey) {
  let has = false;
  Object.keys((W && W.battles) || {}).sort().forEach(k => {
    if (k >= dayKey) return;
    const b = W.battles[k];
    if (!b || b.week !== week || !Array.isArray(b.rapiers)) return;
    b.rapiers.forEach(r => {
      if (r.from === "neutral" && r.to && r.to !== "neutral") has = false;
      if (r.to === "neutral") has = true;
    });
  });
  return has;
}
function wCenterRapiers(W, week, dayKey) {
  let n = 0;
  Object.keys((W && W.battles) || {}).sort().forEach(k => {
    if (k >= dayKey) return;
    const b = W.battles[k];
    if (!b || b.week !== week || !Array.isArray(b.rapiers)) return;
    b.rapiers.forEach(r => {
      if (r.from === "center" && r.to && r.to !== "center") n = Math.max(0, n - 1);
      if (r.to === "center" || (r.to == null && r.from !== "center" && r.from !== "neutral")) n++;
    });
  });
  return n;
}
const daySeed = dayKey => (+dayKey.replace(/-/g, "") % 1000003) * 7 + 13;

// The server and full replays select the same moments. Only the clip keys and betrayal pairs go into the battle record.
// The alliances in force at a moment of a replay: the pacts the battle began with, minus any betrayed or broken since (a betrayal removes one lord,
// the last alliance splitting ends them all). Teams keep their colour for the whole battle; a pair that has ended simply loses its link.
function replayPairs(R, time) {
  const all = (R.pacts0 || []).map(k => (Array.isArray(k) ? k : String(k).split("|")).slice().sort().join("|")), gone = new Set();
  (R.hl || []).forEach(h => { if (h.t > time) return; if (h.kind === "betray") { all.forEach(k => { if (k.split("|").includes(h.backedBy ? h.other : h.pid)) gone.add(k); }); } else if (h.kind === "split") { const ids = [h.pid, ...(h.others || [])]; all.forEach(k => { if (k.split("|").some(x => ids.includes(x))) gone.add(k); }); } });
  return all.filter(k => !gone.has(k));
}
const HL_WIN = { split: [1.5, 4], betray: [2, 3.8], bomb: [2, 3], burst: [2.5, 1.5], fall: [4, 2], upset: [4, 2.2], revenge: [4, 2.2], giantslayer: [3, 1.6], firstblood: [3, 1.5], rapierdrop: [2.5, 2], frenzy: [2, 2.5], rapierget: [2, 2.5], winner: [4.5, 2.5] };
function hlWindow(h) {
  if (h.kind === "spree") return [Math.max(h.t0 - 1, h.t2 - 5), h.t2 + 2, h.t2];
  if (h.kind === "ult") { const a = h.ab === "Meteor" ? h.t - 2.6 : h.t - 1.2, im = h.impact || {}; return [a, Math.min(a + 8, Math.max(a + 4.5, h.t + 2.5, (im.lastT || 0) + 1.2)), h.t]; } // at least 4 seconds, long enough to see the kills land
  const w = HL_WIN[h.kind] || [3, 2]; return [h.t - w[0], h.t + w[1], h.t];
}
// What an ultimate did: the heroes and soldiers of other lords (not its allies) that fell near it in the five seconds after the cast.
const REEL_ULT_MAX = 3, REEL_ULT_MIN_UNITS = 4;
function ultImpact(h, R) {
  const E = R.events || [], allies = new Set(replayPairs(R, h.t)), im = { heroes: 0, units: 0, pts: [], lastT: 0, score: 0 };
  for (const e of E) { if (e.t > h.t + 5) break; if (e.t < h.t - .01 || e.ty !== "die" || e.ex) continue;
    const m = R.meta[e.id]; if (!m || (m.kind !== "champ" && m.kind !== "unit") || m.pid === h.pid || allies.has([h.pid, m.pid].sort().join("|"))) continue;
    if (hyp(e.x - h.x, e.y - h.y) > 11) continue;
    if (m.kind === "champ") im.heroes++; else im.units++; im.pts.push([e.x, e.y]); im.lastT = e.t; }
  im.score = im.heroes * 45 + im.units * 7; return im;
}
function reelMoments(R) {
  const hl = (R.hl || []).filter(h => h.kind !== "winner" && h.kind !== "ult" && !(h.kind === "fall" && !(h.rank && h.rank <= 3)));
  // Only ultimates that mattered (a hero killed, or a crowd of soldiers), the best three of the fight; at most one clip per lord
  const ults = (R.hl || []).filter(h => h.kind === "ult").map(h => ({ ...h, impact: ultImpact(h, R) })).filter(h => h.impact.heroes > 0 || h.impact.units >= REEL_ULT_MIN_UNITS)
    .sort((a, b) => b.impact.score - a.impact.score).filter((h, i, all) => !all.slice(0, i).some(o => o.pid === h.pid)).slice(0, REEL_ULT_MAX);
  const picked = ults.slice();
  hl.sort((a, b) => b.score - a.score).forEach(h => {
    if (picked.filter(p => p.kind !== "ult").length >= 6 || picked.filter(p => p.kind === h.kind).length >= 2) return; const [a, b] = hlWindow(h);
    if (picked.some(p => { const [c, d] = hlWindow(p); return a < d + .5 && c < b + .5; })) return; picked.push(h);
  });
  // The reel used to end on the winner's castle standing alone. It now ends on the moment the last rival castle is destroyed (nothing at all if the
  // battle ran to nightfall, since no castle fell last). The clip carries the winner's name; the camera is on the castle that fell.
  const win = (R.hl || []).find(h => h.kind === "winner");
  const falls = (R.hl || []).filter(h => h.kind === "fall" || h.kind === "upset" || h.kind === "revenge"), last = falls.reduce((a, b) => (!a || b.t > a.t ? b : a), null);
  const finale = win && last && !win.timeout ? { ...win, t: last.t, x: last.x, y: last.y, last } : null;
  picked.sort((a, b) => a.t - b.t);
  if (finale) { const [a] = hlWindow(finale); for (let i = picked.length - 1; i >= 0; i--) if (hlWindow(picked[i])[1] > a - .5) picked.splice(i, 1); picked.push(finale); }
  return picked;
}

function battleHighlights(res) {
  return {
    moments: reelMoments(res).map(h => ({ kind: h.kind, t: h.t, score: (h.score || 0) + (h.kind === "ult" && h.other ? 15 : 0) })),
    betrayals: res.hl.filter(h => h.kind === "betray").flatMap(h => (h.victims && h.victims.length ? h.victims : [h.other]).map(v => ({ pid: h.pid, other: v, ...(h.bmode ? { bmode: h.bmode } : {}) }))),
  };
}

// Fight the day's battle and build the record that is saved for it. `at` is the time to stamp on it.
function fightDay(W, dayKey, at, opts) {
  const { N: size, mapId, modeId, fixedTeams, climbBonus, plans, pairs, transfers, final, mercs, feuds, pactAge, week, dayNo, ranks, twist, offers, picks, santaRapier, centerRapiers, teamBounties } = buildBattleInputs(W, dayKey, opts);
  const modeFields = { ...(mapId && mapId !== "classic" ? { mapId } : {}), ...(modeId && modeId !== "classic" ? { modeId } : {}), ...(fixedTeams ? { fixedTeams: true } : {}), ...(climbBonus ? { climbBonus: true } : {}) };
  const playerBounties = typeof cleanBountyMap === "function" ? cleanBountyMap((opts && opts.playerBounties) || (W && W.config && W.config.bounties && W.config.bounties.war === (W.config.war || 1) ? W.config.bounties.active : null), plans.map(p => p.pid)) : {};
  const playerBountiesAdded = typeof cleanBountyMap === "function" ? cleanBountyMap((opts && opts.playerBountiesAdded) || (W && W.config && W.config.bounties && W.config.bounties.war === (W.config.war || 1) ? W.config.bounties.added : null), plans.map(p => p.pid)) : {};
  const hasPB = Object.keys(playerBounties).length > 0;
  const hasPBA = Object.keys(playerBountiesAdded).length > 0;
  const hasTB = !!(teamBounties && Object.keys(teamBounties).length > 0);
  // ranks: the standings going into the day. They set the bounty on the top three, so the official fight and every replay must use the same ones.
  const inputs = JSON.parse(JSON.stringify({ N: size, ...modeFields, final: !!final, ultV2: ultV2For(dayKey), balV2: balV2For(dayKey), balV3: balV3For(dayKey), fairV1: fairV1For(dayKey), pickV1: pickV1For(dayKey), balV4: balV4For(dayKey), suddenV1: suddenV1For(dayKey), treesV1: treesV1For(dayKey), heroV3: heroV3For(dayKey), santa: santaFor(dayKey), santaRapier, ...(centerRapiers ? { centerRapiers } : {}), ...(hasPB ? { playerBounties } : {}), ...(hasPBA ? { playerBountiesAdded } : {}), ...(hasTB ? { teamBounties } : {}), dayNo, ranks, ...(twist ? { twist } : {}), feuds: plans.feuds || [], ...(pactAge && Object.keys(pactAge).length ? { pactAge } : {}), plans: plans.map(p => Object.assign({}, p, { me: false })) })); // taken before the fight, which edits its plans as it goes
  const res = runBattle(plans, daySeed(dayKey), { fast: true, collectMoments: true, N: size, ...modeFields, finalDay: final, ultV2: ultV2For(dayKey), balV2: balV2For(dayKey), balV3: balV3For(dayKey), fairV1: fairV1For(dayKey), pickV1: pickV1For(dayKey), balV4: balV4For(dayKey), suddenV1: suddenV1For(dayKey), treesV1: treesV1For(dayKey), heroV3: heroV3For(dayKey), santa: santaFor(dayKey), santaRapier, centerRapiers, ...(hasPB ? { playerBounties } : {}), ...(hasTB ? { teamBounties } : {}), dayNo, ranks, twist, pactAge });
  const units = {}; res.tel.ents.filter(e => e.kind === "unit" && e.ref).forEach(e => { (units[e.pid] = units[e.pid] || {})[e.ref] = e.survived ? 1 : 0; });
  const doc = { week, day: dayNo, at, duration: replayTotalDur(res), ultTimes: res.ultTimes, ...battleHighlights(res),
    results: res.results.map(({ name, color, cls, ...r }) => ({ ...r, fellAt: r.fellAt ?? null })), units, pairs: pairs.map(p => p.join("|")), pairsEnd: res.pairsEnd, transfers,
    awards: res.awards, ...(res.bountiesClaimed && res.bountiesClaimed.length ? { bountiesClaimed: res.bountiesClaimed } : {}), ...(res.santaKill ? { santaKill: res.santaKill } : {}), rapiers: res.rapiers, ...(res.ultCast && res.ultCast.length ? { ults: Object.fromEntries(res.ultCast.map(p => [p, 1])) } : {}), gain: Object.fromEntries(Object.entries(res.lvl).map(([k, v]) => [k, v.gain])), xp: Object.fromEntries(Object.entries(res.lvl).map(([k, v]) => [k, v.xp])), gold: Object.fromEntries(res.results.map(r => [r.pid, r.gold])), goldBreak: res.goldBreak ? JSON.parse(JSON.stringify(res.goldBreak)) : {}, team: !!res.team };
  doc.feuds = Array.from(new Set((feuds || []).concat(res.feudsNew || []))); doc.mercs = mercs || {}; doc.trapsUsed = res.trapsUsed || []; doc.inputs = inputs; // the exact orders fought, so replaying never depends on orders that were edited or lost later
  doc.resultHash = battleHash(res); // a fingerprint of the outcome: every device that replays this battle must arrive at the same one
  if (contractsFor(dayKey)) { // contracts are paid on top of the battle's own result (after the fingerprint, which covers the fight alone)
    const cs = settleContracts(res, picks, offers, twist); doc.contracts = cs; doc.offers = offers; doc.foes = battleFoes(res); if (twist) doc.twist = twist;
    Object.entries(cs).forEach(([pid, c]) => { const r = doc.results.find(x => x.pid === pid); if (r) { r.points += c.pts; if (c.pts) { r.contract = c.pts; if (r.pts) r.pts = { ...r.pts, contract: c.pts }; } } if (c.gold) { doc.gold[pid] = (doc.gold[pid] || 0) + c.gold; doc.goldBreak[pid] = { ...(doc.goldBreak[pid] || {}), contract: ((doc.goldBreak[pid] || {}).contract || 0) + c.gold }; } });
  }
  if (typeof settleBets === "function") { // tavern wagers settle on top of the battle result (after the fingerprint)
    const betsByPid = Object.fromEntries(plans.map(p => [p.pid, p.bets || {}]));
    const bs = settleBets(res, betsByPid, ranks, plans.map(p => p.pid), dayKey, playerBounties);
    if (bs.wagers.length) {
      doc.wagers = bs.wagers;
      Object.entries(bs.delta).forEach(([pid, dg]) => { if (dg) { doc.gold[pid] = (doc.gold[pid] || 0) + dg; doc.goldBreak[pid] = { ...(doc.goldBreak[pid] || {}), bets: ((doc.goldBreak[pid] || {}).bets || 0) + dg }; } });
    }
  }
  // Reports, rankings and replays all read the same settled figure.
  doc.results.forEach(r => { r.gold = doc.gold[r.pid]; });
  return doc;
}
