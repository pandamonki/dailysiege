function toLocalInput(ms) {
  if (!ms) return "";
  try {
    const d = new Date(ms);
    const pad = n => String(n).padStart(2, "0");
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
  } catch (e) { return ""; }
}
function admDateTime(ms) {
  if (!ms) return "—";
  try {
    const d = new Date(ms);
    return d.toLocaleString(undefined, { year: "numeric", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
  } catch (e) { return "—"; }
}
// Resize & compress an uploaded image file in-browser so it fits comfortably inside a Firestore document (< 260 KB).
function compressAdmImage(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Could not read image."));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error("Invalid image file."));
      img.onload = () => {
        const scale = Math.min(1, 900 / Math.max(img.width, img.height));
        const w = Math.max(1, Math.round(img.width * scale)), h = Math.max(1, Math.round(img.height * scale));
        const cv = document.createElement("canvas"); cv.width = w; cv.height = h;
        const g = cv.getContext("2d"); g.drawImage(img, 0, 0, w, h);
        let data = cv.toDataURL("image/webp", 0.8);
        if (!data.startsWith("data:image/webp") || data.length > 350000) data = cv.toDataURL("image/jpeg", 0.78);
        if (data.length > 380000) data = cv.toDataURL("image/jpeg", 0.58);
        resolve(data);
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  });
}
// A detail or editor page owns its data. A delayed response may update only
// the original, still-visible page, for the same admin and request number.
const adminAllowed = () => !!(window.DS?.isAdmin?.() && sheet?.type === "admin" && sheet.owner === DS.user?.uid);
function adminScroll(top) {
  const page = sheet;
  requestAnimationFrame(() => {
    const body = document.querySelector("#paper .body");
    if (body && page === sheet) body.scrollTop = top;
  });
}
function adminOpen(fields) {
  sheet.scroll = document.querySelector("#paper .body")?.scrollTop || 0;
  sheet = { type: "admin", owner: DS.user?.uid, parent: sheet, ...fields };
}
function adminCanClose() {
  if (sheet?.type !== "admin" || !adminAllowed()) return true;
  if (sheet.saving) { toast("Saving. Please wait."); return false; }
  const discard = !sheet.draft || JSON.stringify(sheet.draft) === sheet.original || window.confirm("Discard your unsaved announcement changes?");
  if (sheet.tab === "balance" && typeof admBalDirtyCount === "function" && admBalDirtyCount() > 0) {
    return window.confirm("Discard your unsaved balance changes?");
  }
  if (sheet.tab === "events" && typeof admEvDirty === "function" && admEvDirty()) {
    return window.confirm("Discard your unsaved special event changes?");
  }
  if (discard && document.activeElement?.dataset?.admInput) document.activeElement.blur();
  return discard;
}
function adminBack() {
  if (!sheet?.parent || sheet.type !== "admin" || !adminAllowed()) return false;
  if (sheet.saving) return true;
  if (sheet.step > 1) {
    if (document.activeElement?.dataset?.admInput) document.activeElement.blur();
    sheet.step--; sheet.review = null; sheet.error = ""; adminScroll(0); return true;
  }
  if (!adminCanClose()) return true;
  sheet = sheet.parent;
  adminScroll(sheet.scroll || 0);
  return true;
}
function adminList(tab) {
  if (!adminAllowed()) return;
  if (tab === "balance") { admBalOpen(); return; }
  if (tab === "events") { admEvOpen(); return; }
  if (!["wars", "notifs"].includes(tab)) return;
  adminOpen({ tab, options: {} });
  adminLoad();
}
function adminInspect(id) {
  const group = sheet.data?.wars?.find(w => w.id === id);
  if (!adminAllowed() || !group || sheet.loading) return;
  adminOpen({ tab: "detail", group, panel: "overview", options: { gameId: id } });
  adminLoad();
}
async function adminLoad(change = {}) {
  if (!adminAllowed()) return;
  const page = sheet, request = page.request = (page.request || 0) + 1;
  page.loading = true; page.error = ""; page.data = null;
  page.options = { ...page.options, ...change };
  try {
    const data = await DS.adminCall(page.tab, page.options);
    if (page !== sheet || page.request !== request || !adminAllowed()) return;
    if (page.group && data?.war?.id !== page.group.id) throw new Error("The group changed. Try again.");
    page.data = data;
    if (data.filter) page.options.filter = data.filter;
    if (data.page != null) page.options.page = data.page;
  } catch (e) {
    if (page !== sheet || page.request !== request || !adminAllowed()) return;
    page.error = e.message || "Could not load this page.";
  }
  page.loading = false;
  render();
  adminScroll(page.restore || 0); page.restore = 0;
}
async function adminCommit(operation, payload, success) {
  if (!adminAllowed() || sheet.saving || sheet.loading) return;
  const page = sheet;
  page.saving = true; page.error = "";
  try {
    const result = await DS.adminCall(operation, payload);
    if (sheet !== page || !adminAllowed()) return;
    sheet = page.parent;
    if (page.tab === "confirmWar") sheet = sheet.parent;
    sheet.restore = sheet.scroll;
    const push = operation === "push" ? result : result?.push;
    toast(push ? adminDelivery({ delivery: push }) : success, 6000);
    if (result?.status) { sheet.options.filter = result.status; sheet.options.page = 0; sheet.restore = 0; }
    adminLoad();
  } catch (e) {
    if (sheet !== page || !adminAllowed()) return;
    page.saving = false; page.error = e.message || "Could not save. Check the queue before trying again.";
  }
  render(false);
}
function adminReviewWar(operation, id) {
  const w = sheet.data?.war;
  if (!adminAllowed() || sheet.loading || sheet.tab !== "detail" || sheet.group.id !== id || w?.id !== id || sheet.panel !== "actions") return;
  if (!w.day && operation === "end") return;
  adminOpen({ tab: "confirmWar", operation, group: { ...w } });
}
function adminConfirmWar(id) {
  const { group: w, operation, parent } = sheet;
  if (!adminAllowed() || sheet.tab !== "confirmWar" || parent.loading || !w || w.id !== id || parent.group.id !== id ||
      parent.data?.war?.id !== id || parent.data.war.war !== w.war || parent.data.war.hostUid !== w.hostUid) return;
  const end = operation === "end";
  if ((!end && operation !== "deleteGroup") || (end && !w.day)) return;
  adminCommit(operation, { gameId: id, confirm: end ? "END" : "DELETE", hostUid: w.hostUid, war: w.war, planDay: w.planDay },
    end ? "War ended. Registration is open." : "Group deleted.");
}

const ADM_FILTERS = { draft: "Draft", scheduled: "Scheduled", published: "Live", archived: "Hidden" };
const ADM_CATEGORIES = { announcement: "Announcement", patch: "Patch notes", event: "Event", maintenance: "Maintenance" };
const ADM_LINKS = { "": "None", tavern: "Open Tavern", shop: "Open Shop", alli: "Open Allies", orders: "Open Orders", patch: "View patch notes" };
function admPatchChoices(current = "") {
  const out = { "": "Latest (top of patch notes)" };
  const list = typeof PATCHES !== "undefined" && Array.isArray(PATCHES) ? PATCHES : [];
  for (const p of list) {
    const k = typeof patchVersionKey === "function" ? patchVersionKey(p) : String((p && p.v) || "").match(/^v\d+(?:\.\d+)*/)?.[0] || "";
    if (k && !out[k]) out[k] = p.v;
  }
  if (current && !out[current]) out[current] = current;
  return out;
}
function admLinkLabel(target) {
  if (!target) return ADM_LINKS[""];
  if (ADM_LINKS[target]) return ADM_LINKS[target];
  if (String(target).startsWith("patch:")) {
    const ver = String(target).slice(6);
    const choices = admPatchChoices(ver);
    return `${ADM_LINKS.patch} · ${choices[ver] || ver}`;
  }
  return String(target);
}
const admZone = () => Intl.DateTimeFormat().resolvedOptions().timeZone || "Local time";
const admNotice = id => sheet.data?.announcements?.find(a => a.id === id);
function adminEdit(id, copy = false) {
  if (!adminAllowed() || sheet.tab !== "notifs" || sheet.loading) return;
  const a = id ? admNotice(id) : {};
  if (!a || (id && !copy && !["draft", "scheduled", "published"].includes(a.status))) return;
  const live = !copy && a.status === "published";
  const alreadyPushed = !copy && !!(a.delivery || a.pushSentAt);
  const rawCta = a.ctaTarget || "";
  const isPatchVer = rawCta.startsWith("patch:");
  const draft = {
    id: copy || !id ? crypto.randomUUID() : id, version: copy ? 0 : a.version || 0,
    title: copy ? (a.title + " (Copy)").slice(0, 120) : a.title || "", sub: a.sub || "", body: a.body || "",
    image: a.image || "", category: a.category || "announcement",
    ctaTarget: isPatchVer ? "patch" : rawCta, ctaPatch: isPatchVer ? rawCta.slice(6) : "", ctaLabel: a.ctaLabel || "",
    showPopup: a.showPopup !== false, inPatchNotes: a.inPatchNotes !== false, pinned: !!a.pinned,
    timing: !copy && !live && (a.timing === "schedule" || a.publishAt) ? "schedule" : "now",
    publishAt: copy || live ? "" : toLocalInput(a.publishAt), expiresAt: copy ? "" : toLocalInput(a.expiresAt),
    sendPush: !copy && !alreadyPushed && !!(a.wantPush || a.pendingPush), pushBody: a.pushBody || "", reannounce: false,
  };
  adminOpen({ tab: "editor", draft, original: JSON.stringify(draft), step: 1, source: copy ? null : a });
}
function adminPayload(d, draft = false) {
  const source = sheet?.source, live = source?.status === "published";
  if (draft && live) throw new Error("Live notices cannot be saved as drafts.");
  if (!d.title.trim() || (!draft && !d.body.trim())) throw new Error(draft ? "Give the draft a title." : "Enter a title and message.");
  const time = v => {
    if (!v) return null;
    const n = new Date(v).getTime();
    if (!Number.isFinite(n) || toLocalInput(n) !== v) throw new Error("Choose a valid local date and time.");
    return n;
  };
  if (d.image && !/^https:\/\/[^\s"'<>]{4,1000}$/i.test(d.image) && !/^data:image\/(jpeg|jpg|png|webp);base64,[A-Za-z0-9+/=]+$/i.test(d.image)) throw new Error("Use an HTTPS image URL or upload a photo.");
  const scheduled = !live && d.timing === "schedule", publishAt = live ? null : time(d.publishAt), expiresAt = time(d.expiresAt);
  if (!scheduled && publishAt) throw new Error("Clear the date or choose Schedule.");
  if (!draft && scheduled && (!publishAt || publishAt <= Date.now())) throw new Error("Choose a future date and time.");
  if (!draft && expiresAt) {
    if (live) {
      const prevExpiry = source.expiresAt ? new Date(toLocalInput(source.expiresAt)).getTime() : null;
      if (expiresAt !== prevExpiry && expiresAt <= Date.now()) throw new Error("Expiry must be in the future.");
      if (d.sendPush && expiresAt <= Date.now()) throw new Error("Clear or extend expiry before sending a push.");
    } else if (expiresAt <= (publishAt || Date.now())) {
      throw new Error("Expiry must be after publication.");
    }
  }
  if (!draft && !(d.showPopup || d.inPatchNotes || d.sendPush)) throw new Error("Choose at least one delivery channel.");
  const { ctaPatch, ...rest } = d;
  const ctaTarget = d.ctaTarget === "patch" && ctaPatch ? "patch:" + ctaPatch : d.ctaTarget;
  return { ...rest, ctaTarget, title: d.title.trim(), sub: d.sub.trim(), body: d.body.trim(), pushBody: d.pushBody.trim(), ctaLabel: d.ctaLabel.trim(),
    pinned: !!(d.inPatchNotes && d.pinned), timing: live ? "now" : d.timing, mode: draft ? "draft" : scheduled ? "schedule" : "publish", publishAt, expiresAt };
}
function adminStep() {
  if (!adminAllowed() || !sheet.draft || sheet.saving || sheet.uploading) return;
  try {
    if (sheet.step === 1) {
      if (!sheet.draft.body.trim()) throw new Error("Enter a message.");
      if (sheet.source?.status === "published") {
        if (!sheet.draft.title.trim()) throw new Error("Enter a title and message.");
        if (sheet.draft.image && !/^https:\/\/[^\s"'<>]{4,1000}$/i.test(sheet.draft.image) && !/^data:image\/(jpeg|jpg|png|webp);base64,[A-Za-z0-9+/=]+$/i.test(sheet.draft.image)) throw new Error("Use an HTTPS image URL or upload a photo.");
      } else adminPayload(sheet.draft, true);
    } else sheet.review = adminPayload(sheet.draft);
    sheet.step++; sheet.error = ""; adminScroll(0);
  } catch (e) { toast(e.message); }
}
function adminSubmit(saveDraft) {
  if (!adminAllowed() || !sheet.draft || sheet.saving || sheet.uploading) return;
  const live = sheet.source?.status === "published";
  if (saveDraft && live) return;
  try {
    const d = adminPayload(sheet.draft, saveDraft);
    if (!saveDraft && (sheet.step !== 3 || JSON.stringify(d) !== JSON.stringify(sheet.review))) throw new Error("Review your changes before sending.");
    adminCommit("save", d, saveDraft ? "Draft saved." : live ? "Announcement updated." : d.mode === "schedule" ? "Announcement scheduled." : "Announcement published.");
  } catch (e) { toast(e.message); }
}
function canPushNotice(a) {
  return a.status === "published" && a.active && !a.delivery && !a.pushSentAt && !a.pendingPush && (!a.expiresAt || a.expiresAt > Date.now());
}
function adminView(id, operation) {
  const notice = admNotice(id);
  if (!adminAllowed() || !notice || sheet.loading || (operation === "push" && !canPushNotice(notice))) return;
  adminOpen({ tab: "notice", notice, operation });
}
function adminConfirmNotice() {
  const { operation, notice: a } = sheet;
  if (!adminAllowed() || sheet.tab !== "notice" || !a || !["cancel", "hide", "restore", "push", "remove"].includes(operation)) return;
  if (operation === "push" && !canPushNotice(a)) { toast("That notice is no longer eligible."); return; }
  const payload = { id: a.id, version: a.version || 0 };
  if (operation === "remove" || operation === "push") adminCommit(operation, payload, "Announcement deleted.");
  else adminCommit("save", { ...payload, mode: operation }, operation === "hide" ? "Announcement hidden." : "Moved to Draft.");
}
document.addEventListener("input", e => {
  const k = e.target?.dataset?.admInput;
  if (!k || !adminAllowed()) return;
  if (k === "search") sheet.search = e.target.value;
  else if (sheet.draft && Object.hasOwn(sheet.draft, k)) sheet.draft[k] = e.target.value;
});
document.addEventListener("change", async e => {
  const el = e.target, { admCheck, admSel } = el?.dataset || {};
  if (!(admCheck || admSel || el?.id === "adm-img-file") || !adminAllowed()) return;
  if (admSel === "stage" || admSel === "sort") { adminLoad({ [admSel]: el.value, page: 0 }); render(); return; }
  const page = sheet, d = page.draft;
  if (!d || page.saving) return;
  if (admCheck) d[admCheck] = el.checked;
  if (admSel) {
    d[admSel] = el.value;
    if (admSel === "timing" && d.timing === "now") d.publishAt = "";
    if (admSel === "ctaTarget" && d.ctaTarget !== "patch") d.ctaPatch = "";
  }
  if (el.id === "adm-img-file" && el.files?.[0]) {
    page.uploading = true; render();
    try {
      const image = await compressAdmImage(el.files[0]);
      if (image.length > 400000) throw new Error("Choose a smaller image.");
      d.image = image;
    } catch (err) { if (page === sheet) toast(err.message || "Could not load image."); }
    page.uploading = false;
  }
  if (page === sheet) render();
});
document.addEventListener("keydown", e => {
  if (e.key === "Enter" && e.target?.dataset?.admInput === "search" && adminAllowed()) {
    e.preventDefault(); e.target.blur(); A.admsearch(); render();
  }
});
function admBtn(label, act, v = "", cls = "", k = "", disabled = false) {
  const pressed = act === "admpanel" ? sheet.panel === v : act === "admfilter" ? sheet.data.filter === v : null;
  const count = act === "admfilter" ? ` aria-describedby="adm-count-${esc(v)}"` : "";
  return `<button type="button" class="btn small ${cls}" data-act="${act}" data-v="${esc(v)}" data-k="${esc(k)}"${pressed == null ? "" : ` aria-pressed="${pressed}"`}${count}${disabled || sheet.saving ? " disabled" : ""}>${esc(label)}</button>`;
}
const admRow = (...buttons) => `<div class="row adm-aacts">${buttons.join("")}</div>`;
const admDecision = (secondary, primary) => `<div class="decision-footer">${admBtn(secondary, "admback")}${primary}</div>`;
const admKV = (key, value) => `<div class="adm-kv"><span>${key}</span><b>${esc(String(value))}</b></div>`;
const admSelect = (label, field, choices, value) => `<label class="adm-lbl">${label}<select data-adm-sel="${field}">${Object.entries(choices).map(([k, v]) => `<option value="${esc(k)}"${value === k ? " selected" : ""}>${esc(v)}</option>`).join("")}</select></label>`;
const admBackBtn = (label = "Back") => admBtn("← " + label, "admback");
function admFrame(title, sub, content) {
  const status = sheet.saving ? '<p role="status">Saving…</p>' : sheet.error ? `<p role="alert" class="tip">${esc(sheet.error)}</p>` : "";
  return head(null, title, esc(sub)) + `<div class="body adm-body adm-site">${status}${content}</div>`;
}
function admPager(data) {
  if (!(data.pages > 1)) return "";
  return admRow(admBtn("Previous", "admpage", data.page - 1, "", "", !data.page), `<b>${data.page + 1} of ${data.pages}</b>`, admBtn("Next", "admpage", data.page + 1, "", "", data.page + 1 >= data.pages));
}
function admListHeader(label) {
  return admRow(admBackBtn(label), admBtn("Refresh", "admrefresh", "", "wood", "", sheet.loading));
}
function admWars(data) {
  const o = sheet.options;
  const fields = `<div class="adm-search"><label class="adm-lbl">Host, code or group ID<input type="search" data-adm-input="search" maxlength="80" value="${esc(sheet.search || "")}"></label>${admBtn("Search", "admsearch", "", "wood")}</div>
    <div class="adm-grid">${admSelect("Stage", "stage", { all: "All stages", live: "In play", lobby: "Registration" }, o.stage)}${admSelect("Activity", "sort", { recent: "Most recent", oldest: "Oldest first" }, o.sort)}</div>`;
  const cards = data.wars.map(w => `<div class="adm-wcard"><div class="adm-wmain">
    <b>${esc(w.hostName)} · War ${w.war}</b><span class="adm-wsub">${esc(w.status)} · ${w.humans} players · ${w.bots} bots${w.pending ? " · " + w.pending + " pending" : ""}</span>
    <span class="adm-wsub">${w.resolvedAt ? "Last battle " + admDateTime(w.resolvedAt) : "No battles yet"}</span></div>${admBtn("Inspect", "admwar", w.id, "wood")}</div>`).join("");
  return fields + `<small>${data.total} groups · Updated ${admDateTime(data.fetchedAt)}</small><div class="adm-wlist">${cards || "<p>No groups match this search.</p>"}</div>` + admPager(data);
}
function admWarMeta(w) {
  return `<div class="sec adm-meta">${admKV("Host", w.hostName)}${admKV("War", w.war + " · " + w.status)}${admKV("Group ID", w.id)}
    ${admKV("Invite code", w.inviteCode?.toUpperCase().replace(/^(.{4})(.{4})$/, "$1-$2") || "—")}</div>`;
}
function admWarDetail(data) {
  const w = data.war, panel = sheet.panel;
  const tabs = `<div class="adm-grid">${Object.entries({ overview: "Overview", players: "Players", battles: "Battles", actions: "Admin actions" }).map(([k, label]) => admBtn(label, "admpanel", k)).join("")}</div>`;
  let body;
  if (panel === "players") {
    body = `<p class="muted">War ${w.war} standings · Points, then wins</p>
      ${admRow(admBtn(data.contacts ? "Hide contacts" : "Reveal support contacts", "admcontacts"))}
      ${data.contacts && w.hostEmail ? admKV("Host email", w.hostEmail) : ""}
      <div class="adm-plist">${data.players.map(p => `<div class="adm-pcard">
        <div class="adm-phead"><span class="adm-rk">${p.rank ? "#" + p.rank : "—"}</span><div class="adm-pwho"><b>${esc(p.name)}</b>
        <div class="adm-wsub">${[p.isHost && "Host", p.bot && "Bot", p.left ? "Left" : p.pending ? "Pending" : w.day && !p.bot && (p.sealed ? "Sealed" : "Open"), p.cls && (CLASSES[p.cls]?.name || p.cls)].filter(Boolean).map(s => esc(s)).join(" · ")}</div>
        ${data.contacts && !p.bot ? `<div class="adm-email">${esc(p.email || "No contact email")}</div>` : ""}</div><b>${p.points} pts</b></div>
        <div class="adm-pstats">${p.wins} wins · ${p.kills}/${p.deaths}/${p.assists} KDA · ${p.ukills} units · ${p.castles} castles</div></div>`).join("") || "<p>No players yet.</p>"}</div>`;
  } else if (panel === "battles") {
    const matches = current => data.battles.filter(b => b.inCurrentWar === current).map(b => `<div class="adm-brow"><b>War ${b.war} · Day ${b.day}</b><span>${esc(b.winnerName ? b.winnerName + " won" : b.playersCount + " lords")}</span></div>`).join("");
    body = `<div class="sec"><h3>This war</h3>${matches(true) || "No battles in this war yet."}</div>
      <details class="sec"><summary>Previous wars · ${data.battles.length - w.battlesCount} battles</summary>${matches(false) || "No previous battles."}</details>`;
  } else if (panel === "actions") {
    body = admWarMeta(w) + `<p>End the current war to open registration for the next one. Deleting the group erases every war for everyone.</p>` +
      admRow(w.day ? admBtn("Review early end", "admend", w.id, "wood") : "", admBtn("Review group deletion", "admdel", w.id));
  } else {
    body = admWarMeta(w) + `<div class="sec adm-meta">${admKV("Players", w.humans + " people · " + w.bots + " bots")}
      ${admKV("Registration", (w.pending || 0) + " pending · " + w.maxPlayers + " seats")}
      ${admKV("Battle time", w.lockHour != null ? hourLabel(w.lockHour) + " · " + w.tz : "—")}
      ${admKV("This war", w.battlesCount + " battles")}${admKV("All wars", data.battles.length + " battles")}
      ${admKV("Last battle", admDateTime(w.resolvedAt))}${admKV("Updated", admDateTime(data.fetchedAt))}</div>`;
  }
  return tabs + body;
}
function admWarConfirmation() {
  const w = sheet.group, end = sheet.operation === "end";
  return admFrame(end ? "End war early?" : "Delete entire group?", w.hostName + " · War " + w.war, admWarMeta(w) +
    `<p class="tip">${end ? "Record the current standings and open registration for the next war. This ends the current war for everyone." :
      "This permanently deletes every war, battle, order, membership and invite in this group. Everyone loses access. This cannot be undone."}</p>` +
    admDecision("Cancel", admBtn(end ? "End war early" : "Delete entire group", "admconfirmwar", w.id, "wax")));
}

function adminDelivery(a) {
  const d = a.delivery;
  if (!d) return a.pendingPush ? "Push queued" : a.pushSentAt ? "Push already sent" : a.wantPush ? "Push selected" : "No push";
  const status = { sending: "Push in progress · refresh for status", sent: "Push accepted", failed: "Push failed", partial: "Partial delivery", empty: "No registered devices" }[d.status];
  return status + (d.total ? ` · ${d.sent}/${d.total} accepted${d.failed ? ", " + d.failed + " failed" : ""}` : "");
}
const admAudience = a => (a.showPopup || a.inPatchNotes ? "All groups" : "") +
  ((a.sendPush || a.wantPush || a.delivery) ? (a.showPopup || a.inPatchNotes ? " · " : "") + "All registered devices" : "");
function admQueue(data) {
  const tabs = `<div class="adm-grid">${Object.entries(ADM_FILTERS).map(([key, label]) =>
    `<div class="adm-filter">${admBtn(label, "admfilter", key)}<b id="adm-count-${key}">${esc(String(data.counts[key] || 0))}</b></div>`
  ).join("")}</div>`;
  const cards = data.announcements.map(a => {
    const action = (label, op) => admBtn(label, "admreview", a.id, "", op);
    const edit = admBtn("Edit", "admeditann", a.id, "wood");
    const view = admBtn(a.status === "scheduled" ? "Review" : "View", "admview", a.id, "wood");
    const controls = a.status === "draft" ? edit : a.status === "scheduled" ? view + edit + action("Cancel schedule", "cancel")
      : a.status === "published" ? view + edit + action("Hide", "hide") + (canPushNotice(a) ? action("Review push", "push") : "") : action("Restore as draft", "restore");
    const stamp = a.status === "scheduled" ? "Scheduled " + admDateTime(a.publishAt) : a.status === "published" ? "Published " + admDateTime(a.publishedAt || a.updatedAt) : "Updated " + admDateTime(a.updatedAt);
    return `<article class="adm-acard"><b>${esc(a.title)}</b><div class="adm-wsub">${stamp}${a.expiresAt && a.expiresAt <= Date.now() ? " · Expired" : ""}</div><small>${admAudience(a) || "No channels selected"}</small>
      <span class="adm-result">${adminDelivery(a)}</span>${admRow(controls)}
      <details><summary>More</summary>${admRow(admBtn("Duplicate", "admdupann", a.id), action("Delete", "remove"))}</details></article>`;
  }).join("");
  return admRow(admBtn("New announcement", "admnew", "", "wax")) + tabs + `<small>${esc(admZone())} · Updated ${admDateTime(data.fetchedAt)}</small><div class="adm-alist">${cards || "<p>No notices in this queue.</p>"}</div>` + admPager(data);
}
function admReview(a, pushOnly = false) {
  const preview = `<article class="adm-preview"><small>${esc(ADM_CATEGORIES[a.category] || "Announcement")}</small><h3>${esc(a.title)}</h3>
    ${a.sub ? `<p>${esc(a.sub)}</p>` : ""}${a.image ? `<img class="ann-banner" src="${esc(a.image)}" alt="">` : ""}
    <div class="ann-text">${formatAnnBody(a.body)}</div>
    ${a.ctaTarget ? admKV("Button label", a.ctaLabel || "Check it out") + admKV("Action", admLinkLabel(a.ctaTarget)) : ""}</article>`;
  const push = pushOnly || a.sendPush || a.pendingPush || a.delivery;
  const text = a.pushBody || a.body.replace(/^[\s\-•*]+/gm, "").replace(/\s+/g, " ").trim().slice(0, 220);
  const time = a.publishedAt || a.publishAt;
  const channels = [a.showPopup && "Popup", a.inPatchNotes && (a.pinned ? "Highlighted in patch notes" : "Patch notes"), push && "Push"].filter(Boolean).join(" · ");
  const details = `<div class="sec adm-meta">${admKV("Audience", admAudience(a))}${admKV("Channels", channels)}
    ${admKV(a.publishedAt ? "Published" : "Publish", time ? admDateTime(time) : "Now")}${admKV("Time zone", admZone())}
    ${admKV("Expiry", a.expiresAt ? admDateTime(a.expiresAt) : "None")}${a.reannounce ? "<b>Show popup again to previous readers.</b>" : ""}</div>`;
  const sample = `<div class="adm-push"><small>Push to all registered devices</small><strong>${esc(a.title)}</strong><span>${esc(text)}</span></div>`;
  return (pushOnly ? "" : preview + details) + (push ? sample : "");
}
function admNoticeReview() {
  const { notice: a, operation: op } = sheet;
  const label = { view: "Announcement", hide: "Hide announcement", cancel: "Cancel schedule", restore: "Restore as draft", push: "Send push now", remove: "Delete announcement" }[op];
  const consequence = {
    hide: "Remove the notice from popups and patch notes. Pushes already sent cannot be recalled.",
    cancel: "Return this notice to Draft and cancel any queued push.",
    restore: "Return this notice to Draft. Nothing will be sent.",
    push: "Send this message once to all registered devices across every group. It cannot be recalled.",
    remove: "Remove this announcement and any queued delivery permanently.",
  }[op];
  const body = op === "view" || op === "push" ? admReview(a, op === "push") : `<h3>${esc(a.title)}</h3>`;
  const controls = op === "view" ? admRow(admBackBtn("Announcements"))
    : admDecision(op === "cancel" ? "Keep schedule" : "Cancel", admBtn(label, "admconfirmann", "", "wax"));
  return admFrame(label, ADM_FILTERS[a.status] + " · All groups", body + (consequence ? `<p class="tip">${consequence}</p>` : "") + controls);
}
function admEditor() {
  const { draft: d, step, source, review } = sheet;
  const live = source?.status === "published";
  const field = (key, label, len, type = "text") => `<label class="adm-lbl">${label}<input type="${type}" data-adm-input="${key}" value="${esc(d[key])}"${len ? ` maxlength="${len}"` : ""}></label>`;
  const check = (key, label) => `<label class="adm-chk"><input type="checkbox" data-adm-check="${key}"${d[key] ? " checked" : ""}>${label}</label>`;
  const scheduled = !live && d.timing === "schedule";
  let body;
  if (step === 1) {
    body = `<div class="adm-form">${field("title", "Title", 120)}${field("sub", "Subtitle (optional)", 160)}
      <label class="adm-lbl">Message<textarea data-adm-input="body" rows="5" maxlength="4000">${esc(d.body)}</textarea></label>
      ${admSelect("Category", "category", ADM_CATEGORIES, d.category)}
      ${admSelect("Action button", "ctaTarget", ADM_LINKS, d.ctaTarget)}
      ${d.ctaTarget === "patch" ? admSelect("Patch version", "ctaPatch", admPatchChoices(d.ctaPatch), d.ctaPatch) : ""}
      ${d.ctaTarget ? field("ctaLabel", "Button label (optional)", 40) : ""}
      <div class="adm-imgrow"><label class="btn small wood adm-filebtn">Upload image<input id="adm-img-file" type="file" accept="image/*" hidden${sheet.uploading ? " disabled" : ""}></label>
      ${sheet.uploading ? '<small role="status">Preparing image…</small>' : ""}
      ${d.image ? admBtn("Remove image", "admclearimg") : ""}</div>
      ${d.image.startsWith("data:") ? `<div class="adm-imgprev"><img src="${esc(d.image)}" alt="Attached image"></div>` : field("image", "Or paste an HTTPS image URL", 1000, "url")}</div>`;
  } else if (step === 2) {
    body = `<div class="adm-form"><h3>All groups</h3>${check("showPopup", "Show in-game popup")}${check("inPatchNotes", "Keep in patch notes")}
      ${d.inPatchNotes ? check("pinned", "Show a pin beside the title in patch notes") : ""}
      ${d.showPopup && source?.id ? check("reannounce", "Show again to previous readers") : ""}
      ${source?.delivery || source?.pushSentAt ? "<p>This notice already requested a push.</p>" : check("sendPush", "Push to all registered devices")}
      ${d.sendPush ? field("pushBody", "Push text (defaults to message)", 240) : ""}
      ${live ? `<div class="sec adm-meta">${admKV("Published", admDateTime(source.publishedAt || source.updatedAt))}</div>`
        : admSelect("Publish", "timing", { now: "Now", schedule: "Schedule" }, d.timing) + (scheduled ? field("publishAt", "Publish on", null, "datetime-local") : "")}
      ${field("expiresAt", "Popup and push expiry (optional)", null, "datetime-local")}
      <small>${esc(admZone())}${scheduled ? " · The server checks every five minutes." : ""}</small></div>`;
  } else {
    const revView = live ? { ...review, publishedAt: source.publishedAt || source.updatedAt } : review;
    const tip = live ? "Update live announcement immediately."
      : scheduled ? "Schedule for " + admDateTime(review.publishAt) + " " + esc(admZone()) + ". The server checks every five minutes."
      : "Publish immediately.";
    body = admReview(revView) + `<p class="tip">${tip}${d.sendPush ? " Send one push to all registered devices." : ""}</p>`;
  }
  const next = step < 3 ? (step === 1 ? "Delivery →" : "Review →") : live ? (d.sendPush ? "Update and push" : "Save changes") : scheduled ? "Schedule" : d.sendPush ? "Publish and push" : "Publish now";
  const save = source?.status === "scheduled" ? "Save draft and unschedule" : "Save draft";
  const draftBtn = live ? "" : admBtn(save, "admsavedraft", "", "", "", sheet.uploading);
  const nextBtn = admBtn(next, step === 3 ? "admsaveann" : "admstep", "", "wax", "", sheet.uploading);
  const top = step === 3 ? draftBtn : admBackBtn(step === 1 ? "Announcements" : "Back");
  const controls = step === 3 ? admDecision("Back", nextBtn) : admRow(draftBtn, nextBtn);
  return admFrame(["", "Content", "Delivery", "Review"][step], `${live ? "Live announcement" : "Announcement"} · Step ${step} of 3`, (top ? admRow(top) : "") + body + controls);
}
function adminSheet() {
  const home = admRow(admBtn("← Menu", "menuback"));
  if (!window.DS?.isAdmin?.()) return admFrame("Admin", "Restricted", "<p>Sign in with an authorised account.</p>" + home);
  if (!sheet.tab) sheet.owner = DS.user?.uid;
  if (!adminAllowed()) return admFrame("Admin", "Account changed", home);
  if (!sheet.tab) return admFrame("Admin", "Site administration · All groups", `<div class="way-list">
    ${menuLink("Wars", "admtab", "wars")}
    ${menuLink("Announcements", "admtab", "notifs")}
    ${menuLink("Special Events", "admtab", "events")}
    ${menuLink("Balance & Stats", "admtab", "balance")}</div>` + home);
  if (sheet.tab === "balance") return admBalanceSheet();
  if (sheet.tab === "events") return admEventsSheet();
  if (sheet.tab === "editor") return admEditor();
  if (sheet.tab === "notice") return admNoticeReview();
  if (sheet.tab === "confirmWar") return admWarConfirmation();
  const detail = sheet.tab === "detail", data = sheet.data, group = data?.war || sheet.group;
  const title = detail ? group.hostName + " · War " + group.war : sheet.tab === "wars" ? "Wars" : "Announcements";
  const top = admListHeader(detail ? "All wars" : "Admin");
  let body = sheet.loading ? `<p role="status">Loading…</p>` : "";
  if (data) body = detail ? admWarDetail(data) : sheet.tab === "wars" ? admWars(data) : admQueue(data);
  return admFrame(title, detail ? group.status + " · " + group.id : "All groups", top + body);
}
