// Hero skill trees inside the battle sim (version 3 heroes). Spec: docs/hero-skill-trees.md.
// runBattle builds one kit per battle when opts.heroV3 is set and calls its hooks; nothing here runs for older battles.
// Only detmath maths and the battle's rng: this must replay identically on every phone and on the server.
// Values (ranks, numbers) come from TREES in config/trees.js; fixed numbers that the description states are written here.

function makeTreeKit(X) {
  const { ents, DT, d, fxv, setFx, deal, heal, enemiesNear, friendsNear, minBy, ev, aoe, shot, slash, txt, add, pending, walls, traps, P, order, rng, NN, allied, hostile, log } = X;
  const T = () => X.t();
  const live = e => e && !e.dead;
  const zones = [], banners = [], totems = [], relics = [], domes = [], pzList = [];
  const soldier = o => o.kind === "unit" || o.kind === "summon";
  const siege = o => !!(o.cart || o.ram);
  const backline = o => !o.dead && o.kind !== "castle" && o.kind !== "totem" && (o.range || 1.1) >= 2;
  const foes = (e, x, y, r) => enemiesNear(e, x, y, r).filter(o => o.kind !== "totem");
  const rk = (e, bi, i) => (e.tr ? e.tr[bi][i] : 0);
  const V2 = e => (P[e.pid] && P[e.pid].skV2 ? (P[e.pid].balV5 ? 5 : true) : false); // skill scaling v2 (battles from 20 Nov); 5 = the balance v5 values (TREE_V5) // skill scaling v2 (battles from 20 Nov)
  const V = (e, bi, i, vi) => nodeVal(e.cls, bi, i, vi, rk(e, bi, i), V2(e)) * (e.tunX || 1); // agency pass: every talent value TALENT_X stronger
  let hc = { k: -1, m: {} }; // the heroes of each lord, worked out once a tick
  const heroes = pid => { const k = X.tickNo(); if (hc.k !== k) hc = { k, m: {} }; return hc.m[pid] || (hc.m[pid] = ents.filter(h => h.kind === "champ" && h.tr && h.pid === pid)); };
  const heroOf = (pid, cls, bi, i) => heroes(pid).find(h => !h.dead && h.cls === cls && rk(h, bi, i) > 0);
  const reach = e => e.reachBonus || 0;
  const phys = (src, o) => ((o && o.atype) || (src && src.atype) || "pure") !== "magic";
  // Balance V4: destructive skills also hit castles (a castle's centre counts as within reach a little sooner: it is a big target),
  // and when no soldiers are about they can be cast at a castle in range
  const V4 = !!X.v4, forts = (e, x, y, r) => V4 ? ents.filter(c => !c.dead && c.kind === "castle" && hostile(e.pid, c.pid) && d(c, { x, y }) <= r + .4) : [];
  const fortSpot = (e, range) => { const c = forts(e, e.x, e.y, range)[0]; return c ? { x: c.x, y: c.y, o: c, fort: 1 } : null; };
  const withAb = (name, fn) => { const old = X.getAb(); X.setAb(name); const r = fn(); X.setAb(old); return r; };
  // crowd control: heroes take half duration, siege engines half duration of a root
  function cc(o, k, dur, val) { if (!live(o) || o.kind === "castle") return; if (o.kind === "champ" || (siege(o) && k === "root")) dur *= .5; setFx(o, k, dur, val === undefined ? 1 : val); }
  // ----- shields -----
  const shieldAmt = e => (e.sh || []).reduce((s, x) => s + (x.until > T() ? x.amt : 0), 0);
  function addShield(e, amt, dur) {
    if (!live(e) || amt <= 0) return 0; e.sh = (e.sh || []).filter(x => x.until > T() && x.amt > 0);
    amt = Math.min(amt, e.maxhp * .4 - shieldAmt(e)); if (amt <= 0) return 0;
    e.sh.push({ amt, until: T() + dur }); return amt;
  }
  function absorb(tgt, dmg) {
    if (!tgt.sh || !tgt.sh.length) return dmg; const now = T(); tgt.sh = tgt.sh.filter(s => s.until > now && s.amt > .01);
    for (const s of tgt.sh) { if (dmg <= 0) break; const a = Math.min(s.amt, dmg); s.amt -= a; dmg -= a; }
    tgt.sh = tgt.sh.filter(s => s.amt > .01); return dmg;
  }
  // ----- stealth -----
  function hide(e, dur, stealth) { setFx(e, "vanish", dur); e.stealth = !!stealth; e.revealR = 1; }
  function unhide(e) { if (e.stealth) { e.stealth = false; delete e.fx.vanish; } }
  // ----- ground zones -----
  function addZone(e, o) {
    const z = { pid: e.pid, owner: e, x: o.x, y: o.y, r: o.r, until: T() + o.dur, every: o.every, next: T() + o.every, fn: o.fn, ab: X.getAb() }; zones.push(z);
    ev({ ty: "zone", x: o.x, y: o.y, r: o.r, c: o.c, dur: o.dur, k: o.k || "zone" }); return z;
  }
  function pull(o, x, y, dist) { // never into a wall, never castles or siege
    if (o.kind === "castle" || o.kind === "totem" || siege(o)) return;
    const dx = x - o.x, dy = y - o.y, L = hyp(dx, dy); if (L < .05) return; const s = Math.min(dist, L - .05);
    for (let k = 4; k >= 1; k--) { const nx = o.x + dx / L * s * k / 4, ny = o.y + dy / L * s * k / 4; if (!X.wallAt(o, nx, ny)) { o.x = nx; o.y = ny; return; } }
  }
  const cdOf = (e, bi, i) => { const r = rk(e, bi, i); let cd = treeNodeOf(e.cls, bi, i).cd;
    if (e.cls === "mage" && bi === 2 && i === 1) cd = ext([16, 14, 12], r);
    if (e.cls === "archer" && bi === 1 && i === 1 && rk(e, 1, 4)) cd *= .7;
    return cd * BAL.cd * e.cdMul * (e.cdScale || 1); };
  // ----- setting a hero up -----
  function setup(e, pl) {
    e.tunX = pl.tuneV1 ? TALENT_X : 1;
    const ct = cleanTree(pl.tree); e.tr = [...TREE_BKEY.map(b => ct[b]), [ct.base]]; e.tr0 = e.tr.map(a => a.slice()); e.cds = {}; e.icd = {};
    e.mres = CHAMP_V3[e.cls].mres || 0; e.dodge = { all: 0, melee: 0 };
    const c = e.cls;
    if (c === "warrior") { if (rk(e, 0, 0)) { const f = 1 + V(e, 0, 0, 0) / 100; e.maxhp *= f; e.physRed = V(e, 0, 0, 1) / 100; } if (rk(e, 1, 4)) e.ccShort = .4; }
    if (c === "archer") { if (rk(e, 0, 0)) { e.range += V(e, 0, 0, 0); e.dmgV3 = 1 + V(e, 0, 0, 1) / 100; } if (rk(e, 1, 0)) { e.spd *= 1 + V(e, 1, 0, 0) / 100; e.dodge.melee = V(e, 1, 0, 1) / 100; } }
    if (c === "rogue") { if (rk(e, 2, 0)) e.dodge.all = V(e, 2, 0, 0) / 100; }
    if (c === "mage") { if (rk(e, 2, 0)) { e.range += V(e, 2, 0, 0); e.reachBonus = V(e, 2, 0, 0); } if (rk(e, 2, 3)) e.cdScale = 1 - V(e, 2, 3, 1) / 100; }
    if (c === "paladin") {
      if (rk(e, 1, 2)) e.spd *= 1 + V(e, 1, 2, 0) / 100;
      if (rk(e, 2, 0)) { e.maxhp *= 1 + V(e, 2, 0, 1) / 100; e.holyBlock = V(e, 2, 0, 0) / 100; }
    }
    if (c === "necromancer") {
      if (rk(e, 2, 2)) { e.maxhp *= 1 + V(e, 2, 2, 0) / 100; e.armor = Math.min(.75, (e.armor || 0) + V(e, 2, 2, 1) / 100); }
    }
    e.kc = [];
    for (let bi = 0; bi < 3; bi++) if (rk(e, bi, 5)) e.kc.push([bi, 5]);
    for (let bi = 0; bi < 3; bi++) [1, 2].forEach(i => { if (rk(e, bi, i) && TREES[c][bi].nodes[i].kind === "trigger") e.kc.push([bi, i]); });
    if (rk(e, 3, 0)) e.kc.push([3, 0]); // the base skill, last: the branches' skills get the first chance each tick
    e.kc.forEach(([bi, i], j) => { const r = X.fixT ? fixedFrac(e.slot * 7 + j + 1) : rng(); e.cds[bi + "." + i] = i === 5 ? 10 + r * 8 : 2 + r * 3; }); // fixed timing: by place, not by the dice
    e.nextTotem = 6; e.v3as = 0; e.v3ms = 0;
    if (c === "rogue" && rk(e, 0, 0)) hide(e, 1e6, true);
  }
  // after every lord's army is on the field: army-wide passives
  function postSetup() {
    order.forEach(pid => {
      const h = heroes(pid)[0]; if (!h || h.cls !== "warrior") return;
      if (rk(h, 2, 0)) { const v = V(h, 2, 0, 0) / 100; ents.forEach(u => { if (u.pid === pid && u.kind === "unit" && !siege(u)) u.cad = v; }); }
    });
  }
  function onRespawn(e) { if (!e.tr) return; e.rolled = false; e.snapUsed = false; e.flurry = null; e.br = null; e.sh = []; e.nextTotem = T() + 6; if (e.cls === "rogue" && rk(e, 0, 0)) hide(e, 1e6, true); }
  // ----- casting -----
  function cast(e) {
    const now = T(); if (fxv(e, "silence") || (e.castLock || 0) > now || !e.kc) return;
    for (const [bi, i] of e.kc) {
      const key = bi + "." + i, node = treeNodeOf(e.cls, bi, i);
      if (e.cds[key] > now || (i === 5 && !e.ultArm)) continue;
      const fn = FN[e.cls + "." + bi + "." + i]; if (!fn) continue;
      X.setAb(node.name); const res = fn(e, rk(e, bi, i)); X.setAb(null);
      if (!res) continue;
      X.abRec(e, node.name).casts++;
      if (i === 5) X.onUlt(e, node.name);
      const sp = treeSp(e.cls, bi, i), art = SPELL_ART[sp];
      if (art) { const at = res.x != null ? res : art.at === "t" && live(e.tgt) ? e.tgt : e; ev({ ty: "spell", sp, x: at.x, y: at.y - .2, r: art.r }); }
      X.atkEv(e, live(e.tgt) ? e.tgt : e, "c");
      e.cds[key] = i === 5 ? 1e9 : now + cdOf(e, bi, i); X.cd(e, key, e.cds[key]); e.castLock = now + .4; return;
    }
  }
  // a reactive skill (no cooldown loop): checked, cooled and recorded by hand
  function react(e, bi, i, fn) {
    const key = bi + "." + i, now = T(); if (!live(e) || !rk(e, bi, i) || e.cds[key] > now || fxv(e, "silence")) return false;
    const node = TREES[e.cls][bi].nodes[i]; const r = withAb(node.name, () => fn(rk(e, bi, i))); if (!r) return false;
    X.abRec(e, node.name).casts++; e.cds[key] = now + cdOf(e, bi, i); X.cd(e, key, e.cds[key]); return true;
  }
  // ----- per-tick upkeep for heroes and soldiers -----
  function tick(e) {
    const now = T();
    if (e.kind !== "champ" || !e.tr) { if (e.cad !== undefined || e.kind === "unit" || e.kind === "summon") e.v3ms = (e.cad || 0) + fxv(e, "msbuf"); return; }
    const c = e.cls; let as = 0, ms = fxv(e, "msbuf");
    if (e.sh && e.sh.length && X.tickN(10)) e.sh = e.sh.filter(s => s.until > now && s.amt > .01);
    if (fxv(e, "cdfreeze")) for (const k in e.cds) if (e.cds[k] < 1e8) e.cds[k] += DT;
    if (e.stealth && !fxv(e, "vanish")) e.stealth = false;
    if (c === "warrior") {
      if (e.br && e.br.until < now) e.br = null;
      if (e.br) as += e.br.n * V(e, 1, 3, 0) / 100;
      if (e.avatar && e.avatar < now) e.avatar = 0;
    }
    if (c === "paladin") {
      if (e.zealLeft > 0) as += .45;
      if (e.holyFireUntil > now && X.tickN(10)) {
        aoe(e.x, e.y, 3.5, "#ffd34d", .5);
        foes(e, e.x, e.y, 3.5).forEach(o => deal(e, o, 42 + e.atk * .55, { aoe: 1, big: 1, atype: "magic", ab: "Eruption of Holy Fire" }));
        friendsNear(e.pid, e.x, e.y, 3.5).concat([e]).forEach(o => { if (live(o) && o.kind !== "castle") { heal(o, o.maxhp * .05, true, e, "Eruption of Holy Fire"); setFx(o, "ccimm", 1.2); } });
      }
      if (rk(e, 0, 0) && X.tickN(10)) {
        const ar = (e.consecUntil > now && rk(e, 0, 3)) ? 4 : 3;
        friendsNear(e.pid, e.x, e.y, ar).concat([e]).forEach(o => { if (live(o) && o.kind !== "castle") setFx(o, "palafan", 1.2, V(e, 0, 0, 0) / 100); });
      }
    }
    if (c === "necromancer") {
      if (rk(e, 0, 4) && !(e.nextBoneArmor > now)) { e.nextBoneArmor = now + 18; addShield(e, e.maxhp * .18, 10); }
      if (e.zombieUntil > 0 && now >= e.zombieUntil) {
        e.zombieUntil = 0; e.key = "c-necromancer"; e.range = CHAMP_V3.necromancer.range; e.zombieBonus = 0;
        aoe(e.x, e.y, 2.4, "#7ad84a", .7);
        foes(e, e.x, e.y, 2.4).forEach(o => deal(e, o, 90 + e.atk, { aoe: 1, big: 1, atype: "magic", ab: "Abomination Form" }));
      }
      if (e.zombieUntil > now && X.tickN(10)) {
        foes(e, e.x, e.y, 2.0).forEach(o => deal(e, o, 24 + e.atk * .3, { aoe: 1, dot: 1, atype: "magic", ab: "Abomination Form" }));
      }
    }
    if (c === "rogue") {
      if (e.stealth && rk(e, 0, 0)) ms += V(e, 0, 0, 0) / 100;
      if (e.flurry && e.flurry.until < now) e.flurry = null; if (e.flurry) as += e.flurry.n * V(e, 2, 3, 0) / 100;
    }
    if (c === "shaman") {
      if (rk(e, 2, 3)) { const lowC = P[e.pid].castle.hp / P[e.pid].castle.maxhp < .45 || e.hp / e.maxhp < .45; e.offering = lowC; if (lowC) as += V(e, 2, 3, 1) / 100; }
      if (rk(e, 1, 0) && now >= e.nextTotem && foes(e, e.x, e.y, 5).length) { plantTotem(e); e.nextTotem = now + 10; }
      if (rk(e, 1, 3) && X.tickN(40)) { const up = totems.some(o => o.owner === e && o.gt && !o.dead); if (up) { const v = V(e, 1, 3, 0) / 100; friendsNear(e.pid, e.x, e.y, 4).filter(o => o.pid === e.pid && soldier(o)).forEach(o => setFx(o, "asbuf", 4, v)); } }
    }
    e.v3as = as; e.v3ms = ms;
  }
  // world-level upkeep, once a tick
  function world() {
    const now = T();
    for (let i = zones.length - 1; i >= 0; i--) { const z = zones[i]; if (now >= z.until) { zones.splice(i, 1); continue; } if (now >= z.next) { z.next += z.every; const old = X.getAb(); X.setAb(z.ab); z.fn(z); X.setAb(old); } }
    for (let i = pzList.length - 1; i >= 0; i--) { const p = pzList[i], pz = p.pz;
      if (p.dead || !pz || pz.until <= now) { pzList.splice(i, 1); if (pz) p.pz = null; continue; }
      const by = pz.by; if (!by) continue;
      deal(by, p, V(by, 1, 0, 0) * pz.n * DT, { aoe: 1, dot: 1, atype: "pure", ab: "Poisoned Blades", noFinish: 1 });
      if (p.dead) continue;
      setFx(p, "grievous", .25, V(by, 1, 0, 1) / 100);
      if (rk(by, 1, 2)) setFx(p, "slow", .25, V(by, 1, 2, 0) / 100);
      if (rk(by, 1, 4) && pz.n >= 5) setFx(p, "weaken", .25);
    }
    for (let i = banners.length - 1; i >= 0; i--) if (banners[i].until <= now) banners.splice(i, 1);
    for (let i = domes.length - 1; i >= 0; i--) if (domes[i].until <= now) domes.splice(i, 1);
  }
  // ----- totems and relics -----
  function plantTotem(e) {
    const spring = rk(e, 1, 4) > 0, w = rk(e, 1, 2) ? Math.round(V(e, 1, 2, 0)) : 0;
    const o = add({ owner: e, pid: e.pid, kind: "totem", key: "totem", armour: "medium", x: e.x + .4, y: e.y + .2, maxhp: 120, atk: 0, range: 0, as: 1, spd: 0, armor: .2, life: T() + 7, v3: 1, gt: 1, ward: w, healAmt: V(e, 1, 0, 1) * (spring ? 1.5 : 1), red: V(e, 1, 0, 0) / 100 });
    o.hp = o.maxhp; o.hx = o.x; o.hy = o.y; totems.push(o);
    ev({ ty: "spell", sp: treeSp(e.cls, 1, 0), x: o.x, y: o.y, r: 2.5 });
  }
  function totemTick(e) {
    const now = T();
    if (now >= e.life || e.hp <= 0) { e.dead = true; ev({ ty: "die", id: e.id, x: e.x, y: e.y, fx: 0, ex: 1 }); const k = totems.indexOf(e); if (k >= 0) totems.splice(k, 1); const q = relics.indexOf(e); if (q >= 0) relics.splice(q, 1); return; }
    if (e.gt && X.tickN(10)) friendsNear(e.pid, e.x, e.y, 2.5).forEach(o => { if (o !== e && o.kind !== "totem") heal(o, e.healAmt, true, e); });
    if (e.relic && now >= e.nextPulse) { e.nextPulse = now + 2; aoe(e.x, e.y, 2.5, "#7fe08a", .5);
      foes(e.owner, e.x, e.y, 2.5).forEach(o => { if (o.kind === "champ") setFx(o, "slow", 2, .3); else cc(o, "stun", .6); }); }
  }
  function redirect(tgt, dmg) {
    if (!relics.length || tgt.kind === "totem" || tgt.kind === "castle") return dmg; const now = T();
    for (const r of relics) {
      if (r.dead || !allied(r.pid, tgt.pid) || d(r, tgt) > 3) continue;
      if (!r.rw || now - r.rw.t0 >= 1) r.rw = { t0: now, amt: 0 };
      const take = Math.min(dmg * .4, Math.max(0, r.maxhp * .25 - r.rw.amt)); if (take <= 0) continue;
      r.rw.amt += take; r.hp -= take; dmg -= take; if (r.hp <= 0) { r.hp = 0; X.kill(r, null); }
      return dmg;
    }
    return dmg;
  }
  // a hit aimed at an ally inside a Ward Totem is swallowed (enemy hero attacks and abilities only, not damage over time)
  function blocked(src, tgt, o) {
    if (!src || src.kind !== "champ" || o.dot || !totems.length) return false;
    for (const tt of totems) { if (tt.dead || !tt.ward || tt.wardLeft === 0 || !allied(tt.pid, tgt.pid) || tgt.kind === "totem" || d(tt, tgt) > 2.5 || !hostile(tt.pid, src.pid)) continue;
      if (tt.wardLeft === undefined) tt.wardLeft = tt.ward; tt.wardLeft--; txt(tgt, "Warded", "#bfe3ff"); return true; }
    return false;
  }
  // ----- the modifiers every hit passes through -----
  function mul(src, tgt, o, atype) {
    let m = 1; const now = T(), ph = atype !== "magic", isAb = !!(o.ab || X.getAb()) && !o.dot;
    if (src) {
      if (src.dmgV3) m *= src.dmgV3;
      if (src.cls === "warrior" && src.tr && rk(src, 1, 4) && src.hp / src.maxhp < .3) m *= 1.15;
      if (src.pid != null && soldier(src)) { const w = heroOf(src.pid, "warrior", 2, 2); if (w && d(w, src) <= 3) m *= 1 + V(w, 2, 2, 0) / 100; }
      if (src.cls === "shaman" && src.tr && rk(src, 0, 2) && (fxv(tgt, "slow") || fxv(tgt, "asdown"))) m *= 1 + V(src, 0, 2, 0) / 100;
      if (src.cls === "rogue" && src.tr && rk(src, 2, 2) && tgt.tgt === src) m *= 1 + V(src, 2, 2, 0) / 100;
      if (src.cls === "archer" && src.tr && rk(src, 1, 3) && (fxv(tgt, "root") || fxv(tgt, "slow"))) m *= 1 + V(src, 1, 3, 2) / 100;
      if (src.cls === "paladin" && src.tr && rk(src, 1, 2) && fxv(tgt, "hammered")) m *= 1 + V(src, 1, 2, 1) / 100;
      if (src.pid != null && src.kind !== "castle") { const pal = heroOf(src.pid, "paladin", 0, 0); if (pal && d(pal, src) <= ((pal.consecUntil > now && rk(pal, 0, 3)) ? 4 : 3)) m *= 1 + V(pal, 0, 0, 1) / 100; }
      if (src.zombieBonus) m *= 1.4;
      if (fxv(tgt, "curse")) m *= 1 + fxv(tgt, "curse");
      if (fxv(tgt, "plaguevuln")) m *= 1 + fxv(tgt, "plaguevuln");
      for (const b of banners) { if (!allied(src.pid, b.pid) || hyp(src.x - b.x, src.y - b.y) > b.r) continue;
        if (b.focus === tgt && tgt.kind !== "castle") m *= 1 + b.dmg;
        if (tgt.kind === "castle" && b.sap) m *= 1 + b.sap; }
      const sb = fxv(src, "siegebuf"); if (sb && tgt.kind === "castle") m *= 1 + sb;
    }
    if (tgt.cls === "warrior" && tgt.tr && tgt.br && tgt.br.until > now) m *= 1 + tgt.br.n * .03;
    if (tgt.cls === "warrior" && tgt.tr && rk(tgt, 2, 2) && friendsNear(tgt.pid, tgt.x, tgt.y, 3).filter(o => o.pid === tgt.pid && soldier(o)).length >= 2) m *= .88;
    if (tgt.physRed && ph) m *= 1 - tgt.physRed;
    if (ph && fxv(tgt, "physred")) m *= 1 - fxv(tgt, "physred");
    if (ph && totems.length && tgt.kind !== "totem") for (const tt of totems) if (!tt.dead && tt.gt && allied(tt.pid, tgt.pid) && d(tt, tgt) <= 2.5) { m *= 1 - tt.red; break; }
    if (tgt.pid != null && (tgt.kind === "unit" || tgt.kind === "summon")) { const w = heroOf(tgt.pid, "warrior", 0, 3); if (w && tgt !== w && shieldAmt(w) > 0 && d(w, tgt) <= 2) m *= 1 - V(w, 0, 3, 0) / 100; }
    if (src && src.range >= 2 && !o.aoe && domes.length) for (const dm of domes) if (allied(dm.pid, tgt.pid) && hyp(tgt.x - dm.x, tgt.y - dm.y) <= dm.r) { m *= .4; break; }
    if (!ph) {
      let mr = (tgt.mres || 0) + fxv(tgt, "mresbuf");
      if (tgt.pid != null && tgt.kind !== "castle") { const am = heroOf(tgt.pid, "mage", 2, 0); if (am && d(am, tgt) <= 3.5) mr += V(am, 2, 0, 1) / 100; const palS = heroOf(tgt.pid, "paladin", 0, 2); if (palS && d(palS, tgt) <= 3) mr += V(palS, 0, 2, 0) / 100; }
      if (totems.length && tgt.kind !== "totem") for (const tt of totems) if (!tt.dead && tt.gt && allied(tt.pid, tgt.pid) && d(tt, tgt) <= 2.5 && tt.owner && rk(tt.owner, 1, 3)) { mr += V(tt.owner, 1, 3, 1) / 100; break; }
      if (src && src.cls === "mage" && src.tr && rk(src, 2, 3) && isAb) mr *= 1 - V(src, 2, 3, 0) / 100;
      m *= 1 - mr;
    }
    if (src && src.cls === "mage" && src.tr && rk(src, 2, 3) && isAb && tgt.dmgRed) { const v = V(src, 2, 3, 0) / 100, a0 = Math.min(.8, tgt.armor + tgt.dmgRed), b0 = Math.min(.8, tgt.armor + tgt.dmgRed * (1 - v)); m *= (1 - b0) / (1 - a0); } // spells ignore part of damage reduction
    // what the target is suffering
    if (ph && tgt.pz && tgt.pz.until > now && tgt.pz.by && rk(tgt.pz.by, 1, 3)) m *= 1 + V(tgt.pz.by, 1, 3, 0) / 100;
    if (!ph && tgt.dots.length) { const bd = tgt.dots.find(x => x.key === "burn" && x.until > now && x.src && x.src.tr && rk(x.src, 0, 3)); if (bd) m *= 1 + V(bd.src, 0, 3, 0) / 100; }
    if ((fxv(tgt, "root") || fxv(tgt, "frozen") || fxv(tgt, "slow")) && tgt.shatter) m *= 1 + tgt.shatter;
    if (atype === "pierce" && fxv(tgt, "vulnpierce")) m *= 1 + fxv(tgt, "vulnpierce");
    if (src && fxv(tgt, "vulnrng") && (src.key === "bowman" || src.key === "sniper" || src.key === "centaur" || src.key === "mage" || src.cls === "mage" || src.cls === "archer")) m *= 1 + fxv(tgt, "vulnrng");
    return m;
  }
  // frost mages' Shatter works on the enemy, so it is kept on a lookup of who is rooted by whom
  function dodgeChance(tgt, src, o) {
    if (!src || !tgt.tr) return 0; if (fxv(tgt, "bladefury")) return 1;
    let c = 0; if (phys(src, o)) { c += tgt.dodge.all; if (tgt.cls === "rogue" && rk(tgt, 2, 2) && tgt.tgt === src) c += V(tgt, 2, 2, 1) / 100; } if ((src.range || 1.1) < 1.5) c += tgt.dodge.melee; return Math.min(.3, c);
  }
  function onDodge(tgt, src) {
    if (!tgt.tr || tgt.kind !== "champ") return;
    if (tgt.cls === "rogue") {
      if (rk(tgt, 2, 3)) { const f = tgt.flurry && tgt.flurry.until > T() ? tgt.flurry : { n: 0 }; tgt.flurry = { n: Math.min(5, f.n + 1), until: T() + 5 }; }
      if (rk(tgt, 2, 1) && !(tgt.icd.rip > T()) && live(src) && d(tgt, src) <= 1.5) {
        tgt.icd.rip = T() + ext([1.5, 1.2, 1.0], rk(tgt, 2, 1));
        withAb("Riposte", () => { deal(tgt, src, tgt.atk * V(tgt, 2, 1, 0), { aoe: 1, big: 1, counter: 1 }); setFx(src, "asdown", 4, .3); });
        X.abRec(tgt, "Riposte").casts++; slash(src, "#ffd54a");
      }
    }
    if (tgt.cls === "archer" && rk(tgt, 1, 0) && src && !(tgt.icd.fleet > T())) { tgt.icd.fleet = T() + FLEET_STEP_CD; const dd = d(tgt, src) || 1; tgt.x += (tgt.x - src.x) / dd * FLEET_STEP_R; tgt.y += (tgt.y - src.y) / dd * FLEET_STEP_R; }
  }
  // ----- what a hit does afterwards -----
  function onDamaged(tgt, src, dmg, o) {
    if (tgt.cad) tgt.cad = 0;
    if (src) { tgt.hitSrc = src; if (tgt.kind === "champ") tgt.lastHurt = { src, t: T(), ab: !!(o.ab || X.getAb()) && src.kind === "champ" }; }
    if (!tgt.tr || tgt.kind !== "champ") return;
    if (tgt.cls === "mage" && dmg > 0) { const now = T(); tgt.hurt2 = (tgt.hurt2 || []).filter(h => h[0] > now - 2); tgt.hurt2.push([now, dmg]); } // the last 2s of damage, for Teleport
    if (tgt.cls === "warrior" && rk(tgt, 0, 4) && shieldAmt(tgt) > 0 && src && (src.range || 1.1) < 1.5 && !o.reflected && live(src) && src.kind !== "castle") deal(tgt, src, dmg * .15, { aoe: 1, reflected: 1, ab: "Spiked Bulwark" });
    if (tgt.cls === "rogue" && rk(tgt, 2, 4) && !tgt.rolled && tgt.hp > 0 && tgt.hp / tgt.maxhp < .3 && src) {
      tgt.rolled = true; hide(tgt, 1.5, false); const dd = d(tgt, src) || 1; tgt.x += (tgt.x - src.x) / dd * EVASIVE_ROLL_R; tgt.y += (tgt.y - src.y) / dd * EVASIVE_ROLL_R; txt(tgt, "Evasive Roll", "#d6c2ff"); X.abRec(tgt, "Evasive Roll").casts++; }
    if (tgt.cls === "mage" && rk(tgt, 1, 4) && !tgt.snapUsed && tgt.hp > 0 && tgt.hp / tgt.maxhp < .35) { tgt.snapUsed = true; tgt.cds["1.1"] = 0; txt(tgt, "Cold Snap", "#9fd8ff"); }
    if (tgt.cls === "paladin" && rk(tgt, 2, 4) && !tgt.martyrUsed && tgt.hp > 0 && tgt.hp / tgt.maxhp < .2) { tgt.martyrUsed = true; setFx(tgt, "invuln", 2.5); heal(tgt, tgt.maxhp * .2, false, tgt, "Martyr's Vow"); txt(tgt, "Martyr's Vow", "#ffe082"); }
    if (tgt.cls === "necromancer" && rk(tgt, 2, 4) && !tgt.phylUsed && tgt.hp <= 0) { tgt.phylUsed = true; tgt.hp = Math.max(1, tgt.maxhp * .25); setFx(tgt, "invuln", 2.0); txt(tgt, "Phylactery", "#68e882"); }
    if (tgt.holyBlock && src && !o.aoe && rng() < tgt.holyBlock) { heal(tgt, dmg * .35, true, tgt, "Holy Shield"); }
    if (src && !o.reflected && live(src) && src.kind !== "castle" && shieldAmt(tgt) > 0) {
      const pal = heroOf(tgt.pid, "paladin", 2, 2);
      if (pal && d(pal, tgt) <= 4) deal(pal, src, V(pal, 2, 2, 0), { aoe: 1, reflected: 1, atype: "magic", ab: "Retribution Aura" });
    }
  }
  function onDealt(src, tgt, dmg, o) {
    if (src.cad) src.cad = 0;
    if (src.rallyUntil > T() && !src.rallyDone && tgt.kind !== "champ" && tgt.kind !== "castle") { src.rallyDone = true; cc(tgt, "stun", .8); }
    if (src.stealth && !o.keepStealth) unhide(src);
    if (src.healOwner && live(src.owner)) heal(src.owner, dmg * src.healOwner, true, src.owner, "Spirit Wolves");
    if (soldier(src) && src.kind === "unit") { const sh = heroOf(src.pid, "shaman", 2, 4); if (sh && d(sh, src) <= 4) heal(src, dmg * .1, true, sh, "Blood Pact"); }
    if (src.kind !== "champ" || !src.tr) return;
    const isAb = !!(o.ab || X.getAb()) && !o.dot;
    if (src.cls === "shaman" && rk(src, 2, 0) && !o.dot && o.ab !== "Spirit Leech") { let f = V(src, 2, 0, 0) / 100; if (src.offering) f *= V(src, 2, 3, 0); heal(src, dmg * f, true, src, "Spirit Leech"); }
    if (src.cls === "mage" && rk(src, 0, 0) && isAb && live(tgt) && tgt.kind !== "castle") {
      const dps = dmg * V(src, 0, 0, 0) / 100 / 4, old = tgt.dots.find(x => x.key === "burn" && x.src === src);
      if (old) { old.until = T() + 4; old.dps = Math.max(old.dps, dps); } else tgt.dots.push({ dps, until: T() + 4, src, key: "burn", ab: "Ignite" }); }
  }
  function onKill(v, src) {
    const now = T(), k = src && (src.owner || src);
    // a burning enemy bursts
    const bd = v.dots.find(x => x.key === "burn" && x.until > now && x.src && x.src.tr && !x.src.dead && rk(x.src, 0, 2));
    if (bd) { const m = bd.src; if (!(m.icd.comb && m.icd.comb.t === Math.floor(now) && m.icd.comb.n >= 3)) { m.icd.comb = { t: Math.floor(now), n: (m.icd.comb && m.icd.comb.t === Math.floor(now) ? m.icd.comb.n : 0) + 1 };
      withAb("Combustion", () => { aoe(v.x, v.y, 1, "#ff8a2a", .4); foes(m, v.x, v.y, 1).forEach(o => deal(m, o, V(m, 0, 2, 0), { aoe: 1, big: 1 })); }); } }
    // Paladin Redemption & Necromancer Raise Dead trigger on nearby deaths
    if (v.kind === "unit" || v.kind === "summon") {
      order.forEach(pid => {
        const pal = heroOf(pid, "paladin", 0, 4);
        if (pal && hostile(pid, v.pid) && d(pal, v) <= 3 && !(pal.icd.redemp > now)) {
          pal.icd.redemp = now + 1;
          heal(pal, pal.maxhp * .04, true, pal, "Redemption");
          const aw = minBy(friendsNear(pid, pal.x, pal.y, 3).filter(o => o !== pal && live(o) && o.hp < o.maxhp), o => o.hp / o.maxhp);
          if (aw) heal(aw, aw.maxhp * .04, true, pal, "Redemption");
        }
        const nec = heroOf(pid, "necromancer", 0, 0);
        if (nec && v.key !== "skel_hero" && d(nec, v) <= 4 && !(nec.icd.raise > now) && rng() < V(nec, 0, 0, 0) / 100) {
          nec.icd.raise = now + 2;
          raiseSkeleton(nec, v.x, v.y, 12, false);
        }
      });
    }
    if (v.key === "skel_hero" && v.owner && live(v.owner) && rk(v.owner, 0, 3)) {
      aoe(v.x, v.y, 1.4, "#68e882", .4);
      foes(v.owner, v.x, v.y, 1.4).forEach(o => deal(v.owner, o, V(v.owner, 0, 3, 1), { aoe: 1, atype: "magic", ab: "Grave March" }));
    }
    if (!k || !k.tr || k.kind !== "champ") { // soldiers killing near a Blood Rage warrior
      if (src && src.kind === "unit") { const w = heroOf(src.pid, "warrior", 1, 3); if (w && src.range < 1.5 && d(w, src) <= 3) rage(w); }
      return; }
    if (k.cls === "warrior") {
      if (rk(k, 1, 2) && !(k.icd.thirst > now)) { k.icd.thirst = now + .5; heal(k, k.maxhp * V(k, 1, 2, 0) / 100, false, k, "Bloodthirst"); }
      if (rk(k, 1, 3)) rage(k);
      if (k.whirl && k.whirl.until > now && v.kind === "champ" && !(k.icd.whirlr > now)) { k.icd.whirlr = now + 10; const rem = k.cds["1.1"] - now; if (rem > 0) k.cds["1.1"] -= rem / 2; }
    }
    if (k.cls === "rogue" && rk(k, 0, 3) && (v.kind === "champ" || !(k.icd.vanish > now))) { k.icd.vanish = now + nodeVal("rogue", 0, 3, 0, rk(k, 0, 3), V2(k)); hide(k, 3, true); txt(k, "Vanish", "#d6c2ff"); }
  }
  function rage(w) { const now = T(); w.br = { n: Math.min(6, (w.br && w.br.until > now ? w.br.n : 0) + 1), until: now + 6 }; }
  // gold: Bounty Hunter
  const goldMul = (kc, v) => (v.kind === "champ" && kc.kind === "champ" && kc.tr && kc.cls === "archer" && rk(kc, 2, 4) ? 1.5 : 1);
  const wallMul = e => { let m = 1; const sb = fxv(e, "siegebuf"); if (sb) m *= 1 + sb; for (const b of banners) if (b.sap && allied(e.pid, b.pid) && hyp(e.x - b.x, e.y - b.y) <= b.r) m *= 1 + b.sap; return m; };
  // ----- basic attacks -----
  function addPoison(by, tgt, n) {
    if (!live(tgt) || tgt.kind === "castle" || tgt.kind === "totem") return; const now = T();
    const p = tgt.pz && tgt.pz.until > now ? tgt.pz : (tgt.pz = { n: 0, by, until: 0 }); p.n = Math.min(5, p.n + n); p.until = now + 6; p.by = by; if (!pzList.includes(tgt)) pzList.push(tgt);
  }
  function basic(e, o) {
    const c = e.cls; let amt = e.atk, crit = false;
    if (c === "shaman" && rk(e, 0, 0)) amt *= 1 + V(e, 0, 0, 0) / 100;
    if (c === "archer" && rk(e, 2, 0)) { const a = e.aim, n = a && a.tgt === o ? a.n : 0; if (n && rng() < Math.min(5, n) * V(e, 2, 0, 0) / 100) crit = true; e.aim = { tgt: o, n: n + 1 }; }
    if (c === "rogue" && e.stealth && rk(e, 0, 1)) return ambush(e, o);
    const dealt = deal(e, o, amt, crit ? { crit: 1, big: 1, critMul: 1.75 } : {});
    if (!dealt || !live(o)) { if (c === "mage" && rk(e, 2, 4)) e.msl = (e.msl || 0) + 1; return dealt; }
    if (c === "warrior") {
      if (rk(e, 1, 0)) { const f = V(e, 1, 0, 0) / 100; foes(e, o.x, o.y, 1.2).filter(x => x !== o).sort((a, b) => d(a, o) - d(b, o) || a.id - b.id).slice(0, 2).forEach(x => deal(e, x, e.atk * f, { aoe: 1 })); }
      if (e.avatar) { aoe(o.x, o.y, 1.2, "#ffe082", .3); foes(e, o.x, o.y, 1.2).forEach(x => { if (x !== o) deal(e, x, e.atk * (P[e.pid] && P[e.pid].balV5 ? AVATAR_V5.splash : .5), { aoe: 1 }); if (x.kind !== "champ") cc(x, "stun", .5); }); if (o.kind !== "champ") cc(o, "stun", .5); }
    }
    if (c === "shaman" && rk(e, 0, 0)) { const x = minBy(foes(e, o.x, o.y, 2).filter(q => q !== o), q => d(q, o)); if (x) { shot(o, x, "#8fd3ff", 1); deal(e, x, e.atk * V(e, 0, 0, 1) / 100, { aoe: 1 }); } }
    if (c === "mage") {
      if (rk(e, 0, 3) && o.dots) { const bd = o.dots.find(x => x.key === "burn" && x.src === e && x.until > T()); if (bd) bd.until = T() + 4; }
      if (rk(e, 1, 0)) { const v = V(e, 1, 0, 0) / 100; setFx(o, "slow", 3, v); setFx(o, "asdown", 3, v); if (rk(e, 1, 2)) o.shatter = V(e, 1, 2, 0) / 100; }
      if (rk(e, 2, 4)) { e.msl = (e.msl || 0) + 1; if (e.msl % 3 === 0) { const h = o.kind === "champ" ? o : minBy(foes(e, o.x, o.y, 3).filter(x => x.kind === "champ"), x => d(x, o)); if (h) { shot(e, h, "#c9a0ff", 1); deal(e, h, e.atk * .75, { aoe: 1 }); setFx(h, "cdfreeze", 1.5); } friendsNear(e.pid, e.x, e.y, 3.5).forEach(u => setFx(u, "asbuf", 3.5, .25)); aoe(e.x, e.y, 2.5, "#c9a0ff", .35); } }
    }
    if (c === "rogue" && rk(e, 1, 0)) { addPoison(e, o, 1); e.psn = (e.psn || 0) + 1; // every 2nd hit the poison spreads a stack to the nearest other enemy within 1.5 tiles
      if (e.psn % 2 === 0) { const n = minBy(foes(e, o.x, o.y, 1.5).filter(x => x !== o && x.kind !== "castle" && live(x)), x => d(x, o) * 1e3 + x.id); if (n) { shot(o, n, "#7ad84a", 1); addPoison(e, n, 1); } } }
    if (c === "archer" && rk(e, 0, 2) && rng() < V(e, 0, 2, 0) / 100) { const x = minBy(foes(e, o.x, o.y, 2).filter(q => q !== o), q => d(q, o)); if (x) { shot(o, x, "#f1e6c0", 2); deal(e, x, e.atk * .5, { aoe: 1 }); } }
    if (c === "paladin") {
      if (e.zealLeft > 0) e.zealLeft--;
      if (rk(e, 1, 0)) { e.hcnt = (e.hcnt || 0) + 1; if (e.hcnt % 3 === 0) withAb("Blessed Hammer", () => spawnHammerWave(e, e.x, e.y, e.atk * V(e, 1, 0, 0) / 100)); }
    }
    if (c === "necromancer") {
      if (rk(e, 1, 0)) { setFx(o, "curse", 4, V(e, 1, 0, 0) / 100); heal(e, V(e, 1, 0, 1), true, e, "Soul Bolt"); if (rk(e, 1, 2)) { const sl = V(e, 1, 2, 0) / 100; setFx(o, "slow", 4, sl); setFx(o, "asdown", 4, sl); } }
      if (rk(e, 2, 0) && o.kind !== "castle") {
        const dps = V(e, 2, 0, 0), old = o.dots.find(x => x.key === "rot" && x.src === e);
        if (old) { old.until = T() + 4; old.dps = Math.max(old.dps, dps); } else o.dots.push({ dps, until: T() + 4, src: e, key: "rot", ab: "Blighted Touch" });
      }
      if (e.zombieBonus) {
        heal(e, dealt * .25, true, e, "Abomination Form");
        foes(e, o.x, o.y, 1.3).filter(x => x !== o).forEach(x => deal(e, x, e.atk * .45, { aoe: 1, ab: "Abomination Form" }));
      }
    }
    return dealt;
  }
  function ambush(e, o) {
    const r = rk(e, 0, 1), dmg = (V(e, 0, 1, 0) + e.atk) * 2;
    withAb("Ambush", () => { slash(o, "#ffd54a"); deal(e, o, dmg, { aoe: 1, big: 1, crit: 1, noFinish: 1 }); if (live(o)) { cc(o, "stun", V(e, 0, 1, 1)); if (rk(e, 0, 4)) { setFx(o, "silence", 1.5); setFx(o, "vuln", 3, .2); } } });
    X.abRec(e, "Ambush").casts++; ev({ ty: "spell", sp: treeSp(e.cls, 0, 1), x: o.x, y: o.y - .2, r: 1 }); return r ? dmg : 0;
  }
  // a Rogue hidden by Shadowstep goes for the backline: the Mage and Ranger first, then any hero, then ranged soldiers
  function stealthTarget(e) {
    if (!e.tr || !e.stealth) return null;
    const c = ents.filter(o => !o.dead && o.kind !== "castle" && o.kind !== "totem" && hostile(e.pid, o.pid) && X.fighting(o.pid) && X.vis(o, e));
    const hs = c.filter(o => o.kind === "champ" && (o.cls === "mage" || o.cls === "archer") && d(o, e) <= 16); if (hs.length) return minBy(hs, o => d(o, e));
    const h2 = c.filter(o => o.kind === "champ" && d(o, e) <= 16); if (h2.length) return minBy(h2, o => d(o, e));
    const bl = c.filter(o => backline(o) && d(o, e) <= 12); return bl.length ? minBy(bl, o => d(o, e)) : null;
  }
  // ----- trap and wall hooks used by the Ranger -----
  function trapFire(tr, o) {
    const e = tr.owner, r = tr.rank; aoe(tr.x, tr.y, .7, "#c7ccd1", .6);
    withAb("Spike Trap", () => { deal(e, o, nodeVal("archer", 1, 1, 0, r, V2(e)) + e.atk, { aoe: 1, big: 1, atype: "pure" }); if (live(o)) cc(o, "root", nodeVal("archer", 1, 1, 1, r, V2(e)));
      if (rk(e, 1, 3)) { const rad = V(e, 1, 3, 0), sl = V(e, 1, 3, 1) / 100; aoe(tr.x, tr.y, rad, "#c9a46a", .5); foes(e, tr.x, tr.y, rad).forEach(x => setFx(x, "slow", 4, sl)); } });
    X.abRec(e, "Spike Trap").casts++; if (!tr.free) tr.used = true; tr.used = true;
  }
  function dropTrap(e, x, y, rank) { const tr = { pid: e.pid, type: "spike", ranger: true, rank, x, y, used: false, t0: T(), until: T() + 8 }; Object.defineProperty(tr, "owner", { value: e, enumerable: false }); traps.push(tr); } // the owner stays out of the saved result (it points at the whole battle)
  // ======================================================================== the skills ========================================================================
  const FN = {};
  const nearest = (e, r) => minBy(foes(e, e.x, e.y, r), o => d(o, e));
  const fighters = (e, x, y, r) => foes(e, x, y, r).filter(o => o.kind !== "castle"); // enemies a skill can be aimed at (castles are handled by forts)
  // free casting (27 Nov): skills cast whenever they are ready and something is in reach. Ultimates still wait for a moment that
  // matters: an enemy hero within their reach, sudden death with any enemy in reach, or ULT_CROWD+ enemies in reach.
  // area spells are worth a cast on 2+ enemies or on a hero (28 Nov), as a player would use them
  const worth = l => l.length >= 2 || l.some(o => o.kind === "champ");
  const heroAt = (e, r) => { const h = minBy(fighters(e, e.x, e.y, r).filter(o => o.kind === "champ"), o => d(o, e)); return h ? { x: h.x, y: h.y, o: h } : null; };
  const isFighting = o => { const now = T(); return (o.hitT != null && now - o.hitT < 2.5) || (o.dealT != null && now - o.dealT < 2.5) || (live(o.tgt) && d(o, o.tgt) <= (o.range || 1.1) + .8); };
  const unitWeight = (e, o, goal) => { let w = o.kind === "champ" ? 2.5 + (X.isBounty(o.pid) ? .8 : 0) : o.kind === "castle" ? 2.5 : (siege(o) || o.merc) ? 1.5 : 1; if (goal && o.pid === goal) w *= 1.35; return w; };
  function bestClump(e, range, rad, opts = {}) {
    const goal = X.goalPid ? X.goalPid(e) : null;
    const cands = fighters(e, e.x, e.y, range).concat(opts.castle ? forts(e, e.x, e.y, range) : []);
    let best = null;
    cands.forEach(c => {
      const inR = fighters(e, c.x, c.y, rad).concat(opts.castle ? forts(e, c.x, c.y, rad) : []);
      if (!inR.length) return;
      const comb = inR.filter(q => q.kind === "castle" || isFighting(q)).length;
      if (opts.inCombat && comb === 0) return;
      const score = inR.reduce((s, q) => s + unitWeight(e, q, goal), 0);
      if (!best || score > best.score || (score === best.score && c.id < best.o.id)) best = { x: c.x, y: c.y, o: c, score, n: inR.length, comb, hasHero: inR.some(q => q.kind === "champ") };
    });
    return best;
  }
  function liveAllies(e, r) {
    const list = friendsNear(e.pid, e.x, e.y, r).filter(o => o !== e && o.kind !== "totem" && o.kind !== "castle");
    const avgHp = list.length ? list.reduce((s, o) => s + o.hp / o.maxhp, 0) / list.length : 0;
    const now = T(), takingDmg = list.filter(o => o.hitT != null && now - o.hitT < 2.5).length, inCombat = list.filter(isFighting).length;
    return { list, n: list.length, avgHp, takingDmg, inCombat };
  }
  function standGround(e) {
    if (!live(e) || e.kind !== "champ") return false;
    if (fxv(e, "undying") || fxv(e, "bladefury")) return true;
    if (domes.some(dm => allied(dm.pid, e.pid) && hyp(e.x - dm.x, e.y - dm.y) <= dm.r)) return true;
    if (relics.some(r => !r.dead && allied(r.pid, e.pid) && d(r, e) <= 3)) return true;
    return false;
  }
  const ultFallback = (e, r) => { const f = fighters(e, e.x, e.y, r); if (!f.length) return false; return X.sd() || (e.hp / e.maxhp <= .35 && f.some(o => o.kind === "champ")); };
  const ultGo = (e, r) => { const f = fighters(e, e.x, e.y, r); return f.some(o => o.kind === "champ") || (X.sd() && f.length > 0) || f.length >= ULT_CROWD; };
  const clusterAt = (e, cx, cy, r) => foes(e, cx, cy, r);
  // the point near the caster where the most enemies stand, within `range` of the caster; each candidate is an enemy's position
  function densest(e, range, rad, need) {
    let best = null, bn = need - 1;
    foes(e, e.x, e.y, range + rad).forEach(o => { if (d(o, e) > range) return; const n = foes(e, o.x, o.y, rad).length; if (n > bn) { best = o; bn = n; } });
    return best ? { x: best.x, y: best.y, n: bn, o: best } : null;
  }
  // ---- Warrior ----
  FN["warrior.0.1"] = (e, r) => {
    if (!fighters(e, e.x, e.y, 2).length) return false;
    foes(e, e.x, e.y, 2).forEach(o => { if (siege(o)) return; cc(o, "taunt", 3); o.tauntBy = e; ev({ ty: "taunt", id: o.id, to: e.id, dur: o.kind === "champ" ? 1.5 : 3 }); });
    const amt = addShield(e, e.maxhp * V(e, 0, 1, 0) / 100, 6);
    if (rk(e, 0, 3) && amt > 0) friendsNear(e.pid, e.x, e.y, 2).filter(o => o !== e && soldier(o)).forEach(o => addShield(o, amt * V(e, 0, 3, 1) / 100, 6));
    return true;
  };
  FN["warrior.0.2"] = (e, r) => {
    const near = fighters(e, e.x, e.y, 1.8), h = minBy(near.filter(o => o.kind === "champ"), o => d(o, e)) || minBy(near, o => d(o, e)); if (!h) return false;
    slash(h, "#7fb2ff"); deal(e, h, V(e, 0, 2, 0) + e.atk * .5, { aoe: 1, big: 1 }); cc(h, "stun", .5); addShield(e, e.maxhp * V(e, 0, 2, 1) / 100, 4); return { x: h.x, y: h.y };
  };
  FN["warrior.0.5"] = e => { // Fortress Wall: min 3 allies in combat taking damage, or fallback
    const al = liveAllies(e, 2.8), near = fighters(e, e.x, e.y, 3.5), ranged = fighters(e, e.x, e.y, 5).some(o => (o.range || 1.1) >= 2);
    const ideal = al.inCombat >= 3 && al.takingDmg >= 1 && al.avgHp >= .3 && (ranged || near.some(o => o.kind === "champ") || near.length >= 3);
    if (!ideal && !ultFallback(e, 3.5)) return false;
    const dm = { pid: e.pid, x: e.x, y: e.y, r: 2.5, until: T() + 7 }; domes.push(dm);
    addZone(e, { x: e.x, y: e.y, r: 2.5, dur: 7, every: 1, c: "#7fb2ff", k: "dome", fn: () => friendsNear(e.pid, dm.x, dm.y, 2.5).forEach(o => heal(o, o.maxhp * .03, true, e)) });
    return true;
  };
  FN["warrior.1.1"] = (e, r) => {
    const ww = fighters(e, e.x, e.y, 1.6); if (!worth(ww) && !(!ww.length && forts(e, e.x, e.y, 1.6).length)) return false;
    const dm = V(e, 1, 1, 0) + e.atk * .4, name = "Executioner's Whirlwind"; e.whirl = { until: T() + 2 };
    for (let k = 0; k < 4; k++) pending.push({ ab: name, at: +(T() + k * .5).toFixed(2), fn: () => { if (e.dead) return; aoe(e.x, e.y, 1.6, "#d9d9e0", .35); foes(e, e.x, e.y, 1.6).concat(forts(e, e.x, e.y, 1.6)).forEach(o => deal(e, o, dm, { aoe: 1, big: 1 })); } });
    return true;
  };
  FN["warrior.1.5"] = e => { // Avatar of War: wait until below 55% HP taking hits in a real fight (never waste at full HP)
    const near = fighters(e, e.x, e.y, 2.5), taking = e.hitT != null && T() - e.hitT < 2.5;
    const ideal = e.hp / e.maxhp <= .55 && taking && (near.some(o => o.kind === "champ") || near.length >= 3);
    if (!ideal && !ultFallback(e, 2.5)) return false;
    const now = T(), dur = AVATAR_V5.dur; e.avatar = now + dur; setFx(e, "undying", dur); setFx(e, "ccimm", dur); setFx(e, "asbuf", dur, .5); return true;
  };
  FN["warrior.2.1"] = (e, r) => {
    if (!fighters(e, e.x, e.y, 2).length && !forts(e, e.x, e.y, 2).length) return false;
    const bn = { pid: e.pid, x: e.x, y: e.y, r: 3.5, until: T() + 10, dmg: V(e, 2, 1, 0) / 100, sap: rk(e, 2, 3) ? V(e, 2, 3, 0) / 100 : 0, focus: null };
    banners.push(bn);
    addZone(e, { x: e.x, y: e.y, r: 3.5, dur: 10, every: 1, c: "#e2a33c", k: "banner", fn: () => { bn.focus = minBy(foes(e, bn.x, bn.y, 4), q => -q.hp) || null; } });
    if (rk(e, 2, 4)) foes(e, e.x, e.y, 2).forEach(q => { if (q.kind !== "champ") cc(q, "stun", 1); });
    return true;
  };
  FN["warrior.2.5"] = e => { // Rallying Charge: 2+ healthy soldiers charging into combat within 5 tiles
    const own = ents.filter(o => !o.dead && o.pid === e.pid && o.kind === "unit" && !siege(o) && o.key !== "guard");
    const avgHp = own.length ? own.reduce((s, o) => s + o.hp / o.maxhp, 0) / own.length : 0;
    const near = fighters(e, e.x, e.y, 5), fts = forts(e, e.x, e.y, 5);
    const ideal = own.length >= 2 && avgHp >= .35 && (near.some(o => o.kind === "champ") || near.length >= 3 || fts.length > 0);
    if (!ideal && !(own.length >= 1 && ultFallback(e, 5))) return false;
    own.forEach(o => { setFx(o, "msbuf", 8, .6); setFx(o, "atkbuf", 8, .3); setFx(o, "ccimm", 8); o.rallyUntil = T() + 8; o.rallyDone = false; });
    return true;
  };
  // ---- Shaman ----
  function chain(e, first, jumps, dmg0, slow, conduct) {
    let cur = first, from = e, dmg = dmg0; const hit = new Set();
    for (let j = 0; j < jumps && cur; j++) { shot(from, cur, "#8fd3ff", 2); deal(e, cur, dmg, { aoe: 1, big: 1 }); if (live(cur)) { if (slow) setFx(cur, "slow", 4, .2); if (conduct) setFx(cur, "vulnrng", 8, conduct); }
      hit.add(cur); from = cur; dmg *= .85; cur = minBy(foes(e, cur.x, cur.y, 2).concat(forts(e, cur.x, cur.y, 2)).filter(x => !hit.has(x)), x => d(x, from)); }
  }
  FN["shaman.0.1"] = (e, r) => {
    const inR = fighters(e, e.x, e.y, 2), f = minBy(inR.filter(o => o.kind === "champ" || fighters(e, o.x, o.y, 2).length >= 2), o => -foes(e, o.x, o.y, 2).length * 10 + d(o, e)) || (!inR.length && (fortSpot(e, 2) || {}).o); if (!f) return false;
    chain(e, f, ext([3, 4, 4], r) + (rk(e, 0, 4) ? 2 : 0), V(e, 0, 1, 1) + e.atk * .5, true, rk(e, 0, 3) ? V(e, 0, 3, 0) / 100 : 0); return true;
  };
  FN["shaman.0.5"] = e => { // Chrono-Storm: in-combat clump (including castles) within 4.5 tiles
    let p = bestClump(e, 4.5, 3, { castle: true, inCombat: true });
    if (!p || p.score < 5) p = ultFallback(e, 4.5) ? bestClump(e, 4.5, 3, { castle: true }) : null;
    if (!p) return false;
    const dmg = (45 + e.atk * .3) / 2;
    foes(e, p.x, p.y, 3).forEach(o => pull(o, p.x, p.y, 1.5));
    addZone(e, { x: p.x, y: p.y, r: 3, dur: 6, every: .5, c: "#9fd0ff", k: "storm", fn: z => { foes(e, z.x, z.y, z.r).forEach(o => { deal(e, o, dmg, { aoe: 1 }); setFx(o, "asdown", .6, .4); }); forts(e, z.x, z.y, z.r).forEach(c => deal(e, c, dmg, { aoe: 1 })); } });
    return { x: p.x, y: p.y };
  };
  FN["shaman.1.1"] = (e, r) => {
    if (!fighters(e, e.x, e.y, 2).length) return false;
    const n = ext([2, 3, 3], r), dur = V(e, 1, 1, 1);
    foes(e, e.x, e.y, 2).sort((a, b) => d(a, e) - d(b, e) || a.id - b.id).slice(0, n).forEach(o => { cc(o, "root", dur); aoe(o.x, o.y, .6, "#8a5a2b", .6); }); return true;
  };
  FN["shaman.1.5"] = e => { // Totem of the Titan: min 3 allies in combat taking damage, or fallback
    const al = liveAllies(e, 3), near = fighters(e, e.x, e.y, 3.5);
    const ideal = al.inCombat >= 3 && al.takingDmg >= 1 && al.avgHp >= .3 && (near.some(o => o.kind === "champ") || near.length >= 4);
    if (!ideal && !ultFallback(e, 3.5)) return false;
    const o = add({ owner: e, pid: e.pid, kind: "totem", key: "relic", armour: "heavy", x: e.x + .5, y: e.y, maxhp: e.maxhp * 2.5, atk: 0, range: 0, as: 1, spd: 0, armor: .2, life: T() + 8, v3: 1, relic: 1, nextPulse: T() + 2 });
    o.hp = o.maxhp; o.hx = o.x; o.hy = o.y; relics.push(o); totems.push(o); return { x: o.x, y: o.y };
  };
  FN["shaman.2.1"] = (e, r) => {
    const ns = foes(e, e.x, e.y, 2).sort((a, b) => d(a, e) - d(b, e) || a.id - b.id).slice(0, 3); if (!ns.length) return false;
    let tot = 0; ns.forEach(o => { shot(o, e, "#c9a0ff", 2); tot += deal(e, o, V(e, 2, 1, 0) + e.atk * .5, { aoe: 1, big: 1 }); }); addShield(e, tot, 6); return true;
  };
  FN["shaman.2.2"] = (e, r) => {
    const h = foes(e, e.x, e.y, 3).find(o => o.kind === "champ" && !fxv(o, "weaken")); if (!h) return false;
    setFx(h, "weaken", V(e, 2, 2, 0)); return { x: h.x, y: h.y };
  };
  FN["shaman.2.5"] = e => { // Spirit Wolves: summon early in a real clash (within 3.5 tiles) or when hurt in combat
    const near = fighters(e, e.x, e.y, 3.5);
    const ideal = near.some(o => o.kind === "champ") || near.length >= 4 || (e.hp / e.maxhp <= .65 && near.length > 0) || forts(e, e.x, e.y, 3).length > 0;
    if (!ideal && !ultFallback(e, 3.5)) return false;
    foes(e, e.x, e.y, 2).forEach(o => cc(o, "stun", 1.5));
    [-1, 0, 1].forEach(s => { const w = add({ owner: e, pid: e.pid, kind: "summon", key: "wolf", atype: "blade", armour: "medium", x: e.x + s * .5, y: e.y + .3, maxhp: 630, atk: 48, range: 1.1, as: .8, spd: 2.5, armor: .15, life: T() + 30, healOwner: .15 }); w.hp = w.maxhp; w.hx = w.x; w.hy = w.y; });
    aoe(e.x, e.y, 2.2, "#bfe3ff", .9); ev({ ty: "ultfx", k: "spirit", x: e.x, y: e.y, r: 2.2, col: P[e.pid].color, dur: 1.8 }); return true;
  };
  // ---- Rogue ----
  FN["rogue.0.2"] = (e, r) => {
    const n = fighters(e, e.x, e.y, 2); if (!n.length) return false;
    aoe(e.x, e.y, 2, "#55525e", 1.4); n.forEach(o => { setFx(o, "blind", V(e, 0, 2, 0), .4); if (o.tgt === e) o.tgt = null; if (o.aggro && o.aggro.src === e) o.aggro = null; }); return true;
  };
  FN["rogue.0.5"] = e => { // Shadow Dance: 4.5-tile backline assassination; cycles all 5 strikes onto surviving targets
    const all = fighters(e, e.x, e.y, 4.5), bl = all.filter(backline), pool = bl.length ? bl : all;
    if (!pool.length) return false;
    const goal = X.goalPid ? X.goalPid(e) : null;
    const ideal = bl.some(o => o.kind === "champ" && o.hp / o.maxhp <= .6) || bl.length >= 2 || (all.some(o => o.kind === "champ") && all.length >= 2);
    if (!ideal && !ultFallback(e, 4.5)) return false;
    const order2 = pool.sort((a, b) => ((b.pid === goal ? 1 : 0) - (a.pid === goal ? 1 : 0)) || ((b.kind === "champ" ? 1 : 0) - (a.kind === "champ" ? 1 : 0)) || (a.hp / a.maxhp - b.hp / b.maxhp) || d(a, e) - d(b, e) || a.id - b.id).slice(0, 5);
    const rankA = Math.max(1, rk(e, 0, 1)), dm = (nodeVal("rogue", 0, 1, 0, rankA, V2(e)) + e.atk) * 2 * .8;
    hide(e, 4, false);
    for (let k = 0; k < 5; k++) pending.push({ ab: "Shadow Dance", at: +(T() + .8 * (k + 1)).toFixed(2), fn: () => {
      if (e.dead) return;
      const cand = order2[k % order2.length], v = live(cand) ? cand : order2.find(live); if (!v) return;
      const ox = e.x, oy = e.y; e.x = v.x + .4; e.y = v.y + .1;
      ev({ ty: "ultfx", k: "assassin", x0: ox, y0: oy, x: v.x, y: v.y, r: 1, dur: .6 }); slash(v, "#ff4a4a"); deal(e, v, dm, { aoe: 1, big: 1, noFinish: 1, keepStealth: 1 }); } });
    return true;
  };
  FN["rogue.1.1"] = (e, r) => {
    const m = fighters(e, e.x, e.y, 1.8); if (!worth(m)) return false;
    const cx = m.reduce((s, o) => s + o.x, 0) / m.length, cy = m.reduce((s, o) => s + o.y, 0) / m.length, dps = V(e, 1, 1, 0), sl = V(e, 1, 1, 1) / 100, seen = new Map();
    addZone(e, { x: cx, y: cy, r: 1.2, dur: 5, every: 1, c: "#7ad84a", k: "poison", fn: z => foes(e, z.x, z.y, z.r).forEach(o => { deal(e, o, dps, { aoe: 1, atype: "pure", noFinish: 1 }); setFx(o, "slow", 1.1, sl); if (seen.get(o) !== T()) { seen.set(o, T()); addPoison(e, o, 1); } }) });
    return { x: cx, y: cy };
  };
  FN["rogue.1.5"] = e => { // Deadly Cloud: in-combat clump within 3.5 tiles
    let p = bestClump(e, 3.5, 2, { inCombat: true });
    if (!p || p.score < 4.5) p = ultFallback(e, 3.5) ? bestClump(e, 3.5, 2) : null;
    if (!p) return false;
    const dps = (30 + e.atk * .4) / 2;
    addZone(e, { x: p.x, y: p.y, r: 2, dur: 7, every: .5, c: "#7ad84a", k: "poison", fn: z => foes(e, z.x, z.y, z.r).forEach(o => { deal(e, o, dps, { aoe: 1, atype: "pure", noFinish: 1 }); addPoison(e, o, 1); setFx(o, "blind", .6, .4); }) });
    return { x: p.x, y: p.y };
  };
  FN["rogue.2.5"] = e => { // Blade Fury: engage a hero duel (below 75% HP or taking hits) or 4+ melee enemies
    const near = fighters(e, e.x, e.y, 2), hs = near.filter(o => o.kind === "champ"), taking = e.hitT != null && T() - e.hitT < 2.5;
    const ideal = (hs.length > 0 && (e.hp / e.maxhp <= .75 || taking)) || near.filter(o => (o.range || 1.1) < 1.5).length >= 4;
    if (!ideal && !ultFallback(e, 2)) return false;
    const h = minBy(hs, o => d(o, e)) || minBy(near, o => d(o, e)); if (!h) return false;
    setFx(e, "bladefury", 5);
    for (let k = 0; k < 8; k++) pending.push({ ab: "Blade Fury", at: +(T() + .6 * (k + 1)).toFixed(2), fn: () => { if (e.dead || h.dead || d(e, h) > 2.4) return; slash(h, "#ff4a4a"); deal(e, h, e.atk * 1.4, { aoe: 1, big: 1, pierce: 1, noFinish: 1 }); } });
    return { x: h.x, y: h.y };
  };
  // ---- Mage ----
  FN["mage.0.1"] = (e, r) => {
    const rg = 2;
    const p = densest(e, rg, 1.3, 2) || heroAt(e, rg) || (!fighters(e, e.x, e.y, rg).length && fortSpot(e, rg)); if (!p) return false;
    shot(e, p.o, "#ff8a2a", 3);
    forts(e, p.x, p.y, 1.3).forEach(c => deal(e, c, V(e, 0, 1, 0) + e.atk, { aoe: 1, big: 1 }));
    foes(e, p.x, p.y, 1.3).forEach(o => { let dm = V(e, 0, 1, 0) + e.atk; if (o === p.o && o.kind === "champ" && rk(e, 0, 4)) dm *= 1.5; deal(e, o, dm, { aoe: 1, big: 1 }); if (live(o) && o.kind !== "champ") cc(o, "stun", .5); });
    aoe(p.x, p.y, 1.3, "#ff8a2a", .5); return { x: p.x, y: p.y };
  };
  FN["mage.0.5"] = e => { // Meteor Strike: in-combat clump + castles within 4.5 tiles, or uncontested/target castle
    let best = bestClump(e, 4.5, 3, { castle: true, inCombat: true });
    if (!best || best.score < 5.5) {
      const goal = X.goalPid ? X.goalPid(e) : null, fts = forts(e, e.x, e.y, 4.5);
      const tgtFort = fts.find(c => c.pid === goal) || (!fighters(e, e.x, e.y, 4.5).length ? fts[0] : null);
      if (tgtFort) best = { x: tgtFort.x, y: tgtFort.y };
      else best = ultFallback(e, 4.5) ? bestClump(e, 4.5, 3, { castle: true }) : null;
    }
    if (!best) return false;
    const x = best.x, y = best.y; ev({ ty: "warn", x, y, r: 3, c: "#ff5a2a", dur: 1.6 }); ev({ ty: "ultfx", k: "meteorfall", x, y, r: 3, dur: 1.6 });
    pending.push({ ab: "Meteor Strike", at: +(T() + 1.6).toFixed(2), fn: () => {
      ev({ ty: "ultfx", k: "meteorhit", x, y, r: 3, dur: 2.2 }); aoe(x, y, 3, "#ff7a2a", 1.2); aoe(x, y, 1.8, "#ffd27a", .8);
      foes(e, x, y, 3).forEach(o => { deal(e, o, 600 + e.atk * 3, { aoe: 1, big: 1 }); if (live(o)) cc(o, "stun", 1.5); });
      ents.filter(c => !c.dead && c.kind === "castle" && hostile(e.pid, c.pid) && hyp(c.x - x, c.y - y) <= 3).forEach(c => deal(e, c, V4 ? METEOR_CASTLE : 400, { aoe: 1, big: 1 }));
      walls.forEach(w => { if (w.hp > 0 && hostile(e.pid, w.pid) && hyp(w.x0 + .5 - x, w.y0 + .5 - y) <= 3) { w.hp = 0; aoe(w.x0 + .5, w.y0 + .5, .8, "#a08050", .5); } });
      addZone(e, { x, y, r: 2.2, dur: 6, every: 1, c: "#ff7a2a", k: "fire", fn: z => foes(e, z.x, z.y, z.r).forEach(o => deal(e, o, 35, { aoe: 1 })) }); } });
    return { x, y };
  };
  FN["mage.1.1"] = (e, r) => {
    if (!worth(fighters(e, e.x, e.y, 2.4))) return false;
    aoe(e.x, e.y, 2.4, "#9fd8ff", .8); const sh = rk(e, 1, 2) ? V(e, 1, 2, 0) / 100 : 0;
    foes(e, e.x, e.y, 2.4).forEach(o => { deal(e, o, V(e, 1, 1, 0) + e.atk * .5, { aoe: 1, big: 1 }); if (live(o)) { cc(o, "root", V(e, 1, 1, 1)); if (sh) o.shatter = sh; } });
    if (rk(e, 1, 3)) { addShield(e, e.maxhp * V(e, 1, 3, 0) / 100, 5); friendsNear(e.pid, e.x, e.y, 2.4).filter(o => o !== e && o.kind !== "castle").forEach(o => addShield(o, o.maxhp * V(e, 1, 3, 1) / 100, 5)); }
    return true;
  };
  FN["mage.1.5"] = e => { // Blizzard: in-combat clump + castles within 4.5 tiles
    let p = bestClump(e, 4.5, 4, { castle: true, inCombat: true });
    if (!p || p.score < 5.5) p = ultFallback(e, 4.5) ? bestClump(e, 4.5, 4, { castle: true }) : (!fighters(e, e.x, e.y, 4.5).length ? fortSpot(e, 4.5) : null);
    if (!p) return false;
    const dps = (38 + e.atk * .45) / 2, sh = rk(e, 1, 2) ? V(e, 1, 2, 0) / 100 : 0;
    addZone(e, { x: p.x, y: p.y, r: 4, dur: 8, every: .5, c: "#8fd8ff", k: "blizzard", fn: z => { foes(e, z.x, z.y, z.r).forEach(o => { deal(e, o, dps, { aoe: 1 }); setFx(o, "slow", .6, .5); setFx(o, "asdown", .6, .3); if (sh) o.shatter = sh; }); forts(e, z.x, z.y, z.r).forEach(c => deal(e, c, dps, { aoe: 1 })); } });
    return { x: p.x, y: p.y };
  };
  FN["mage.2.1"] = (e, r) => { // Disrupt: ranged silence pulse on an enemy hero or clump
    const rg = e.range + 1, tgt = heroAt(e, rg) || densest(e, rg, 1.8, 2); if (!tgt) return false;
    const hit = fighters(e, tgt.x, tgt.y, 1.8); if (!hit.length) return false;
    const dm = V(e, 2, 1, 1) + e.atk * .4;
    shot(e, tgt.o, "#b48cff", 2); aoe(tgt.x, tgt.y, 1.8, "#b48cff", .6); hit.forEach(o => { deal(e, o, dm, { aoe: 1, big: 1 }); if (live(o)) setFx(o, "silence", V(e, 2, 1, 0)); }); e.lastHurt = null; return { x: tgt.x, y: tgt.y };
  };
  FN["mage.2.2"] = (e, r) => { if (!fighters(e, e.x, e.y, 2).length || shieldAmt(e) > 0) return false; addShield(e, e.maxhp * V(e, 2, 2, 0) / 100, 6); return true; };
  FN["mage.2.5"] = e => { // Time Warp: 2+ healthy allies clashing with an enemy hero or 4+ enemies within 5 tiles
    const al = liveAllies(e, 5), near = fighters(e, e.x, e.y, 5);
    const ideal = al.n >= 2 && al.avgHp >= .35 && al.inCombat >= 1 && (near.some(o => o.kind === "champ") || near.length >= 4);
    if (!ideal && !ultFallback(e, 5)) return false;
    addZone(e, { x: e.x, y: e.y, r: 5, dur: 6, every: .5, c: "#c9a0ff", k: "warp", fn: z => { friendsNear(e.pid, z.x, z.y, z.r).forEach(o => { setFx(o, "asbuf", .6, .5); setFx(o, "msbuf", .6, .5); }); foes(e, z.x, z.y, z.r).forEach(o => { if (o.kind === "champ") setFx(o, "cdfreeze", .6); }); } });
    return true;
  };
  // ---- Ranger ----
  FN["archer.0.1"] = (e, r) => {
    const rg = 2;
    const p = densest(e, rg, 1.5, 2) || heroAt(e, rg) || (!fighters(e, e.x, e.y, rg).length && fortSpot(e, rg)); if (!p) return false;
    const dm = V(e, 0, 1, 0) + e.atk * .5, vp = rk(e, 0, 3) ? V(e, 0, 3, 0) / 100 : 0;
    const volley = half => { aoe(p.x, p.y, 1.5, "#d9c38a", .5); forts(e, p.x, p.y, 1.5).forEach(c => deal(e, c, dm * (half ? .5 : 1), { aoe: 1, big: 1 })); foes(e, p.x, p.y, 1.5).forEach(o => { deal(e, o, dm * (half ? .5 : 1), { aoe: 1, big: 1 }); if (live(o) && !half) { setFx(o, "slow", 3, .3); if (vp) setFx(o, "vulnpierce", 6, vp); } }); };
    ev({ ty: "shot", x1: e.x, y1: e.y - .35, x2: p.x, y2: p.y - .35, c: "#f1e6c0", w: 2 }); volley(false);
    if (rk(e, 0, 4)) pending.push({ ab: "Arrow Volley", at: +(T() + .6).toFixed(2), fn: () => { if (!e.dead) volley(true); } });
    return { x: p.x, y: p.y };
  };
  FN["archer.0.5"] = e => { // Rain of Feathered Death: in-combat clump + castles within e.range + 1
    const rg = Math.max(3, e.range + 1);
    let p = bestClump(e, rg, 3.4, { castle: true, inCombat: true });
    if (!p || p.score < 5) p = ultFallback(e, rg) ? bestClump(e, rg, 3.4, { castle: true }) : (!fighters(e, e.x, e.y, rg).length ? fortSpot(e, rg) : null);
    if (!p) return false;
    const x = p.x, y = p.y, dm = 106; log(`${X.poss(e.pid)} Ranger looses a Rain of Feathered Death.`);
    for (let i = 0; i < 14; i++) pending.push({ ab: "Rain of Feathered Death", at: +(T() + i * .4).toFixed(2), fn: () => { ev({ ty: "ultfx", k: "arrowwave", x, y, r: 3.4, dur: .85 }); aoe(x, y, 3.4, "#d9c38a", .4); foes(e, x, y, 3.4).forEach(o => { deal(e, o, dm, { aoe: 1 }); setFx(o, "asdown", 1, .4); }); forts(e, x, y, 3.4).forEach(c => deal(e, c, dm * .5, { aoe: 1 })); } });
    return { x, y };
  };
  FN["archer.1.1"] = (e, r) => {
    const t = minBy(fighters(e, e.x, e.y, 2.5), o => d(o, e)); if (!t) return false;
    dropTrap(e, t.x, t.y, r); return { x: t.x, y: t.y };
  };
  FN["archer.1.2"] = (e, r) => { const h = foes(e, e.x, e.y, 2).find(o => o.kind === "champ"); if (!h) return false; shot(e, h, "#c9a46a", 2); setFx(h, "root", V(e, 1, 2, 0)); txt(h, "Netted", "#e8cf9a"); return { x: h.x, y: h.y }; };
  FN["archer.1.5"] = e => { // Barricade & Minefield: drop walls + 3 traps as melee/hero closes within 3.5 tiles
    const near = fighters(e, e.x, e.y, 3.5), melee = near.filter(o => (o.range || 1.1) < 1.5);
    const ideal = melee.length >= 2 || near.some(o => o.kind === "champ") || fighters(e, e.x, e.y, 4.5).length >= 4;
    if (!ideal && !ultFallback(e, 4.5)) return false;
    const fs = near.length ? near : fighters(e, e.x, e.y, 4.5); if (!fs.length) return false;
    const cx = fs.reduce((s, o) => s + o.x, 0) / fs.length, cy = fs.reduce((s, o) => s + o.y, 0) / fs.length, L = hyp(cx - e.x, cy - e.y) || 1, ux = (cx - e.x) / L, uy = (cy - e.y) / L, px = -uy, py = ux;
    const tier = Math.max(1, Math.min(3, P[e.pid].castleTier || 1)), blocked = (tx, ty) => { const c0 = Math.floor(tx), r0 = Math.floor(ty); if (c0 < 0 || r0 < 0 || c0 >= NN || r0 >= NN) return true; if (hyp(tx - NN / 2, ty - NN / 2) <= CTR_R + .5) return true;
      if (walls.some(w => w.x0 === c0 && w.y0 === r0 && w.hp > 0)) return true; if (ents.some(o => !o.dead && o.kind === "castle" && Math.floor(o.x) === c0 && Math.floor(o.y) === r0)) return true; if (ents.some(o => !o.dead && o.kind !== "totem" && hyp(o.x - (c0 + .5), o.y - (r0 + .5)) < .55)) return true; return false; };
    [-.5, .5].forEach(s => { const tx = e.x + ux * 2 + px * s, ty = e.y + uy * 2 + py * s; if (blocked(tx, ty)) return;
      const w = { id: walls.length, pid: e.pid, x0: Math.floor(tx), y0: Math.floor(ty), dir: Math.abs(uy) >= Math.abs(ux) ? "h" : "v", hp: WALL_HP_V1[tier - 1], maxhp: WALL_HP_V1[tier - 1], tier, born: T() }; walls.push(w); aoe(w.x0 + .5, w.y0 + .5, .8, "#c9a46a", .6); });
    const rank = Math.max(1, rk(e, 1, 1)); [-1, 0, 1].forEach(s => dropTrap(e, e.x + ux * 3.3 + px * s * 1.1, e.y + uy * 3.3 + py * s * 1.1, rank)); return true;
  };
  FN["archer.2.1"] = (e, r) => {
    const h = foes(e, e.x, e.y, 2).find(o => o.kind === "champ"); if (!h) return false;
    const dmg = (V(e, 2, 1, 0) + e.atk * 2) * 1.5, cdTot = cdOf(e, 2, 1), key = "2.1"; setFx(e, "aim", .8);
    ev({ ty: "warn", x: h.x, y: h.y, r: .8, c: "#e6e6c8", dur: .8 });
    pending.push({ ab: "Headshot", at: +(T() + .8).toFixed(2), fn: () => {
      if (e.dead) return; if (h.dead || d(e, h) > 2.5 || !X.vis(h, e)) { e.cds[key] -= cdTot / 2; txt(e, "Lost", "#ccc"); return; }
      shot(e, h, "#e6e6c8", 3); deal(e, h, dmg, { aoe: 1, big: 1, crit: 1, pierce: rk(e, 2, 3) ? V(e, 2, 3, 0) / 100 : 0 });
      if (live(h)) { setFx(h, "silence", 1); if (rk(e, 2, 3)) X.addDot(h, e, h.maxhp * .02, 5, "bleed"); if (rk(e, 2, 2)) setFx(h, "vuln", 6, V(e, 2, 2, 0) / 100); } } });
    return { x: h.x, y: h.y };
  };
  FN["archer.2.5"] = e => { // Dragon-Slayer Shot: long-range execute (up to 8 tiles), triggering from 55% HP on target/bounty hero (50% on others)
    const goal = X.goalPid ? X.goalPid(e) : null;
    const hs = foes(e, e.x, e.y, 8).filter(o => o.kind === "champ"); if (!hs.length) return false;
    const prio = o => (o.pid === goal || X.isBounty(o.pid));
    const ready = hs.filter(o => (prio(o) && o.hp / o.maxhp <= .55) || o.hp / o.maxhp <= .5 || X.sd() || e.hp / e.maxhp <= .35);
    if (!ready.length) return false;
    const h = ready.sort((a, b) => (prio(b) - prio(a)) || (a.hp / a.maxhp - b.hp / b.maxhp) || d(a, e) - d(b, e) || a.id - b.id)[0];
    const x = h.x, y = h.y; ev({ ty: "warn", x, y, r: .9, c: "#ffd36a", dur: 1 });
    pending.push({ ab: "Dragon-Slayer Shot", at: +(T() + 1).toFixed(2), fn: () => {
      if (e.dead || h.dead) return; const L = hyp(h.x - e.x, h.y - e.y) || 1, ux = (h.x - e.x) / L, uy = (h.y - e.y) / L;
      ev({ ty: "shot", x1: e.x, y1: e.y - .35, x2: h.x + ux * 3, y2: h.y + uy * 3 - .35, c: "#ffd36a", w: 4 });
      foes(e, h.x, h.y, 3.2).forEach(o => { if (o === h) return; const px = o.x - e.x, py = o.y - e.y, proj = px * ux + py * uy; if (proj < 0) return; if (Math.abs(px * uy - py * ux) <= .7) deal(e, o, 150, { aoe: 1, big: 1 }); });
      deal(e, h, (500 + e.atk * 6) * (h.hp / h.maxhp < .4 ? 1.5 : 1), { aoe: 1, big: 1, crit: 1, capAbs: h.maxhp * .5 }); } });
    return { x, y };
  };
  // ---- base skills: one per class, whichever branch you grow (bi 3). Small and quick: the branches decide what the hero is for. ----
  FN["warrior.3.0"] = e => { // Ground Slam: a shockwave in a line toward the nearest enemy
    const rg = 2, fs = foes(e, e.x, e.y, rg + .5).filter(o => o.kind !== "castle");
    const line = o => { const L = d(o, e) || 1, ux = (o.x - e.x) / L, uy = (o.y - e.y) / L; return { ux, uy, hit: fs.filter(q => { const px = q.x - e.x, py = q.y - e.y, pr = px * ux + py * uy; return pr > 0 && pr <= rg + .4 && Math.abs(px * uy - py * ux) <= .8; }) }; };
    let best = null; fs.forEach(o => { if (d(o, e) > rg) return; const l = line(o), sc = l.hit.length * 10 + (o.kind === "champ" ? 5 : 0) - d(o, e) / 10; if (!best || sc > best.sc) best = { o, l, sc }; });
    if (!best || !worth(best.l.hit)) return false;
    const { ux, uy, hit } = best.l, dm = V(e, 3, 0, 0) + e.atk * .6;
    [1, 2, 3].forEach(k => aoe(e.x + ux * k, e.y + uy * k, .8, "#e2a33c", .5));
    hit.forEach(q => { deal(e, q, dm, { aoe: 1, big: 1 }); if (live(q) && !siege(q)) setFx(q, "slow", 2, .25); }); return { x: e.x + ux * 1.5, y: e.y + uy * 1.5 };
  };
  FN["rogue.3.0"] = e => { // Flicker Strike
    const c = ents.filter(o => !o.dead && o.kind !== "castle" && o.kind !== "totem" && !siege(o) && hostile(e.pid, o.pid) && X.fighting(o.pid) && X.vis(o, e) && d(o, e) <= FLICKER_R);
    const hs = c.filter(o => o.kind === "champ"), bl = c.filter(backline), t = minBy(hs.length ? hs : bl.length ? bl : c, o => d(o, e)); if (!t) return false;
    const L = d(e, t) || 1, nx = t.x + (t.x - e.x) / L * .5, ny = t.y + (t.y - e.y) / L * .5; if (X.wallAt(e, nx, ny)) return false;
    ev({ ty: "ultfx", k: "assassin", x0: e.x, y0: e.y, x: t.x, y: t.y, r: 1, dur: .5 }); e.x = nx; e.y = ny; slash(t, "#9a6bd6");
    deal(e, t, e.atk * V(e, 3, 0, 0), { aoe: 1, big: 1, noFinish: 1, keepStealth: 1 }); return { x: t.x, y: t.y };
  };
  FN["mage.3.0"] = e => { // Teleport
    const inSd = X.sd();
    if (e.orphan && !inSd) return false; const near = fighters(e, e.x, e.y, 2).filter(o => !siege(o)); if (!near.length) return false;
    const now = T(), burst = (e.hurt2 || []).reduce((s, h) => s + (h[0] > now - 2 ? h[1] : 0), 0); // overwhelmed: 3+ enemies close, 20% of max health lost in 2s, or below 40% health
    if (near.length < 3 && burst < e.maxhp * .2 && e.hp / e.maxhp >= .4) return false;
    const sx = e.x, sy = e.y, p = P[e.pid];
    if (inSd) {
      const ax = NN / 2, ay = NN / 2, lim = Math.max(1, (X.sdR() || 6) - .45);
      const allFoes = fighters(e, ax, ay, lim + 2);
      let best = null, bestSc = -1e9;
      for (let k = 0; k < 16; k++) {
        const a = k * Math.PI / 8;
        let cx = e.x + dcos(a) * TELEPORT_R, cy = e.y + dsin(a) * TELEPORT_R;
        const rr = hyp(cx - ax, cy - ay);
        if (rr > lim) { cx = ax + (cx - ax) / rr * lim; cy = ay + (cy - ay) / rr * lim; }
        if (X.wallAt(e, cx, cy)) continue;
        const moved = hyp(cx - e.x, cy - e.y);
        const minD = allFoes.length ? Math.min(...allFoes.map(o => hyp(o.x - cx, o.y - cy))) : TELEPORT_R;
        const closeN = allFoes.filter(o => hyp(o.x - cx, o.y - cy) < 2).length;
        const sc = minD * 10 - closeN * 2 + moved * .5;
        if (sc > bestSc) { bestSc = sc; best = { x: cx, y: cy }; }
      }
      if (best) X.blink(e, best.x, best.y);
    } else {
      X.blink(e, p.castle.x, p.castle.y);
    }
    addShield(e, e.maxhp * V(e, 3, 0, 0) / 100, 3); return { x: sx, y: sy };
  };
  FN["shaman.3.0"] = e => { // Healing Wave: a chain of light that heals the most wounded ally, then bounces to more, and ends on the Shaman
    const hurt = o => !o.dead && (o.kind === "unit" || o.kind === "summon" || o.kind === "champ") && o.hp / o.maxhp < 1, near = (x, y, r) => friendsNear(e.pid, x, y, r).concat([e]).filter((o, k, a) => a.indexOf(o) === k);
    let t = minBy(near(e.x, e.y, 2).filter(o => hurt(o) && o.hp / o.maxhp < .7), o => o.hp / o.maxhp); if (!t) return false;
    const first = t, bounces = nodeVal("shaman", 3, 0, 1, rk(e, 3, 0), V2(e)), used = [t]; let amt = V(e, 3, 0, 0) + e.atk * .6, from = e;
    for (let k = 0; k <= bounces; k++) {
      if (t !== e) shot(from, t, "#fff2a0", 3); heal(t, amt, false, e, "Healing Wave"); from = t; amt *= .8;
      const nx = minBy(near(t.x, t.y, 2).filter(o => hurt(o) && !used.includes(o)), o => o.hp / o.maxhp); if (!nx) break; t = nx; used.push(t);
    }
    if (!used.includes(e) && hurt(e)) { shot(from, e, "#fff2a0", 3); heal(e, amt, false, e, "Healing Wave"); } // the chain always comes back to the Shaman
    return { x: first.x, y: first.y };
  };
  FN["archer.3.0"] = e => { // Piercing Shot
    const rg = 2, fs = foes(e, e.x, e.y, rg).filter(o => o.kind !== "castle");
    const line = o => { const L = d(o, e) || 1, ux = (o.x - e.x) / L, uy = (o.y - e.y) / L; return { ux, uy, hit: fs.filter(q => { const px = q.x - e.x, py = q.y - e.y, pr = px * ux + py * uy; return pr > 0 && pr <= rg + .3 && Math.abs(px * uy - py * ux) <= .6; }) }; };
    let best = null; fs.forEach(o => { const l = line(o), sc = l.hit.length * 10 + (o.kind === "champ" ? 5 : 0) - d(o, e) / 10; if (!best || sc > best.sc) best = { o, l, sc }; });
    if (!best || !worth(best.l.hit)) return false;
    const { ux, uy, hit } = best.l, dm = V(e, 3, 0, 0) + e.atk * .5;
    ev({ ty: "shot", x1: e.x, y1: e.y - .35, x2: e.x + ux * rg, y2: e.y + uy * rg - .35, c: "#e6e6c8", w: 3 }); hit.forEach(q => deal(e, q, dm, { aoe: 1, big: 1 })); return { x: best.o.x, y: best.o.y };
  };
  // ---- Paladin skills & ultimates ----
  function spawnHammerWave(e, x, y, dmg) {
    aoe(x, y, 2.2, "#ffd34d", .55);
    foes(e, x, y, 2.2).forEach(o => { deal(e, o, dmg, { aoe: 1, big: 1, atype: "pure" }); if (live(o)) setFx(o, "hammered", 3, 1); });
  }
  FN["paladin.3.0"] = e => { // Holy Light: heal wounded ally (<75% HP) or smite nearby enemy
    const allies = friendsNear(e.pid, e.x, e.y, 2.5).concat([e]).filter(o => live(o) && o.kind !== "castle" && o.hp / o.maxhp < .75);
    const amt = V(e, 3, 0, 0) + e.atk * .6;
    if (allies.length) {
      const t = minBy(allies, o => o.hp / o.maxhp);
      if (t !== e) shot(e, t, "#ffe082", 3);
      heal(t, amt, false, e, "Holy Light");
      if (rk(e, 1, 4)) e.zealLeft = 3;
      return { x: t.x, y: t.y };
    }
    const f = minBy(foes(e, e.x, e.y, 2.5), o => d(o, e)); if (!f) return false;
    shot(e, f, "#ffe082", 3); deal(e, f, amt, { aoe: 1, big: 1, atype: "magic" });
    if (rk(e, 1, 4)) e.zealLeft = 3;
    return { x: f.x, y: f.y };
  };
  FN["paladin.0.1"] = e => { // Consecration
    const fs = foes(e, e.x, e.y, 2.4); if (!fs.length) return false;
    const dps = V(e, 0, 1, 0), hps = V(e, 0, 1, 1);
    e.consecUntil = T() + 4;
    if (rk(e, 1, 4)) e.zealLeft = 3;
    addZone(e, { x: e.x, y: e.y, r: 2.2, dur: 4, every: 1, c: "#ffe082", k: "consec", fn: () => {
      let tot = 0;
      foes(e, e.x, e.y, 2.2).forEach(o => { deal(e, o, dps, { aoe: 1, dot: 1, atype: "magic" }); tot += dps; });
      const extra = rk(e, 0, 3) ? tot * V(e, 0, 3, 0) / 100 : 0;
      friendsNear(e.pid, e.x, e.y, 2.2).concat([e]).forEach(o => { if (live(o) && o.kind !== "castle") heal(o, hps + extra * .25, true, e, "Consecration"); });
    } });
    return { x: e.x, y: e.y };
  };
  FN["paladin.0.5"] = e => { // Ultimate: Eruption of Holy Fire
    const fs = foes(e, e.x, e.y, 3.5); if (!X.sd() && fs.length < 3 && !fs.some(o => o.kind === "champ") && e.hp / e.maxhp > .55) return false;
    e.holyFireUntil = T() + 6;
    aoe(e.x, e.y, 3.5, "#ffd34d", .9);
    return { x: e.x, y: e.y };
  };
  FN["paladin.1.1"] = e => { // Hammer Toss
    const fs = foes(e, e.x, e.y, 3.5); if (!fs.length) return false;
    const t = fs.find(o => o.kind === "champ") || minBy(fs, o => d(o, e));
    const dmg = V(e, 1, 1, 0) + e.atk * .7;
    shot(e, t, "#ffd34d", 4); deal(e, t, dmg, { aoe: 1, big: 1, atype: "pure" });
    if (live(t)) { cc(t, "stun", .8); setFx(t, "hammered", 3, 1); }
    if (rk(e, 1, 3)) { const n = Math.round(V(e, 1, 3, 0)); for (let k = 0; k < n; k++) spawnHammerWave(e, t.x, t.y, e.atk * .65); }
    if (rk(e, 1, 4)) e.zealLeft = 3;
    return { x: t.x, y: t.y };
  };
  FN["paladin.1.5"] = e => { // Ultimate: Judgment from Above (Giant Golden Hammer)
    const fs = foes(e, e.x, e.y, 4.5); if (!fs.length) return false;
    const t = fs.find(o => o.kind === "champ") || minBy(fs, o => d(o, e));
    const x = t.x, y = t.y;
    ev({ ty: "warn", x, y, r: 2.6, c: "#ffd34d", dur: 1.0 });
    pending.push({ ab: "Judgment from Above", at: +(T() + 1.0).toFixed(2), fn: () => {
      if (e.dead) return;
      aoe(x, y, 2.6, "#ffd34d", 1.0);
      foes(e, x, y, 2.6).forEach(o => { deal(e, o, 220 + e.atk * 2.5, { aoe: 1, big: 1, atype: "pure" }); if (live(o)) cc(o, "stun", 2.0); });
      addZone(e, { x, y, r: 2.4, dur: 4, every: 1, c: "#ffe082", fn: () => {
        foes(e, x, y, 2.4).forEach(o => { deal(e, o, 35, { aoe: 1, dot: 1, atype: "magic" }); if (live(o)) setFx(o, "slow", 1.2, .4); });
      } });
    } });
    return { x, y };
  };
  FN["paladin.2.1"] = e => { // Blessing of Protection
    const allies = friendsNear(e.pid, e.x, e.y, 3.5).concat([e]).filter(o => live(o) && o.kind !== "castle" && o.hp / o.maxhp < .85);
    if (!allies.length) return false;
    const t = minBy(allies, o => o.hp / o.maxhp), amt = V(e, 2, 1, 0);
    addShield(t, amt, 5); delete t.fx.slow; delete t.fx.root;
    if (rk(e, 2, 3)) {
      const pct = V(e, 2, 3, 0) / 100;
      pending.push({ ab: "Divine Intervention", at: +(T() + 5).toFixed(2), fn: () => {
        if (!live(t)) return;
        aoe(t.x, t.y, 2.0, "#ffe96a", .5);
        friendsNear(e.pid, t.x, t.y, 2.0).concat([t]).forEach(o => { if (live(o) && o.kind !== "castle") heal(o, amt * pct, true, e, "Divine Intervention"); });
        foes(e, t.x, t.y, 2.0).forEach(o => deal(e, o, amt * pct, { aoe: 1, atype: "magic", ab: "Divine Intervention" }));
      } });
    }
    if (rk(e, 1, 4)) e.zealLeft = 3;
    return { x: t.x, y: t.y };
  };
  FN["paladin.2.5"] = e => { // Ultimate: Divine Sanctuary
    const allies = friendsNear(e.pid, e.x, e.y, 3.2); if (!X.sd() && allies.length < 2 && e.hp / e.maxhp > .5) return false;
    domes.push({ pid: e.pid, x: e.x, y: e.y, r: 3.2, until: T() + 6 });
    addZone(e, { x: e.x, y: e.y, r: 3.2, dur: 6, every: 1, c: "#ffe082", fn: () => {
      friendsNear(e.pid, e.x, e.y, 3.2).concat([e]).forEach(o => { if (live(o) && o.kind !== "castle") { heal(o, o.maxhp * .04, true, e, "Divine Sanctuary"); setFx(o, "physred", 1.2, .35); } });
      foes(e, e.x, e.y, 3.2).forEach(o => { if (live(o) && (o.range || 1.1) < 1.5) setFx(o, "blind", 1.2, .4); });
    } });
    return { x: e.x, y: e.y };
  };
  // ---- Necromancer skills & ultimates ----
  function raiseSkeleton(e, x, y, life, strong) {
    const aliveSk = ents.filter(o => !o.dead && o.pid === e.pid && o.key === "skel_hero");
    if (!strong && aliveSk.length >= 4) return null;
    const hm = rk(e, 0, 2) ? 1 + V(e, 0, 2, 0) / 100 : 1, am = rk(e, 0, 2) ? 1 + V(e, 0, 2, 1) / 100 : 1;
    const hp = Math.round((strong ? 220 : 135) * hm), atk = Math.round((strong ? 24 : 15) * am);
    const sk = add({ pid: e.pid, kind: "summon", key: "skel_hero", x, y, hp, maxhp: hp, atk, range: 1.1, as: .95, spd: strong ? 2.1 : 1.7, armor: .1, atype: "blade", armour: "light", owner: e, life: T() + (life || 12), healOwner: strong ? .2 : 0 });
    return sk;
  }
  FN["necromancer.3.0"] = e => { // Soul Harvest
    const fs = foes(e, e.x, e.y, 3.5); if (!fs.length) return false;
    const t = minBy(fs, o => o.hp / o.maxhp);
    shot(e, t, "#68e882", 3); deal(e, t, V(e, 3, 0, 0) + e.atk * .5, { aoe: 1, big: 1, atype: "magic" });
    if (t.dead || t.hp / t.maxhp <= .4) raiseSkeleton(e, t.x, t.y, 12, false);
    return { x: t.x, y: t.y };
  };
  FN["necromancer.0.1"] = e => { // Corpse Explosion
    const fs = foes(e, e.x, e.y, 3.5); if (!fs.length) return false;
    const t = minBy(fs, o => o.hp / o.maxhp);
    const dm = V(e, 0, 1, 0) + e.atk * .5;
    aoe(t.x, t.y, 1.8, "#68e882", .7);
    foes(e, t.x, t.y, 1.8).forEach(o => deal(e, o, dm, { aoe: 1, big: 1, atype: "magic" }));
    return { x: t.x, y: t.y };
  };
  FN["necromancer.0.5"] = e => { // Ultimate: Army of the Damned
    const fs = foes(e, e.x, e.y, 4.5); if (!X.sd() && !fs.length) return false;
    aoe(e.x, e.y, 2.8, "#68e882", .9);
    foes(e, e.x, e.y, 2.8).forEach(o => cc(o, "stun", 1.0));
    for (let k = 0; k < 6; k++) {
      const a = k * Math.PI / 3;
      raiseSkeleton(e, e.x + dcos(a) * 1.1, e.y + dsin(a) * 1.1, 20, true);
    }
    return { x: e.x, y: e.y };
  };
  FN["necromancer.1.1"] = e => { // Wailing Banshee
    const fs = foes(e, e.x, e.y, 4.0); if (!fs.length) return false;
    const t = fs.find(o => o.kind === "champ") || minBy(fs, o => d(o, e));
    const dm = V(e, 1, 1, 0) + e.atk * .5;
    shot(e, t, "#7fe0b8", 4);
    foes(e, t.x, t.y, 1.4).forEach(o => { deal(e, o, dm, { aoe: 1, big: 1, atype: "magic" }); if (live(o)) cc(o, "silence", 1.2); });
    return { x: t.x, y: t.y };
  };
  FN["necromancer.1.5"] = e => { // Ultimate: Haunting Legion (Summon 5 phasing Spirits)
    const fs = foes(e, e.x, e.y, 5.0); if (!X.sd() && !fs.length) return false;
    for (let k = 0; k < 5; k++) {
      const a = k * 2 * Math.PI / 5;
      add({ pid: e.pid, kind: "summon", key: "spirit", x: e.x + dcos(a) * .9, y: e.y + dsin(a) * .9, hp: 160, maxhp: 160, atk: Math.round(22 + e.atk * .4), range: 1.4, as: .85, spd: 2.5, armor: .2, atype: "magic", armour: "light", owner: e, life: T() + 8, healOwner: rk(e, 1, 3) ? V(e, 1, 3, 0) / 100 : .15, shot: "#68e882" });
    }
    return { x: e.x, y: e.y };
  };
  FN["necromancer.2.1"] = e => { // Plague Cloud
    const fs = foes(e, e.x, e.y, 3.5); if (!fs.length) return false;
    const t = minBy(fs, o => d(o, e)), x = t.x, y = t.y, dps = V(e, 2, 1, 0);
    addZone(e, { x, y, r: 2.2, dur: 4, every: 1, c: "#7ad84a", fn: () => {
      foes(e, x, y, 2.2).forEach(o => { deal(e, o, dps, { aoe: 1, dot: 1, atype: "magic" }); if (live(o) && rk(e, 2, 3)) setFx(o, "plaguevuln", 1.5, V(e, 2, 3, 0) / 100); });
    } });
    return { x, y };
  };
  FN["necromancer.2.5"] = e => { // Ultimate: Abomination Form (Transform into Giant Zombie)
    const fs = foes(e, e.x, e.y, 4.0); if (!X.sd() && !fs.length && e.hp / e.maxhp > .6) return false;
    e.zombieUntil = T() + 10; e.zombieBonus = 1; e.key = "c-zombie"; e.range = 1.25;
    const bonusHp = e.maxhp * .6; e.maxhp += bonusHp; e.hp = Math.min(e.maxhp, e.hp + bonusHp);
    setFx(e, "ccimm", 10);
    aoe(e.x, e.y, 2.0, "#7ad84a", .8);
    return { x: e.x, y: e.y };
  };
  return { setup, postSetup, onRespawn, cast, react, tick, world, basic, stealthTarget, mul, blocked, absorb, redirect, dodgeChance, onDodge, onDamaged, onDealt, onKill, goldMul, wallMul, totemTick, trapFire, shieldAmt, standGround, zones, totems, banners, addShield };
}
