// Daily contracts and the twist of the day.
//
// Twist: every day from day 2 has one rule change, the same for everyone and shown a day ahead. It is drawn per war week
// from TWISTS, so no twist repeats inside a week. Some change the battle (passed to runBattle as opts.twist and saved in the
// battle's inputs); the others change the shop or the contract payouts.
//
// Contracts: each morning every lord is offered three (one easy, one hard, one aimed at a named rival) and may take one with their
// orders. After the battle the server checks it against what happened and pays bonus points and gold on top of the day's result.
// Contract points are not multiplied by the late-week day weight. Everything here is pure: the server and every phone get the same answer.

let TWIST_SIEGE = 1.3, TWIST_IRON = 1.3, TWIST_BLOODMOON = 2, TWIST_HILL = 2.5, TWIST_MARKET = .75, TWIST_GOLDRUSH = 2, TWIST_GLORY = 1;
const TWISTS = {
  market:    { name: "Market Day",     icon: "🛒", note: "Items in the shop cost 25% less." },
  bloodmoon: { name: "Blood Moon",     icon: "🌕", note: "Slaying a hero pays double gold." },
  siege:     { name: "Siege Weather",  icon: "🔥", note: "Soldiers deal 30% more damage to castles." },
  iron:      { name: "Iron Walls",     icon: "🧱", note: "Every castle has 30% more health." },
  hill:      { name: "Golden Hill",    icon: "⛰", note: "The Hill pays 2.5 times the bonus gold and experience until captured." },
  goldrush:  { name: "Gold Rush",      icon: "💰", note: "Contracts pay double gold." },
  glory:     { name: "Day of Glory",   icon: "🏆", note: "Completed contracts pay +1 bonus point." },
};
const TWIST_IDS = Object.keys(TWISTS);
const CALM_DAY = { name: "Muster Day", icon: "🏳", note: "No twist on the first day. Learn the field." };

