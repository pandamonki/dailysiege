// Unit and trap sheets

function unitSheet(id) {
  const u = findUnit(id), b = UNITS[u.type], s = unitStats(u), ut = unitUpTier(S.unitUp, u.type);
  return head(spriteURL(u.type), `${b.name}${unitUpStars(ut)}`, `${ut ? `Upgraded T${ut}/2` : "Base unit"} · ${esc(b.note)}`) + `<div class="body">
    ${typeInfo(UNIT_TYPES[u.type], "unit")}<div class="stats"><span>${IC.hp(Math.round(s.hp * (u.hp ?? 1)) + "/" + s.hp)}</span><span>${unitPower(u.type, s.atk)}</span><span>Tier <b>${ut}</b>/2</span></div>
    <div class="row">
      <button class="btn" data-act="move" data-v="${u.id}" ${dis()}>Move</button>
      <button class="btn" data-act="bench" data-v="${u.id}" ${dis()}>Back to barracks</button>
      <button class="btn" data-act="usellask" data-v="${u.id}" ${dis()}>Sell · +${unitSellPrice(u)}g</button>
      <button class="btn wax" data-act="trainunit" data-v="${u.id}">Upgrades</button></div></div>`;
}
function sellUnitSheet(id) {
  const u = findUnit(id); if (!u) return head(null, "Sell soldier", "") + `<div class="body"><p class="muted">That soldier is gone.</p><div class="row"><button class="btn" data-act="usellno">Close</button></div></div>`;
  const b = UNITS[u.type], gold = unitSellPrice(u);
  return head(spriteURL(u.type), `Sell ${b.name}?`, `Refunds +${gold} gold`) + `<div class="body">
    <p>Are you sure you want to dismiss this <b>${esc(b.name)}</b> for <b>+${gold}g</b>? Your unit-type upgrades are kept.</p>
    <div class="row"><button class="btn" data-act="usellno">Cancel</button><button class="btn wax" data-act="usell" data-v="${u.id}" ${dis()}>Sell · +${gold}g</button></div></div>`;
}
function trapSheet(id) {
  const t = findTrap(id), d = t.type === "tower" ? { ...UNITS[towerKey(t)], cost: towerSpent(towerKey(t)) } : TRAPS[t.type];
  return head(defenceArt(t), d.name, t.type === "tower" ? "Stationary defender" : "Permanent") + `<div class="body"><p>${esc(d.note)}</p>
    <div class="row">${t.type === "tower" ? `<button class="btn wax" data-act="opencastle" data-v="traps" data-k="${id}">Upgrade</button>` : `<button class="btn" data-act="move" data-v="${id}" ${dis()}>Move</button>`}<button class="btn" data-act="tsell" data-v="${id}" ${dis()}>Sell +${Math.floor(d.cost / 2)}g</button></div></div>`;
}
