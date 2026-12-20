// Deploy. All interactions use the same destinations and movement checks.
const waveTime = seconds => Math.floor(seconds / 60) + ":" + String(seconds % 60).padStart(2, "0");
const waveEvent = k => ({ castle_hit: "Enemies at my castle", castle_low: "Castle below half", hero_dies: "My hero dies", army_dead: "All my soldiers die", enemy_hero: "Enemy hero dies", ult: "Any ultimate" })[k];
const soldierZone = id => myZone(...placedAt(id).split(",").map(Number));
const capEligible = u => !!u && !UNITS[u.type]?.engine && UNIT_UP_KEYS.includes(u.type);
const capShopKeys = () => Object.keys(ITEMS).filter(k => k !== "rapier");
function soldierRole(id) {
  const where = soldierLocation(id);
  if (where === "res") return "Reserve";
  if (where.startsWith("w:")) return "Wave " + (Number(where.split(":")[1]) + 1);
  if (captainId() === id) return "★ Captain";
  return soldierZone(id) === "front" ? "Front" : "Guard";
}
function clearDeployChoice() {
  sheet.tsel = sheet.swap = sheet.front = sheet.more = sheet.unlock = sheet.recruitReturn = sheet.capItem = sheet.capPick = sheet.capSel = null;
}
function deployFocus(selector) {
  const current = sheet;
  queueMicrotask(() => {
    if (sheet !== current || sheet?.tab !== "deployment") return;
    const el = document.querySelector("#sheet " + selector);
    el?.focus({ preventScroll: true });
    el?.scrollIntoView({ block: "nearest" });
  });
}
function soldierTile(id, selected) {
  const u = findUnit(id), name = UNITS[u.type].name, role = soldierRole(id), marked = selected === id;
  const swapping = selected && !marked, dest = "swap:" + id;
  const issue = swapping && moveSoldier(selected, dest, true);
  const tier = unitUpTier(S.unitUp, u.type);
  const label = (swapping ? "Swap with " : "") + name + ", " + role + (tier ? ", tier " + tier : "");
  return `<button class="dp-unit${marked ? " chosen" : swapping ? issue ? " blocked" : " target" : ""}" data-act="tsel" data-v="${id}" ${armyLocked() ? "disabled" : `data-drag="${id}" data-drop="${dest}"`}
      aria-label="${label}${issue ? ". " + esc(issue) : ""}" aria-pressed="${marked}" ${issue ? `aria-disabled="true" title="${esc(issue)}"` : ""}>
      <img alt="" src="${spriteURL(u.type)}"><span><b>${name}${tier ? " T" + tier : ""}</b><small>${swapping ? issue ? "Unavailable" : "Swap" : role}</small></span></button>`;
}
function vacantPlace(dest, text, selected) {
  if (dest === "dep" && selected && placedAt(selected)) return `<span class="dp-unit vacancy">${text}</span>`;
  const issue = selected && moveSoldier(selected, dest, true);
  const hint = !selected ? text : issue ? issue === FIELD_FULL ? "Full" : "Unavailable" : dest === "res" ? "To reserve" : "Place here";
  return `<button class="dp-unit vacancy${selected ? issue ? " blocked" : " target" : ""}" data-act="wdest" data-v="${dest}" data-drop="${dest}"
    ${armyLocked() ? "disabled" : ""} ${issue ? `aria-disabled="true" aria-label="${esc(issue)}" title="${esc(issue)}"` : ""}>${hint}</button>`;
}
function wavePicker(w, i) {
  const deadline = WAVE_FORCE_AT[i], choice = w.when === "timer" ? String(Math.min(deadline, w.at)) : w.when;
  const opt = (v, title) => `<option value="${v}"${choice === String(v) ? " selected" : ""}>${title}</option>`;
  return `<label class="dp-timing">Send when
    <select data-act="wtime" data-k="${i}" aria-label="When to send Wave ${i + 1}" ${armyLocked() ? "disabled" : ""}>
      <optgroup label="Events">${WAVE_WHEN.filter(([k]) => k !== "timer").map(([k]) => opt(k, waveEvent(k))).join("")}</optgroup>
      <optgroup label="Earlier timer">${WAVE_TIMES.filter(t => t < deadline).map(t => opt(t, "At " + waveTime(t))).join("")}</optgroup>
      ${opt(deadline, "Fallback only · " + waveTime(deadline))}
    </select></label>
    <div class="dp-line"><button class="dp-toggle" data-act="wrush" data-k="${i}" role="checkbox" aria-checked="${w.rush}" ${armyLocked() ? "disabled" : ""}>
      <span aria-hidden="true">${w.rush ? "✓" : ""}</span> Rush</button>
      <button class="btn small" data-act="wdefault" data-k="${i}" ${armyLocked() ? "disabled" : ""}>Reset timing</button></div>`;
}
function lockedWave(i) {
  const next = i === wavesOpen(), cost = waveUnlockCost(), label = `Wave ${i + 1}`;
  if (!next || armyLocked()) return `<div class="dp-locked"><b>${label}</b><span>${next ? `Locked · ${cost}g` : `Unlock Wave ${i} first`}</span></div>`;
  if (sheet.unlock !== i) return `<label class="dp-wave dp-wave-summary">
    <button class="btn small dp-locked next" data-act="wreview" data-k="${i}" aria-label="Unlock ${label} for ${cost}g">Unlock</button>
    <span class="dp-line"><b>${label}</b>${cost}g</span></label>`;
  const short = cost - avail();
  return `<div class="dp-wave dp-confirm" tabindex="-1">
    <b>Unlock ${label} for ${cost}g?</b>
    <span>Includes a free Footman and room for ${WAVE_SLOTS} recruits.${short > 0 ? ` You need ${short}g more.` : ""}</span>
    <div class="decision-footer"><button class="btn" data-act="wcancel">Cancel</button>
      <button class="btn wax" data-act="wunlock" data-k="${i}" aria-label="Confirm unlocking ${label} for ${cost}g" ${short > 0 ? "disabled" : ""}>Confirm</button></div></div>`;
}
function garrisonWaveHTML(w, i, selected) {
  if (!waveOpen(i)) return lockedWave(i);
  const deadline = WAVE_FORCE_AT[i], open = sheet.wave === i;
  const trigger = w.when !== "timer" ? waveEvent(w.when) : w.at < deadline ? "At " + waveTime(w.at) : null;
  return `<div class="dp-wave${open ? " expanded" : ""}" data-wave="${i}" tabindex="-1">
    <label class="dp-wave-summary" data-drop="row:${i}">
      <button class="btn small dp-wave-head" data-act="wexpand" data-k="${i}" aria-expanded="${open}"
        aria-label="Wave ${i + 1}" aria-describedby="dp-info-${i}">Wave ${i + 1}</button>
      <span class="dp-wave-info" id="dp-info-${i}">
        <span>${w.slots.filter(Boolean).length}/${WAVE_SLOTS} + free Footman</span><b>Rush ${w.rush ? "on" : "off"}</b>
        <small>${trigger ? trigger + " " : ""}<strong>${trigger ? "or " : "At "}${waveTime(deadline)}</strong></small>
      </span></label>
    ${open ? `<div class="dp-wave-edit">
      <div class="dp-slots">${w.slots.map((id, j) => id ? soldierTile(id, selected) : vacantPlace(`w:${i}:${j}`, "Empty", selected)).join("")}</div>
      <div class="dp-free"><img alt="" src="${spriteURL("footman")}">Free Footman marches even with no recruits.</div>
      ${wavePicker(w, i)}</div>` : ""}</div>`;
}
// Miniature of the real deployment zone, including occupied tiles and the proposed Front tile.
function frontPreview(u) {
  const dest = sheet.front, [dr, dc] = dest.split(",").map(Number), at = placedAt(u.id);
  const [cr, cc] = CASTLE, cells = [...zoneSet].map(key => key.split(",").map(Number));
  const top = Math.min(cr, ...cells.map(p => p[0])), left = Math.min(cc, ...cells.map(p => p[1]));
  const cell = (r, c, cls, icon) => `<i class="${cls}" style="grid-area:${r - top + 1}/${c - left + 1}">${icon}</i>`;
  return `<div class="dp-preview">
    <div class="dp-map" aria-hidden="true">${cell(cr, cc, "castle", "♜")}${cells.map(([r, c]) => {
      const key = r + "," + c;
      return key === dest ? cell(r, c, "end", "✓") : key === at ? cell(r, c, "start", "●") : cell(r, c, S.place[key] ? "used" : myZone(r, c), "");
    }).join("")}</div>
    <div>${dest === at ? "Already on the Front." : `Move ${UNITS[u.type].name} from the dot to the tick?`}
    <small>Front · row ${dr + 1}, column ${dc + 1}</small></div></div>`;
}
function captainItemPanel() {
  const cur = captainItemKey(), locked = armyLocked();
  if (cur && !sheet.capPick) {
    const it = ITEMS[cur], full = captainItemBoughtToday(), ref = captainItemRefund();
    return `<div class="dp-line"><b>Captain item · ${esc(it.name)}</b><button class="btn small" data-act="wcancel">Close</button></div>
      <small>${esc(itemDesc(cur))}</small>
      ${locked ? "" : `<div class="dp-line"><button class="btn small" data-act="capitempick">Change item</button>
        <button class="btn small" data-act="capitemsell">${full ? "Refund" : "Sell"} +${ref}g</button></div>`}`;
  }
  const keys = capShopKeys(), selKey = ITEMS[sheet.capSel] && sheet.capSel !== "rapier" ? sheet.capSel : keys[0];
  const it = ITEMS[selKey], cost = buyCost(selKey), ref = cur ? captainItemRefund() : 0, net = cost - ref;
  const canAfford = avail() >= net, same = cur === selKey;
  return `<div class="dp-line"><b>${cur ? "Change Captain item" : "Captain item slot"}</b><button class="btn small" data-act="wcancel">Close</button></div>
    <div class="dp-cap-shop">${keys.map(k => `<button class="dp-cap-opt${k === selKey ? " chosen" : ""}${k === cur ? " equipped" : ""}" data-act="capitemsel" data-v="${k}" aria-label="${esc(ITEMS[k].name)}, ${buyCost(k)}g">
      <img alt="" src="${itemURL(k, 64)}"><span><b>${esc(ITEMS[k].name)}</b><small>${k === cur ? "Equipped" : buyCost(k) + "g"}</small></span></button>`).join("")}</div>
    <div class="dp-cap-det"><b>${esc(it.name)}</b> <small>${esc(itemDesc(selKey))}</small></div>
    <div class="dp-line"><small>Gold: ${avail()}g${cur ? ` (+${ref}g from ${esc(ITEMS[cur].name)})` : ""}</small>
      <button class="btn wax small" data-act="capitembuy" data-v="${selKey}" ${locked || same || !canAfford ? "disabled" : ""}>${same ? "Equipped" : cur ? `Swap (${net >= 0 ? "-" + net : "+" + (-net)}g)` : `Buy · ${cost}g`}</button></div>`;
}
function captainSectionHTML(selected) {
  const cap = captainId(), capU = cap && findUnit(cap), capItem = captainItemKey(), locked = armyLocked();
  const selU = selected && findUnit(selected);
  const canDrop = selU && capEligible(selU) && selected !== cap;
  const blocked = selU && !capEligible(selU);
  let unitSlot;
  if (capU) {
    const marked = selected === cap, tier = unitUpTier(S.unitUp, capU.type), name = UNITS[capU.type].name;
    unitSlot = `<button class="dp-unit dp-cap-unit${marked ? " chosen" : canDrop ? " target" : blocked ? " blocked" : ""}" data-act="${canDrop ? "wdest" : "tsel"}" data-v="${canDrop ? "cap" : cap}" ${locked ? "disabled" : `data-drop="cap"`} aria-label="Captain: ${name}">
      <img alt="" src="${spriteURL(capU.type)}"><span><b>★ ${name}${tier ? " T" + tier : ""}</b><small>${canDrop ? "Replace Captain" : blocked ? "No siege engines" : "+30% HP & DMG"}</small></span></button>`;
  } else {
    unitSlot = `<button class="dp-unit vacancy${canDrop ? " target" : blocked ? " blocked" : ""}" data-act="wdest" data-v="cap" data-drop="cap" ${locked ? "disabled" : ""}>${canDrop ? "Assign Captain" : blocked ? "No siege engines" : "Captain slot"}</button>`;
  }
  const itemSlot = capItem
    ? `<button class="dp-unit dp-cap-item${sheet.capItem ? " chosen" : ""}" data-act="capitem" aria-label="Captain item: ${esc(ITEMS[capItem].name)}">
        <img alt="" src="${itemURL(capItem, 64)}"><span><b>${esc(ITEMS[capItem].name)}</b><small>Captain item</small></span></button>`
    : `<button class="dp-unit vacancy dp-cap-item${sheet.capItem ? " chosen" : ""}" data-act="capitem" ${locked ? "disabled" : ""}>${locked ? "No item" : "+ Item slot"}</button>`;
  return `<div class="dp-captain" data-drop="cap">
    <div class="dp-line"><b>Captain</b><small>+30% HP &amp; DMG · 1 item slot</small></div>
    <div class="dp-cap-grid">${unitSlot}${itemSlot}</div>
  </div>`;
}
function deployOptions(id) {
  if (sheet.capItem) return captainItemPanel();
  if (!id) return `<span>Choose a soldier, then a place. Hold to drag.</span>`;
  const u = findUnit(id), name = UNITS[u.type].name, where = placedAt(id), cap = captainId();
  const other = sheet.swap && findUnit(sheet.swap);
  if (other) return `<b>Swap ${name} (${soldierRole(id)}) with ${UNITS[other.type].name} (${soldierRole(other.id)})?</b>
    <div class="decision-footer"><button class="btn" data-act="wcancel">Cancel</button>
      <button class="btn wax" data-act="wswap">Swap soldiers</button></div>`;
  if (sheet.front) return `${frontPreview(u)}<div class="decision-footer"><button class="btn" data-act="wcancel">Cancel</button>
      <button class="btn wax" data-act="wfrontgo">Move to Front</button></div>`;
  const heading = `<div class="dp-line"><b>${name} · ${soldierRole(id)}</b><button class="btn small" data-act="wcancel">Cancel</button></div>`;
  if (sheet.more) return `${heading}<div class="dp-line"><button class="btn small" data-act="trainunit" data-v="${id}">Upgrades</button>
    <span class="dp-line"><b id="dp-return">+${unitSellPrice(u)}g</b>
      <button class="btn small" data-act="usellask" data-v="${id}" aria-describedby="dp-return">${isSameDayUnit(u) ? "Refund" : "Sell"}</button></span></div>`;
  const atGuard = where && soldierZone(id) === "guard", isCap = id === cap;
  const capacity = inGarrison(id) && fieldCount() >= FIELD_MAX;
  const capAction = where && capEligible(u) ? (isCap ? `<button class="btn small" data-act="wuncap">Remove captain</button>` : `<button class="btn small" data-act="wcap">${cap ? "Replace captain" : "Make captain"}</button>`) : "";
  return `${heading}<div class="dp-line">
    ${capAction}
    ${atGuard ? '<button class="btn small" data-act="wfront">Move to Front</button>' : ""}
    <button class="btn small" data-act="wmore" aria-label="More options for ${name}, including upgrades and resale">More…</button></div>
    ${capacity ? "<small>Field and reserve full. Choose a soldier to swap.</small>" : ""}
    ${isCap ? `<small>★ Captain: +30% HP &amp; damage${captainItemKey() ? ` · carrying ${esc(ITEMS[captainItemKey()].name)}` : " · equip an item above"}.</small>` : atGuard ? "<small>Soldiers on Guard tiles defend the castle.</small>" : ""}`;
}
function deploymentTab() {
  if (S.garrison?.length !== WAVE_COUNT) ensureGarrison();
  const locked = armyLocked(), selected = !locked && sheet.tsel && findUnit(sheet.tsel) ? sheet.tsel : null;
  const field = S.owned.filter(u => placedAt(u.id)), reserve = S.owned.filter(u => !placedAt(u.id) && !inGarrison(u.id));
  const vacancies = Array.from({ length: FIELD_MAX - field.length }, (_, i) => vacantPlace("dep", i < reserve.length ? "Deploy" : "Free", selected));
  const orderState = isLive() && LIVE.readOnly ? "Viewing only" : sealPending() ? "Saving orders…" : 'Orders sealed <button class="btn small" data-act="unseal">Draft new orders</button>';
  const issue = formationIssue();
  return `<div class="dp-board">
    <div class="dp-choice${selected || sheet.capItem ? " active" : ""}" tabindex="-1" aria-live="polite">${locked && !sheet.capItem ? orderState : deployOptions(selected)}</div>
    ${issue ? `<p class="muted">${esc(issue)}</p>` : ""}
    ${captainSectionHTML(selected)}
    <div class="dp-field" data-drop="dep">
      <div class="dp-line"><b>Field</b><span>${field.length} placed · ${reserve.length} reserve · ${Math.max(0, FIELD_MAX - fieldCount())} free</span></div>
      <div class="dp-slots field">${field.map(u => soldierTile(u.id, selected)).join("")}${vacancies.join("")}</div>
    </div>
    <div class="dp-reserve" data-drop="res">
      <div class="dp-line"><b>Reserve</b>${selected && soldierLocation(selected) !== "res" ? vacantPlace("res", "Reserve", selected) : "<small>Uses a field place · sits out</small>"}</div>
      ${reserve.length ? `<div class="dp-slots">${reserve.map(u => soldierTile(u.id, selected)).join("")}</div>` : ""}
    </div>
    ${S.garrison.map((w, i) => garrisonWaveHTML(w, i, selected)).join("")}
    ${wavesOpen() ? `<p class="dp-help"><b>Rush</b> can send the next eligible wave early below 75%, 50% and 25% castle health. Earlier waves count. Turning it off keeps the normal trigger and fallback. Waves leave at least ${WAVE_GAP_V5}s apart, even at fallback. They defend home first, then join the Front.</p>` : ""}
  </div>`;
}
function chooseDestination(id, dest) {
  if (armyLocked() || !findUnit(id)) return;
  if (dest === "cap") {
    const u = findUnit(id);
    if (!capEligible(u)) return toast("Siege engines cannot be Captain.");
    if (!placedAt(id)) {
      const err = moveSoldier(id, "dep");
      if (err) return toast(err);
    }
    S.captain = id;
    clearDeployChoice();
    toast(`${UNITS[u.type].name} is now your Captain (+30% HP & DMG).`);
    return;
  }
  if (dest.startsWith("row:")) {
    const i = Number(dest.slice(4));
    if (!waveOpen(i)) return;
    sheet.wave = i;
    const slot = S.garrison[i].slots.indexOf(null);
    if (slot < 0 || S.garrison[i].slots.some(Boolean)) {
      clearDeployChoice();
      sheet.tsel = id;
      deployFocus(`[data-wave="${i}"]`);
      return toast(slot < 0 ? "Choose a soldier to swap." : "Choose an empty place or a soldier to swap.");
    }
    dest = `w:${i}:${slot}`;
  }
  if (dest.startsWith("swap:")) {
    const other = dest.slice(5);
    if (other === id) return;
    const err = moveSoldier(id, dest, true);
    if (err) return toast(err);
    clearDeployChoice();
    sheet.tsel = id;
    sheet.swap = other;
    deployFocus(".dp-choice");
    return;
  }
  const err = moveSoldier(id, dest);
  if (err) return toast(err);
  clearDeployChoice();
  toast(`${UNITS[findUnit(id).type].name} · ${soldierRole(id)}`);
}
function reviewWave(i, back) {
  if (armyLocked() || i !== wavesOpen() || i >= WAVE_COUNT) return;
  clearDeployChoice();
  sheet.wave = null; sheet.unlock = i; sheet.recruitReturn = back;
  deployFocus(".dp-confirm");
}
function waveTiming(i, value) {
  if (armyLocked() || !waveOpen(i)) return;
  const w = S.garrison[i];
  if (WAVE_TIMES.includes(+value) && +value <= WAVE_FORCE_AT[i]) {
    w.when = "timer"; w.at = +value;
  } else if (value !== "timer" && WAVE_WHEN.some(([k]) => k === value)) w.when = value;
  deployFocus('[data-act="wtime"]');
}
Object.assign(A, {
  waveshow: () => {
    const back = sheet.tab === "recruit";
    sheet.grp = "army"; sheet.tab = "deployment";
    if (!armyLocked() && wavesOpen() < WAVE_COUNT) reviewWave(wavesOpen(), back);
    else deployFocus(".dp-wave-head");
  },
  wreview: (_, k) => reviewWave(+k, false),
  wunlock: (_, k) => {
    const i = +k, price = waveUnlockCost();
    if (armyLocked() || sheet.unlock !== i || wavesOpen() !== i || price == null || avail() < price) return;
    S.gold -= price; S.wavesOpen = i + 1;
    if (sheet.recruitReturn) { sheet.tab = "recruit"; sheet.wave = null; }
    else { sheet.wave = i; deployFocus(`[data-wave="${i}"]`); }
    clearDeployChoice();
    toast(`Wave ${i + 1} unlocked with a free Footman.`);
  },
  wcancel: () => {
    if (sheet.recruitReturn) sheet.tab = "recruit";
    clearDeployChoice();
  },
  wexpand: (_, k) => {
    if (!waveOpen(+k)) return;
    if (sheet.unlock != null) clearDeployChoice();
    sheet.wave = sheet.wave === +k ? null : +k;
    deployFocus(`[data-wave="${+k}"]`);
  },
  wdefault: (_, k) => {
    if (armyLocked() || !waveOpen(+k)) return;
    Object.assign(S.garrison[+k], WAVE_DEFAULT[+k]);
    deployFocus('[data-act="wtime"]');
  },
  wrush: (_, k) => {
    if (armyLocked() || !waveOpen(+k)) return;
    S.garrison[+k].rush = !S.garrison[+k].rush;
    deployFocus('[data-act="wrush"]');
  },
  tsel: id => {
    if (armyLocked() || !findUnit(id)) return;
    if (sheet.tsel && sheet.tsel !== id) return chooseDestination(sheet.tsel, "swap:" + id);
    const select = id !== sheet.tsel;
    clearDeployChoice();
    if (select) { sheet.tsel = id; deployFocus(".dp-choice"); }
  },
  wdest: dest => {
    if (armyLocked()) return;
    if (!sheet.tsel) return toast("Choose a soldier first.");
    chooseDestination(sheet.tsel, dest);
  },
  wswap: () => {
    if (armyLocked() || !sheet.tsel || !sheet.swap) return;
    const err = moveSoldier(sheet.tsel, "swap:" + sheet.swap);
    clearDeployChoice(); toast(err || "Soldiers swapped.");
  },
  wmore: () => { sheet.more = true; deployFocus(".dp-choice"); },
  wcap: () => {
    const u = findUnit(sheet.tsel);
    if (armyLocked() || !u || !capEligible(u) || !placedAt(u.id)) return;
    S.captain = u.id;
    clearDeployChoice(); toast(`${UNITS[u.type].name} is now your Captain (+30% HP & DMG).`);
  },
  wuncap: () => {
    if (armyLocked() || !sheet.tsel || captainId() !== sheet.tsel) return;
    S.captain = null;
    clearDeployChoice(); toast("Captain unassigned.");
  },
  capitem: () => {
    const was = !!sheet.capItem;
    clearDeployChoice();
    if (!was) { sheet.capItem = true; sheet.capPick = !captainItemKey(); sheet.capSel = captainItemKey() || capShopKeys()[0]; deployFocus(".dp-choice"); }
  },
  capitempick: () => {
    if (armyLocked()) return;
    sheet.capItem = true; sheet.capPick = true; sheet.capSel = captainItemKey() || capShopKeys()[0]; deployFocus(".dp-choice");
  },
  capitemsel: k => {
    if (!ITEMS[k] || k === "rapier") return;
    sheet.capSel = k;
  },
  capitembuy: k => {
    if (armyLocked() || !ITEMS[k] || k === "rapier") return;
    const cur = captainItemKey();
    if (cur === k) return;
    const cost = buyCost(k), ref = cur ? captainItemRefund() : 0, net = cost - ref;
    if (avail() < net) return toast("Not enough gold.");
    S.gold -= net;
    S.captainItem = k;
    S.captainItemBought = { key: k, day: planDayTag(), paid: cost };
    clearDeployChoice();
    toast(`${ITEMS[k].name} equipped in Captain item slot.`);
  },
  capitemsell: () => {
    if (armyLocked()) return;
    const cur = captainItemKey();
    if (!cur) return;
    const full = captainItemBoughtToday(), ref = captainItemRefund(), nm = ITEMS[cur].name;
    S.gold += ref;
    S.captainItem = null;
    S.captainItemBought = null;
    clearDeployChoice();
    toast(full ? `${nm} refunded (+${ref}g).` : `${nm} sold (+${ref}g).`);
  },
  wfront: () => {
    const id = sheet.tsel;
    if (armyLocked() || !id || !placedAt(id)) return;
    sheet.front = soldierZone(id) === "front" ? placedAt(id) : freeSoldierTile(true);
    if (!sheet.front) return toast("No free Front tile. Swap with a Front soldier.");
    deployFocus(".dp-choice");
  },
  wfrontgo: () => {
    const id = sheet.tsel, key = sheet.front;
    if (armyLocked() || !id || !placedAt(id) || !key || myZone(...key.split(",").map(Number)) !== "front") return;
    const err = moveSoldier(id, "f:" + key);
    if (err) { sheet.front = null; return toast(err); }
    delete S.uorders[id];
    clearDeployChoice(); toast("Now on the Front.");
  },
});

