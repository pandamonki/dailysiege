// Unit and trap sheets

function unitSheet(id) {
  const u = findUnit(id), b = UNITS[u.type], s = unitStats(u), ut = unitUpTier(S.unitUp, u.type);
  return head(spriteURL(u.type), `${b.name}${unitUpStars(ut)}`, `${ut ? `Upgraded T${ut}/2` : "Base unit"} · ${esc(b.note)}`) + `<div class="body">
    ${typeInfo(UNIT_TYPES[u.type], "unit")}<div class="stats"><span>${IC.hp(Math.round(s.hp * (u.hp ?? 1)) + "/" + s.hp)}</span><span>${unitPower(u.type, s.atk)}</span><span>Tier <b>${ut}</b>/2</span></div>
    <div class="row">
      <button class="btn" data-act="move" data-v="${u.id}" ${dis()}>Move</button>
      <button class="btn" data-act="bench" data-v="${u.id}" ${dis()}>Send to reserve</button>
      <span class="row"><button class="btn" data-act="usellask" data-v="${u.id}" ${dis()} aria-describedby="unit-return">${isSameDayUnit(u) ? "Refund" : "Sell"}</button><b id="unit-return">+${unitSellPrice(u)}g</b></span>
      <button class="btn wax" data-act="trainunit" data-v="${u.id}">Upgrades</button></div></div>`;
}
function sellUnitSheet(id) {
  const u = findUnit(id); if (!u) return head(null, "Sell soldier", "") + `<div class="body"><p class="muted">That soldier is gone.</p><div class="row"><button class="btn" data-act="usellno">Close</button></div></div>`;
  const b = UNITS[u.type], gold = unitSellPrice(u), full = isSameDayUnit(u);
  return head(spriteURL(u.type), full ? `Refund ${b.name}?` : `Sell ${b.name}?`, full ? `Full same-day refund · +${gold} gold` : `Refunds +${gold} gold`) + `<div class="body">
    <p>${full ? `Recruited this planning phase: dismiss this <b>${esc(b.name)}</b> for a full <b>+${gold}g</b> refund?` : `Are you sure you want to dismiss this <b>${esc(b.name)}</b> for <b>+${gold}g</b>? Your unit-type upgrades are kept.`}</p>
    <div class="decision-footer"><button class="btn" data-act="usellno">Cancel</button><button class="btn wax" data-act="usell" data-v="${u.id}" ${dis()}>${full ? "Refund" : "Sell"}</button></div></div>`;
}
function resetPlanSheet() {
  const problem = isLive() && resetPlanProblem();
  if (problem) return head(null, "Reset unavailable", "Nothing was reset") + `<div class="body">
    <p>${esc(problem)}</p>
    <div class="decision-footer"><button class="btn wax" data-act="close">Close</button></div></div>`;
  return head(null, "Reset today's plan?", "Back to the start of this planning phase") + `<div class="body">
    <p>Revert all purchases, upgrades, skill points, placements, and orders made during today's planning phase?</p>
    ${isLive() && S.sealedSnap ? "<p>Your last sealed orders still apply to the battle and carry over to tomorrow unless you seal again.</p>" : ""}
    <div class="decision-footer"><button class="btn" data-act="close">Cancel</button><button class="btn wax" data-act="resetplan" ${dis()}>Reset plan</button></div></div>`;
}
function trapSheet(id) {
  const t = findTrap(id), d = t.type === "tower" ? { ...UNITS[towerKey(t)], cost: towerSpent(towerKey(t)) } : TRAPS[t.type];
  return head(defenceArt(t), d.name, t.type === "tower" ? "Stationary defender" : "Permanent") + `<div class="body"><p>${esc(d.note)}</p>
    <div class="row">${t.type === "tower" ? `<button class="btn wax" data-act="opencastle" data-v="traps" data-k="${id}">Upgrade</button>` : `<button class="btn" data-act="move" data-v="${id}" ${dis()}>Move</button>`}<span class="row"><button class="btn" data-act="tsell" data-v="${id}" ${dis()} aria-describedby="trap-return">${isSameDayTrap(t) ? "Refund" : "Sell"}</button><b id="trap-return">+${trapSellPrice(t)}g</b></span></div></div>`;
}
