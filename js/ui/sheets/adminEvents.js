// Admin Special Events Manager: toggle seasonal & custom temporary events and set start/end dates.
// Reads EVENT_CATALOG / EVENT_FEATURE_DEFS from js/config/events.js and saves to config/events.

function admEvClone(map) {
  return JSON.parse(JSON.stringify(map || {}));
}

function admEvOpen() {
  if (!adminAllowed()) return;
  adminOpen({
    tab: "events",
    evView: "list", // "list" | "edit"
    evEditId: "",
    evIsNew: false,
    evDraft: null,
    evLive: null,
    evVersion: 0,
    evUpdatedAt: null,
    evUpdatedBy: "",
  });
  admEvLoad();
}

async function admEvLoad() {
  if (!adminAllowed() || sheet.tab !== "events") return;
  const page = sheet, request = page.request = (page.request || 0) + 1;
  page.loading = true; page.error = "";
  render();
  try {
    const data = await DS.adminCall("eventsGet", {});
    if (page !== sheet || page.request !== request || !adminAllowed()) return;
    const norm = normalizeEventConfig(data && data.events);
    page.evLive = admEvClone(norm);
    page.evDraft = admEvClone(norm);
    page.evVersion = (data && data.version) || 0;
    page.evUpdatedAt = (data && data.updatedAt) || null;
    page.evUpdatedBy = (data && data.updatedBy) || "";
  } catch (e) {
    if (page !== sheet || page.request !== request || !adminAllowed()) return;
    page.error = e.message || "Could not load special events.";
  }
  page.loading = false;
  render();
}

function admEvDirty() {
  if (!sheet || sheet.tab !== "events" || !sheet.evDraft || !sheet.evLive) return false;
  return JSON.stringify(normalizeEventConfig(sheet.evDraft)) !== JSON.stringify(normalizeEventConfig(sheet.evLive));
}

function admEvToday() {
  return typeof localDateKey === "function" ? localDateKey() : "";
}

function admEvFmtDate(key) {
  if (!key) return "";
  try {
    const d = new Date(key + "T00:00:00");
    return d.toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" });
  } catch (e) { return key; }
}

function admEvWindowLabel(ev) {
  if (ev.startDate && ev.endDate) return `${admEvFmtDate(ev.startDate)} – ${admEvFmtDate(ev.endDate)}`;
  if (ev.startDate) return `From ${admEvFmtDate(ev.startDate)}`;
  if (ev.endDate) return `Until ${admEvFmtDate(ev.endDate)}`;
  return "No date limit";
}

function admEvStatusBadge(ev) {
  const st = eventStatusOn(ev, admEvToday());
  const map = {
    active: ["Active now", "is-active"],
    scheduled: ["Scheduled", "is-sched"],
    ended: ["Ended", "is-ended"],
    disabled: ["Disabled", "is-off"],
  };
  const [label, cls] = map[st] || map.disabled;
  return `<span class="adm-ev-pill ${cls}">${label}</span>`;
}

function admEvOrderedList(map) {
  const builtInIds = EVENT_CATALOG.map(e => e.id);
  const builtIns = builtInIds.map(id => map[id]).filter(Boolean);
  const customs = Object.values(map || {})
    .filter(e => e && e.custom && !EVENT_CATALOG_MAP[e.id])
    .sort((a, b) => (a.name || a.id).localeCompare(b.name || b.id));
  return [...builtIns, ...customs];
}

function admEvToggleQuick(id) {
  if (!adminAllowed() || sheet.tab !== "events" || !sheet.evDraft || !sheet.evDraft[id]) return;
  sheet.evDraft[id].enabled = !sheet.evDraft[id].enabled;
  sheet.error = "";
}

function admEvEdit(id) {
  if (!adminAllowed() || sheet.tab !== "events" || !sheet.evDraft || !sheet.evDraft[id]) return;
  sheet.evView = "edit";
  sheet.evEditId = id;
  sheet.evIsNew = false;
  sheet.error = "";
  adminScroll(0);
}

function admEvNew() {
  if (!adminAllowed() || sheet.tab !== "events" || !sheet.evDraft) return;
  const customCount = Object.values(sheet.evDraft).filter(e => e && e.custom).length;
  if (customCount >= EVENT_MAX_CUSTOM) {
    toast(`You can have up to ${EVENT_MAX_CUSTOM} custom events.`);
    return;
  }
  const base = "event_" + Math.random().toString(36).slice(2, 8);
  sheet.evDraft[base] = {
    id: base,
    name: "",
    summary: "",
    enabled: false,
    startDate: "",
    endDate: "",
    features: {},
    custom: true,
  };
  sheet.evView = "edit";
  sheet.evEditId = base;
  sheet.evIsNew = true;
  sheet.error = "";
  adminScroll(0);
}

function admEvDelete(id) {
  if (!adminAllowed() || sheet.tab !== "events" || !sheet.evDraft || !sheet.evDraft[id]) return;
  const ev = sheet.evDraft[id];
  if (!ev.custom || EVENT_CATALOG_MAP[id]) return;
  if (!sheet.evIsNew && !window.confirm(`Delete "${ev.name || id}"?`)) return;
  delete sheet.evDraft[id];
  sheet.evView = "list";
  sheet.evEditId = "";
  sheet.evIsNew = false;
  sheet.error = "";
  adminScroll(0);
}

