// Planning screen: a thin, fixed unit strip under the map. Tap a unit, your hero, a castle or a rival to see its health and main stats,
// with quick buttons for train, move and so on. It never expands over the map.

let psel = null, PSELL = null; // what is picked on the map; a defence whose Sell button has been tapped once

// The map selects the unit first. Switching the dock lets a player inspect
// either piece without moving the other, including while orders are locked.
function sharedTileSelection(p) {
  if (!p || !["champ", "unit", "trap"].includes(p.t)) return null;
  const key = placedAt(p.t === "champ" ? "champ" : p.id);
  if (!key) return null;
  const trap = groundTrapAt(key), ref = S.place[key];
  if (!trap || (ref !== "champ" && !findUnit(ref))) return null;
  return p.t === "trap" ? { t: ref === "champ" ? "champ" : "unit", id: ref } : { t: "trap", id: trap.id };
}

// a fence's health, or a trap's damage and effect, for the strip (towers are shown like soldiers instead)
function defenceStats(kind, w) {
  const sp = (ic, v) => `<span>${ic} <b>${v}</b></span>`;
  if (kind === "wall") { const hp = WALL_TIERS[Math.max(1, Math.min(3, S.castle || 1)) - 1].hp; return { bar: hp, html: sp("🛡", "Blocks enemies") + sp("⛏", "Can be hacked down") }; }
  switch (w.type) {
    case "spike": return { html: sp("⚔", TRAP_DMG.spike) + sp("◎", "First enemy") };
    case "snare": return { html: sp("⏱", "Holds 3s") + sp("◎", "First enemy") };
    case "blade": return { html: sp("⚔", `${TRAP_DMG.blade} each`) + sp("◎", "Across the lane") };
    case "bomb": return { html: sp("⚔", `${TRAP_DMG.bomb} each`) + sp("◎", `${BOMB_R} tiles`) };
    case "sand": return { html: sp("⏱", `Holds ${SAND_SECS}s`) + sp("◎", "Siege only") };
  }
  return { html: "" };
}
// The picked thing, as the same kind of object the replay panel reads: { m, color, who, title, role, ranks, cd }
function planSrc(p) {
  if (!p || !S) return null;
  const none = () => ({ ready: true });
  if (p.t === "champ") {
    const v3 = heroV3Now(), b = v3 ? champBase(S.cls, balV5Now()) : CHAMP[S.cls], now = v3 ? champNowV3() : champNow(), c = CLASSES[S.cls];
    const hp = Math.round(now.hp + itemHp(S.items)), spd = b.spd * ((S.gear && S.gear.charm >= 1) ? CHARM_SPD : 1) + itemSpd(S.items);
    return { m: { kind: "champ", key: "c-" + S.cls, cls: S.cls, lvl: level(), maxhp: hp, hp, atk: now.atk, fatk: itemAtk(S.items), atype: heroTypes(S.cls, balV5Now())[0], armour: heroTypes(S.cls, balV5Now())[1], armor: b.armor, as: b.as, range: b.range, spd, evade: 0,
      tree: v3 && S.tree ? treeRows(S.tree) : null, ranks: v3 ? {} : S.ranks, items: (S.items || []).filter(Boolean), gear: S.gear }, color: MY_COLOR, who: "You", title: c.name, role: c.role, ranks: v3 ? {} : S.ranks, cd: none };
  }
  if (p.t === "unit") {
    const u = findUnit(p.id); if (!u) return null; const b = UNITS[u.type], s = unitStats(u), sim = UNIT_SIM[u.type] || {}, ty = UNIT_TYPES[u.type] || [], ut = unitUpTier(S.unitUp, u.type);
    const isCap = captainId() === u.id, capItem = isCap ? captainItemKey() : null, capItems = capItem ? [capItem] : [];
    const hp = Math.round(s.hp + itemHp(capItems) * .5), spd = (sim.spd || 1.4) + itemSpd(capItems) * .5, fatk = capItem ? scaledItemAttack(ITEM_ATK[capItem] || 0, itemScale() * .5) : 0;
    return { m: { kind: "unit", key: u.type, captain: isCap, items: capItems, maxhp: hp, hp: hp * (u.hp ?? 1), atk: s.atk, fatk, atype: ty[0], armour: ty[1], armor: sim.armor || 0, as: sim.as || 1, range: sim.range || 1.1, spd, heal: b.heal }, color: MY_COLOR, who: "You", title: `${isCap ? "★ " : ""}${b.name}${unitUpStars(ut)}`, role: isCap ? "Captain" : ut ? `Soldier · Tier ${ut}/2` : "Soldier", ranks: {}, cd: none };
  }
  if (p.t === "castle") {
    const t = Math.max(1, Math.min(3, S.castle || 1)), d = S.defences || {};
    return { m: { kind: "castle", ctier: t, maxhp: BAL.castleHp * (1 + .25 * (d.walls || 0)) * CASTLE_TIERS[t - 1].hp, hp: BAL.castleHp * (1 + .25 * (d.walls || 0)) * CASTLE_TIERS[t - 1].hp, atk: BAL.castleAtk * [1, 1.5, 2][d.tower || 0], atype: "pierce", armour: "fortified", armor: .25, as: 1.5, range: (d.tower || 0) >= 2 ? BAL.castleRangeBallista : BAL.castleRange, defences: d, banner: S.banner }, color: MY_COLOR, who: "You", title: CASTLE_TIERS[t - 1].name, role: "Your stronghold", ranks: {}, cd: none };
  }
  if (p.t === "rival") {
    const r = RIVALS.find(x => x.id === p.id); if (!r) return null;
    const e = p.u != null ? RARMY[p.u] : null;
    if (e && e.champ) { // a rival's hero: only its class is known, so show the class kit without ranks
      const h = rivalHeroData(r), cl = h ? h.cls : (e.key || "").replace("c-", "") || r.cls, c = CLASSES[cl]; if (!c) return null;
      const v3 = heroV3Now(), b = v3 ? champBase(cl, balV5Now()) : CHAMP[cl], L = h ? h.level : Math.max(1, r.lvl || DAY), rk = h ? h.ranks : { a1: 1, a2: 1, a3: 1, ult: 1 }, tree = h && h.tree && v3 ? treeRows(h.tree) : null;
      const rhp = Math.round(b.hp * (v3 ? hpLvV3(L, lvlV2Now()) : 1 + .08 * (L - 1)) + (h ? itemHp(h.items) : 0)), rspd = b.spd * ((h && h.gear && h.gear.charm >= 1) ? CHARM_SPD : 1) + (h ? itemSpd(h.items) : 0);
      return { m: { kind: "champ", key: "c-" + cl, cls: cl, lvl: L, maxhp: rhp, hp: rhp, atk: Math.round(b.atk * (v3 ? atkLvV3(L, lvlV2Now()) : 1 + .06 * (L - 1))), fatk: h ? itemAtk(h.items) : 0, atype: heroTypes(cl, balV5Now())[0], armour: heroTypes(cl, balV5Now())[1], armor: b.armor, as: b.as, range: b.range, spd: rspd, evade: 0,
        tree, ranks: rk, items: h ? h.items.filter(k => ITEMS[k]) : [], gear: h ? h.gear : {} }, color: r.color, who: r.name, title: c.name, role: "Rival hero", ranks: rk, cd: none, hideRanks: !h, scouted: !!h, rival: true };
    }
    if (e) { const b = UNITS[e.key]; if (!b) return null; const sim = UNIT_SIM[e.key] || {}, ty = UNIT_TYPES[e.key] || [], ut = unitUpTier(r.seen && r.seen.unitUp, e.key), st = unitStats({ type: e.key }, r.seen && r.seen.unitUp);
      return { m: { kind: "unit", key: e.key, maxhp: st.hp, hp: st.hp * (e.hp ?? 1), atk: st.atk, atype: ty[0], armour: ty[1], armor: sim.armor || 0, as: sim.as || 1, range: sim.range || 1.1, spd: sim.spd || 1.4 }, color: r.color, who: r.name, title: `${b.name}${unitUpStars(ut)}`, role: `${r.name}'s soldier`, ranks: {}, cd: none, rival: true }; }
    const t = Math.max(1, Math.min(3, r.ctier || 1)), hp = BAL.castleHp * CASTLE_TIERS[t - 1].hp;
    return { m: { kind: "castle", ctier: t, maxhp: hp, hp, atk: BAL.castleAtk, atype: "pierce", armour: "fortified", armor: .25, as: 1.5, range: BAL.castleRange, defences: {}, banner: r.banner }, color: r.color, who: r.name, title: `${r.name}'s ${CASTLE_TIERS[t - 1].name}`, role: r.cls ? `${CLASSES[r.cls].name} lord` : "Class unknown", ranks: {}, cd: none, rival: true };
  }
  if (p.t === "santa") {
    const d = curDayNo(), hp = 600 + 210 * d, atk = 16 + 8 * d, gold = 60 + 30 * d, tier = d <= 2 ? 1 : d <= 5 ? 2 : 3;
    const hasRap = typeof santaHasRapierNow === "function" && santaHasRapierNow();
    const atkHtml = hasRap && typeof atkSplit === "function" ? atkSplit(atk, typeof ITEM_ATK !== "undefined" ? ITEM_ATK.rapier : 100) : atk;
    const sp = (ic, v) => `<span>${ic} <b>${v}</b></span>`;
    const rapChip = hasRap ? `<span><img class="ui" style="width:14px;height:14px;vertical-align:-2px;margin-right:2px" alt="" src="${typeof itemURL === "function" ? itemURL("rapier") : "items/rapier.webp"}"><b>Divine Rapier</b></span>` : "";
    return { thing: true, rapier: hasRap, stats: { bar: hp, html: sp("⚔", atkHtml) + sp("🪙", `+${gold}g`) + sp("🎁", `Tier ${tier} item`) + rapChip }, title: "Santa on the Hill", role: `Day ${d} Neutral Boss`, color: "#d62828", img: typeof spriteURL === "function" ? spriteURL("santa", "#d62828") : "", note: hasRap ? "Wields the Divine Rapier (+100 ATK) and drops it on death. Slay Santa on the central hill to claim his gold bounty, a random item, and the Rapier." : "Slay Santa on the central hill to claim his gold bounty and a random item." };
  }
  if (p.t === "wall" || p.t === "trap") {
    const w = p.t === "wall" ? findWall(p.id) : findTrap(p.id); if (!w) return null;
    if (p.t === "trap" && w.type === "tower") { // a tower fights like a soldier that never moves: show its health and stats the same way
      const k = towerKey(w), b = UNITS[k], sim = UNIT_SIM[k] || {}, ty = UNIT_TYPES[k] || [];
      return { m: { kind: "unit", key: k, tower: true, maxhp: b.hp, hp: b.hp, atk: b.atk, atype: ty[0], armour: ty[1], armor: sim.armor || 0, as: sim.as || 1, range: sim.range || 3.5, spd: 0 }, color: MY_COLOR, who: "You", title: b.name, role: "Stationary defender", ranks: {}, cd: none };
    }
    return { thing: true, stats: defenceStats(p.t, w), title: p.t === "wall" ? WALL_TIERS[Math.min(3, S.castle || 1) - 1].name : trapName(w), role: p.t === "wall" ? "Wall · blocks the way" : (w.type === "tower" ? "Stationary defender" : "Fires once a battle"), color: MY_COLOR, img: p.t === "wall" ? wallPortrait(Math.min(3, S.castle || 1)) : w.type === "tower" ? spriteURL(towerKey(w)) : trapURL(w.type), note: p.t === "trap" ? (w.type === "tower" ? UNITS[towerKey(w)].note : TRAPS[w.type].note) : "Blocks movement. Enemies walk around or chop through." };
  }
  return null;
}
// the Stats button's icon: three gold bars drawn inline (the 📊 emoji has a white tile behind it on most phones)
const STATS_SVG = `<svg class="pd-svg" viewBox="0 0 24 24" aria-hidden="true"><path d="M3 21h18" stroke="#5a3a08" stroke-width="2" stroke-linecap="round"/><rect x="4.5" y="12" width="4" height="8" rx="1" fill="#d4402f" stroke="#3a1a08" stroke-width="1.2"/><rect x="10" y="6" width="4" height="14" rx="1" fill="#e2b33c" stroke="#3a1a08" stroke-width="1.2"/><rect x="15.5" y="9" width="4" height="11" rx="1" fill="#47b04b" stroke="#3a1a08" stroke-width="1.2"/></svg>`;
// quick buttons for the picked thing: [act, v, k, icon, label, disabled, hint]
function planActions(p, src) {
  const lk = S.locked || (isLive() && LIVE.readOnly), A4 = (act, v, k, ic, lb, dd, hint) => [act, v, k, ic, lb, !!dd, hint || lb];
  if (src.rival) { const det = A4("open", "rival", p.id, UIIMG("allies"), "Details", false, "What you know about this lord");
    if (src.m.kind !== "champ") return [det]; const ok = !!src.scouted, no = "You haven't seen this hero fight yet";
    return [A4("rhero", p.id, "abilities", UIIMG("ultimate"), "Abilities", !ok, ok ? "Its skills, from yesterday's battle" : no), A4("rhero", p.id, "items", UIIMG("armoury"), "Items", !ok, ok ? "Items after the last battle" : no), det]; }
  if (p.t === "champ") { const fp = freePts(); return [A4("openhero", "abilities", null, UIIMG("ultimate"), `Abilities${fp ? `<sup class="dot">${fp}</sup>` : ""}`, false, fp ? `Skills (${fp} point${fp === 1 ? "" : "s"} to spend)` : "Skills"), A4("openhero", "items", null, UIIMG("armoury"), "Items", false, "Items and gear"), A4("openhero", "stats", null, STATS_SVG, "Stats", false, "Health, attack, armour and speed"), A4("move", "champ", null, "✥", "Move", lk, "Move your hero to another tile")]; }
  if (p.t === "unit") { const u = findUnit(p.id), ut = unitUpTier(S.unitUp, u.type), nx = ut < 2 ? unitUpDef(u.type, ut + 1) : null, full = isSameDayUnit(u);
    return [A4("trainunit", p.id, null, "⬆", "Upgrades", false, nx ? `Open Upgrades for ${UNITS[u.type].name} (T${ut + 1} costs ${nx.cost} gold)` : `${UNITS[u.type].name} is fully upgraded`), A4("move", p.id, null, "✥", "Move", lk, "Move to another tile"), A4("bench", p.id, null, "⌂", "Reserve", lk, "Send back to reserve"), A4("usellask", p.id, null, "🪙", full ? "Refund" : "Sell", lk, `${full ? "Full refund" : "Sell"} for ${unitSellPrice(u)} gold`)]; }
  if (p.t === "castle") { const nx = CASTLE_TIERS[ctNow()]; return [nx ? A4("castleup", null, null, "⬆", "Upgrade", lk || avail() < nx.cost, avail() < nx.cost ? `Upgrade to ${nx.name}: needs ${nx.cost} gold` : `Upgrade to ${nx.name} for ${nx.cost} gold`) : A4("opencastle", "keep", null, "⬆", "Max tier", true, "Fully upgraded"), A4("opencastle", "keep", null, UIIMG("base"), "Base", false, "Build and upgrade"), A4("opencastle", "recruit", null, UIIMG("army"), "Army", false, "Recruit and train")]; }
  if (p.t === "santa") return [];
  // defences: walls and towers stay where they stand (sell and rebuild to change them); traps can be moved. Selling takes a second tap.
  const sellAs = (act, gold, full) => PSELL === p.id ? A4(act, p.id, null, "✓", `Sure? +${gold}g`, lk, `${full ? "Refund" : "Sell"} it for ${gold} gold`) : A4("psell", p.id, null, "🪙", full ? "Refund" : "Sell", lk, `${full ? "Full refund" : "Sell"} for ${gold} gold`);
  if (p.t === "wall") {
    if (isLive() && LIVE.readOnly) return [];
    if (sealPending()) return [A4("noop", null, null, "…", "Saving", true, "Saving orders")];
    if (S.locked) return [A4("unseal", null, null, "✎", "Draft", false, "Draft new orders to sell this wall")];
    const w = findWall(p.id);
    return [sellAs("wsell", wallSellPrice(w), isSameDayWall(w))];
  }
  const tr = findTrap(p.id);
  if (tr && tr.type === "tower") { const up = TOWER_UP[towerKey(tr)]; return [A4("opencastle", "traps", p.id, "⬆", "Upgrade", false, up ? "Upgrade this tower" : "Fully upgraded: see its details"), sellAs("tsell", Math.floor(towerSpent(towerKey(tr)) / 2))]; }
  return [A4("move", p.id, null, "✥", "Move", lk, "Move"), sellAs("tsell", Math.floor(((TRAPS[tr && tr.type] || {}).cost || 0) / 2))];
}
const pdBtn = ([act, v, k, ic, lb, off, hint]) => `<button class="pd-b" data-act="${act}" ${v != null ? `data-v="${v}"` : ""} ${k != null ? `data-k="${k}"` : ""} ${off ? "disabled" : ""} title="${esc(hint)}" aria-label="${esc(hint)}"><span>${ic}</span><small>${lb}</small></button>`;
function renderPlanDock() {
  const el = document.getElementById("pdock"), ud = document.getElementById("ud"), tipEl = document.getElementById("udtip"); if (!el || !ud) return;
  if (mode !== "plan" || !S) { el.hidden = true; ud.className = "ud"; document.body.classList.remove("pdx"); return; }
  el.hidden = false;
  if (!psel) psel = { t: "champ", dflt: true }; // always show something: the hero until you pick another
  if (PSELL && psel.id !== PSELL) PSELL = null; // a Sell asked about on one piece is forgotten when another is picked
  let src = planSrc(psel);
  if (!src && !psel.dflt) { psel = { t: "champ", dflt: true }; src = planSrc(psel); }
  if (!src) { psel = null; el.innerHTML = `<span class="pd-hint">Tap a soldier, your hero, a castle or a rival to inspect it.</span>`; ud.hidden = true; tipEl.hidden = true; document.body.classList.remove("pdx"); return; }
  const acts = planActions(psel, src.thing ? { rival: false } : src);
  const other = !sel && !WALL_BUILD && sharedTileSelection(psel);
  if (other) {
    const label = other.t === "trap" ? "Trap" : other.t === "champ" ? "Hero" : "Unit";
    const icon = `<img class="ui" alt="" src="${pieceImg(other.id)}">`;
    acts.push(["pswitch", null, null, icon, label, false, `Select ${label.toLowerCase()} on this tile, ${pieceName(other.id)}`]);
  }
  const dockClass = other ? "pd pd-shared" : "pd";
  if (src.thing) {
    const rapIc = src.rapier && typeof RAPIER_ICON !== "undefined" ? RAPIER_ICON : "";
    el.innerHTML = `<div class="${dockClass}"><div class="pd-main"><span class="pd-por" style="--c:${src.color}">${src.img ? `<img alt="" src="${src.img}">` : `<b class="gl">▦</b>`}</span><span class="pd-info"><span class="pd-nm"><b>${esc(src.title)}${rapIc}</b><small>${src.role}</small></span>${src.stats.bar ? `<span class="pd-bar"><i style="width:100%"></i><span>${src.stats.bar} / ${src.stats.bar}</span></span>` : ""}<span class="pd-stats">${src.stats.html}</span></span></div><div class="pd-act">${acts.map(pdBtn).join("")}</div></div>`;
    ud.hidden = true; tipEl.hidden = true; document.body.classList.remove("pdx"); return;
  }
  const m = src.m, img = portraitFor(m, src.color), hpf = Math.max(0, Math.min(1, m.hp / m.maxhp));
  const rapIc = m.kind === "champ" && Array.isArray(m.items) && m.items.includes("rapier") && typeof RAPIER_ICON !== "undefined" ? RAPIER_ICON : "";
  const st = `<span>${m.kind === "unit" && m.key === "healer" ? `✚ <b>${UNIT_SIM.healer.heal}</b>` : `⚔ <b>${m.fatk ? atkSplit(m.atk, m.fatk) : Math.round(m.atk)}</b>`}</span><span>🛡 <b>${ARMOUR_TYPES[m.armour] || "–"}</b></span>${m.kind === "castle" || m.tower ? `<span>➶ <b>${m.range.toFixed(1)}</b></span>` : `<span>👢 <b>${m.spd.toFixed(2)}</b></span>`}`;
  el.innerHTML = `<div class="${dockClass}"><div class="pd-main"><span class="pd-por" style="--c:${src.color}">${img ? `<img alt="" src="${img}">` : m.kind === "castle" ? `<img class="art" alt="" src="icons/ui/castle${m.ctier}.webp">` : `<b class="gl">W</b>`}${m.lvl ? `<i class="lv">${m.lvl}</i>` : ""}</span>
    <span class="pd-info"><span class="pd-nm${src.rival && m.kind === "castle" ? " rival-castle" : ""}"><b>${esc(src.title)}${rapIc}</b>${m.kind === "unit" ? "" : `<small>${esc(src.role)}</small>`}</span><span class="pd-bar${src.rival ? " bad" : ""}"><i style="width:${hpf * 100}%"></i><span>${Math.round(m.hp)} / ${Math.round(m.maxhp)}</span></span><span class="pd-stats">${st}</span></span></div>
    <div class="pd-act">${acts.map(pdBtn).join("")}</div></div>`;
  ud.hidden = true; tipEl.hidden = true; document.body.classList.remove("pdx"); // the strip stays small and fixed: no tap-to-expand panel over the map
}
