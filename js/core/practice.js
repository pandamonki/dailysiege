// The practice lobby: bot rivals and their armies

const YOU_COLOR = "#2f5fa8";
// Skill-tree heroes in practice, as in every real war now: on unless the game is opened with ?herov2 (or localStorage dsHeroV3 = 0) to see the old heroes. Live games follow HERO_V3_FROM.
const heroV3Flag = () => { try { return !(/[?&]herov2\b/.test(location.search) || localStorage.getItem("dsHeroV3") === "0"); } catch (e) { return true; } };
// pick your targets (PICK_V1): always on in practice; in a real war from PICK_V1_FROM
const pickV1Now = () => (typeof isLive === "function" && isLive() ? pickV1For(liveClock().planDay) : true);
const shellV2Now = () => (typeof isLive === "function" && isLive() ? shellV2For(liveClock().planDay) : true);
// a new day: nobody is a target until the lord picks again
const pickReset = () => { if (!pickV1Now() || !S || !S.lists) return;
  if (zoneV1Now()) { S.tgtOk = !S.lists.hostile.length; return; } /* zones v1: the targets carry over to the new day, but the lord must confirm (or change) them before sealing */ S.lists.neutral = S.lists.neutral.concat(S.lists.hostile.filter(k => !PICK_ROLES[k] && !S.lists.neutral.includes(k))); S.lists.hostile = []; if (S.strategy) S.strategy.mode = "list"; };
const heroV3Now = () => (typeof isLive === "function" && isLive() ? heroV3For(liveClock().planDay) : heroV3Flag());
let MY_COLOR = YOU_COLOR;
// Example lobby for practice battles (castles are placed by the seat layout)
const BOTS = [
  { id: "p1", name: "Sam",    cls: "warrior", pos: [1, 8],  trust: "Loyal",   color: "#b8322a" },
  { id: "p2", name: "Riley",  cls: "rogue",   pos: [3, 3],  trust: "Uneasy",  color: "#3d7a35" },
  { id: "p3", name: "Jordan", cls: "mage",    pos: [3, 13], trust: "Wary",    color: "#7a3d8f" },
  { id: "p4", name: "Alex",   cls: "shaman",  pos: [8, 1],  trust: "Wary",    color: "#c9862f" },
  { id: "p5", name: "Casey",  cls: "archer",  pos: [8, 15], trust: "Alarmed", color: "#d6559a" },
  { id: "p6", name: "Morgan", cls: "rogue",   pos: [13, 3], trust: "Loyal",   color: "#2d8a8a" },
  { id: "p7", name: "Taylor", cls: "warrior", pos: [13, 13], trust: "Wary",    color: "#d8d2c0" },
];
let RIVALS = BOTS, RWALLS = [];
const BOT_BANNERS = [{ pat: "halves", c1: null, c2: "#ecdcb4", em: "crown" }, { pat: "stripe", c1: null, c2: "#1e140c", em: "skull" }, { pat: "cross", c1: null, c2: "#ecdcb4", em: "star" }, { pat: "chevron", c1: null, c2: "#e2b33c", em: "sun" }, { pat: "quarters", c1: null, c2: "#ecdcb4", em: "none" }, { pat: "solid", c1: null, c2: "#ecdcb4", em: "moon" }, { pat: "stripe", c1: null, c2: "#e2b33c", em: "tower" }];

// Use completed days only when preparing a fight. A retry of today's practice fight replaces its previous score.
function practiceBoard(through = DAY - 1) {
  const pts = {};
  for (let d = 1; d <= through; d++) {
    const battle = S && S.pHist && S.pHist["day" + d];
    if (battle) battle.results.forEach(r => { pts[r.pid] = (pts[r.pid] || 0) + r.points; });
  }
  return pts;
}
function setupPractice() {
  LASTP = practiceReport(S && S.pHist && S.pHist["day" + DAY]);
  BOUNTY_CACHE.k = null;
  const L = seatLayout(8, true); // practice always uses the bigger fields
  BOTS.forEach((b, i) => { b.pos = L.castles[i + 1]; b.banner = BOT_BANNERS[i % BOT_BANNERS.length]; });
  RIVALS = BOTS; RARMY = []; RWALLS = [];
  const ids = ["you", ...BOTS.map(b => b.id)], lvl = Math.min(heroMaxLvl(heroV3Now(), true), pracLvl(DAY));
  const board0 = rankMap(practiceBoard(), ids);
  const seen = endOfDayBuilds(S?.pHist?.["day" + (DAY - 1)]);
  RIVALS.forEach((rv, i) => {
    const zone = zoneFor(rv.pos, L.N, L.castles, true);
    const pl = lordBotPlan({ uid: rv.id, cls: rv.cls, i: i + 1, ids, L, zone, dayNo: DAY, lvl, v2: true, v3: heroV3Now(), fair: true, pick: pickV1Now(), ranks: board0, sup: true, defV2: true, zv: zoneV1Now() });
    applyPracticeBotHistory(pl, rv.id);
    rv.ctier = pl.castleTier || 1;
    rv._plan = pl;
    rv.seen = seen?.find(p => p.pid === rv.id) || null;
    pl.pieces.forEach(pc => {
      if (pc.kind === "champ") RARMY.push({ rid: rv.id, r: pc.r, c: pc.c, champ: true, key: "c-" + rv.cls, hp: 1 });
      else if (pc.kind === "unit") RARMY.push({ rid: rv.id, r: pc.r, c: pc.c, champ: false, key: pc.type, lvl: pc.lvl || 1, hp: 1 });
      else if (pc.kind === "wall") RWALLS.push({ rid: rv.id, r: pc.r, c: pc.c, dir: pc.dir || "h" });
    });
  });
  applyLayout(L.N, L.castles[0], RIVALS.map(r => r.pos), true);
}
