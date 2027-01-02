// Tap-to-inspect: the unit panel under the map, and the replay clock

// ----- unit inspector (tap anything in the replay) -----
function replayFrameAt(time) {
  const fr = replay.res.frames; let i = Math.min(fr.length - 2, Math.max(0, Math.floor(time / FRAME_DT)));
  while (i < fr.length - 2 && fr[i + 1].t <= time) i++; while (i > 0 && fr[i].t > time) i--;
  return fr[i];
}
function pickInReplay(x, y) {
  const R = replay.res, f = replayFrameAt(replay.time); let best = null, bd = .75;
  R.meta.forEach((m, k) => {
    const b = k * 4; if (b >= f.d.length) return;
    if (m.kind === "castle") { if (Math.floor(x) === m.tile[1] && (Math.floor(y) === m.tile[0] || Math.floor(y + .5) === m.tile[0])) { best = k; bd = 0; } return; }
    if (f.d[b + 3] & 1) return;
    const titan = m.key === "relic", dx = titan ? titanOffset(k) : 0;
    const dd = Math.hypot(f.d[b] + dx - x, f.d[b + 1] - (titan ? .35 : .1) - y);
    if (dd < bd) { bd = dd; best = k; }
  });
  if (best == null && R.wallMeta) {
    const tx = Math.floor(x), ty = Math.floor(y);
    R.wallMeta.forEach((w, wi) => {
      if (w.born != null && replay.time < w.born) return;
      const hp = f.w ? f.w[wi] : w.maxhp;
      if (hp == null) return;
      if (w.x === tx && w.y === ty) best = "w:" + wi;
    });
  }
  replay.sel = best; replay.tip = null; updateReplayUI();
}
const portraitURL = {};
function portraitFor(m, color) {
  const id = m.key + "|" + color;
  if (m.kind === "totem" && (m.gt || m.key === "relic")) {
    return portraitURL[id] || (portraitURL[id] = totemSprite(m, color).toDataURL());
  }
  if (m.kind === "castle" || !SPECS[m.key] && !MERC_ART[m.key]) return null; // castles have their own art; a summon or totem with no sprite of its own shows a letter, not a stand-in figure
  if (portraitURL[id]) return portraitURL[id];
  const s = spr(m.key, color), cv = document.createElement("canvas"); cv.width = s.width * 4; cv.height = s.height * 4;
  const cx = cv.getContext("2d"); cx.imageSmoothingEnabled = false; cx.drawImage(s, 0, 0, cv.width, cv.height);
  return (portraitURL[id] = cv.toDataURL());
}
// ----- unit panel (the permanent strip under the map during a replay) -----
// Shows whatever is selected, or your own hero when nothing is. Read-only: slots can be tapped for details, never used.
const UD_STATS = {
  atk: ["Attack", "Damage per hit, before the target's armour."],
  arm: ["Armour", "Armour type and the share of damage it blocks."],
  as: ["Attack speed", "Seconds between attacks. Lower is faster."],
  rng: ["Range", "How far it can attack, in tiles."],
  spd: ["Move speed", "Tiles walked per second."],
  evd: ["Dodge", "Chance to avoid a normal attack."],
  heal: ["Healing", "Health restored per cast."],
  pulse: ["Healing per second", "Each pulse restores up to this much health to each wounded ally in range."],
  absorb: ["Damage absorbed", "For up to 8 seconds, the totem takes 40% of damage aimed at nearby allies, up to a quarter of its maximum health per second."],
  aura: ["Protection radius", "Allies within this distance of the totem are protected."],
  lvl: ["Level", "Higher levels give more health and damage."],
  xp: ["Experience", "Heroes learn from every enemy that falls within 8 tiles. Fighting in the centre earns more."],
};
let cdIdx = null, xpIdx = null;
function xpState(k, m, time) { // experience bar at this moment: { x, n, L, a, t }
  const R = replay.res, max = m.tree ? heroMaxLvl(true, !!R.lvlV2) : MAX_HERO_LVL;
  if (!xpIdx || xpIdx.R !== R) { xpIdx = { R, m: {} }; (R.xplog || []).forEach(c => (xpIdx.m[c.id] = xpIdx.m[c.id] || []).push(c)); }
  const a = xpIdx.m[k] || []; let c = null; for (let i = 0; i < a.length && a[i].t <= time; i++) c = a[i];
  const L = c ? c.L : (m.lvl || 1), n = c ? c.n : (R.lvlV2 ? xpNeedV2 : xpNeed)(L); return { x: c ? c.x : (m.xp0 || 0), n, L, a: c ? c.a : 0, t: c ? c.t : -99, max: L >= max };
}
function cdState(id, key, time) { // { ready, left, max, used } for a skill or item at this moment of the replay
  const R = replay.res, m = R.meta[id];
  if (!cdIdx || cdIdx.R !== R) { cdIdx = { R, m: {} }; (R.cdlog || []).forEach(c => (cdIdx.m[c.id + "|" + c.k] = cdIdx.m[c.id + "|" + c.k] || []).push(c)); }
  const a = cdIdx.m[id + "|" + key] || [];
  let c = null; for (let i = 0; i < a.length && a[i].t <= time; i++) c = a[i];
  // Freeze ticks can delay the opening cooldown. Only use changes the replay has reached.
  if (m.ultReadyAt != null && (key === "ult" || /^[012]\.5$/.test(key))) {
    if (!m.ultArm) return { ultStatus: "Unarmed" };
    if (c && c.r >= 1e8) {
      const at = R.ultTimes?.[m.pid];
      return { used: true, ultStatus: at != null ? "Used at " + ultimateTimeLabel(at) : "Used" };
    }
    const left = (c ? c.r : m.ultReadyAt) - time;
    if (left > 0) {
      const max = c ? Math.max(0.1, c.r - c.t) : m.ultReadyAt;
      return { left, max, ultStatus: (c && c.r > m.ultReadyAt + 5 ? "Recharging · " : "Charging · ") + Math.ceil(left) + "s" };
    }
    return { ready: true, ultStatus: "Waiting for combat" };
  }
  if (!c) return { ready: true };
  if (c.r >= 1e8) return { used: true };
  return c.r > time ? { left: c.r - time, max: c.r - c.t } : { ready: true };
}
function dockTarget() {
  const R = replay.res;
  if (typeof replay.sel === "string" && replay.sel.startsWith("w:") && R.wallMeta && R.wallMeta[+replay.sel.slice(2)]) return replay.sel;
  if (replay.sel != null && R.meta[replay.sel]) return replay.sel;
  const h = R.meta.findIndex(m => m.pid === R.me && m.kind === "champ"); return h >= 0 ? h : Math.max(0, R.meta.findIndex(m => m.pid === R.me && m.kind === "castle"));
}
// the skills worth showing for a hero: what it can cast (with a cooldown), then what is passive
function heroSkills(m, ranks) {
  const act = [], pas = [];
  if (m.tree) {
    m.tree.forEach((row, bi) => row.forEach((r, i) => { if (!r) return; const n = treeNodeOf(m.cls, bi, i), o = { key: bi + "." + i, name: n.name, ic: n.ic, rank: r, max: treeMaxOf(bi, i), desc: nodeDesc(m.cls, bi, i, r), cd: n.cd, ult: bi < 3 && i === 5 };
      ((o.ult || n.kind === "trigger") ? act : pas).push(o); }));
    act.sort((a, b) => (a.ult - b.ult));
  } else {
    const c = CLASSES[m.cls], list = [...c.abilities.map(a => [a.key, a.name, a.desc]), ["ult", c.ult.name, c.ult.desc]];
    list.forEach(([key, name, desc]) => { const r = ranks[key] || 0, o = { key, name, ic: m.cls + "_" + key, rank: r, max: rankMax(key), desc, cd: COOLDOWN[m.cls][key], ult: key === "ult", off: !r };
      (PASSIVE[m.cls] === key ? pas : act).push(o); });
  }
  return { act, pas };
}
function ranksNow(k, m) { const rk = { ...(m.ranks || {}) }; if (m.tree) return rk; atkIndex(); (replay.lvlEv.get(k) || []).filter(e => e.t <= replay.time).forEach(e => { if (e.ak) rk[e.ak] = (rk[e.ak] || 0) + 1; }); return rk; } // old-style heroes learn skills mid-battle
function dockModel(k) {
  const R = replay.res;
  if (typeof k === "string" && k.startsWith("w:")) {
    const wi = +k.slice(2), w = R.wallMeta[wi], color = R.colors[w.pid], who = R.names[w.pid] || "";
    const tierName = (WALL_TIERS[Math.max(1, Math.min(3, w.tier || 1)) - 1] || WALL_TIERS[0]).name;
    const banner = (R.meta.find(o => o.pid === w.pid && o.kind === "castle") || {}).banner;
    const m = { kind: "wall", pid: w.pid, key: "wall", maxhp: w.maxhp, tier: w.tier || 1, armour: "fortified", armor: 0, banner };
    return { R, m, color, who, title: tierName, role: "Defence" };
  }
  const m = R.meta[k], color = R.colors[m.pid], who = R.names[m.pid] || "";
  if (m.kind === "totem") {
    const title = m.gt ? treeNodeOf("shaman", 1, 0).name : m.key === "relic" ? treeNodeOf("shaman", 1, 5).name : "Healing Totem";
    return { R, m, color, who, title, role: "Summon" };
  }
  const title = m.kind === "champ" ? CLASSES[m.cls].name : m.kind === "castle" ? CASTLE_TIERS[(m.ctier || 1) - 1].name : m.kind === "summon" ? (m.key === "skel_hero" ? "Skeleton" : m.key === "spirit" ? "Haunting Spirit" : "Spirit Wolf") : m.key === "militia" ? "Militia" : m.key === "guard" ? "Castle Guard" : (m.captain ? "★ " : "") + UNITS[m.key].name;
  const role = m.kind === "champ" ? CLASSES[m.cls].role : m.kind === "castle" ? "Stronghold" : m.captain ? "Captain" : m.kind === "unit" ? "Soldier" : "Summon";
  return { R, m, color, who, title, role };
}
// Use the same frame for current and maximum HP, including when seeking backwards.
function replayMaxHp(m, frame) {
  const history = m.maxHpHistory;
  let i = history.length - 1;
  while (i > 0 && history[i].t > frame.t) i--;
  return history[i].maxhp;
}
// The opening loadout and its Rapier swap are snapshots. Seek in either direction without changing them.
function replayEquipment(m, holding) {
  return m.rapierSwap && m.items.includes("rapier") !== holding ? m.rapierSwap : m;
}
function heroLiveStats(k, m, time, gear = m) {
  atkIndex();
  const gained = (replay.lvlEv.get(k) || []).filter(e => e.t <= time).length;
  const L0 = m.lvl || 1, L = L0 + gained, fa = gear.fatk || 0;
  const v2 = !!(replay && replay.res && replay.res.lvlV2);
  const atkFn = m.tree ? (x => atkLvV3(x, v2)) : atkLv;
  return { lvl: L, atk: (gear.atk0 - fa) * (atkFn(L) / atkFn(L0)) + fa };
}
function dockStats(m) {
  const S = (id, ic, v, sub = "", eid = "") => `<button class="ud-stat"${eid ? ` id="${eid}"` : ""} data-act="dtip" data-v="s:${id}"><em>${ic}</em><b>${v}</b>${sub ? `<small>${sub}</small>` : ""}</button>`;
  if (m.kind === "wall") return S("arm", "🛡", "Fortified", `Tier ${m.tier || 1}`);
  if (m.kind === "totem") {
    const armour = S("arm", "🛡", ARMOUR_TYPES[m.armour] || "Medium");
    if (m.key === "relic") return S("absorb", "◆", "40%", "absorbed") + S("aura", "◎", "3 tiles") + armour;
    if (m.gt) return S("pulse", "✚", `${Math.round(m.heal * 100) / 100}/s`) + S("aura", "◎", "2.5 tiles") + armour;
    return S("heal", "✚", `${Math.round(m.heal)}/s`) + armour;
  }
  return (m.kind === "unit" && m.heal ? S("heal", "✚", Math.round(m.heal), "per pulse") : S("atk", "⚔", m.fatk ? atkSplit(m.atk - m.fatk, m.fatk) : Math.round(m.atk), "", "udatk")) + S("arm", "🛡", ARMOUR_TYPES[m.armour] || "–", Math.round(m.armor * 100) + "%") + S("as", "⏱", m.as.toFixed(2) + "s")
    + S("rng", "➶", m.range > 1.5 ? m.range.toFixed(1) : "Melee") + (m.kind === "castle" || m.spd === 0 ? "" : S("spd", "👢", m.spd.toFixed(2)))
    + (m.evade ? S("evd", "≋", Math.round(m.evade * 100) + "%") : "");
}
function replaySrc(k) { const d = dockModel(k); return { m: d.m, color: d.color, who: d.who, title: d.title, role: d.role, ranks: typeof k === "number" ? ranksNow(k, d.m) : {}, cd: key => typeof k === "number" ? cdState(k, key, replay.time) : { ready: true }, xp: typeof k === "number", follow: typeof k === "number" ? k : null }; }
// src = what the panel shows: { m (a replay-meta-shaped unit), color, who, title, role, ranks, cd(key) }. Replays and the planning screen both build one.
function dockHTML(src, opts = {}) {
  const { color, who, title } = src, img = portraitFor(src.m, color);
  const gear = opts.hasRapier == null ? src.m : replayEquipment(src.m, opts.hasRapier);
  const m = gear === src.m ? src.m : { ...src.m, ...gear };
  const por = img ? `<img alt="" src="${img}">` : m.kind === "castle" ? `<img class="art" alt="" src="icons/ui/castle${m.ctier || 1}.webp">` : `<div class="gl">${m.kind === "totem" ? "✦" : m.kind === "wall" ? "▦" : "W"}</div>`;
  let bot = "", progress = opts.actions || "";
  if (m.kind === "champ") {
    const { act, pas } = heroSkills(m, src.ranks), cap = Math.max(1, Math.min(3, 5 - act.length));
    if (src.xp && !progress) {
      const ult = act.find(a => a.ult && !a.off), status = ult && src.cd(ult.key).ultStatus;
      progress = `<div class="ud-xp" id="udxp" data-act="dtip" data-v="s:xp"><i></i><span></span></div>`;
      if (status) progress = `<div class="ud-progress">${progress}<button class="ud-ult" data-act="dtip" data-v="a:${ult.key}"><img src="icons/ui/ultimate.webp" alt="${esc(ult.name)}"><span id="udult">${status}</span></button></div>`;
    }
    const slot = a => `<button class="ud-sl${a.ult ? " ult" : ""}${a.off ? " off" : ""}" data-act="dtip" data-v="a:${a.key}" data-ab="${a.key}"><img alt="" src="${spellURL(a.ic, 96)}"><i class="ud-cd" hidden></i>${a.max > 1 && !src.hideRanks ? `<span class="rk">${a.rank}/${a.max}</span>` : ""}</button>`;
    const mini = a => `<button class="ud-mini" data-act="dtip" data-v="a:${a.key}" title="${esc(a.name)}"><img alt="" src="${spellURL(a.ic, 48)}"></button>`;
    const initial = (m.items || []).filter(ik => ITEMS[ik]), cells = [];
    const { items, rapierPack } = rapierInventory(initial, opts.hasRapier ?? initial.includes("rapier"), m.rapierPack);
    for (let i = 0; i < ITEM_SLOTS; i++) { const ik = items[i]; cells.push(ik ? `<button class="ud-sl it" data-act="dtip" data-v="i:${ik}" data-it="${ik}"><img alt="" src="${itemURL(ik, 64)}"><i class="ud-cd" hidden></i></button>` : `<span class="ud-sl it empty"></span>`); }
    if (rapierPack) cells.push(`<span class="ud-sep"></span><button class="ud-sl off" data-act="dtip" data-v="b:${rapierPack}" data-packed="${rapierPack}" aria-label="Backpack · ${esc(ITEMS[rapierPack].name)} · inactive"><img alt="" src="${itemURL(rapierPack, 64)}"><span class="rk">Bag</span></button>`);
    // The replay stores the lord's entire Armoury on the hero. Only the charm affects them.
    const tier = m.gear?.charm, charm = GEAR.charm[tier - 1];
    const charmHTML = charm ? `<span class="ud-sep"></span><button class="ud-sl it gear" data-act="dtip" data-v="g:charm" title="${esc(charm.name)}" aria-label="${esc(charm.name)}, tier ${tier} charm"><img alt="" src="${ART.gear.charm}"><b>${tier}</b></button>` : "";
    const skHTML = `${act.map(slot).join("") || `<span class="ud-none">No skills</span>`}${pas.length ? `${pas.slice(0, cap).map(mini).join("")}${pas.length > cap ? `<button class="ud-mini more" data-act="dtip" data-v="p:all">+${pas.length - cap}</button>` : ""}` : ""}`;
    bot = `<div class="ud-loadout">${skHTML}<span class="ud-sep"></span>${cells.join("")}${charmHTML}</div>`;
  } else if (m.kind === "castle") {
    const d = m.defences || {}, list = [d.traps && DEFENCES.traps[d.traps - 1] ? DEFENCES.traps[d.traps - 1].name : null, d.tower && DEFENCES.tower[d.tower - 1] ? DEFENCES.tower[d.tower - 1].name : null].filter(Boolean);
    bot = `<div class="ud-row ban"><img class="bico" alt="" src="${bannerURL(m.banner, color, 36, 48)}"><div class="ud-def">${list.length ? list.map(n => `<span>${esc(n)}</span>`).join("") : `<span class="off">No defences built</span>`}</div></div>`;
  } else if (m.kind === "totem") {
    const note = m.gt ? "Heals allies and reduces physical damage for 7s."
      : m.key === "relic" ? "Stuns troops and slows heroes every 2s." : "Heals nearby friends until it falls.";
    bot = `<div class="ud-note">${note}</div>`;
  } else if (m.captain) {
    const items = (m.items || []).filter(ik => ITEMS[ik]);
    const cell = items[0] ? `<button class="ud-sl it" data-act="dtip" data-v="i:${items[0]}" data-it="${items[0]}"><img alt="" src="${itemURL(items[0], 64)}"><i class="ud-cd" hidden></i></button>` : `<span class="ud-sl it empty"></span>`;
    bot = `<div class="ud-loadout"><span class="ud-none">★ Captain · +30% HP &amp; DMG</span><span class="ud-sep"></span>${cell}</div>`;
  } else {
    const note = m.kind === "unit" && UNITS[m.key] ? UNITS[m.key].note : m.kind === "wall" ? "Blocks enemy movement until hacked down." : m.kind === "summon" ? (m.key === "skel_hero" ? "Raised by a Necromancer. Fights for a short while." : m.key === "spirit" ? "Summoned by a Necromancer. Phases and drains life." : "Called by a Shaman. Fights for a short while.") : "";
    bot = `<div class="ud-note">${esc(note)}</div>`;
  }
  return `<div class="ud-top"><div class="ud-por" style="--c:${color}">${por}${m.lvl ? `<div class="ud-lv" id="udlv">${m.lvl}</div>` : ""}</div>
    <div class="ud-id"><div class="ud-nm"><b>${esc(title)}</b><span class="ud-who">${crestMark(m.pid, color, "bcrest", m.banner)}${esc(who)}</span><span class="ud-st" id="udst"></span>${src.follow != null && m.kind === "champ" ? (followIdx() === src.follow && replay.auto && replay.camLock !== "keep" ? `<span class="ud-fol on">🎥 Following</span>` : `<button class="ud-fol" data-act="rfollow" data-v="${src.follow}">🎥 Follow</button>`) : ""}</div>
    <div class="ud-bar" id="udbar"><i></i><span></span></div>${progress}</div></div>
    <div class="ud-stats">${dockStats(m)}</div>${bot}`;
}
// the card that opens when a stat, skill or item is tapped
function dockTip(src, key) {
  const { m } = src, [kind, id] = [key.slice(0, 1), key.slice(2)];
  if (kind === "s") { const s = UD_STATS[id]; return s ? { title: s[0], body: s[1], meta: "" } : null; }
  if (kind === "b" && ITEMS[id]) return { img: itemURL(id, 96), title: ITEMS[id].name, sub: "Backpack", body: itemDesc(id, replay && replay.day), meta: "<span>Inactive until an item slot opens.</span>" };
  if (kind === "i") { const it = ITEMS[id]; if (!it) return null; const c = it.kind === "use" ? src.cd("i:" + id) : null;
    return { img: itemURL(id, 96), title: it.name, sub: `Tier ${it.tier}`, body: itemDesc(id, replay && replay.day), meta: it.kind === "use" ? `<span>Cooldown <b>${it.cd}s</b></span><span>${c.used ? "Used" : c.left ? `Ready in <b>${Math.ceil(c.left)}s</b>` : "<b>Ready</b>"}</span>` : `<span>Always active</span>` }; }
  if (kind === "g") {
    const charm = id === "charm" && GEAR.charm[m.gear?.charm - 1];
    return charm ? { img: ART.gear.charm, title: charm.name, sub: "Hero charm", body: charm.desc, meta: "" } : null;
  }
  if (kind === "p") { const sk = heroSkills(m, src.ranks); return { title: "Passive skills", body: sk.pas.map(a => `${a.name}${a.max > 1 ? " " + a.rank + "/" + a.max : ""}`).join(" · "), meta: "<span>Always active</span>" }; }
  if (kind === "a") { const sk = heroSkills(m, src.ranks), a = [...sk.act, ...sk.pas].find(x => x.key === id); if (!a) return null;
    const act = sk.act.includes(a);
    let meta = act ? "<span>Not learned</span>" : "<span>Passive</span>";
    if (act && !a.off) {
      const c = src.cd(a.key), status = c.ultStatus ? `<b>${c.ultStatus}</b>` : c.used ? "<b>Used</b>" : c.left ? `Ready in <b>${Math.ceil(c.left)}s</b>` : "<b>Ready</b>";
      meta = `${a.cd ? `<span>Cooldown <b>${Math.round(a.cd)}s</b></span>` : ""}<span>${a.ult ? "Once per fight · " : ""}${status}</span>`;
    }
    return { img: spellURL(a.ic, 96), title: a.name, sub: a.max > 1 ? `Rank ${a.rank} of ${a.max}` : a.ult ? "Ultimate" : "", body: a.desc,
      meta }; }
  return null;
}
function updateInspector() {
  const box = document.getElementById("ud"), tipEl = document.getElementById("udtip"); if (!box) return;
  if (!replay || replay.reel) { box.hidden = tipEl.hidden = true; return; }
  const k = dockTarget(), R = replay.res, isWall = typeof k === "string" && k.startsWith("w:"), m = isWall ? null : R.meta[k]; box.hidden = false;
  const f = replayFrameAt(replay.time), hasRapier = m?.kind === "champ" && !!(f.d[k * 4 + 3] & 256);
  if (replay.inspectKey !== k || (m?.kind === "champ" && replay.inspectRap !== hasRapier)) {
    box.innerHTML = dockHTML(replaySrc(k), { hasRapier });
    replay.inspectKey = k; replay.dockK = k; replay.tip = null; replay.inspectLvl = null; replay.inspectRap = hasRapier;
  }
  if (isWall) {
    const wi = +k.slice(2), w = R.wallMeta[wi], hp = f.w ? (f.w[wi] ?? 0) : w.maxhp, dead = !(hp > 0);
    const friendly = w.pid === R.me || !!((f.al >> R.order.indexOf(w.pid)) & 1);
    const bar = document.getElementById("udbar"); bar.firstChild.style.width = `${Math.max(0, Math.min(1, hp / w.maxhp)) * 100}%`; bar.className = "ud-bar" + (friendly ? "" : " bad");
    bar.lastChild.textContent = dead ? "Destroyed" : `${Math.round(hp)} / ${Math.round(w.maxhp)}`;
    document.getElementById("udst").textContent = "";
    const t = replay.tip ? dockTip(replaySrc(k), replay.tip) : null;
    if (!t) { tipEl.hidden = true; replay.tip = null; return; }
    const html = `${t.img ? `<img alt="" src="${t.img}">` : ""}<div><h4>${esc(t.title)}<small>${esc(t.sub || "")}</small></h4><p>${esc(t.body)}</p>${t.meta ? `<div class="meta">${t.meta}</div>` : ""}</div>`;
    if (tipEl.dataset.h !== html) { tipEl.innerHTML = html; tipEl.dataset.h = html; } tipEl.className = "ud-tip" + (t.img ? "" : " noimg"); tipEl.hidden = false;
    return;
  }
  const b = k * 4, hp = b < f.d.length ? f.d[b + 2] : 0, fl = b < f.d.length ? f.d[b + 3] : 1, dead = fl & 1;
  const friendly = m.pid === R.me || !!((f.al >> R.order.indexOf(m.pid)) & 1);
  const maxhp = replayMaxHp(m, f);
  const bar = document.getElementById("udbar"); bar.firstChild.style.width = `${Math.max(0, Math.min(1, hp / maxhp)) * 100}%`; bar.className = "ud-bar" + (friendly ? "" : " bad");
  bar.lastChild.textContent = dead ? (m.kind === "castle" ? "Destroyed" : "Fallen") : `${Math.round(hp)} / ${Math.round(maxhp)}`;
  const st = []; if (fl & 2) st.push("Stunned"); if (fl & 16) st.push("Slowed"); if (fl & 32) st.push("Shielded"); if (fl & 4) st.push("Invulnerable"); if (fl & 8) st.push("Hidden");
  document.getElementById("udst").textContent = st.join(" · ");
  if (m.kind === "champ") {
    const gear = replayEquipment(m, hasRapier), ls = heroLiveStats(k, m, replay.time, gear), L = ls.lvl;
    { const xs = xpState(k, m, replay.time), xb = document.getElementById("udxp"); if (xb) { xb.firstChild.style.width = (xs.max ? 100 : Math.min(100, xs.x / xs.n * 100)) + "%"; xb.lastChild.textContent = xs.max ? "Max level" : `XP ${Math.floor(xs.x)} / ${xs.n}`; xb.classList.toggle("gain", replay.time - xs.t < 1.2 && xs.a > 0); } }
    if (replay.inspectLvl !== L) { const first = replay.inspectLvl == null; replay.inspectLvl = L; if (!first && !m.tree) { replay.inspectKey = null; return updateInspector(); } const lv = document.getElementById("udlv"); if (lv) lv.textContent = L; const sl = document.querySelector("#udlvl b"); if (sl) sl.textContent = "Level " + L; const sa = document.querySelector("#udatk b"); const fa = (gear.fatk || 0) + (hasRapier ? ITEM_ATK.rapier : 0); if (sa) sa.innerHTML = fa ? atkSplit(ls.atk - (gear.fatk || 0), fa) : Math.round(ls.atk); }
    box.querySelectorAll(".ud-sl[data-ab], .ud-sl[data-it]").forEach(el => { const key = el.dataset.ab || "i:" + el.dataset.it, c = cdState(k, key, replay.time), o = el.lastElementChild.className === "ud-cd" ? el.lastElementChild : el.querySelector(".ud-cd"); if (!o) return;
      if (c.ultStatus) {
        const label = document.getElementById("udult");
        if (label && label.textContent !== c.ultStatus) label.textContent = c.ultStatus;
        el.classList.toggle("off", !m.ultArm);
      }
      o.hidden = !(c.left || c.used); el.classList.toggle("cool", !!(c.left || c.used)); if (c.used) { o.textContent = "USED"; o.className = "ud-cd used"; o.style.removeProperty("--p"); }
      else if (c.left) { o.textContent = Math.ceil(c.left); o.className = "ud-cd"; o.style.setProperty("--p", Math.round((1 - c.left / c.max) * 100) + "%"); } });
  } else if (m.captain) {
    box.querySelectorAll(".ud-sl[data-it]").forEach(el => { const key = "i:" + el.dataset.it, c = cdState(k, key, replay.time), o = el.querySelector(".ud-cd"); if (!o) return;
      o.hidden = !(c.left || c.used); el.classList.toggle("cool", !!(c.left || c.used)); if (c.used) { o.textContent = "USED"; o.className = "ud-cd used"; o.style.removeProperty("--p"); }
      else if (c.left) { o.textContent = Math.ceil(c.left); o.className = "ud-cd"; o.style.setProperty("--p", Math.round((1 - c.left / c.max) * 100) + "%"); } });
  }
  const t = replay.tip ? dockTip(replaySrc(k), replay.tip) : null;
  if (!t) { tipEl.hidden = true; replay.tip = null; return; }
  const html = `${t.img ? `<img alt="" src="${t.img}">` : ""}<div><h4>${esc(t.title)}<small>${esc(t.sub || "")}</small></h4><p>${esc(t.body)}</p>${t.meta ? `<div class="meta">${t.meta}</div>` : ""}</div>`;
  if (tipEl.dataset.h !== html) { tipEl.innerHTML = html; tipEl.dataset.h = html; } tipEl.className = "ud-tip" + (t.img ? "" : " noimg"); tipEl.hidden = false;
}
function tickReplay(ms) {
  const dt = Math.min(.1, (ms - lastMs) / 1000 || 0); lastMs = ms;
  if (!replay) return;
  if (replay.reel) { tickReel(dt); return; }
  const R = replay.res, stream = replay.stream && LIVE.stream;
  if (stream && !stream.ended && streamNow() >= stream.endsAt) { liveChanged(); return; }
  const totalDur = replayTotalDur(R);
  if (replay.vtime == null) replay.vtime = replay.time || 0;
  if (replay.playing) {
    const vt0 = replay.vtime, t0 = replay.time;
    // Live viewers follow the server clock even after sleeping or dropping frames.
    const next = vt0 + dt * replay.speed;
    replay.vtime = stream ? streamPosition(stream, replay.atLive ? Infinity : next) : Math.min(totalDur, next);
    replay.time = replayTimelineAt(R, replay.vtime).simT;
    betrayalSting(R, t0, replay.time);
    try { const E = R.events || [], me = R.me; if (replay.time > t0 && replay.time - t0 < .6) for (let i = lowerBound(E, t0); i < E.length && E[i].t <= replay.time; i++) if (E[i].t > t0) { const ev = E[i]; // the sounds of the fight: one per kind of event, rate-limited inside MUSIC.sfx
      if (ev.ty === "lvl") { const m = R.meta[ev.id]; MUSIC.sfx("levelup", m && m.pid === me ? 1 : .3); }
      else if (ev.ty === "atk") MUSIC.sfx(ev.k === "r" ? "twang" : ev.k === "c" ? "magic" : "clash", .5);
      else if (ev.ty === "die") { const m = R.meta[ev.id]; MUSIC.sfx(m && m.kind === "castle" ? "castle" : "die", m && m.kind === "champ" ? 1 : .6); }
      else if (ev.ty === "spell") MUSIC.sfx("magic", .8);
      else if (ev.ty === "ultfx" || (ev.ty === "aoe" && ev.r >= 1.5)) MUSIC.sfx("boom", .8);
      else if (ev.ty === "sudden") MUSIC.sfx("horn", 1); } } catch (e) {}
    if (!stream && replay.vtime >= totalDur) { replay.vtime = totalDur; replay.time = R.duration; replay.playing = false; if (!replay.done) { replay.done = true; const fin = () => { if (reportBack) leaveBattle(); else open("results"); }; const R0 = R, board = () => standingsAnim(R0, fin), payouts = () => (typeof tavernPayoutAnim === "function" ? tavernPayoutAnim(R0, board) : board()), bounties = () => (typeof bountyClaimedAnim === "function" ? bountyClaimedAnim(R0, payouts) : payouts()), brand = () => (typeof traitorBrandAnim === "function" ? traitorBrandAnim(R0, bounties) : bounties()); if (replay.reel) fin(); else if (!R0.awards) brand(); else victoryCeremony(R0, brand); } }
  }
  { const sdn = R && R.sudden, inArena = !!(sdn && replay.time >= sdn.t0); // sudden death always swings the camera to the arena once, even if the viewer was steering it themselves
    if (inArena && !replay.sdCam) { replay.auto = true; replay.camLock = null; replay.camMode = null; } replay.sdCam = inArena; }
  if (replay.auto) autoCam();
  if (stream) {
    if (stream.ended && replay.atLive) { liveChanged(); return; }
    updateCastleTrack(); updateStreamControls(stream); updateInspector(); return;
  }
  updateReplayUI();
}
