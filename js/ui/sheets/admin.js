// Admin Portal: visible only to the two site admins (DS.isAdmin()), accessible from Manage Wars.
// Lists all wars in Firestore with host, progress, and player counts; tapping a war shows every player's
// name, email, hero class, rank, points, sealed status, and stats, plus admin end/delete controls.

function admDate(ms) {
  if (!ms) return "—";
  try {
    const d = new Date(ms);
    return d.toLocaleDateString(undefined, { month: "short", day: "numeric" });
  } catch (e) { return "—"; }
}

const ADM_DRAFT = { id: "", title: "", sub: "", body: "", image: "", category: "announcement", showPopup: true, inPatchNotes: true, pinned: false, ctaTarget: "", ctaLabel: "", publishAt: "", expiresAt: "", sendPush: false, pushBody: "", reannounce: false };
function resetAdmDraft() {
  Object.assign(ADM_DRAFT, { id: "", title: "", sub: "", body: "", image: "", category: "announcement", showPopup: true, inPatchNotes: true, pinned: false, ctaTarget: "", ctaLabel: "", publishAt: "", expiresAt: "", sendPush: false, pushBody: "", reannounce: false });
}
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
    return d.toLocaleString(undefined, { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
  } catch (e) { return admDate(ms); }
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
        const maxW = 900, scale = img.width > maxW ? maxW / img.width : 1;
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
document.addEventListener("input", e => {
  const el = e.target; if (!el || !el.dataset || !el.dataset.admInput) return;
  const k = el.dataset.admInput;
  if (k in ADM_DRAFT) ADM_DRAFT[k] = el.value;
});
document.addEventListener("change", async e => {
  const el = e.target; if (!el || !el.dataset) return;
  if (el.dataset.admCheck) {
    ADM_DRAFT[el.dataset.admCheck] = !!el.checked;
    if (sheet && sheet.type === "admin") render();
    return;
  }
  if (el.dataset.admSel) {
    ADM_DRAFT[el.dataset.admSel] = el.value;
    if (sheet && sheet.type === "admin") render();
    return;
  }
  if (el.id === "adm-img-file" && el.files && el.files[0]) {
    try {
      ADM_DRAFT.image = await compressAdmImage(el.files[0]);
      toast("Image attached.");
      if (sheet && sheet.type === "admin") render();
    } catch (err) {
      toast((err && err.message) || "Could not process image.");
    }
  }
});

function admNotifsTab(ds, adm) {
  if (!adm.anns && !adm.annsLoading && !adm.annsError) ds.adminLoadAnnouncements();
  const all = adm.anns || [];
  const flt = (sheet && sheet.annFilter) || "all";
  const list = all.filter(a => flt === "all" ? true : flt === "live" ? a.status === "published" : flt === "sched" ? a.status === "scheduled" : (a.status === "draft" || a.status === "archived"));
  const editing = !!ADM_DRAFT.id;
  const composing = editing || !!(sheet && sheet.annCompose);
  const busy = !!ds.busy;
  const imgPreview = ADM_DRAFT.image
    ? `<div class="adm-imgprev"><img alt="" src="${esc(ADM_DRAFT.image)}"><button class="btn small" data-act="admclearimg">Remove image</button></div>`
    : "";

  if (composing) {
    return `<div class="row"><button class="btn small" data-act="admbacknotifs">← All announcements</button></div>
    <div class="sec adm-form">
      <h3>${editing ? "Edit announcement" : "New announcement"}</h3>
      <p class="muted">Save as a draft, schedule for later, or publish immediately to players.</p>
      <div class="adm-group">
        <div class="adm-gtitle">Content</div>
        <div class="adm-two">
          <label class="adm-lbl">Category<select data-adm-sel="category">
            <option value="announcement"${ADM_DRAFT.category === "announcement" ? " selected" : ""}>Announcement</option>
            <option value="patch"${ADM_DRAFT.category === "patch" ? " selected" : ""}>Patch Notes</option>
            <option value="event"${ADM_DRAFT.category === "event" ? " selected" : ""}>Event</option>
            <option value="maintenance"${ADM_DRAFT.category === "maintenance" ? " selected" : ""}>Maintenance / Notice</option>
          </select></label>
          <label class="adm-lbl">Action button<select data-adm-sel="ctaTarget">
            <option value=""${!ADM_DRAFT.ctaTarget ? " selected" : ""}>None</option>
            <option value="tavern"${ADM_DRAFT.ctaTarget === "tavern" ? " selected" : ""}>Open Tavern</option>
            <option value="shop"${ADM_DRAFT.ctaTarget === "shop" ? " selected" : ""}>Open Shop</option>
            <option value="alli"${ADM_DRAFT.ctaTarget === "alli" ? " selected" : ""}>Open Allies</option>
            <option value="orders"${ADM_DRAFT.ctaTarget === "orders" ? " selected" : ""}>Open Orders</option>
            <option value="patch"${ADM_DRAFT.ctaTarget === "patch" ? " selected" : ""}>View Patch Notes</option>
          </select></label>
        </div>
        ${ADM_DRAFT.ctaTarget ? `<label class="adm-lbl">Button label (optional)<input type="text" maxlength="40" data-adm-input="ctaLabel" placeholder="e.g. Visit the Tavern" value="${esc(ADM_DRAFT.ctaLabel)}"></label>` : ""}
        <label class="adm-lbl">Title<input type="text" maxlength="120" data-adm-input="title" placeholder="e.g. Daily Siege Update!" value="${esc(ADM_DRAFT.title)}"></label>
        <label class="adm-lbl">Subtitle (optional)<input type="text" maxlength="160" data-adm-input="sub" placeholder="e.g. Balance changes &amp; bug fixes" value="${esc(ADM_DRAFT.sub)}"></label>
        <label class="adm-lbl">Message<textarea rows="5" maxlength="4000" data-adm-input="body" placeholder="Write or paste your update here...&#10;- Bullet point 1&#10;- Bullet point 2">${esc(ADM_DRAFT.body)}</textarea></label>
        <div class="adm-imgrow">
          <label class="btn small wood adm-filebtn">Upload image<input id="adm-img-file" type="file" accept="image/*" hidden></label>
          <input type="text" class="adm-urlin" data-adm-input="image" placeholder="…or paste https:// image URL" value="${ADM_DRAFT.image && ADM_DRAFT.image.startsWith("https://") ? esc(ADM_DRAFT.image) : ""}">
        </div>
        ${imgPreview}
      </div>
      <div class="adm-group">
        <div class="adm-gtitle">Delivery &amp; Push</div>
        <label class="adm-chk"><input type="checkbox" data-adm-check="showPopup" ${ADM_DRAFT.showPopup ? "checked" : ""}><span>Show as in-game popup on next open</span></label>
        <label class="adm-chk"><input type="checkbox" data-adm-check="inPatchNotes" ${ADM_DRAFT.inPatchNotes ? "checked" : ""}><span>Keep in Patch Notes</span></label>
        <label class="adm-chk"><input type="checkbox" data-adm-check="pinned" ${ADM_DRAFT.pinned ? "checked" : ""}><span>Pin to top of Patch Notes</span></label>
        <label class="adm-chk"><input type="checkbox" data-adm-check="sendPush" ${ADM_DRAFT.sendPush ? "checked" : ""}><span>Send push notification${ADM_DRAFT.publishAt ? " (at scheduled time)" : ""}</span></label>
        ${editing ? `<label class="adm-chk"><input type="checkbox" data-adm-check="reannounce" ${ADM_DRAFT.reannounce ? "checked" : ""}><span>Re-show popup to players who dismissed it</span></label>` : ""}
        ${ADM_DRAFT.sendPush ? `<label class="adm-lbl">Custom push snippet (optional)<input type="text" maxlength="240" data-adm-input="pushBody" placeholder="Defaults to first lines of message" value="${esc(ADM_DRAFT.pushBody)}"></label>` : ""}
      </div>
      <div class="adm-group">
        <div class="adm-gtitle">Schedule (optional)</div>
        <div class="adm-two">
          <label class="adm-lbl">Publish at<input type="datetime-local" data-adm-input="publishAt" value="${esc(ADM_DRAFT.publishAt)}"></label>
          <label class="adm-lbl">Popup expires at<input type="datetime-local" data-adm-input="expiresAt" value="${esc(ADM_DRAFT.expiresAt)}"></label>
        </div>
      </div>
      <div class="row adm-aacts">
        <button class="btn small" data-act="admpreviewann">Preview</button>
        <button class="btn small wood" data-act="admsaveann" data-v="draft" ${busy ? "disabled" : ""}>Save Draft</button>
        ${ADM_DRAFT.publishAt ? `<button class="btn small wax" data-act="admsaveann" data-v="schedule" ${busy ? "disabled" : ""}>${ds.busy === "admann" ? "Saving…" : "Schedule"}</button>` : `<button class="btn small wax" data-act="admsaveann" data-v="publish" ${busy ? "disabled" : ""}>${ds.busy === "admann" ? "Saving…" : editing ? "Save & Publish" : ADM_DRAFT.sendPush ? "Publish & Push" : "Publish Now"}</button>`}
        <button class="btn small" data-act="admcancelann">Cancel</button>
      </div>
    </div>`;
  }

  const statusTag = a => {
    if (a.status === "published") return `<span class="adm-tag ok">Live</span>`;
    if (a.status === "scheduled") return `<span class="adm-tag pend">Scheduled</span>`;
    if (a.status === "archived") return `<span class="adm-tag left">Hidden</span>`;
    return `<span class="adm-tag">Draft</span>`;
  };

  const cardHTML = a => {
    const delArm = sheet && sheet.delAnnArm === a.id;
    const pushArm = sheet && sheet.pushAnnArm === a.id;
    const catLbl = (typeof ANN_CAT_LABEL === "object" && ANN_CAT_LABEL[a.category]) || "Announcement";
    const schedLine = a.status === "scheduled" && a.publishAt ? ` · Live ${admDateTime(a.publishAt)}${a.pendingPush ? " (+push)" : ""}` : "";
    const expLine = a.expiresAt ? ` · Expires ${admDateTime(a.expiresAt)}` : "";
    return `<div class="adm-acard${a.status === "published" ? "" : " dim"}">
      <div class="adm-atop">
        ${a.image ? `<img class="adm-thumb" alt="" src="${esc(a.image)}">` : ""}
        <div class="adm-amain">
          <b>${a.pinned ? "📌 " : ""}${esc(a.title)} ${statusTag(a)} <span class="adm-tag">${esc(catLbl)}</span></b>
          ${a.sub ? `<div class="adm-wsub">${esc(a.sub)}</div>` : ""}
          <div class="adm-wsub">Created ${admDate(a.createdAt)}${schedLine}${expLine}${a.pushSentAt ? ` · Push ${admDate(a.pushSentAt)} (${a.pushSentCount || 0})` : ""}</div>
        </div>
      </div>
      <div class="row adm-aacts">
        <button class="btn small wood" data-act="admeditann" data-v="${esc(a.id)}">Edit</button>
        <button class="btn small" data-act="admpreviewann" data-v="${esc(a.id)}">Preview</button>
        <button class="btn small" data-act="admtoggleann" data-v="${esc(a.id)}" ${busy ? "disabled" : ""}>${a.status === "published" ? "Hide" : "Publish"}</button>
      </div>
      <div class="row adm-aacts adm-aacts-sec">
        <button class="btn small" data-act="admdupann" data-v="${esc(a.id)}">Duplicate</button>
        <button class="btn small ${pushArm ? "wax" : ""}" data-act="admpushann" data-v="${esc(a.id)}" ${busy ? "disabled" : ""}>${pushArm ? "Confirm push" : "Send Push"}</button>
        <button class="btn small ${delArm ? "wax" : ""}" data-act="admdelann" data-v="${esc(a.id)}" ${busy ? "disabled" : ""}>${delArm ? "Confirm delete" : "Delete"}</button>
      </div>
    </div>`;
  };

  const fBtn = (k, lbl) => `<button class="btn small ${flt === k ? "wax" : ""}" data-act="admfilter" data-v="${k}">${lbl}</button>`;

  return `<div class="sec">
    <div class="spread">
      <h3>Announcements (${list.length})</h3>
      <div class="row">
        <button class="btn small wax" data-act="admnewann">+ New</button>
        <button class="btn small wood" data-act="admrefreshanns" ${adm.annsLoading ? "disabled" : ""}>${adm.annsLoading ? "…" : "Refresh"}</button>
      </div>
    </div>
    <div class="row adm-aacts adm-filters">${fBtn("all", `All (${all.length})`)}${fBtn("live", `Live (${all.filter(a => a.status === "published").length})`)}${fBtn("sched", `Scheduled (${all.filter(a => a.status === "scheduled").length})`)}${fBtn("draft", `Drafts (${all.filter(a => a.status === "draft" || a.status === "archived").length})`)}</div>
    ${adm.annsError ? `<p class="muted">${esc(adm.annsError)}</p>` : ""}
    ${adm.annsLoading && !all.length ? `<p class="muted">Loading announcements…</p>` : ""}
    ${!adm.annsLoading && !list.length && !adm.annsError ? `<p class="muted">No announcements in this view.</p>` : ""}
    <div class="adm-alist">${list.map(cardHTML).join("")}</div>
  </div>`;
}
function admPracticeTab() {
  const c = !!(sheet && sheet.confirm);
  return `<div class="sec">
    <h3>Practice sandbox</h3>
    <p class="muted">Private bot sandbox for admin testing. Hidden from regular players.</p>
    <div class="menu3">
      <button class="btn wax big" data-act="testgo">Open practice mode<small>Practice game · day ${gameMode === "practice" ? DAY : practiceDay()} of 7</small></button>
      <button class="btn wood big" data-act="pvstart">Preview a new player's first run<small>Register → tutorial → hero → banner → Day 1</small></button>
      <button class="btn ${c ? "wax" : ""} small" data-act="newgame">${c ? "Tap again: restart practice from day 1" : "Restart practice from day 1"}</button>
    </div>
  </div>
  <div class="sec">
    <h3>Testing tools</h3>
    <div class="row">
      <button class="btn small" data-act="testnext">Skip to next day</button>
      <button class="btn small" data-act="lab">Balance lab</button>
      <button class="btn small" data-act="reset">Reset setup</button>
    </div>
  </div>`;
}

function adminSheet() {
  const ds = window.DS;
  if (!ds || !ds.isAdmin || !ds.isAdmin()) {
    return head(null, "Admin Portal", "Restricted") + `<div class="body"><p class="muted">Admin access is restricted to authorised accounts.</p><div class="row"><button class="btn small" data-act="open" data-v="wars">← Back</button></div></div>`;
  }
  const adm = ds.admin || {};

  // Detail view for a selected war
  if (sheet && sheet.warId) {
    const gid = sheet.warId;
    if (adm.detailId !== gid && !adm.detailLoading) {
      ds.adminLoadWar(gid);
    }
    if (adm.detailLoading || (adm.detailId !== gid && !adm.detailError)) {
      return head(null, "War details", "Loading…") + `<div class="body"><p class="muted">Loading war roster, stats, and player emails…</p><div class="row"><button class="btn small" data-act="admback">← All wars</button></div></div>`;
    }
    if (adm.detailError || !adm.detail) {
      return head(null, "War details", "Error") + `<div class="body"><p class="muted">${esc(adm.detailError || "Could not load war.")}</p><div class="row"><button class="btn small" data-act="admback">← All wars</button><button class="btn small wood" data-act="admwar" data-v="${esc(gid)}">Retry</button></div></div>`;
    }
    const { war: w, players, battles } = adm.detail;
    const code = w.inviteCode ? w.inviteCode.toUpperCase().replace(/^(.{4})(.{4})$/, "$1-$2") : "—";
    const active = players.filter(p => !p.left);
    const left = players.filter(p => p.left);
    const endArmed = sheet.endArm === gid, delArmed = sheet.delArm === gid;

    const playerRow = p => {
      const clsName = p.cls && CLASSES[p.cls] ? CLASSES[p.cls].name : (p.cls || "Unchosen");
      const tags = [
        p.isHost ? `<span class="adm-tag host">Host</span>` : "",
        p.bot ? `<span class="adm-tag bot">Bot</span>` : "",
        p.pending ? `<span class="adm-tag pend">Pending</span>` : "",
        p.left ? `<span class="adm-tag left">Left</span>` : "",
        !p.left && !p.bot && w.day > 0 ? (p.sealed ? `<span class="adm-tag ok">Sealed</span>` : `<span class="adm-tag">Open</span>`) : "",
      ].filter(Boolean).join(" ");
      return `<div class="adm-pcard${p.left ? " dim" : ""}">
        <div class="adm-phead">
          <span class="adm-rk">${p.rank != null ? "#" + p.rank : "—"}</span>
          <div class="adm-pwho">
            <b>${esc(p.name)}</b> ${tags}
            ${p.email ? `<div class="adm-email">${esc(p.email)}</div>` : (!p.bot ? `<div class="adm-email muted">No email on record</div>` : "")}
          </div>
          <div class="adm-ppts"><b>${p.points}</b><small>pts</small></div>
        </div>
        <div class="adm-pstats">
          <span>${esc(clsName)}</span>
          <span>${p.kills}/${p.deaths}/${p.assists} KDA</span>
          <span>${p.ukills} units</span>
          <span>${p.castles} castles</span>
          <span>${p.wins} win${p.wins === 1 ? "" : "s"}</span>
        </div>
      </div>`;
    };

    return head(null, `${w.hostName}'s war`, `War ${w.war} · ${w.status}`) + `<div class="body adm-body">
      <div class="row">
        <button class="btn small" data-act="admback">← All wars</button>
        <button class="btn small wood" data-act="admrefreshwar" data-v="${esc(gid)}">Refresh</button>
      </div>
      <div class="sec adm-meta">
        <h3>War overview</h3>
        <div class="adm-kv"><span>Host</span><b>${esc(w.hostName)}${w.hostEmail ? ` (${esc(w.hostEmail)})` : ""}</b></div>
        <div class="adm-kv"><span>Progress</span><b>War ${w.war} · ${esc(w.status)} · ${w.battlesCount} battle${w.battlesCount === 1 ? "" : "s"}</b></div>
        <div class="adm-kv"><span>Players</span><b>${w.humans} human${w.humans === 1 ? "" : "s"}, ${w.bots} bot${w.bots === 1 ? "" : "s"} (max ${w.maxPlayers})</b></div>
        <div class="adm-kv"><span>Schedule</span><b>${w.lockHour != null ? hourLabel(w.lockHour) : "—"} (${esc(w.tz)})</b></div>
        <div class="adm-kv"><span>War code</span><b>${esc(code)}</b></div>
        <div class="adm-kv"><span>Created / Last battle</span><b>${admDate(w.createdAt)} / ${admDate(w.resolvedAt)}</b></div>
        <div class="adm-kv"><span>Game ID</span><b class="adm-mono">${esc(w.id)}</b></div>
      </div>
      <div class="sec">
        <h3>Players (${active.length}${left.length ? ` · ${left.length} left` : ""})</h3>
        <div class="adm-plist">${players.length ? players.map(playerRow).join("") : `<p class="muted">No players yet.</p>`}</div>
      </div>
      ${battles.length ? `<div class="sec"><h3>Battles (${battles.length})</h3>
        <div class="adm-blist">${battles.slice().reverse().slice(0, 14).map(b => `<div class="adm-brow"><span>Day ${b.day || "?"} · ${esc(b.key)}</span><span>${b.winnerName ? esc(b.winnerName) + " won" : `${b.playersCount} lords`}</span></div>`).join("")}</div>
      </div>` : ""}
      <div class="sec">
        <h3>Admin actions</h3>
        <div class="row">
          <button class="btn small ${endArmed ? "wax" : "wood"}" data-act="admend" data-v="${esc(gid)}" ${ds.busy ? "disabled" : ""}>${endArmed ? "Tap again: end war now" : "End war early"}</button>
          <button class="btn small ${delArmed ? "wax" : ""}" data-act="admdel" data-v="${esc(gid)}" ${ds.busy ? "disabled" : ""}>${delArmed ? "Tap again: delete forever" : "Delete war"}</button>
        </div>
      </div>
    </div>`;
  }

  const tab = (sheet && sheet.tab) === "notifs" ? "notifs" : (sheet && sheet.tab) === "practice" ? "practice" : "wars";
  const tabsHTML = `<div class="adm-tabs"><button class="btn small ${tab === "wars" ? "wax" : "wood"}" data-act="admtab" data-v="wars">All Wars</button><button class="btn small ${tab === "notifs" ? "wax" : "wood"}" data-act="admtab" data-v="notifs">Notifications</button><button class="btn small ${tab === "practice" ? "wax" : "wood"}" data-act="admtab" data-v="practice">Practice</button></div>`;

  if (tab === "notifs") {
    return head(null, "Admin Portal", "Notification Manager") + `<div class="body adm-body">
      ${tabsHTML}
      ${admNotifsTab(ds, adm)}
      <div class="row"><button class="btn small" data-act="menuback">← Back</button></div>
    </div>`;
  }
  if (tab === "practice") {
    return head(null, "Admin Portal", "Practice & testing tools") + `<div class="body adm-body">
      ${tabsHTML}
      ${admPracticeTab()}
      <div class="row"><button class="btn small" data-act="menuback">← Back</button></div>
    </div>`;
  }

  // List view: all wars
  if (!adm.wars && !adm.loading && !adm.error) {
    ds.adminLoadWars();
  }
  const wars = adm.wars || [];
  const activeCount = wars.filter(w => w.day > 0).length;
  const totalHumans = wars.reduce((s, w) => s + (w.humans || 0), 0);

  return head(null, "Admin Portal", "All Daily Siege wars") + `<div class="body adm-body">
    ${tabsHTML}
    <div class="spread">
      <div class="adm-summary"><span><b>${wars.length}</b> wars</span><span><b>${activeCount}</b> active</span><span><b>${totalHumans}</b> seats</span></div>
      <button class="btn small wood" data-act="admrefresh" ${adm.loading ? "disabled" : ""}>${adm.loading ? "Loading…" : "Refresh"}</button>
    </div>
    ${adm.error ? `<div class="sec"><p class="muted">${esc(adm.error)}</p></div>` : ""}
    ${adm.loading && !wars.length ? `<div class="sec"><p class="muted">Loading all wars…</p></div>` : ""}
    ${!adm.loading && !wars.length && !adm.error ? `<div class="sec"><p class="muted">No wars found.</p></div>` : ""}
    <div class="adm-wlist">
      ${wars.map(w => `<div class="adm-wcard">
        <div class="adm-wmain">
          <b>${esc(w.hostName)}'s war <span class="adm-tag">War ${w.war}</span></b>
          <div class="adm-wsub">${esc(w.status)} · ${w.humans} human${w.humans === 1 ? "" : "s"}${w.bots ? `, ${w.bots} bot${w.bots === 1 ? "" : "s"}` : ""} · ${w.battlesCount} battle${w.battlesCount === 1 ? "" : "s"}</div>
          ${w.hostEmail ? `<div class="adm-email">${esc(w.hostEmail)}</div>` : ""}
          <div class="adm-wsub">Created ${admDate(w.createdAt)}${w.resolvedAt ? ` · Last battle ${admDate(w.resolvedAt)}` : ""}</div>
        </div>
        <button class="btn small wood" data-act="admwar" data-v="${esc(w.id)}">Inspect</button>
      </div>`).join("")}
    </div>
    <div class="row"><button class="btn small" data-act="menuback">← Back</button></div>
  </div>`;
}