function admEvCloseEdit() {
  if (!adminAllowed() || sheet.tab !== "events") return;
  const id = sheet.evEditId, ev = sheet.evDraft && sheet.evDraft[id];
  if (sheet.evIsNew && ev && !ev.name.trim()) {
    delete sheet.evDraft[id];
  }
  sheet.evView = "list";
  sheet.evEditId = "";
  sheet.evIsNew = false;
  sheet.error = "";
  adminScroll(0);
}

function admEvDiscard() {
  if (!adminAllowed() || sheet.tab !== "events" || !sheet.evLive) return;
  sheet.evDraft = admEvClone(sheet.evLive);
  sheet.evView = "list";
  sheet.evEditId = "";
  sheet.evIsNew = false;
  sheet.error = "";
  toast("Unsaved event changes discarded.");
}

async function admEvSave() {
  if (!adminAllowed() || sheet.tab !== "events" || sheet.saving || !sheet.evDraft) return;
  const { clean, errors } = validateEventConfig(sheet.evDraft);
  if (errors.length) {
    sheet.error = errors.slice(0, 3).join(" ");
    render();
    return;
  }
  const page = sheet;
  page.saving = true; page.error = "";
  render();
  try {
    const res = await DS.adminCall("eventsSave", { events: clean, version: page.evVersion });
    if (page !== sheet || !adminAllowed()) return;
    const saved = normalizeEventConfig(res && res.events);
    page.evLive = admEvClone(saved);
    page.evDraft = admEvClone(saved);
    page.evVersion = (res && res.version) || (page.evVersion + 1);
    page.evUpdatedAt = (res && res.updatedAt) || Date.now();
    page.evUpdatedBy = (res && res.updatedBy) || "";
    page.evView = "list";
    page.evEditId = "";
    page.evIsNew = false;
    DS.liveEvents = admEvClone(saved);
    if (typeof applyEventConfig === "function") applyEventConfig(saved);
    if (typeof refreshEventVisuals === "function") refreshEventVisuals();
    toast("Special events saved live!", 4500);
  } catch (e) {
    if (page !== sheet || !adminAllowed()) return;
    page.error = e.message || "Could not save special events.";
  }
  page.saving = false;
  render();
}

// Input & checkbox listeners for the Special Events editor
document.addEventListener("input", e => {
  const k = e.target?.dataset?.admevInput;
  if (!k || !adminAllowed() || sheet.tab !== "events" || !sheet.evDraft) return;
  const ev = sheet.evDraft[sheet.evEditId];
  if (!ev) return;
  if (k === "name" || k === "summary" || k === "startDate" || k === "endDate") {
    ev[k] = e.target.value;
    sheet.error = "";
  }
});

document.addEventListener("change", e => {
  const el = e.target;
  if (!adminAllowed() || sheet.tab !== "events" || !sheet.evDraft) return;
  const ev = sheet.evDraft[sheet.evEditId];
  if (!ev) return;
  const chk = el?.dataset?.admevCheck;
  const feat = el?.dataset?.admevFeat;
  const dateKey = el?.dataset?.admevInput;
  if (chk === "enabled") {
    ev.enabled = !!el.checked;
    sheet.error = "";
    render();
  } else if (feat && Object.hasOwn(EVENT_FEATURE_DEFS, feat)) {
    ev.features = ev.features || {};
    ev.features[feat] = !!el.checked;
    sheet.error = "";
    render();
  } else if (dateKey === "startDate" || dateKey === "endDate") {
    ev[dateKey] = el.value || "";
    sheet.error = "";
    render();
  }
});

function admEvCardHTML(ev) {
  const builtIn = EVENT_CATALOG_MAP[ev.id];
  const featKeys = builtIn ? builtIn.featureKeys : Object.keys(EVENT_FEATURE_DEFS);
  const activeFeats = featKeys.filter(k => ev.features && ev.features[k]).map(k => EVENT_FEATURE_DEFS[k].label);
  const featLine = activeFeats.length ? `<div class="adm-ev-feats">${esc(activeFeats.join(" · "))}</div>` : "";
  const toggleLbl = ev.enabled ? "Disable" : "Enable";
  const toggleCls = ev.enabled ? "" : "wood";
  return `<article class="adm-ev-card${ev.enabled ? "" : " is-dim"}">
    <div class="adm-ev-top">
      <div class="adm-ev-title"><b>${esc(ev.name || ev.id)}</b>${ev.custom ? '<span class="adm-tag">Custom</span>' : ""}</div>
      ${admEvStatusBadge(ev)}
    </div>
    ${ev.summary ? `<p class="adm-ev-sum">${esc(ev.summary)}</p>` : ""}
    <div class="adm-ev-dates">${esc(admEvWindowLabel(ev))}</div>
    ${featLine}
    <div class="row adm-aacts">
      ${admBtn(toggleLbl, "admevtoggle", ev.id, toggleCls)}
      ${admBtn("Configure", "admevedit", ev.id, "wood")}
    </div>
  </article>`;
}