// A swipe scrolls normally. Only a hold or a mouse drag moves a soldier.
(() => {
  let d = null, swallow = false;
  const end = () => {
    if (!d) return;
    clearTimeout(d.timer);
    d.el.removeEventListener("touchmove", hold);
    d.el.classList.remove("dp-held");
    d.hot?.classList.remove("dp-hot");
    d.ghost?.remove();
    d = null;
  };
  const hold = e => { if (d && !d.timer && e.cancelable) e.preventDefault(); };
  const under = e => document.elementFromPoint(e.clientX, e.clientY)?.closest(".dp-board [data-drop]");
  document.addEventListener("pointerdown", e => {
    const el = e.target.closest(".dp-board [data-drag]");
    if (!el || e.button !== 0 || !e.isPrimary || armyLocked()) return;
    end();
    d = { id: el.dataset.drag, el, sheet, pointer: e.pointerId, x: e.clientX, y: e.clientY };
    if (e.pointerType === "touch") {
      d.timer = setTimeout(() => { d.timer = null; el.classList.add("dp-held"); }, 275);
      el.addEventListener("touchmove", hold, { passive: false });
    }
  });
  document.addEventListener("pointermove", e => {
    if (!d || d.pointer !== e.pointerId) return;
    if (sheet !== d.sheet || !d.el.isConnected || armyLocked()) return end();
    if (!d.ghost) {
      if (Math.hypot(e.clientX - d.x, e.clientY - d.y) < 8) return;
      if (d.timer) return end();
      d.ghost = d.el.cloneNode(true); d.ghost.classList.add("dp-ghost");
      d.ghost.removeAttribute("data-act"); d.ghost.setAttribute("inert", "");
      document.body.appendChild(d.ghost);
    }
    d.ghost.style.left = e.clientX - 40 + "px"; d.ghost.style.top = e.clientY - 32 + "px";
    d.hot?.classList.remove("dp-hot");
    d.hot = under(e); d.hot?.classList.add("dp-hot");
    const body = d.el.closest(".body"), rect = body.getBoundingClientRect();
    if (e.clientY < rect.top + 34) body.scrollTop -= 14;
    if (e.clientY > rect.bottom - 34) body.scrollTop += 14;
    e.preventDefault();
  });
  document.addEventListener("pointerup", e => {
    if (!d || d.pointer !== e.pointerId) return;
    const { id, ghost, el, sheet: origin } = d;
    const dest = ghost && under(e)?.dataset.drop;
    end();
    if (!ghost) return;
    swallow = true; setTimeout(() => { swallow = false; }, 0);
    if (origin !== sheet || !el.isConnected || armyLocked() || !dest) return;
    chooseDestination(id, dest); render(true);
  });
  document.addEventListener("pointercancel", e => { if (d && d.pointer === e.pointerId) end(); });
  document.addEventListener("click", e => { if (swallow) { e.stopPropagation(); e.preventDefault(); } }, true);
})();