function cxHash(str) { let h = 2166136261; for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); } h ^= h >>> 13; h = Math.imul(h, 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; }
function cxShuffle(list, seed) { const a = list.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(cxHash(seed + ":" + i) * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
// the twist id for a day of a war week (null on day 1). weekKey: the date the week began (any string works for practice).
function dayTwist(weekKey, dayNo, mapId) {
  if (!dayNo || dayNo < 2) return null;
  const noHill = !!(mapId && typeof mapHasHill === "function" && !mapHasHill(mapId));
  const pool = noHill ? TWIST_IDS.filter(id => id !== "hill") : TWIST_IDS;
  return cxShuffle(pool, "tw" + weekKey)[(dayNo - 2) % pool.length];
}
const twistInfo = id => (id && TWISTS[id]) || CALM_DAY;

// ----- contracts -----
// tier 1 easy, 2 hard, 3 rival. check(s, me, tgt) reads the outcome built by contractOutcome below.
const CONTRACT_PAY = { 1: { pts: 1, gold: 60 }, 2: { pts: 1, gold: 120 }, 3: { pts: 2, gold: 160 } };
const CONTRACT_VAL = { butcher: 8, hill: 12, stand: 150, siegework: 400, headhunter: 3, raze: 1, deathless: 1, brawler: 5, warmonger: 3000, warmongerStep: 1600, hunt: 1, sack: 500, topple: 700 };
const fmtContractTime = s => Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0");
const fmtContractNum = n => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
const warmongerTarget = dayNo => CONTRACT_VAL.warmonger + Math.max(0, (dayNo || 1) - 1) * CONTRACT_VAL.warmongerStep;
const CONTRACTS = {
  butcher:    { tier: 1, name: "Butcher",        icon: "🪓", text: () => `Cut down ${CONTRACT_VAL.butcher} enemy soldier${CONTRACT_VAL.butcher === 1 ? "" : "s"}.`, check: o => o.ukills >= CONTRACT_VAL.butcher },
  hill:       { tier: 2, name: "Battle for the Hill", icon: "⛰", text: () => `Keep your hero on the battleground for ${CONTRACT_VAL.hill} seconds in all. Marching on the battleground in Orders helps.`, check: o => o.onHill >= CONTRACT_VAL.hill },
  stand:      { tier: 1, name: "Stand Firm",     icon: "🛡", text: () => `Keep your castle standing until ${fmtContractTime(CONTRACT_VAL.stand)}.`, check: o => o.fellAt == null || o.fellAt >= CONTRACT_VAL.stand },
  siegework:  { tier: 1, name: "Sapper",         icon: "🔨", text: () => `Deal ${CONTRACT_VAL.siegework} damage to enemy castles.`, check: o => o.toCastle >= CONTRACT_VAL.siegework },
  headhunter: { tier: 2, name: "Headhunter",     icon: "🎯", text: () => `Slay ${CONTRACT_VAL.headhunter} enemy hero${CONTRACT_VAL.headhunter === 1 ? "" : "es"}.`, check: o => o.kills >= CONTRACT_VAL.headhunter },
  raze:       { tier: 2, name: "Raze",           icon: "🔥", text: () => CONTRACT_VAL.raze === 1 ? "Take an enemy castle." : `Take ${CONTRACT_VAL.raze} enemy castles.`, check: o => o.castles >= CONTRACT_VAL.raze },
  deathless:  { tier: 2, name: "Deathless",      icon: "💀", text: () => CONTRACT_VAL.deathless === 0 ? "Your hero never falls." : CONTRACT_VAL.deathless === 1 ? "Your hero falls no more than once." : `Your hero falls no more than ${CONTRACT_VAL.deathless} times.`, check: o => o.heroDeaths <= CONTRACT_VAL.deathless },
  brawler:    { tier: 2, name: "Brawler",        icon: "⚔", text: () => `Take part in ${CONTRACT_VAL.brawler} hero takedown${CONTRACT_VAL.brawler === 1 ? "" : "s"} (kills or assists).`, check: o => (o.takedowns || 0) >= CONTRACT_VAL.brawler },
  warmonger:  { tier: 2, name: "Warmonger",      icon: "💥", text: (n, dayNo) => `Deal ${fmtContractNum(warmongerTarget(dayNo))} total battle damage.`, check: (o, t, dayNo) => (o.dmg || 0) >= warmongerTarget(dayNo) },
  hunt:       { tier: 3, name: "Hunt",           icon: "🏹", text: n => CONTRACT_VAL.hunt === 1 ? `Slay ${n}'s hero.` : `Slay ${n}'s hero ${CONTRACT_VAL.hunt} times.`, check: (o, t) => (o.heroSlain[t] || 0) >= CONTRACT_VAL.hunt },
  sack:       { tier: 3, name: "Sack",           icon: "⚔", text: n => `Deal ${CONTRACT_VAL.sack} damage to ${n}'s castle, or take it.`, check: (o, t) => (o.castleHit[t] || 0) >= CONTRACT_VAL.sack || o.took.includes(t) },
  revenge:    { tier: 3, name: "Revenge",        icon: "🩸", text: n => `${n} hurt you last battle. Slay their hero or take their castle.`, check: (o, t) => (o.heroSlain[t] || 0) >= 1 || o.took.includes(t) },
  topple:     { tier: 3, name: "Topple the Leader", icon: "👑", text: n => `${n} leads the board. Slay their hero or deal ${CONTRACT_VAL.topple} damage to their castle.`, check: (o, t) => (o.heroSlain[t] || 0) >= 1 || (o.castleHit[t] || 0) >= CONTRACT_VAL.topple },
};
const contractKey = (id, tgt) => tgt ? id + "@" + tgt : id;
const contractParse = key => { const [id, tgt] = String(key || "").split("@"); return CONTRACTS[id] ? { id, tgt: tgt || null, c: CONTRACTS[id] } : null; };

// The three offers for one lord on one day. Tier 1 and Tier 2 are shared across all lords each day; Tier 3 targets a non-ally rival.
function contractOffers(ctx) {
  const daySeed = String(ctx.dayKey), seed = `${ctx.dayKey}|${ctx.uid}`;
  const pickFrom = (base, ids, s) => ids[Math.floor(cxHash(base + s) * ids.length)];
  const noHill = !!(ctx && ctx.mapId && typeof mapHasHill === "function" && !mapHasHill(ctx.mapId));
  const t1 = Object.keys(CONTRACTS).filter(k => CONTRACTS[k].tier === 1);
  const t2 = Object.keys(CONTRACTS).filter(k => CONTRACTS[k].tier === 2 && (!noHill || k !== "hill"));
  const out = [contractKey(pickFrom(daySeed, t1, "e")), contractKey(pickFrom(daySeed, t2, "h"))];
  const rivals = (ctx.rivals || []).filter(r => r !== ctx.uid);
  if (rivals.length) {
    if (ctx.nemesis && rivals.includes(ctx.nemesis)) out.push(contractKey("revenge", ctx.nemesis));
    else if (ctx.leader && ctx.leader !== ctx.uid && rivals.includes(ctx.leader) && cxHash(seed + "l") < .5) out.push(contractKey("topple", ctx.leader));
    else out.push(contractKey(pickFrom(seed, ["hunt", "sack"], "r"), pickFrom(seed, rivals, "t")));
  }
  return out;
}
// What a contract check reads about one lord, from a battle result (works on a fast run too).
function contractOutcome(res, pid) {
  const r = res.results.find(x => x.pid === pid) || {}, s = (res.stats && res.stats[pid]) || {}, me = res.tel.ents.filter(e => e.pid === pid);
  const castleHit = {}; Object.entries(res.stats || {}).forEach(([vic, v]) => { if (v.castleBy && v.castleBy[pid]) castleHit[vic] = v.castleBy[pid]; });
  const took = Object.entries(res.stats || {}).filter(([, v]) => v.fellTo === pid).map(([vic]) => vic);
  const tp = (res.tel && res.tel.players && res.tel.players.find(p => p.pid === pid)) || {};
  const dmg = r.dmg != null ? r.dmg : (me.reduce((a, e) => a + (e.dealt || 0), 0) + Math.round(tp.trapDmg || 0));
  return { place: r.place || 99, kills: r.kills || 0, takedowns: (r.kills || 0) + (r.assists || 0), dmg, ukills: r.ukills || 0, castles: r.castles || 0, fellAt: r.fellAt ?? null, hold: s.hold || 0, onHill: s.onHill || 0, castleEnd: s.castleEnd ?? 1,
    heroSlain: s.heroSlain || {}, castleHit, took, toCastle: me.reduce((a, e) => a + (e.toCastle || 0), 0), heroDeaths: me.filter(e => e.kind === "champ").reduce((a, e) => a + (e.deaths || 0), 0) };
}
// Check every lord's contract. picks: { pid: contractKey }, offers: { pid: [keys] } (a pick that was not offered is ignored).
// Returns { pid: { key, ok, pts, gold } }.
function settleContracts(res, picks, offers, twist, dayNo) {
  const out = {};
  Object.entries(picks || {}).forEach(([pid, key]) => {
    const k = contractParse(key); if (!k || !res.results.some(r => r.pid === pid)) return;
    if (offers && !(offers[pid] || []).includes(key)) return;
    const ok = !!k.c.check(contractOutcome(res, pid), k.tgt, dayNo), pay = CONTRACT_PAY[k.c.tier];
    out[pid] = { key, ok, pts: ok ? pay.pts + (twist === "glory" ? TWIST_GLORY : 0) : 0, gold: ok ? Math.round(pay.gold * (twist === "goldrush" ? TWIST_GOLDRUSH : 1)) : 0 };
  });
  return out;
}
const contractText = (key, nameOf, dayNo) => { const k = contractParse(key); return k ? k.c.text(k.tgt ? nameOf(k.tgt) : "", dayNo) : ""; };