function admEvEditHTML() {
  const ev = sheet.evDraft && sheet.evDraft[sheet.evEditId];
  if (!ev) return `<p>Event not found.</p>` + admRow(admBtn("← Back to events", "admevlist"));
  const builtIn = EVENT_CATALOG_MAP[ev.id];
  const featKeys = builtIn ? builtIn.featureKeys : Object.keys(EVENT_FEATURE_DEFS);
  const featBlock = featKeys.length
    ? `<div class="sec adm-ev-fsec"><h3>Active effects</h3>${featKeys.map(fk => {
      const def = EVENT_FEATURE_DEFS[fk];
      const on = !!(ev.features && ev.features[fk]);
      return `<label class="adm-chk"><input type="checkbox" data-admev-feat="${esc(fk)}"${on ? " checked" : ""}><span><b>${esc(def.label)}</b><small>${esc(def.desc)}</small></span></label>`;
    }).join("")}</div>`
    : `<p class="adm-wsub">This event's toggle and date window are live now and ready for seasonal visuals or bonuses when added.</p>`;

  const identity = ev.custom
    ? `<label class="adm-lbl">Event name<input type="text" data-admev-input="name" maxlength="60" placeholder="e.g. Halloween, Summer Festival" value="${esc(ev.name || "")}"></label>
       <label class="adm-lbl">Description (optional)<textarea data-admev-input="summary" rows="2" maxlength="200" placeholder="Short note about this event">${esc(ev.summary || "")}</textarea></label>`
    : `<div class="sec adm-meta"><b>${esc(ev.name)}</b><p class="adm-ev-sum">${esc(ev.summary)}</p></div>`;

  const dateRow = (key, label) => `<div class="adm-ev-drow">
    <label class="adm-lbl">${label}<input type="date" data-admev-input="${key}" value="${esc(ev[key] || "")}"></label>
    ${ev[key] ? admBtn("Clear", "admevclear", key) : ""}
  </div>`;

  const delBtn = ev.custom ? admBtn(sheet.evIsNew ? "Cancel new event" : "Delete event", "admevdel", ev.id) : "";

  return admRow(admBtn("← All events", "admevlist"), admEvStatusBadge(ev))
    + `<div class="adm-form">
        ${identity}
        <label class="adm-chk"><input type="checkbox" data-admev-check="enabled"${ev.enabled ? " checked" : ""}><b>Event enabled</b></label>
        <div class="sec adm-ev-dsec">
          <h3>Schedule (optional)</h3>
          ${dateRow("startDate", "Start date (inclusive)")}
          ${dateRow("endDate", "End date (inclusive)")}
          <small>Leave blank for no start or end limit. Uses each war's plan day (or local date in Practice mode).</small>
        </div>
        ${featBlock}
        ${delBtn ? `<div class="row adm-aacts">${delBtn}</div>` : ""}
      </div>`
    + `<div class="adm-bal-bar">
        ${admBtn("Back to list", "admevlist")}
        ${admBtn("Save live", "admevsave", "", "wax")}
      </div>`;
}

function admEventsSheet() {
  if (sheet.loading && !sheet.evDraft) {
    return admFrame("Special Events", "All groups", admRow(admBackBtn("Admin")) + `<p role="status">Loading special events…</p>`);
  }
  if (!sheet.evDraft) {
    return admFrame("Special Events", "All groups", admRow(admBackBtn("Admin"), admBtn("Retry", "admevrefresh", "", "wood")));
  }
  if (sheet.evView === "edit") {
    const ev = sheet.evDraft[sheet.evEditId];
    return admFrame(sheet.evIsNew ? "New Special Event" : (ev?.name || "Edit Event"), "Special Events · All groups", admEvEditHTML());
  }
  const list = admEvOrderedList(sheet.evDraft);
  const dirty = admEvDirty();
  const statusLine = sheet.evUpdatedAt
    ? `<div class="adm-bal-status"><span>v${sheet.evVersion} · Updated ${admDateTime(sheet.evUpdatedAt)}</span>${sheet.evUpdatedBy ? `<span>${esc(sheet.evUpdatedBy)}</span>` : ""}</div>`
    : `<div class="adm-bal-status"><span>Using code defaults (not yet customised)</span></div>`;
  const bar = dirty
    ? `<div class="adm-bal-bar">${admBtn("Discard", "admevdiscard")}${admBtn("Save live", "admevsave", "", "wax")}</div>`
    : "";
  return admFrame(
    "Special Events",
    "Seasonal & temporary events · All groups",
    admRow(admBackBtn("Admin"), admBtn("Refresh", "admevrefresh", "", "wood", "", sheet.loading))
      + statusLine
      + `<p class="adm-wsub">Toggle seasonal events on or off anytime, or set start and end dates so they turn on and off automatically each year.</p>`
      + admRow(admBtn("+ Add custom event", "admevnew", "", "wood"))
      + `<div class="adm-ev-list">${list.map(admEvCardHTML).join("")}</div>`
      + bar
  );
}
