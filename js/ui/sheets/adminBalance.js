// Admin Balance & Stats Editor: schema-driven live balance management for mobile & laptop.
// Reads BALANCE_FIELDS / BALANCE_FIELD_MAP from js/config/overrides.js and saves sparse diffs to config/balance.

const ADM_BAL_CATS = [
  ["units", "Units"],
  ["heroes", "Heroes"],
  ["items", "Items"],
  ["mercs", "Mercs"],
  ["rituals", "Rituals"],
  ["contracts", "Contracts"],
  ["economy", "Economy"],
  ["changed", "Changed"],
];
const ADM_BAL_CLASSES = [
  ["warrior", "Warrior"],
  ["shaman", "Shaman"],
  ["rogue", "Rogue"],
  ["mage", "Mage"],
  ["archer", "Archer"],
  ["paladin", "Paladin"],
  ["necromancer", "Necromancer"],
  ["global", "Levelling"],
];

function admBalOpen() {
  if (!adminAllowed()) return;
  adminOpen({
    tab: "balance",
    balCat: "units",
    balCls: "warrior",
    balNode: "0.0",
    balItem: "",
    balSearch: "",
    balView: "edit", // "edit" | "review" | "json"
    balDraft: null,
    balLive: {},
    balVersion: 0,
    balUpdatedAt: null,
    balUpdatedBy: "",
    balOpenGroups: {},
    balJsonText: "",
    balCalc: { castle: "fast", heroKills: 1, unitKills: 6, ctr: false, catchUp: false },
  });
  admBalLoad();
}

async function admBalLoad() {
  if (!adminAllowed() || sheet.tab !== "balance") return;
  const page = sheet, request = page.request = (page.request || 0) + 1;
  page.loading = true; page.error = "";
  render();
  try {
    const data = await DS.adminCall("balanceGet", {});
    if (page !== sheet || page.request !== request || !adminAllowed()) return;
    const rawOv = (data && typeof data.overrides === "object" && !Array.isArray(data.overrides)) ? data.overrides : {};
    // Drop any retired keys no longer in BALANCE_FIELD_MAP so older saved versions never block publishing.
    const ov = Object.fromEntries(Object.entries(rawOv).filter(([k]) => Object.hasOwn(BALANCE_FIELD_MAP, k)));
    page.balLive = { ...ov };
    page.balDraft = { ...ov };
    page.balVersion = data?.version || 0;
    page.balUpdatedAt = data?.updatedAt || null;
    page.balUpdatedBy = data?.updatedBy || "";
  } catch (e) {
    if (page !== sheet || page.request !== request || !adminAllowed()) return;
    page.error = e.message || "Could not load balance settings.";
  }
  page.loading = false;
  render();
}

function admBalNorm(v) {
  return Math.round(Number(v) * 10000) / 10000;
}

function admBalVal(key) {
  const f = BALANCE_FIELD_MAP[key];
  if (!f) return 0;
  const d = sheet.balDraft;
  return d && Object.hasOwn(d, key) ? d[key] : f.def;
}

function admBalIsChanged(key) {
  const f = BALANCE_FIELD_MAP[key];
  if (!f || !sheet.balDraft || !Object.hasOwn(sheet.balDraft, key)) return false;
  return admBalNorm(sheet.balDraft[key]) !== admBalNorm(f.def);
}

function admBalDirtyCount() {
  const d = sheet.balDraft || {}, live = sheet.balLive || {};
  const keys = new Set([...Object.keys(d), ...Object.keys(live)]);
  let n = 0;
  for (const k of keys) {
    const f = BALANCE_FIELD_MAP[k];
    if (!f) continue;
    const a = Object.hasOwn(d, k) ? admBalNorm(d[k]) : admBalNorm(f.def);
    const b = Object.hasOwn(live, k) ? admBalNorm(live[k]) : admBalNorm(f.def);
    if (a !== b) n++;
  }
  return n;
}

function admBalChangedKeys() {
  const d = sheet.balDraft || {};
  return BALANCE_FIELDS.filter(f => Object.hasOwn(d, f.key) && admBalNorm(d[f.key]) !== admBalNorm(f.def)).map(f => f.key);
}

function admBalSetField(key, rawVal) {
  const f = BALANCE_FIELD_MAP[key];
  if (!f || !sheet.balDraft) return;
  if (rawVal === "" || rawVal == null) {
    delete sheet.balDraft[key];
    return;
  }
  const n = Number(rawVal);
  if (!Number.isFinite(n)) return;
  if (admBalNorm(n) === admBalNorm(f.def)) delete sheet.balDraft[key];
  else sheet.balDraft[key] = n;
}

