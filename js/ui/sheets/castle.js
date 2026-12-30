// Castle, wall and hero sheets

// ----- sheets -----
function head(img, title, sub) {
  return `<header>${img ? `<img alt="" src="${img}">` : ""}<div><h2>${esc(title)}</h2>${sub ? `<div class="sub">${sub}</div>` : ""}</div><button class="x" data-act="close" aria-label="Close">✕</button></header>`;
}
function wareCard(img, name, price, desc, act, v, disabled, label) {
  return `<div class="ware"><img alt="" src="${img}"><div class="nm"><span>${esc(name)}</span>${price != null ? `<span class="price">${price}g</span>` : ""}</div><div class="ds">${desc}</div><button class="btn small" data-act="${act}" data-v="${v}" ${dis(disabled)}>${label}</button></div>`;
}
function tierName(n) { return CASTLE_TIERS[Math.max(0, Math.min(2, n - 1))].name; }
function tauntFields(banner) {
  return `<div class="lrow nmrow"><label>Victory taunt<input id="taunt-tv" maxlength="${TAUNT_MAX}" autocomplete="off" placeholder="e.g. For glory!" value="${esc(cleanTaunt(banner?.tv))}"></label>
    <label>Elimination taunt<input id="taunt-te" maxlength="${TAUNT_MAX}" autocomplete="off" placeholder="e.g. Yield!" value="${esc(cleanTaunt(banner?.te))}"></label></div>`;
}
function armySwatches() {
  const taken = takenColours(), mine = MY_COLOR, fixedC = gameMode === "friends" && !inLobby();
  return `<div class="swatches team">${SEAT_COLORS.map(c => { const who = taken[c], on = c === mine;
      return `<button class="swt${on ? " on" : ""}${who && !on ? " taken" : ""}" data-act="bset" data-v="c1" data-k="${c}" style="background:${c}" aria-label="${TEAM_COLOR_NAMES[c]}${who ? ", taken by " + esc(who) : ""}" title="${TEAM_COLOR_NAMES[c]}${who ? " · taken by " + esc(who) : ""}" ${(who && !on) || (fixedC && !on) ? "disabled" : ""}></button>`; }).join("")}</div>
      <p class="muted">${fixedC ? `Army colour: <b>${TEAM_COLOR_NAMES[mine] || "set"}</b>` : `<b>${TEAM_COLOR_NAMES[mine] || "?"}</b>${gameMode === "friends" ? " · locked when registration closes" : ""}`}</p>`;
}
const pipRow = (n, max) => `<span class="pips sm">${Array.from({ length: max }, (_, i) => `<i class="pip${i < n ? " on" : ""}"></i>`).join("")}</span>`;
const tile = (act, v, on, img, name, o = {}) => `<button class="ucard item${on ? " on" : ""}${o.lk ? " lk" : ""}" data-act="${act}" data-v="${v}" aria-label="${name}"><span class="ib">${img && img.length < 6 ? `<em class="ico">${img}</em>` : `<img alt="" src="${img || ""}">`}${o.lk ? `<em class="lockb">🔒</em>` : o.own ? `<em class="own">✓</em>` : o.price != null ? `<span class="pb"><i class="coin"></i>${o.price}</span>` : ""}</span><b>${name}</b>${o.pips ? pipRow(o.pips[0], o.pips[1]) : ""}${o.tag ? `<small class="st st-${o.tag[0]}">${o.tag[1]}</small>` : ""}</button>`;
const udet = (title, price, html) => `<div class="udet"><h3><span>${title}</span>${price != null ? `<span class="pr"><i class="coin"></i>${price}</span>` : ""}</h3>${html}</div>`;
const rows = L => L.map(([l, v]) => `<div><span>${l}</span><b>${v}</b></div>`).join("");
const cmpBox = (now, next, nextLabel) => `<div class="cmp"><div><span class="ilabel">Now</span>${rows(now)}</div><div><span class="ilabel">${nextLabel || "After"}</span>${next ? rows(next) : `<p class="muted">Fully upgraded</p>`}</div></div>`;
const abar = html => `<div class="abar">${html}</div>`;
// Leave the purchase details on parchment, linked to the action for screen readers.
function castleOffer(act, label, attrs, detail) {
  return `<div class="castle-offer"><span id="offer-${act}">${detail}</span>
    <button class="btn wax" data-act="${act}" ${attrs} aria-describedby="offer-${act}">${label}</button></div>`;
}
function itemReturn(k) {
  return castleOffer("isell", itemBoughtToday(k) ? "Refund" : "Sell", `data-v="${k}" ${dis()}`, `<b>+${itemRefund(k)}g</b>`);
}
function waveOffer(full) {
  return castleOffer("waveshow", "Deploy", "", full ? "Army full · Manage waves" : "Manage waves");
}
const ISH_PAGE = 12;
const TRAP_ICON = k => ({ spike: "trap_spike", snare: "trap_snare", bell: "trap_bell" }[k]);
const trapImg = k => ART.trap[k] || (TRAP_ICON(k) ? `icons/ui/${TRAP_ICON(k)}.webp` : trapURL(k));
// what each trap does in the battle (the numbers the battle uses)
const TRAP_STATS = { spike: [["Damage", `${TRAP_DMG.spike}, ignores armour`], ["Hits", "The first enemy to step in"]], snare: [["Damage", "None"], ["Holds", `Enemy heroes within ${SNARE_R} tiles, for ${SNARE_SECS}s`]], bomb: [["Damage", `${TRAP_DMG.bomb} to each enemy, ignores armour`], ["Hits", `Everyone within ${BOMB_R} tiles`]], sand: [["Damage", "None"], ["Holds", `Siege engines only, for ${SAND_SECS} seconds`]], tower: [["Health", `${UNITS.tower.hp}, more as you upgrade`], ["Damage", `${UNITS.tower.atk} a shot, from ${UNIT_SIM.tower.range} tiles`], ["In battle", "Holds position"]], blade: [["Damage", `${TRAP_DMG.blade} to each enemy`], ["Hits", "Everyone in a lane 2 to 4 tiles long"]] };
const canBanner = () => !isLive() || DAY === 1 || !!(LIVE.players && LIVE.players[LIVE.uid] && LIVE.players[LIVE.uid].startDay === liveClock().planDay);
const ctNow = () => S.castle || 1;
const rapierTaken = () => false;
const itemKindTag = it => `<span class="kind k-${it.kind}"><b>T${it.tier}</b> · ${it.kind === "use" ? (it.cd ? `Active · ${it.cd}s recharge` : "Active · once per battle") : it.kind === "aura" ? "Aura" : "Passive"}</span>`;
// the hero's item slots: 3x2 grid of equipped items; tap one for its details and Sell
function heroItemsHTML(slots) {
  const k = S.items.includes(sheet.hit) ? sheet.hit : null, it = k && ITEMS[k];
  return `<div class="sec tight"><div class="spread"><h3>Equipped items <span class="cnt${S.items.length ? " ok" : ""}">${S.items.length}/${ITEM_SLOTS}</span></h3></div>
      <div class="islots">${slots.map((x, idx) => x ? `<button class="islot${x === k ? " sel" : ""}" data-act="hitem" data-v="${x}" aria-label="${esc(ITEMS[x].name)}: details"><img alt="" src="${itemURL(x)}"><b>${esc(ITEMS[x].name)}</b></button>` : `<div class="islot empty"><span>Slot ${idx + 1}</span></div>`).join("")}</div>
      ${S.rapierPack ? packedItemHTML(S.rapierPack) : ""}
      ${it ? `${udet(esc(it.name), null, `<p>${itemKindTag(it)} ${esc(itemDesc(k))}</p>`)}${itemReturn(k)}` : `<p class="muted">${S.items.length ? "Tap an equipped item above to inspect or sell it." : "No items equipped yet. Visit the Item Shop to outfit your hero."}</p>`}</div>`;
}
function castleSheet() {
  const tab = sheet.lobby ? "banner" : (sheet.tab || "recruit"), full = supplyFull(), ct = ctNow();
  let body = "";
  if (tab === "recruit") { const pk = sheet.pick || "footman", pu = UNITS[pk], need = UNIT_TIER[pk], lk = ct < need, sl = unitSlots(pk);
    const full = supplyFull(pk), next = firstWavePlace(sl), nextWave = next && Number(next.split(":")[1]) + 1;
    const toWave = fieldCount() + sl > FIELD_MAX && !!nextWave;
    const toRes = fieldCount() + sl > FIELD_MAX && !nextWave && reserveCount() + sl <= RESERVE_MAX;
    const redirect = full && waveUnlockCost() != null;
    const status = lk ? `Needs a ${tierName(need)}` : full ? "Field, waves & reserve full"
      : toWave ? `Into Wave ${nextWave}` : toRes ? "Into Reserve" : pu.name;
    const buy = redirect ? waveOffer(true) : castleOffer("buy", "Recruit", `data-v="${pk}" ${dis(armyLocked() || lk || full || avail() < pu.cost)}`, `${status} · <b>${pu.cost}g</b>`);
    body = `<p class="muted">Field <b>${fieldCount()}/${FIELD_MAX}</b> · Reserve <b>${reserveCount()}/${RESERVE_MAX}</b> · Waves <b>${garrisonCount()}/${garrisonCap()}</b></p>
    <div class="ugrid shopg">${Object.entries(UNITS).filter(([, u]) => !u.merc && !u.tower).sort(([ka, a], [kb, b]) => (UNIT_TIER[ka] || 1) - (UNIT_TIER[kb] || 1) || a.cost - b.cost || a.name.localeCompare(b.name)).map(([k, u]) => tile("upick", k, pk === k, spriteURL(k), u.name, { price: u.cost, lk: ct < UNIT_TIER[k] })).join("")}</div>
    ${udet(pu.name, redirect ? pu.cost : null, `<p>${pu.note}</p><p>${IC.hp(pu.hp)} ${unitPower(pk, pu.atk)}</p>${typeInfo(UNIT_TYPES[pk], "u-" + pk)}${redirect && lk ? `<p class="muted">Needs a ${tierName(need)}.</p>` : ""}`)}
    ${abar(buy)}`; }
  if (tab === "garrison") { // the Upgrades tab: pick a unit type, see Tier 1 and Tier 2 perks, and unlock them for every soldier of that type.
    S.unitUp = S.unitUp || {};
    const ownedCounts = {}; S.owned.forEach(o => { ownedCounts[o.type] = (ownedCounts[o.type] || 0) + 1; });
    const uk = sheet.upk && UNIT_UPGRADES[sheet.upk] ? sheet.upk : (S.owned[0] && UNIT_UPGRADES[S.owned[0].type] ? S.owned[0].type : UNIT_UP_KEYS[0]);
    const udef = UNITS[uk], cur = unitUpTier(S.unitUp, uk), t1 = unitUpDef(uk, 1), t2 = unitUpDef(uk, 2), nx = cur < 2 ? unitUpDef(uk, cur + 1) : null;
    const lk = nx && ct < nx.tier, cnt = ownedCounts[uk] || 0;
    const perkRow = (n, d) => `<div class="irow"><b>T${n} · ${esc(d.name)}</b><b>${cur >= n ? "✓" : n === cur + 1 ? "Next" : `${d.cost}g`}</b><small class="muted">${esc(d.desc)}</small></div>`;
    const det = udet(`${udef.name} · Tier ${cur}/2`, null, `<div class="lvrow">${pipRow(cur, 2)}<span class="muted">${cnt} owned · Applies to field and wave units.</span></div>${perkRow(1, t1)}${perkRow(2, t2)}`);
    const bar = nx ? castleOffer("unitup", "Upgrade", `data-v="${uk}" ${dis(armyLocked() || lk || avail() < nx.cost)}`,
      `${lk ? "Needs a " + tierName(nx.tier) : `T${cur + 1} · ${esc(nx.name)}`} · <b>${nx.cost}g</b>`) : "<b>Fully upgraded</b>";
    body = `<div class="ugrid shopg trainl">${[...UNIT_UP_KEYS].sort((a, b) => (UNIT_TIER[a] || 1) - (UNIT_TIER[b] || 1) || UNITS[a].cost - UNITS[b].cost || UNITS[a].name.localeCompare(UNITS[b].name)).map(k => { const lv = unitUpTier(S.unitUp, k), nd = lv < 2 ? unitUpDef(k, lv + 1) : null; return tile("upk", k, uk === k, spriteURL(k), UNITS[k].name, { pips: [lv, 2], lk: lv === 0 && ct < UNIT_TIER[k], price: nd && ct >= nd.tier ? nd.cost : null, tag: ownedCounts[k] ? ["d", `×${ownedCounts[k]}`] : null }); }).join("")}</div><div class="trainfoot">${det}${abar(bar)}</div>`; }
  if (tab === "deployment") body = deploymentTab();
  if (tab === "armoury") {
    const slots = [["weapon", "Weapon", "⚔"], ["armour", "Armour", "⛨"], ["charm", "Charm", "✦"], ["walls", "Bastion", "▦"], ["tower", "Tower", "➶"]];
    const selG = sheet.gear || "weapon", isDef = selG === "walls" || selG === "tower";
    const list = isDef ? DEFENCES[selG] : GEAR[selG], tier = isDef ? S.defences[selG] : S.gear[selG], cur = tier ? list[tier - 1] : null, nx = list[tier];
    const need = nx ? UPGRADE_NEEDS[selG][tier] : 0, locked = nx && ct < need;
    const effect = (k, tr) => { const g = { ...S.gear, [k]: tr };
      if (!tr && k !== "weapon" && k !== "armour") return k === "walls" ? [["Castle HP", BAL.castleHp]] : k === "tower" ? [["Tower damage", BAL.castleAtk], ["Tower range", `${BAL.castleRange} tiles`]] : [["Effect", "None yet"]];
      if (k === "weapon") return [["Soldier attack", `+${15 * tr}%`], ...(tr >= 3 ? [["Lifesteal", "10% of health removed"]] : [])];
      if (k === "armour") return [["Soldier health", `+${15 * tr}%`], ...(tr >= 2 ? [["Damage taken", `−${[0, 0, 10, 20][tr]}%`]] : [])];
      if (k === "charm") return [["Hero move speed", "+10%"], ...(tr >= 2 ? [["Ability cooldowns", "10% shorter"]] : []), ...(tr >= 3 ? [["Revive", "35% faster, full health"]] : [])];
      if (k === "walls") return [["Castle HP", Math.round(BAL.castleHp * (1 + .25 * tr) * CASTLE_TIERS[ct - 1].hp)]];
      return [["Tower damage", Math.round(BAL.castleAtk * [1, 1.5, 2][tr])], ["Tower range", `${tr >= 2 ? BAL.castleRangeBallista : BAL.castleRange} tiles`]]; };
    const lines = L => L.map(([l, v]) => `<div><span>${l}</span><b>${v}</b></div>`).join("");
    body = `<div class="abtiles five armoury-slots">${slots.map(([k, l, g]) => { const tt = (k === "walls" || k === "tower") ? S.defences[k] : S.gear[k], mx = (k === "walls" || k === "tower") ? 2 : 3;
      return `<button class="abt${selG === k ? " on" : ""}${tt ? "" : " off"}" data-act="gsel" data-v="${k}" aria-label="${l}"><img class="aico" alt="" src="${ART.gear[k]}"><span class="pips">${Array.from({ length: mx }, (_, i) => `<i class="pip${i < tt ? " on" : ""}"></i>`).join("")}</span><small>${l}</small></button>`; }).join("")}</div>
    <div class="abd">
      <div class="spread"><b class="abn">${esc(cur ? cur.name : slots.find(x => x[0] === selG)[1])}</b><span class="muted">${isDef ? "Castle" : selG === "charm" ? "Hero" : "Soldiers"} · tier ${tier}/${list.length}</span></div>
      <div class="cmp"><div><span class="ilabel">Now</span>${lines(effect(selG, tier))}</div><div><span class="ilabel">${nx ? esc(nx.name) : "Next"}</span>${nx ? lines(effect(selG, tier + 1)) : `<p class="muted">Finest there is</p>`}</div></div>
    </div>
    ${nx ? abar(castleOffer(isDef ? "defend" : "gear", isDef ? "Build" : "Forge", `data-v="${selG}" ${dis(avail() < nx.cost || locked)}`,
      `${locked ? "Needs a " + tierName(need) : esc(nx.name)} · <b>${nx.cost}g</b>`) + (locked ? `<button class="btn" data-act="ctab" data-v="keep">Castle tab</button>` : "")) : ""}`;
  }
  if (tab === "keep") {
    const cur = CASTLE_TIERS[ct - 1], nx = CASTLE_TIERS[ct], hp = t => Math.round(BAL.castleHp * (1 + .25 * S.defences.walls) * t.hp);
    const det = udet(`${cur.name} · tier ${ct}/3`, null, `<div class="lvrow">${pipRow(ct, 3)}</div>${cmpBox([["Castle HP", hp(cur)], ["Income a day", baseIncome(curDayNo()) + CASTLE_INCOME[ct - 1] + "g"]], nx && [["Castle HP", hp(nx)], ["Income a day", baseIncome(curDayNo()) + CASTLE_INCOME[ct] + "g"]], nx ? nx.name : "")}${nx ? `<p class="muted">${esc(nx.note)}</p>` : ""}`);
    const bar = nx ? abar(castleOffer("castleup", "Upgrade", dis(avail() < nx.cost), `${nx.name} · <b>${nx.cost}g</b>`)) : "";
    body = `<div class="dp-keep"><img alt="" src="icons/ui/castle${ct}.webp">${det}</div>
      ${waveOffer(false)}${bar}`;
  }
  if (tab === "shop") {
    const tier = Math.max(1, Math.min(4, Number(sheet.itier) || (ITEMS[sheet.ish] && ITEMS[sheet.ish].tier) || 1));
    const keys = Object.keys(ITEMS).filter(k => (ITEMS[k].tier || 1) === tier).sort((a, b) => buyCost(a) - buyCost(b) || ITEMS[a].name.localeCompare(ITEMS[b].name));
    const ik = ITEMS[sheet.ish] && (ITEMS[sheet.ish].tier || 1) === tier ? sheet.ish : keys[0], it = ITEMS[ik];
    const pages = Math.max(1, Math.ceil(keys.length / ISH_PAGE));
    const pg = Math.max(0, Math.min(pages - 1, sheet.ipg != null ? sheet.ipg : Math.floor(keys.indexOf(ik) / ISH_PAGE)));
    const own = ownsHeroItem(S, ik), lk = false, fullI = S.items.length >= ITEM_SLOTS;
    const tierLabels = [[1, "Tier 1"], [2, "Tier 2"], [3, "Tier 3"], [4, "Tier 4"]];
    return `<header><h2>Shop</h2><span class="gchip"><i class="coin"></i>${S.gold}</span><button class="x" data-act="close" aria-label="Close">✕</button></header><div class="body nshop">${myTwist() === "market" ? `<p class="twistnote">${TWISTS.market.icon} <b>Market Day</b>: every item is 25% off today.</p>` : ""}
      <div class="toprow"><div class="islots tiny">${Array.from({ length: ITEM_SLOTS }, (_, i) => S.items[i] || null).map(k => k ? `<button class="islot${k === ik ? " sel" : ""}" data-act="ish" data-v="${k}"><img alt="" src="${itemURL(k)}"></button>` : `<div class="islot empty"><span>·</span></div>`).join("")}</div>
</div>
      <div class="shoptiers" role="tablist" aria-label="Item tiers">${tierLabels.map(([t, l]) => `<button class="tbtn t${t}${tier === t ? " on" : ""}" role="tab" aria-selected="${tier === t}" data-act="itier" data-v="${t}">${l}</button>`).join("")}</div>
      <div class="ugrid shopg">${keys.slice(pg * ISH_PAGE, pg * ISH_PAGE + ISH_PAGE).map(k => tile("ish", k, k === ik, itemURL(k), esc(ITEMS[k].name), ownsHeroItem(S, k) ? { own: 1 } : { price: buyCost(k) })).join("")}</div>
      ${pages > 1 ? `<div class="pg below"><button class="btn small" data-act="ipg" data-v="${pg - 1}" ${pg <= 0 ? "disabled" : ""} aria-label="Previous items">‹</button><span>Page ${pg + 1} of ${pages}</span><button class="btn small" data-act="ipg" data-v="${pg + 1}" ${pg >= pages - 1 ? "disabled" : ""} aria-label="More items">›</button></div>` : ""}
      ${S.rapierPack ? packedItemHTML(S.rapierPack) : ""}
      ${udet(esc(it.name), own ? itemCost(ik) : null, `<p>${itemKindTag(it)} ${esc(itemDesc(ik))}</p>`)}
      ${S.items.includes(ik) && ik === "antimagic" && !shellV2Now() ? `<div class="sec tight"><h3>Shell timing</h3><div class="reach"><span class="stepper"><button class="btn small" data-act="shellat" data-v="-1" ${dis((S.shellAt || 2) <= 1 || S.locked)}>−</button><b>${S.shellAt || 2}s</b><button class="btn small" data-act="shellat" data-v="1" ${dis((S.shellAt || 2) >= 10 || S.locked)}>+</button></span><span class="muted">after you meet an enemy hero</span></div></div>` : ""}
      ${abar(own ? itemReturn(ik) : castleOffer("ibuy", "Buy", `data-v="${ik}" ${dis(lk || fullI || avail() < buyCost(ik))}`,
        `${lk ? "Held by a rival" : fullI ? "Slots full" : esc(it.name)} · <b>${buyCost(ik)}g</b><small class="shop-offer-desc">${esc(itemDesc(ik))}</small>`))}</div>`;
  }
  if (tab === "banner") {
    const b = S.banner || defaultBanner(), ok = canBanner();
    const options = (title, key, choices) => `<div class="sec"><h3>${title}</h3><div class="banner-options" role="group" aria-label="${title}">${choices.map(([value, name]) => {
      // Show each feature in isolation. Only the large shield combines both choices.
      const mini = key === "pat" ? { pat: value, c2: b.c2 } : { pat: "solid", em: value };
      return `<button data-act="bset" data-v="${key}" data-k="${value}" aria-pressed="${b[key] === value}" ${ok ? "" : "disabled"}><img alt="" src="${bannerURL(mini, MY_COLOR)}">${name}</button>`;
    }).join("")}</div></div>`;
    const sw = (key, cur) => `<div class="swatches">${BANNER_COLS.map(c => `<button class="swt${cur === c ? " on" : ""}" data-act="bset" data-v="${key}" data-k="${c}" style="background:${c}" aria-label="${c}"></button>`).join("")}</div>`;
    body = `${S.ob === 3 ? `<div class="obbox"><b>Step 2 of 2 · Design your banner</b><span>Choose a pattern, an emblem and a second colour.</span><button class="btn wax" data-act="obdone">${inLobby() ? "Finish" : "Finish: to the battlefield →"}</button></div>` : ""}${ok ? "" : `<p class="muted">Banners lock after Day 1.</p>`}
      <div class="bpreview"><img alt="Your coat of arms" src="${bannerURL(gameMode === "friends" ? { ...b, c1: MY_COLOR } : b, MY_COLOR, 120, 160)}"></div>
      ${options("Pattern", "pat", BANNER_PATS)}
      ${options("Emblem", "em", BANNER_EMS)}
      <div class="sec"><h3>Second colour</h3>${sw("c2", b.c2)}</div>
      ${gameMode === "friends" ? "" : `<div class="sec"><h3>Your taunts</h3>${tauntFields(b)}
        <p class="muted">Spoken when you win the battle or knock out a rival hero or castle.</p></div>`}`;
  }
  if (tab === "traps") {
    // Traps can move. Towers and walls have a fixed tile after placement.
    const locked = armyLocked(), wt = WALL_TIERS[ct - 1], lim = wallLimit(ct), have = S.walls.length, towers = S.traps.filter(x => x.type === "tower"), trapKeys = Object.keys(TRAPS).filter(k => k !== "tower");
    const dk = sheet.dsel && (trapKeys.includes(sheet.dsel) || ["wall+", "tw1", "tw2"].includes(sheet.dsel)) ? sheet.dsel : findTrap(sheet.dsel) && findTrap(sheet.dsel).type === "tower" ? "tw" + (towers.indexOf(findTrap(sheet.dsel)) + 1) : trapKeys[0];
    let det, bar;
    if (dk === "wall+") {
      det = udet(wt.name, null, `<div class="statrows">${rows([["Health", `${wt.hp} HP`], ["Size", "1 block"], ["Built", `${have} of ${lim}`], ["Rebuilds", "Free each day"]])}</div>`);
      bar = have < lim ? castleOffer("wbuild", "Build walls", dis(locked || avail() < WALL_COST), `<b>${WALL_COST}g</b> each`) : `<b>All ${lim} walls built</b>`;
      if (have) bar = wallDraftAction() || bar + '<button class="btn wood" data-act="wpick">Sell a wall</button>';
    }
    else if (dk === "tw1" || dk === "tw2") { const n = +dk[2], nm = `Tower ${["I", "II"][n - 1]}`, tw = towers[n - 1];
      // a tower slot works like the Train tab: its stats now beside the stats of the upgrade picked below, so nothing is bought blind
      if (tw) { const k = towerKey(tw), u = UNITS[k], up = TOWER_UP[k], where = placedAt(tw.id), to = up ? (up.to.includes(sheet.tpick) ? sheet.tpick : up.to[0]) : null, lk = up && ct < up.tier;
        const pick = up && up.to.length > 1 ? `<div class="ugrid shopg tpick">${up.to.map(x => tile("tpick", x, to === x, ART.tower[x] || spriteURL(x), UNITS[x].name.replace(/ Tower/, ""), { price: up.cost, lk })).join("")}</div>` : "";
        det = udet(`${nm}: ${u.name}`, null, `<p>${u.note}</p>${pick}${cmpBox(towerStats(k), to && towerStats(to), to ? UNITS[to].name : "")}${to ? `<p class="muted">${UNITS[to].note}</p>` : ""}${where ? "" : `<p class="muted">Not placed yet.</p>`}`);
        bar = where ? "" : `<button class="btn wax" data-act="move" data-v="${tw.id}" ${dis(locked)}>Place it</button>`;
        bar += castleOffer("tsell", "Sell", `data-v="${tw.id}" ${dis(locked)}`, `<b>+${Math.floor(towerSpent(k) / 2)}g</b>`)
          + (up ? castleOffer("tup", "Upgrade", `data-v="${tw.id}" data-k="${to}" ${dis(locked || avail() < up.cost || lk)}`,
            `${lk ? "Needs a " + tierName(up.tier) : UNITS[to].name} · <b>${up.cost}g</b>`) : ""); }
      else { const t = TRAPS.tower; det = udet(`${nm}: ${t.name}`, null, `<p>${t.note}</p><div class="statrows">${rows(towerStats("tower"))}</div>`);
        bar = castleOffer("trap", "Buy", `data-v="tower" ${dis(locked || avail() < t.cost || !trapRoom("tower"))}`, `${nm} · <b>${t.cost}g</b>`); } }
    else { const t = TRAPS[dk]; det = udet(t.name, null, `<p>${t.note}</p><div class="statrows">${rows(TRAP_STATS[dk] || [])}</div><p class="muted">Permanent · fires once per battle. You can place it under a unit or your hero.</p>`);
      bar = castleOffer("trap", "Buy", `data-v="${dk}" ${dis(locked || avail() < t.cost || !trapRoom(dk))}`, `${t.name} · <b>${t.cost}g</b>`); }
    const twTile = n => { const tw = towers[n - 1]; return tile("dsel", "tw" + n, dk === "tw" + n, tw ? defenceArt(tw) : trapImg("tower"), `Tower ${["I", "II"][n - 1]}`, tw ? { own: 1 } : { price: TRAPS.tower.cost }); };
    // the three limits at a glance: traps, towers and walls owned out of the most allowed
    const cap = (img, label, n, max) => `<span class="dcap${n >= max ? " full" : ""}" title="${label}: ${n} of ${max}"><img alt="" src="${img}"><small>${label}</small><b>${n}/${max}</b></span>`;
    const caps = `<div class="dcaps">${cap(trapImg("spike"), "Traps", trapCount(false), TRAP_CAP)}${cap(trapImg("tower"), "Towers", towers.length, TOWER_CAP)}${cap(`icons/ui/wall${ct}.webp`, "Walls", have, lim)}</div>`;
    body = `${caps}<div class="ugrid shopg">${trapKeys.map(k => tile("dsel", k, dk === k, trapImg(k), TRAPS[k].name, { price: TRAPS[k].cost })).join("")}${tile("dsel", "wall+", dk === "wall+", `icons/ui/wall${ct}.webp`, "Walls", { price: WALL_COST })}${twTile(1)}${twTile(2)}</div>${det}${abar(bar)}`;
  }
  if (sheet.lobby || sheet.fromProfile) return head(null, "Coat of arms", "Shown on your castle and banner all war") + `<div class="body">${body}<div class="row"><button class="btn wax" data-act="lobbydone">Done</button></div></div>`;
  return head(null, sheet.grp === "army" ? "Army" : "Base", `Tier ${ct} ${tierName(ct)} · ${S.gold} gold in the treasury`) + `<div class="body${tab === "deployment" ? " dp-body" : ""}">
    <div class="tabs scrolltabs compact${sheet.grp ? " three" : ""}">${[["recruit", "Recruit"], ["garrison", "Upgrades"], ["deployment", "Deploy"], ["keep", "Castle"], ["traps", "Defences"], ["armoury", "Armoury"]].filter(([k]) => (sheet.grp === "army" ? ["recruit", "garrison", "deployment"] : ["keep", "traps", "armoury"]).includes(k) || !sheet.grp).map(([k, l]) => `<button class="${tab === k ? "on" : ""}" data-act="ctab" data-v="${k}"><img class="tabi" alt="" src="icons/ui/${{ recruit: "recruit", garrison: "roster", deployment: "units", keep: "castle" + ct, traps: "defences", armoury: "armoury", shop: "shop" }[k]}.webp">${l}</button>`).join("")}</div>${body}</div>`;
}
function wallDraftAction() {
  if (isLive() && LIVE.readOnly) return '<p class="muted">Viewing only</p>';
  if (sealPending()) return '<p class="muted">Saving orders…</p>';
  return S.locked ? '<div class="row">Orders sealed <button class="btn small" data-act="unseal">Draft new orders</button></div>' : "";
}
function wallSheet(id) {
  const w = findWall(id); if (!w) return head(null, "Wall", "") + `<div class="body"><p class="muted">That wall is gone.</p></div>`;
  const ct = ctNow(), t = WALL_TIERS[ct - 1];
  return head(null, t.name, `1 block · ${t.hp} HP · ${ct === 3 ? "joins nearby walls" : w.dir === "h" ? "running east–west" : "running north–south"}`) + `<div class="body">
    <div class="bpreview"><img class="wide" alt="" src="${wallURL(ct)}"></div>
    <p class="muted">Blocks movement. Rebuilds free each day.</p>
    ${wallDraftAction() || `
    <div class="row">
      ${ct < 3 ? `<button class="btn wood" data-act="wrot" data-v="${id}">Turn</button>` : ""}
      ${castleOffer("wsell", isSameDayWall(w) ? "Refund" : "Sell", `data-v="${id}"`, `<b>+${wallSellPrice(w)}g</b>`)}</div>`}</div>`;
}
const abilCD = (k, r) => r ? COOLDOWN[S.cls][k] * BAL.cd * (1 - .1 * (r - 1)) * (S.gear.charm >= 2 ? CHARM_CD : 1) : null;
function champSheet() {
  if (heroV3Now()) return champSheetV3();
  const c = cls(), abil = [...c.abilities.map(a => ({ ...a })), { key: "ult", name: c.ult.name, desc: c.ult.desc, ult: true }, { key: "a4", name: "Vigour", desc: "Toughens your hero. More health and damage with every rank.", vig: true }];
  const selK = sheet.ab || "a1", A0 = abil.find(a => a.key === selK), r = S.ranks[selK] || 0, max = rankMax(selK), now = champNow();
  const need = r >= max ? "Fully learned" : A0.ult ? (level() < ULT_AT[r] ? `Rank ${r + 1} opens at level ${ULT_AT[r]}` : "") : A0.vig ? "" : (level() < r * 2 + 1 ? `Rank ${r + 1} opens at level ${r * 2 + 1}` : "");
  const lines = (L) => L ? L.map(([l, v]) => `<div><span>${l}</span><b>${v}</b></div>`).join("") : `<p class="muted">Not learned</p>`;
  let nowL = abilLines(selK, r), nextL = r < max ? abilLines(selK, r + 1) : null;
  if (nextL && nowL) { const a = nowL.find(x => x[0] === "Recharge"), bI = nextL.findIndex(x => x[0] === "Recharge"); if (a && bI > -1) { const d = parseFloat(nextL[bI][1]) - parseFloat(a[1]); if (Math.abs(d) >= .05) nextL[bI] = [nextL[bI][0], `${nextL[bI][1]} <i class="dl">${d < 0 ? "−" : "+"}${Math.abs(d).toFixed(1)}s</i>`]; } }
  const canChange = !isLive(), L = level(), nd = xpNeed(L), xp = Math.min(S.xp || 0, nd);
  const slots = Array.from({ length: ITEM_SLOTS }, (_, i) => S.items[i] || null);
  return head(spriteURL("c-" + S.cls), `${c.name} Hero`, `Level ${L} · ${freePts()} skill point${freePts() === 1 ? "" : "s"} to spend`) + `<div class="body">
    ${S.ob === 2 ? `<div class="obbox"><b>Step 1 of 2 · Choose your hero</b><span>Pick your class for the whole war (locked once registration closes), then spend your first skill point on an ability.</span><button class="btn wax" data-act="obnext">Next: design your banner →</button></div>` : ""}
    <div class="xpbar" title="Experience toward the next level"><i style="width:${Math.round(xp / nd * 100)}%"></i><span>Level ${L} · ${xp}/${nd} XP</span></div>
    <p class="muted xpnote">Gains ${lvlV2Now() ? MIN_GAIN_V2 : MIN_GAIN} to ${xpCapNow()} levels a day in battle. Every level is one skill point.</p>
    <div class="stats"><span>${IC.hp(Math.round(now.hp + itemHp(S.items)))}</span><span>${IC.atk(atkSplit(now.atk, itemAtk(S.items)))}</span></div>${typeInfo(heroTypes(S.cls, balV5Now()), "hero")}
    <div class="row"><button class="btn small wood" data-act="move" data-v="champ" ${dis()}>Move on the map</button><span class="muted">then tap a glowing tile</span></div>
    ${canChange ? `<div><button class="btn wood" data-act="heropick" ${dis()}>Change hero…</button></div>` : ""}
    <div class="abtiles five">${abil.map(a => { const rr = S.ranks[a.key] || 0, mx = rankMax(a.key), cd = isPassive(a.key) ? "passive" : abilCD(a.key, rr || 1).toFixed(0) + "s";
      return `<button class="abt${selK === a.key ? " on" : ""}${rr ? "" : " off"}${a.ult ? " ult" : ""}${a.vig ? " vig" : ""}" data-act="abil" data-v="${a.key}" aria-label="${esc(a.name)}"><img class="aico" alt="" src="${spellURL(a.vig ? "hero_a4" : S.cls + "_" + a.key, 64)}"><span class="pips">${Array.from({ length: mx }, (_, i) => `<i class="pip${i < rr ? " on" : ""}"></i>`).join("")}</span><small class="cdchip">${cd}</small>${canRank(a.key) ? `<em>+</em>` : ""}</button>`; }).join("")}</div>
    <div class="abd">
      <div class="spread"><b class="abn">${esc(A0.name)}${A0.ult ? " · Ultimate" : ""}${isPassive(selK) ? " · Passive" : ""}</b><span class="muted">Rank ${r}/${max}</span></div>
      <p class="muted">${esc(A0.desc)}</p>
      <div class="cmp"><div><span class="ilabel">Now</span>${lines(nowL)}</div><div><span class="ilabel">${r < max ? `Rank ${r + 1}` : "Next"}</span>${r < max ? lines(nextL) : `<p class="muted">Maxed</p>`}</div></div>
      <div class="row"><button class="btn ${canRank(selK) ? "wax" : "wood"}" data-act="rank" data-k="${selK}" ${canRank(selK) ? "" : "disabled"}>${r ? "Level up" : "Learn"}</button><span class="muted">${need}</span></div>
      ${!A0.ult && !A0.vig ? (r >= 3 ? `<div class="choices">${A0.choice.map(([n, dd]) => `<button class="choice${S.picks[selK] === n ? " on" : ""}" data-act="choose" data-k="${selK}" data-v="${esc(n)}" ${dis()}><b>${esc(n)}</b>${esc(dd)}</button>`).join("")}</div>`
        : `<p class="muted">At rank 3, pick an upgrade: ${A0.choice.map(([n]) => `<b>${esc(n)}</b>`).join(" or ")}.</p>`) : ""}
      ${isPassive(selK) ? "" : `<label class="inline">Cast<select data-act="trig" data-k="${selK}" ${dis(!r)}>${opts(TRIGGERS, S.triggers[selK])}</select></label>`}
    </div>
    ${heroItemsHTML(slots)}
    <div><button class="btn small" data-act="open" data-v="spells">Spell book</button></div></div>`;
}
