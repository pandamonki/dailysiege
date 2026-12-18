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

  // List view: all wars
  if (!adm.wars && !adm.loading && !adm.error) {
    ds.adminLoadWars();
  }
  const wars = adm.wars || [];
  const activeCount = wars.filter(w => w.day > 0).length;
  const totalHumans = wars.reduce((s, w) => s + (w.humans || 0), 0);

  return head(null, "Admin Portal", "All Daily Siege wars") + `<div class="body adm-body">
    <div class="sec">
      <h3>Broadcast push notification</h3>
      <p class="muted">Send a one-time announcement push to all subscribed devices: <b>"Jared's Tavern is now open!"</b></p>
      <div class="row"><button class="btn small ${sheet && sheet.pushArm ? "wax" : "wood"}" data-act="admtavernpush" ${ds.busy ? "disabled" : ""}>${ds.busy === "admpush" ? "Sending…" : sheet && sheet.pushArm ? "Tap again: send to all devices" : "Send Tavern Open push"}</button></div>
    </div>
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
    <div class="row"><button class="btn small" data-act="open" data-v="wars">← Back to Manage Wars</button></div>
  </div>`;
}