// Temporarily evaluate a read-only preview (live item tooltip, shop price, skill description) under the current draft.
function admBalWithDraft(fn) {
  const prev = { ...ACTIVE_BALANCE_OVERRIDES };
  applyBalanceOverrides(sheet.balDraft || null);
  try { return fn(); }
  finally { applyBalanceOverrides(prev); }
}

function admBalFieldRow(f) {
  const val = admBalVal(f.key), ch = admBalIsChanged(f.key);
  return `<div class="adm-bal-row${ch ? " is-changed" : ""}" data-bal-row="${esc(f.key)}">
    <div class="adm-bal-meta">
      <label for="bal-${esc(f.key)}">${esc(f.label)}</label>
      <small class="adm-bal-def">${ch ? `Default: ${f.def}` : `Range ${f.min}–${f.max}`}</small>
    </div>
    <div class="adm-bal-ctrl">
      <input id="bal-${esc(f.key)}" class="adm-bal-in" type="number" inputmode="decimal" step="${f.step}" min="${f.min}" max="${f.max}" value="${esc(String(val))}" data-bal-key="${esc(f.key)}">
      ${ch ? `<button type="button" class="btn small adm-bal-rst" data-act="admbalreset1" data-v="${esc(f.key)}" title="Reset to default ${f.def}">↺</button>` : ""}
    </div>
  </div>`;
}

function admBalTogglePreview() {
  if (!adminAllowed() || sheet.tab !== "balance" || !sheet.balDraft) return;
  if (DS.localBalancePreview) {
    DS.localBalancePreview = false;
    applyBalanceOverrides(DS.liveBalance || sheet.balLive || null);
    toast("Exited local preview. Restored live stats.");
  } else {
    const { clean, errors } = validateBalanceOverrides(sheet.balDraft);
    if (errors.length) { toast(errors[0]); return; }
    DS.localBalancePreview = true;
    applyBalanceOverrides(clean);
    toast("Local preview active! Test in Practice mode, then come back to publish.", 5000);
  }
  render();
}

async function admBalPublish() {
  if (!adminAllowed() || sheet.tab !== "balance" || sheet.saving || !sheet.balDraft) return;
  const known = Object.fromEntries(Object.entries(sheet.balDraft).filter(([k]) => Object.hasOwn(BALANCE_FIELD_MAP, k)));
  const { clean, errors } = validateBalanceOverrides(known);
  if (errors.length) {
    sheet.error = errors.slice(0, 3).join("; ");
    toast(sheet.error, 5000);
    adminScroll(0);
    render();
    return;
  }
  const page = sheet;
  page.saving = true; page.error = "";
  render();
  try {
    const res = await DS.adminCall("balanceSave", { overrides: clean, version: page.balVersion });
    if (page !== sheet || !adminAllowed()) return;
    const savedRaw = (res && typeof res.overrides === "object" && !Array.isArray(res.overrides)) ? res.overrides : {};
    const saved = Object.fromEntries(Object.entries(savedRaw).filter(([k]) => Object.hasOwn(BALANCE_FIELD_MAP, k)));
    page.balLive = { ...saved };
    page.balDraft = { ...saved };
    page.balVersion = res.version || (page.balVersion + 1);
    page.balUpdatedAt = res.updatedAt || Date.now();
    page.balUpdatedBy = res.updatedBy || "";
    page.balView = "edit";
    DS.localBalancePreview = false;
    DS.liveBalance = { ...page.balLive };
    applyBalanceOverrides(page.balLive);
    toast("Balance settings published live!", 5000);
  } catch (e) {
    if (page !== sheet || !adminAllowed()) return;
    page.error = e.message || "Could not publish balance settings.";
    toast(page.error, 5000);
    adminScroll(0);
  }
  page.saving = false;
  render();
}

function admBalResetAll() {
  if (!adminAllowed() || sheet.tab !== "balance" || !sheet.balDraft) return;
  if (!admBalChangedKeys().length) { toast("Already at default values."); return; }
  if (!window.confirm("Reset all draft values back to code defaults? You will still need to Publish to make it live.")) return;
  sheet.balDraft = {};
  if (DS.localBalancePreview) applyBalanceOverrides(null);
  toast("Draft reset to defaults. Tap Review & Publish to save live.");
  render();
}

