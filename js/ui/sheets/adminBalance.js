// Admin Balance & Stats Editor: schema-driven live balance management for mobile & laptop.
// Reads BALANCE_FIELDS / BALANCE_FIELD_MAP from js/config/overrides.js and saves sparse diffs to config/balance.

const ADM_BAL_CATS = [
  ["units", "Units"],
  ["heroes", "Heroes"],
  ["items", "Items"],
  ["mercs", "Mercs"],
  ["economy", "Economy"],
  ["changed", "Changed"],
];
const ADM_BAL_CLASSES = [
  ["all", "All"],
  ["warrior", "Warrior"],
  ["shaman", "Shaman"],
  ["rogue", "Rogue"],
  ["mage", "Mage"],
  ["archer", "Archer"],
];

function admBalOpen() {
  if (!adminAllowed()) return;
  adminOpen({
    tab: "balance",
    balCat: "units",
    balCls: "all",
    balSearch: "",
    balView: "edit", // "edit" | "review" | "json"
    balDraft: null,
    balLive: {},
    balVersion: 0,
    balUpdatedAt: null,
    balUpdatedBy: "",
    balOpenGroups: {},
    balJsonText: "",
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
    const ov = (data && typeof data.overrides === "object" && !Array.isArray(data.overrides)) ? data.overrides : {};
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
  const { clean, errors } = validateBalanceOverrides(sheet.balDraft);
  if (errors.length) { sheet.error = errors.slice(0, 3).join("; "); render(); return; }
  const page = sheet;
  page.saving = true; page.error = "";
  render();
  try {
    const res = await DS.adminCall("balanceSave", { overrides: clean, version: page.balVersion });
    if (page !== sheet || !adminAllowed()) return;
    page.balLive = { ...(res.overrides || {}) };
    page.balDraft = { ...(res.overrides || {}) };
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

function admBalRenderGroups() {
  const cat = sheet.balCat || "units", cls = sheet.balCls || "all";
  const q = String(sheet.balSearch || "").trim().toLowerCase();
  const list = BALANCE_FIELDS.filter(f => {
    if (cat === "changed") {
      if (!admBalIsChanged(f.key)) return false;
    } else if (!q && f.cat !== cat) {
      return false;
    }
    if (cat === "heroes" && !q && cls !== "all") {
      if (f.cls && f.cls !== cls) return false;
      if (!f.cls && f.group !== "hero_global") return false;
    }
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
  const autoOpen = !!q || cat === "changed" || groups.length <= 2;
  return groups.map(g => {
    const isOpen = autoOpen || !!sheet.balOpenGroups?.[g.id];
    const badge = g.changed ? `<span class="adm-bal-badge">${g.changed} edited</span>` : "";
    const rows = g.fields.map(f => {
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
    }).join("");
    return `<details class="sec adm-bal-grp" data-bal-grp="${esc(g.id)}"${isOpen ? " open" : ""}>
      <summary class="adm-bal-sum"><span>${esc(g.label)}</span>${badge}</summary>
      <div class="adm-bal-fields">${rows}</div>
    </details>`;
  }).join("");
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
    const active = (sheet.balCls || "all") === k ? " is-active" : "";
    return `<button type="button" class="btn small adm-bal-cat${active}" data-act="admbalcls" data-v="${k}">${esc(lbl)}</button>`;
  }).join("")}</div>` : "";
  const search = `<div class="adm-bal-search"><input type="search" placeholder="Search units, heroes, skills, items…" value="${esc(sheet.balSearch || "")}" data-bal-search="1"></div>`;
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
    const dirtyN = admBalDirtyCount(), pubBtn = document.querySelector('#paper [data-act="admbalview"][data-v="review"]');
    if (pubBtn) {
      pubBtn.disabled = !dirtyN;
      pubBtn.textContent = dirtyN ? `Review & Publish (${dirtyN})` : "Review & Publish";
    }
  }
});

document.addEventListener("toggle", e => {
  const el = e.target;
  if (el?.dataset?.balGrp && adminAllowed() && sheet?.tab === "balance") {
    sheet.balOpenGroups = sheet.balOpenGroups || {};
    sheet.balOpenGroups[el.dataset.balGrp] = !!el.open;
  }
}, true);