// ---- Hero Skill Tree Visual Editor ----
function admBalNodeChanged(cls, bi, ni) {
  return BALANCE_FIELDS.some(f => f.cls === cls && f.bi === bi && f.ni === ni && admBalIsChanged(f.key));
}

function admBalSkillPreviewHTML(cls, bi, ni) {
  const node = treeNodeOf(cls, bi, ni);
  if (!node) return "";
  const max = bi === BASE_BI ? BASE_MAX : TREE_MAX[ni];
  return admBalWithDraft(() => {
    const cd = node.cd ? `<span class="adm-bal-pill">Cooldown: ${node.cd}s (${Math.round(node.cd * BAL.cd)}s with global mult)</span>` : "";
    const vals = nodeVals(node, 5);
    if (!vals || !vals.length) {
      return `<p class="adm-bal-desc">${esc(nodeDesc(cls, bi, ni, 1, 5))}</p>${cd}`;
    }
    const lines = [];
    for (let r = 1; r <= max; r++) {
      lines.push(`<div class="adm-bal-rkline"><b>R${r}:</b> ${esc(nodeDesc(cls, bi, ni, r, 5))}</div>`);
    }
    return `<div class="adm-bal-desclist">${lines.join("")}</div>${cd}`;
  });
}

function admBalHeroTreeView(cls) {
  const baseFields = BALANCE_FIELDS.filter(f => f.group === "hero_" + cls);
  const baseEdited = baseFields.filter(f => admBalIsChanged(f.key)).length;
  const baseCard = `<details class="sec adm-bal-grp" data-bal-grp="hero_${esc(cls)}"${sheet.balOpenGroups?.["hero_" + cls] ? " open" : ""}>
    <summary class="adm-bal-sum"><span>${esc((CLASSES[cls] && CLASSES[cls].name) || cls)} · Base Stats</span>${baseEdited ? `<span class="adm-bal-badge">${baseEdited} edited</span>` : ""}</summary>
    <div class="adm-bal-fields">${baseFields.map(admBalFieldRow).join("")}</div>
  </details>`;

  const [selBi, selNi] = String(sheet.balNode || "0.0").split(".").map(Number);
  const bi = (selBi === BASE_BI && selNi === 0) || (selBi >= 0 && selBi < 3 && selNi >= 0 && selNi < 6) ? selBi : 0;
  const ni = bi === BASE_BI ? 0 : (selNi >= 0 && selNi < 6 ? selNi : 0);

  const nodeBtn = (b, i, extra = "") => {
    const n = treeNodeOf(cls, b, i);
    const sel = bi === b && ni === i ? " is-sel" : "";
    const ed = admBalNodeChanged(cls, b, i) ? " is-ed" : "";
    const img = typeof spellURL === "function" ? spellURL(n.ic, 96) : "";
    return `<button type="button" class="adm-bal-tn${extra}${sel}${ed}" data-act="admbalnode" data-v="${b}.${i}" title="${esc(n.name)}">
      <span class="adm-bal-tni">${img ? `<img alt="" src="${img}">` : ""}${ed ? '<i class="adm-bal-dot"></i>' : ""}</span>
      <span class="adm-bal-tnl">${esc(n.name)}</span>
    </button>`;
  };

  const cols = (TREES[cls] || []).map((tr, b) => `<div class="adm-bal-tcol">
    <div class="adm-bal-tch">${esc(tr.name)}</div>
    <div class="adm-bal-trow">${nodeBtn(b, 5, " is-ult")}<span></span></div>
    <div class="adm-bal-trow">${nodeBtn(b, 3)}${nodeBtn(b, 4, " is-side")}</div>
    <div class="adm-bal-trow">${nodeBtn(b, 1)}${nodeBtn(b, 2, " is-side")}</div>
    <div class="adm-bal-trow">${nodeBtn(b, 0)}<span></span></div>
  </div>`).join("");

  const trunk = `<div class="adm-bal-trunk">${nodeBtn(BASE_BI, 0, " is-base")}</div>`;

  const selNode = treeNodeOf(cls, bi, ni);
  const branchName = bi === BASE_BI ? "Base Skill" : (TREES[cls][bi] && TREES[cls][bi].name) || "";
  const kindLabel = bi === BASE_BI ? "Base skill" : ({ passive: "Passive", trigger: "Trigger", synergy: "Synergy", ultimate: "Ultimate" }[selNode.kind] || selNode.kind);
  const fields = BALANCE_FIELDS.filter(f => f.cls === cls && f.bi === bi && f.ni === ni);
  const selImg = typeof spellURL === "function" ? spellURL(selNode.ic, 96) : "";
  const detail = `<div class="sec adm-bal-detail">
    <div class="adm-bal-dhead">
      ${selImg ? `<img class="adm-bal-dico" alt="" src="${selImg}">` : ""}
      <div><h3>${esc(selNode.name)}</h3><small class="muted">${esc(branchName)} · ${esc(kindLabel)} · Max rank ${bi === BASE_BI ? BASE_MAX : TREE_MAX[ni]}</small></div>
    </div>
    <div id="adm-bal-live-desc">${admBalSkillPreviewHTML(cls, bi, ni)}</div>
    ${fields.length
      ? `<div class="adm-bal-fields">${fields.map(admBalFieldRow).join("")}</div>`
      : `<p class="muted adm-bal-fixednote">This skill's numbers are currently fixed in battle code. Rank values and cooldowns for all other skills are editable now; fixed skill numbers can be unlocked in a future pass.</p>`}
  </div>`;

  return baseCard + `<div class="sec adm-bal-treewrap"><div class="adm-bal-trees">${cols}</div>${trunk}</div>` + detail;
}

// ---- Item Grid & Detail Editor ----
function admBalItemPreviewHTML(k) {
  const it = ITEMS[k];
  if (!it) return "";
  return admBalWithDraft(() => {
    const price = itemCost(k), desc = itemDesc(k);
    const kind = { passive: "Passive", use: "Active", aura: "Aura" }[it.kind] || it.kind;
    const rec = typeof itemTierPriceRange === "function" ? itemTierPriceRange(it.tier) : null;
    const recPill = rec ? `<span class="adm-bal-pill">Rec. T${it.tier}: ${rec[0]}–${rec[1]}g</span>` : "";
    return `<div class="adm-bal-pills">
      <span class="adm-bal-pill">Price: <b>${price}g</b></span>
      <span class="adm-bal-pill">Tier ${it.tier} · ${esc(kind)}</span>
      ${recPill}
      ${it.cd ? `<span class="adm-bal-pill">Cooldown: ${it.cd}s</span>` : ""}
    </div><p class="adm-bal-desc">${esc(desc)}</p>`;
  });
}

function admBalItemView() {
  if (sheet.balItem && ITEMS[sheet.balItem]) {
    const k = sheet.balItem, it = ITEMS[k];
    const fields = BALANCE_FIELDS.filter(f => f.group === "item_" + k);
    const img = typeof itemURL === "function" ? itemURL(k, 96) : "";
    return admRow(admBtn("← All items", "admbalitem", "")) +
      `<div class="sec adm-bal-detail">
        <div class="adm-bal-dhead">
          ${img ? `<img class="adm-bal-dico" alt="" src="${img}">` : ""}
          <div><h3>${esc(it.name)}</h3><small class="muted">Item key: ${esc(k)}</small></div>
        </div>
        <div id="adm-bal-live-desc">${admBalItemPreviewHTML(k)}</div>
        <div class="adm-bal-fields">${fields.map(admBalFieldRow).join("")}</div>
      </div>`;
  }

  const tiers = [1, 2, 3, 4].map(tier => {
    const keys = Object.keys(ITEMS).filter(k => ITEMS[k].tier === tier).sort((a, b) => admBalWithDraft(() => itemCost(a) - itemCost(b)) || ITEMS[a].name.localeCompare(ITEMS[b].name));
    if (!keys.length) return "";
    const tiles = keys.map(k => {
      const it = ITEMS[k];
      const ed = BALANCE_FIELDS.some(f => f.group === "item_" + k && admBalIsChanged(f.key));
      const price = admBalWithDraft(() => itemCost(k));
      const img = typeof itemURL === "function" ? itemURL(k, 56) : "";
      return `<button type="button" class="adm-bal-itile${ed ? " is-ed" : ""}" data-act="admbalitem" data-v="${esc(k)}">
        <span class="adm-bal-itico">${img ? `<img alt="" src="${img}">` : ""}${ed ? '<i class="adm-bal-dot"></i>' : ""}</span>
        <span class="adm-bal-itname">${esc(it.name)}</span>
        <small class="adm-bal-itcost">${price}g</small>
      </button>`;
    }).join("");
    const rec = typeof itemTierPriceRange === "function" ? admBalWithDraft(() => itemTierPriceRange(tier)) : null;
    const recNote = rec ? ` <small class="muted">· Rec. ${rec[0]}–${rec[1]}g</small>` : "";
    return `<div class="sec"><h3>Tier ${tier} Items${recNote}</h3><div class="adm-bal-igrid">${tiles}</div></div>`;
  }).join("");

  const extraGroups = ["item_global", "gear_upgrades", "castle_defences", "traps"].map(gid => {
    const fields = BALANCE_FIELDS.filter(f => f.group === gid);
    if (!fields.length) return "";
    const changed = fields.filter(f => admBalIsChanged(f.key)).length;
    const isOpen = !!sheet.balOpenGroups?.[gid];
    return `<details class="sec adm-bal-grp" data-bal-grp="${esc(gid)}"${isOpen ? " open" : ""}>
      <summary class="adm-bal-sum"><span>${esc(fields[0].groupLabel)}</span>${changed ? `<span class="adm-bal-badge">${changed} edited</span>` : ""}</summary>
      <div class="adm-bal-fields">${fields.map(admBalFieldRow).join("")}</div>
    </details>`;
  }).join("");

  return tiers + extraGroups;
}

// ---- Economy Gold Calculator ----
function admBalCalcTableHTML() {
  const cfg = sheet.balCalc || { castle: "fast", heroKills: 1, unitKills: 6, ctr: false, catchUp: false };
  return admBalWithDraft(() => {
    const tierFor = d => {
      if (cfg.castle === "none") return 0;
      if (cfg.castle === "slow") return d >= 4 ? 2 : d >= 2 ? 1 : 0;
      return d >= 2 ? 2 : 1; // "fast": Fortress Day 1, Citadel Day 2
    };
    const hk = Math.max(0, Number(cfg.heroKills) || 0);
    const uk = Math.max(0, Number(cfg.unitKills) || 0);
    const ctrMul = cfg.ctr ? CTR_BONUS : 1;
    const avgUnitCost = 200;
    const rows = [];
    let total = START_GOLD;
    const dayStart = [0, total];
    for (let d = 1; d <= 7; d++) {
      const tier = tierFor(d);
      const lvl = 1 + (d - 1) * MIN_GAIN_V2;
      const base = baseIncome(d);
      const cInc = CASTLE_INCOME[tier] || 0;
      const hGold = Math.round(hk * (HERO_KILL_BASE + HERO_KILL_PER_LVL * lvl) * ctrMul);
      const uGold = Math.round(uk * Math.max(GOLD_KILL.unit, Math.round(avgUnitCost * UNIT_KILL_GOLD_PCT)) * ctrMul);
      const cu = cfg.catchUp ? catchUpGold(8, 0) : 0;
      const earned = base + cInc + hGold + uGold + cu;
      rows.push({ d, start: dayStart[d], base: base + cInc, combat: hGold + uGold, cu, earned });
      total += earned;
      dayStart[d + 1] = total;
    }
    const trs = rows.map(r => `<tr>
      <td><b>D${r.d}</b></td>
      <td>${r.start}g</td>
      <td>+${r.base}g</td>
      <td>+${r.combat}g${r.cu ? ` <small>+${r.cu}g</small>` : ""}</td>
      <td><b>+${r.earned}g</b></td>
    </tr>`).join("");
    const d7Start = rows[6].start;
    return `<div class="adm-bal-csum">
      <div><span>Day 7 Start Net Worth</span><b>${d7Start.toLocaleString()}g</b></div>
      <div><span>End of War Total (after D7)</span><b>${total.toLocaleString()}g</b></div>
    </div>
    <div class="adm-bal-ctblwrap"><table class="adm-bal-ctbl">
      <thead><tr><th>Day</th><th>Start Gold</th><th>Income</th><th>Kills</th><th>Battle Pay</th></tr></thead>
      <tbody>${trs}</tbody>
    </table></div>
    <small class="muted">Assumes ~${avgUnitCost}g avg unit cost and +${MIN_GAIN_V2} hero levels/day. Castle upgrade costs (${CASTLE_TIERS[1].cost}g / ${CASTLE_TIERS[2].cost}g) remain part of net worth.</small>`;
  });
}

function admBalCalcCard() {
  const cfg = sheet.balCalc || (sheet.balCalc = { castle: "fast", heroKills: 1, unitKills: 6, ctr: false, catchUp: false });
  const isOpen = sheet.balOpenGroups?.econ_calc !== false;
  return `<details class="sec adm-bal-grp" data-bal-grp="econ_calc"${isOpen ? " open" : ""}>
    <summary class="adm-bal-sum"><span>Gold & Net Worth Calculator</span><span class="adm-bal-pill">Live preview</span></summary>
    <div class="adm-bal-cctrls">
      <label>Castle path<select data-bal-calc="castle">
        <option value="fast"${cfg.castle === "fast" ? " selected" : ""}>Fortress D1 · Citadel D2</option>
        <option value="slow"${cfg.castle === "slow" ? " selected" : ""}>Fortress D2 · Citadel D4</option>
        <option value="none"${cfg.castle === "none" ? " selected" : ""}>No castle upgrades</option>
      </select></label>
      <label>Hero kills / battle<input type="number" inputmode="decimal" min="0" max="10" step="0.5" value="${esc(String(cfg.heroKills))}" data-bal-calc="heroKills"></label>
      <label>Unit kills / battle<input type="number" inputmode="numeric" min="0" max="30" step="1" value="${esc(String(cfg.unitKills))}" data-bal-calc="unitKills"></label>
      <div class="adm-bal-cchecks">
        <label><input type="checkbox" data-bal-calc="ctr"${cfg.ctr ? " checked" : ""}> Centre bonus</label>
        <label><input type="checkbox" data-bal-calc="catchUp"${cfg.catchUp ? " checked" : ""}> Catch-up gold</label>
      </div>
    </div>
    <div id="adm-bal-calc-out">${admBalCalcTableHTML()}</div>
  </details>`;
}

function admBalRenderGroups() {
  const cat = sheet.balCat || "units", cls = sheet.balCls || "warrior";
  const q = String(sheet.balSearch || "").trim().toLowerCase();

  if (!q && cat === "heroes" && cls !== "global") return admBalHeroTreeView(cls);
  if (!q && cat === "items") return admBalItemView();

  const list = BALANCE_FIELDS.filter(f => {
    if (cat === "changed") {
      if (!admBalIsChanged(f.key)) return false;
    } else if (!q && f.cat !== cat) {
      return false;
    }
    if (cat === "heroes" && !q && cls === "global" && f.group !== "hero_global") return false;
    if (q) {
      const hay = (f.groupLabel + " " + f.label + " " + f.key).toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });
  if (!list.length) {
    return `<p class="muted adm-bal-empty">${cat === "changed" ? "No fields differ from defaults." : "No stats match your filter."}</p>`;
  }
  const groups = [], byGrp = {};
  for (const f of list) {
    if (!byGrp[f.group]) { byGrp[f.group] = { id: f.group, label: f.groupLabel, fields: [], changed: 0 }; groups.push(byGrp[f.group]); }
    byGrp[f.group].fields.push(f);
    if (admBalIsChanged(f.key)) byGrp[f.group].changed++;
  }
  const autoOpen = !!q || cat === "changed" || cat === "rituals" || groups.length <= 2;
  const html = groups.map(g => {
    const isOpen = autoOpen || !!sheet.balOpenGroups?.[g.id];
    const badge = g.changed ? `<span class="adm-bal-badge">${g.changed} edited</span>` : "";
    const rk = g.id.startsWith("ritual_") ? g.id.slice(7) : "";
    const rDesc = rk && typeof BLESSINGS !== "undefined" && BLESSINGS[rk]
      ? `<p class="adm-bal-desc" data-bal-ritual="${esc(rk)}">${esc(admBalWithDraft(() => BLESSINGS[rk][1]))}</p>` : "";
    return `<details class="sec adm-bal-grp" data-bal-grp="${esc(g.id)}"${isOpen ? " open" : ""}>
      <summary class="adm-bal-sum"><span>${esc(g.label)}</span>${badge}</summary>
      ${rDesc}<div class="adm-bal-fields">${g.fields.map(admBalFieldRow).join("")}</div>
    </details>`;
  }).join("");
  return (!q && cat === "economy" ? admBalCalcCard() : "") + html;
}

function admBalReviewView() {
  const keys = admBalChangedKeys(), live = sheet.balLive || {}, d = sheet.balDraft || {};
  const allAffected = BALANCE_FIELDS.filter(f => {
    const a = Object.hasOwn(d, f.key) ? admBalNorm(d[f.key]) : admBalNorm(f.def);
    const b = Object.hasOwn(live, f.key) ? admBalNorm(live[f.key]) : admBalNorm(f.def);
    return a !== b;
  });
  const rows = allAffected.map(f => {
    const was = Object.hasOwn(live, f.key) ? live[f.key] : f.def;
    const now = Object.hasOwn(d, f.key) ? d[f.key] : f.def;
    return `<div class="adm-bal-diff">
      <div><b>${esc(f.groupLabel)}</b><small>${esc(f.label)} (default ${f.def})</small></div>
      <span class="adm-bal-chg">${esc(String(was))} → <b>${esc(String(now))}</b></span>
    </div>`;
  }).join("");
  const summary = `<p class="muted">${allAffected.length} change${allAffected.length === 1 ? "" : "s"} vs live · ${keys.length} total override${keys.length === 1 ? "" : "s"} active after publish.</p>`;
  const body = admRow(admBtn("← Back to editor", "admbalview", "edit")) +
    `<div class="sec"><h3>Changes to publish</h3>${summary}${rows || '<p class="muted">No unsaved changes compared to live.</p>'}</div>` +
    `<p class="tip">Publishing updates live games immediately for future battles and Practice mode. Past battles keep their snapshotted numbers so replays stay exact.</p>` +
    admDecision("Cancel", admBtn("Publish live", "admbalpublish", "", "wax", "", !allAffected.length || sheet.saving));
  return admFrame("Review balance", `Version ${sheet.balVersion}`, body);
}

function admBalJsonView() {
  const json = sheet.balJsonText || JSON.stringify(validateBalanceOverrides(sheet.balDraft || {}).clean, null, 2);
  const body = admRow(admBtn("← Back to editor", "admbalview", "edit"), admBtn("Copy JSON", "admbalcopy", "", "wood")) +
    `<div class="sec"><h3>Export / Import Overrides (JSON)</h3>
      <p class="muted">Copy this sparse JSON to back up presets, or paste JSON below and load it into your draft.</p>
      <textarea class="adm-bal-json" data-bal-json="1" rows="12">${esc(json)}</textarea>
      ${admRow(admBtn("Load into draft", "admbalimport", "", "wax"))}
    </div>`;
  return admFrame("Export / Import", "Sparse JSON overrides", body);
}

function admBalanceSheet() {
  if (sheet.balView === "review") return admBalReviewView();
  if (sheet.balView === "json") return admBalJsonView();
  const changedN = admBalChangedKeys().length, dirtyN = admBalDirtyCount();
  const top = admRow(
    admBackBtn("Admin"),
    admBtn("Refresh", "admbalrefresh", "", "wood", "", sheet.loading),
    admBtn("JSON", "admbalview", "json", "", "", sheet.loading || !sheet.balDraft),
    admBtn("Reset all", "admbalresetall", "", "", "", sheet.loading || !changedN)
  );
  if (sheet.loading && !sheet.balDraft) {
    return admFrame("Balance & Stats", "Loading live overrides…", top + '<p role="status">Loading…</p>');
  }
  const meta = `<div class="adm-bal-status">
    <span>v${sheet.balVersion} · ${changedN} override${changedN === 1 ? "" : "s"}${dirtyN ? ` · <b>${dirtyN} unsaved</b>` : ""}</span>
    <span>${sheet.balUpdatedAt ? "Updated " + admDateTime(sheet.balUpdatedAt) : "Using code defaults"}</span>
  </div>`;
  const previewBanner = DS.localBalancePreview
    ? `<p class="tip adm-bal-prev">Local preview is active on this device. Test in Practice mode, then publish when ready.</p>` : "";
  const cats = `<div class="adm-bal-cats">${ADM_BAL_CATS.map(([k, lbl]) => {
    const extra = k === "changed" ? ` (${changedN})` : "";
    const active = sheet.balCat === k ? " is-active" : "";
    return `<button type="button" class="btn small adm-bal-cat${active}" data-act="admbalcat" data-v="${k}">${esc(lbl + extra)}</button>`;
  }).join("")}</div>`;
  const clsBar = sheet.balCat === "heroes" ? `<div class="adm-bal-cats adm-bal-sub">${ADM_BAL_CLASSES.map(([k, lbl]) => {
    const active = (sheet.balCls || "warrior") === k ? " is-active" : "";
    return `<button type="button" class="btn small adm-bal-cat${active}" data-act="admbalcls" data-v="${k}">${esc(lbl)}</button>`;
  }).join("")}</div>` : "";
  const search = `<div class="adm-bal-search"><input type="search" placeholder="Search units, heroes, items, rituals, contracts…" value="${esc(sheet.balSearch || "")}" data-bal-search="1"></div>`;
  const list = `<div id="adm-bal-list">${sheet.balDraft ? admBalRenderGroups() : ""}</div>`;
  const bar = `<div class="adm-bal-bar">
    ${admBtn(DS.localBalancePreview ? "Exit preview" : "Preview locally", "admbalpreview", "", "wood", "", !sheet.balDraft)}
    ${admBtn(dirtyN ? `Review & Publish (${dirtyN})` : "Review & Publish", "admbalview", "review", "wax", "", !sheet.balDraft || !dirtyN)}
  </div>`;
  return admFrame("Balance & Stats", "Live overrides · Mobile & laptop", top + meta + previewBanner + cats + clsBar + search + list + bar);
}

// Surgical input listeners so typing numbers or searching never dismisses the mobile keyboard.
document.addEventListener("input", e => {
  const el = e.target;
  if (!adminAllowed() || sheet?.tab !== "balance") return;
  if (el?.dataset?.balSearch) {
    sheet.balSearch = el.value;
    const box = document.getElementById("adm-bal-list");
    if (box && sheet.balDraft) box.innerHTML = admBalRenderGroups();
    return;
  }
  if (el?.dataset?.balJson) {
    sheet.balJsonText = el.value;
    return;
  }
  if (el?.dataset?.balCalc) {
    const k = el.dataset.balCalc;
    sheet.balCalc = sheet.balCalc || { castle: "fast", heroKills: 1, unitKills: 6, ctr: false, catchUp: false };
    sheet.balCalc[k] = el.type === "checkbox" ? el.checked : el.tagName === "SELECT" ? el.value : Number(el.value);
    const out = document.getElementById("adm-bal-calc-out");
    if (out) out.innerHTML = admBalCalcTableHTML();
    return;
  }
  const key = el?.dataset?.balKey;
  if (key && sheet.balDraft) {
    admBalSetField(key, el.value);
    const f = BALANCE_FIELD_MAP[key], ch = admBalIsChanged(key);
    const row = el.closest("[data-bal-row]");
    if (row && f) {
      row.classList.toggle("is-changed", ch);
      const defEl = row.querySelector(".adm-bal-def");
      if (defEl) defEl.textContent = ch ? `Default: ${f.def}` : `Range ${f.min}–${f.max}`;
    }
    const descBox = document.getElementById("adm-bal-live-desc");
    if (descBox) {
      if (sheet.balCat === "heroes" && sheet.balCls && sheet.balCls !== "global") {
        const [bi, ni] = String(sheet.balNode || "0.0").split(".").map(Number);
        descBox.innerHTML = admBalSkillPreviewHTML(sheet.balCls, bi, ni);
      } else if (sheet.balCat === "items" && sheet.balItem) {
        descBox.innerHTML = admBalItemPreviewHTML(sheet.balItem);
      }
    }
    if (f && f.group && f.group.startsWith("ritual_")) {
      const rk = f.group.slice(7);
      const rEl = document.querySelector(`[data-bal-ritual="${rk}"]`);
      if (rEl && typeof BLESSINGS !== "undefined" && BLESSINGS[rk]) {
        rEl.textContent = admBalWithDraft(() => BLESSINGS[rk][1]);
      }
    }
    const calcBox = document.getElementById("adm-bal-calc-out");
    if (calcBox) calcBox.innerHTML = admBalCalcTableHTML();
    const dirtyN = admBalDirtyCount(), pubBtn = document.querySelector('#paper [data-act="admbalview"][data-v="review"]');
    if (pubBtn) {
      pubBtn.disabled = !dirtyN;
      pubBtn.textContent = dirtyN ? `Review & Publish (${dirtyN})` : "Review & Publish";
    }
  }
});

document.addEventListener("change", e => {
  const el = e.target;
  if (!el?.dataset?.balCalc || !adminAllowed() || sheet?.tab !== "balance") return;
  const k = el.dataset.balCalc;
  sheet.balCalc = sheet.balCalc || { castle: "fast", heroKills: 1, unitKills: 6, ctr: false, catchUp: false };
  sheet.balCalc[k] = el.type === "checkbox" ? el.checked : el.tagName === "SELECT" ? el.value : Number(el.value);
  const out = document.getElementById("adm-bal-calc-out");
  if (out) out.innerHTML = admBalCalcTableHTML();
});

document.addEventListener("toggle", e => {
  const el = e.target;
  if (el?.dataset?.balGrp && adminAllowed() && sheet?.tab === "balance") {
    sheet.balOpenGroups = sheet.balOpenGroups || {};
    sheet.balOpenGroups[el.dataset.balGrp] = !!el.open;
  }
}, true);
