// War council: rivals, alliances, strategy, orders, sealing

const clsName = c => (c ? CLASSES[c].name : "Class unknown");
function sideOf(r) { // where a rival sits relative to you, looking toward the centre
  const fy = CENTRE - CASTLE[0], fx = CENTRE - CASTLE[1], vy = r.pos[0] - CASTLE[0], vx = r.pos[1] - CASTLE[1];
  const cross = fx * vy - fy * vx, dot = (fx * vx + fy * vy) / ((Math.hypot(fx, fy) * Math.hypot(vx, vy)) || 1);
  return dot > .6 ? "ahead" : cross > 0 ? "right" : "left";
}
const prevDayKey = () => (isLive() ? addDays(liveClock().planDay, -1) : DAY - 1);
function incomingOffer(r) { // an invitation sent to me in the previous planning phase that is waiting for my answer
  let o = null;
  if (isLive()) { const now = latestPlan(r.live, liveClock().planDay, true), x = now && now.offers && now.offers[LIVE.uid]; if (x && x.day === prevDayKey()) o = x; }
  else { const x = (RIVAL_AI[r.id] && RIVAL_AI[r.id].offers || {}).you; if (x && DAY >= 2 && !(S.declined || {})[r.id]) o = x; }
  if (!o || carriedPartners().includes(r.id) || pactsEndToday()) return null;
  return { reply: (S.replies || {})[r.id] || null };
}
// alliances v2: when a lord invites my alliance, each of us must accept. What my ally has answered, as far as this device can know:
// a human's answer is shared on their public profile; a bot's follows its terms. "uninvited" means the inviter never asked them.
function offerFrom(r, toId) {
  if (isLive()) { const pl = latestPlan(r.live, liveClock().planDay, true), x = pl && pl.offers && pl.offers[toId]; return x && x.day === prevDayKey() ? x : null; }
  const x = ((RIVAL_AI[r.id] && RIVAL_AI[r.id].offers) || {})[toId]; return x && DAY >= 2 ? x : null;
}
function botTerms(pid, inviter) {
  if (!isLive()) return (((RIVAL_AI[pid] || {}).terms) || {})[inviter] || { mode: "accept" };
  const ck = liveClock(), ids = rosterFor(ck.week).map(p => p.uid), rkm = rankMap(ck.dayNo > 1 ? wStandings(LIVE, ck.week, addDays(ck.planDay, -1)) : {}, ids);
  return (wBotDiplomacy(pid, ck.planDay, ids, rkm, feudsBefore(ck.planDay, ck.week)).terms || {})[inviter] || { mode: "accept" };
}
function allyAnswer(pid, inviter) {
  const r = RIVALS.find(q => q.id === inviter), off = r && offerFrom(r, pid); if (!off) return "uninvited";
  if (!isLive() || (LIVE.players[pid] && LIVE.players[pid].bot)) { const t = botTerms(pid, inviter); return t.mode !== "refuse" ? "accept" : "reject"; }
  const p = LIVE.players[pid] || {}, day = liveClock().planDay, pub = p.allyReplies, st = p.state;
  const a = pub && pub.day === day ? (pub.r || {})[inviter] : st && st.day === day ? (st.replies || {})[inviter] : null;
  return a === "accept" || a === "reject" ? a : "pending";
}
// one line per ally of mine: their answer to inviter's invitation
function allyAnswersHTML(inviter) {
  if (!allyV2Now()) return ""; const me = allyLords().me, mates = allyGroup(me).filter(x => x !== me && x !== inviter); if (!mates.length) return "";
  const nm = id => esc((RIVALS.find(q => q.id === id) || {}).name || "Your ally"), col = id => (RIVALS.find(q => q.id === id) || {}).color || "#888";
  const mine = (S.replies || {})[inviter], lab = { accept: ["✓ Accepted", "ok"], reject: ["✗ Declined", "bad"], pending: ["Not answered yet", "wait"], uninvited: ["Not invited", "bad"] };
  const rows = [[me, mine === "accept" ? "accept" : mine === "reject" ? "reject" : "pending", true], ...mates.map(id => [id, allyAnswer(id, inviter), false])];
  const all = rows.every(x => x[1] === "accept"), out = rows.some(x => x[1] === "reject" || x[1] === "uninvited");
  return `<div class="aans"><small>Your alliance must all accept</small>${rows.map(([id, a, you]) => `<span class="aan ${lab[a][1]}">${crestMark(id, you ? MY_COLOR : col(id))}${you ? "You" : nm(id)}<b>${lab[a][0]}</b></span>`).join("")}
    <em>${all ? "Everyone has accepted: they join your alliance at tonight's battle." : out ? "They can't join today: everyone in your alliance must be invited and accept." : "They join only if everyone accepts before the battle."}</em></div>`;
}
const liveDipMode = () => !isLive() || !!(window.DS && typeof DS.diplomacy === "function");
const allyPairsWithLive = () => allyPairsNow().concat(livePactsNow().flatMap(p => p.pairs || []));
const openLiveProposals = () => liveDiplomacy().filter(d => d.type === "proposal" && d.status === "open");
function myPendingApprovals() { const me = allyLords().me; return openLiveProposals().filter(p => (p.visibleTo || []).includes(me) && !(p.approvals || {})[me]); }
function myOutgoingProposals() { const me = allyLords().me; return openLiveProposals().filter(p => p.createdBy === me || ((p.fromMembers || []).includes(me) && (p.approvals || {})[me])); }
const pendingInvites = () => (liveDipMode() ? myPendingApprovals() : RIVALS.map(r => ({ r, o: incomingOffer(r) })).filter(x => x.o && !x.o.reply));
const inviteDue = () => !liveDipMode() && !!S && !S.lobbyPrep && S.invSeen !== planDayKey() && pendingInvites().length > 0;
const MAX_INVITES = 2;
// Queue private departure notices behind the current sheet. Each event is
// acknowledged independently, even when the same lord leaves twice in a day.
function unseenDepartures() {
  if (!isLive() || !S || S.lobbyPrep || S.ob) return [];
  return liveDiplomacy().filter(d => d.type === "left" && d.partners.includes(LIVE.uid) && !(S.seenDepartures || []).includes(d.id));
}
function departedNotice(events) {
  const ids = [...new Set(events.map(d => d.leaver))];
  const row = id => { const r = RIVALS.find(x => x.id === id); return `<div class="invcard"><span>${crestMark(id, r ? r.color : "#888")}<b>${esc(r ? r.name : nameOf(id))}</b> left your alliance</span></div>`; };
  return ids.map(row).join("");
}
function partedSheet() {
  return head(null, "Alliance update", "During planning") + `<div class="body">${departedNotice(sheet.events)}
    <p class="muted">Check your targets and allies before orders lock. You can make a new alliance today.</p>
    <div class="row"><button class="btn wax" data-act="openorders" data-v="alli">Review allies</button></div></div>`;
}
function invitationDecision(id) {
  return `<div class="decision-footer">
    <button class="btn" data-act="ireply" data-k="${id}" data-v="reject" ${dis()}>Decline</button>
    <button class="btn wax" data-act="ireply" data-k="${id}" data-v="accept" ${dis()}>Accept</button></div>`;
}
function inviteSheet() {
  const list = pendingInvites();
  return head(null, "Alliance invitations", "Answer before tonight's battle") + `<div class="body">
    ${list.length ? list.map(({ r }) => `<div class="invcard"><div class="spread"><span>${crestMark(r.id, r.color)}<b>${esc(r.name)}</b> invites you to ally</span></div>
      ${allyV2Now() && allyGroup(r.id).length > 1 ? `<p class="muted">${esc(r.name)} is allied with ${allyGroup(r.id).filter(x => x !== r.id).map(x => esc((RIVALS.find(q => q.id === x) || {}).name || "a lord")).join(" and ")}. You join their alliance only if every member invites you and you accept them all.</p>` : ""}
      ${allyAnswersHTML(r.id)}${invitationDecision(r.id)}</div>`).join("") : `<p class="muted">All answered.</p>`}
    <div><button class="btn small" data-act="idismiss">Decide later</button></div></div>`;
}
function targetsHTML() {
  const row = (id, i, list) => { const r = RIVALS.find(x => x.id === id); if (!r) return "";
    return `<li class="tgt">${crestMark(r.id, r.color)}<span><b>${esc(r.name)}</b> <span class="muted">${sideOf(r)}${seeArmies() && r.cls ? " · " + clsName(r.cls) : ""}</span></span><span class="row">
      ${list === "hostile" ? `<button class="btn small" data-act="lup" data-k="${id}" aria-label="Attack sooner" ${dis(i === 0)}>▲</button><button class="btn small" data-act="ldown" data-k="${id}" aria-label="Attack later" ${dis(i === S.lists.hostile.length - 1)}>▼</button>` : ""}
      ${list !== "hostile" ? `<button class="btn small hostile" data-act="lmove" data-k="${id}" data-v="hostile" ${dis()}>Hostile</button>` : ""}
      ${list !== "neutral" ? `<button class="btn small" data-act="lmove" data-k="${id}" data-v="neutral" ${dis()}>Neutral</button>` : ""}
</span></li>`; };
  const sides = ["left", "ahead", "right"].map(sd => [sd, RIVALS.filter(r => sideOf(r) === sd).sort((a, b) => Math.hypot(a.pos[0] - CASTLE[0], a.pos[1] - CASTLE[1]) - Math.hypot(b.pos[0] - CASTLE[0], b.pos[1] - CASTLE[1]))[0]]).filter(([, r]) => r);
  return `<p class="muted">Your army marches on the first player in Hostile and fights anything that crosses its path on the way. When that castle falls it moves to the next. Neutral players are left alone unless they get in the way. With nobody hostile, your army still marches on the nearest castle.</p>
    ${sides.length ? `<div class="sec"><h3>Quick plans</h3><div class="sec">${sides.map(([sd, r]) => `<div class="spread"><span>${esc(r.name)}</span><button class="btn small wood" data-act="preset" data-v="${sd}" ${dis()} aria-label="Strike ${sd} · ${esc(r.name)}">Strike ${sd}</button></div>`).join("")}</div></div>` : ""}
    <div class="sec"><h3>Hostile · attack order</h3><ol class="tgts">${S.lists.hostile.map((id, i) => row(id, i, "hostile")).join("") || `<li class="muted">Nobody. Your army will pick the nearest castle.</li>`}</ol></div>
    <div class="sec"><h3>Neutral</h3><ol class="tgts">${S.lists.neutral.map((id, i) => row(id, i, "neutral")).join("") || `<li class="muted">Nobody.</li>`}</ol></div>
    <p class="muted">Tap one of your soldiers on the map to give it its own target.</p>`;
}
function uorderSheet(id) {
  const champ = id === "champ", u = champ ? null : findUnit(id), cur = S.uorders[id] || "army";
  const optsList = [["army", champ ? "Lead the army" : "Follow the army", "Marches on your attack order"],
    ...(champ ? [] : [["escort", "Escort the hero", "Stays close and fights beside your hero"]]),
    ...RIVALS.map(r => [r.id, `Attack ${r.name}`, `Heads for ${r.name} whatever the army does`])];
  return head(champ ? spriteURL("c-" + S.cls) : spriteURL(u.type), champ ? `${cls().name} Hero` : UNITS[u.type].name, "Orders for tonight") + `<div class="body">
    <div class="olist">${optsList.map(([k, l, dsc]) => `<button class="opt${cur === k ? " on" : ""}" data-act="uorder" data-k="${id}" data-v="${k}"><b>${esc(l)}</b><span>${esc(dsc)}</span></button>`).join("")}</div>
    <p class="muted">Whatever its orders, a soldier fights enemies it meets on the way and falls back to heal when hurt, as your stance says.</p></div>`;
}
function ensureDip() {
  if (!S) return;
  S.tree = cleanTree(S.tree);
  S.strategy = S.strategy || { mode: "list", heading: "castle" };
  S.gprio = cleanGprio(S.gprio); ensureGarrison();
  if (!S.prio || S.prio.length !== 5 || S.prio.some(x => !PRIORITY_OPTS.includes(x))) S.prio = PRIORITIES.slice(0, 5);
  S.lists = S.lists || { hostile: [], neutral: [], ally: [] }; S.offers = S.offers || {}; S.replies = S.replies || {}; S.declined = S.declined || {}; S.bids = S.bids || {}; S.mercHist = S.mercHist || {};
  S.lists.neutral = (S.lists.neutral || []).concat(S.lists.ally || []); S.lists.ally = []; S.terms = S.terms || {}; S.uorders = S.uorders || {}; S.diplo = S.diplo || {};
  S.castle = S.castle || 1; S.items = S.items || []; S.walls = S.walls || []; S.banner = S.banner || defaultBanner(); S.pairs = S.pairs || []; S.pactAct = S.pactAct || {}; S.pactMode = S.pactMode || {}; S.pactTaunt = S.pactTaunt || {}; S.xp = S.xp || 0;
  delete S.formation; // formation is always kept now (the toggle is gone)
  S.phase = S.phase || "muster"; if (STANCE_FIX[S.stance]) S.stance = STANCE_FIX[S.stance];
  S.rules = (S.rules || []).map(r => ({ if: r.if, then: r.then === "All units defend castle" ? "All units fall back to regroup" : r.then === "Switch to Defensive" ? "Switch to Cautious" : r.then }));
  const ids = RIVALS.map(r => r.id);
  ["hostile", "neutral", "ally"].forEach(k => { S.lists[k] = S.lists[k].filter((id, i, a) => (ids.includes(id) || (k === "hostile" && pickV1Now() && !!PICK_ROLES[id])) && a.indexOf(id) === i); }); // with pick-your-targets the attack list can hold general roles too
  const placed = new Set([...S.lists.hostile, ...S.lists.neutral, ...S.lists.ally]);
  const near = r => Math.round(Math.hypot(r.pos[0] - CASTLE[0], r.pos[1] - CASTLE[1]) * 1e6), tie = r => hash(botSeed(String(r.id)), CASTLE[0] * 100 + CASTLE[1], 29); // equally near rivals go in a fixed but fair order, not sign-up order
  RIVALS.slice().sort((a, b) => (near(a) - near(b)) || (tie(a) - tie(b))).forEach(r => {
    if (!placed.has(r.id)) S.lists[pickV1Now() ? "neutral" : "hostile"].push(r.id); // with pick-your-targets nobody is a target until chosen
    S.diplo[r.id] = S.diplo[r.id] || {}; S.diplo[r.id].clues = S.diplo[r.id].clues || [];
    S.terms[r.id] = S.terms[r.id] || { mode: "accept", bmode: "base" };
  });
  Object.keys(S.offers).forEach(id => { const o = S.offers[id]; if (!ids.includes(id) || !o || o.day == null) delete S.offers[id]; });
  Object.keys(S.replies).forEach(id => { if (!ids.includes(id)) delete S.replies[id]; });
  Object.keys(S.uorders).forEach(k => { const v = S.uorders[k]; if (!["army", "escort", "guard"].includes(v) && !ids.includes(v)) delete S.uorders[k]; });
  Object.keys(S.pactAct).forEach(id => { if (!ids.includes(id)) { delete S.pactAct[id]; delete S.pactMode[id]; delete S.pactTaunt[id]; } });
  syncBetrayTargets();
}
function syncBetrayTargets() {
  if (!S.lists) return;
  const locked = typeof betrayLockedTargets === "function" ? betrayLockedTargets() : [];
  const rest = (S.lists.hostile || []).filter(id => !locked.includes(id) && !allyShielded(id));
  S.lists.hostile = [...locked, ...rest].slice(0, pickMax());
  S.lists.neutral = (S.lists.neutral || []).filter(id => !locked.includes(id));
}
const reserved = (state = S) => (typeof bidsReserved === "function" ? bidsReserved(state) : 0) + (typeof betsReserved === "function" ? betsReserved(state) : 0);
const avail = () => S.gold - reserved();
const bucketOf = id => (S.lists.hostile.includes(id) ? "hostile" : (S.offers[id] || carriedPartners().includes(id)) ? "ally" : "neutral");
function rivalSheet(id) {
  ensureDip();
  const r = RIVALS.find(x => x.id === id), d = S.diplo[id];
  const live = isLive(), seen = live ? r.seen : (seeArmies() ? { cls: r.cls } : null);
  let intel = "";
  if (!seeArmies()) intel = `<p class="muted">It's day 1: all you know is where their castle stands. After tonight's battle you'll see what they fielded.</p>`;
  else if (live && r.seen) {
    const g = r.seen.gear || {}, items = GEAR_SLOTS.map(([gk]) => g[gk] ? GEAR[gk][g[gk] - 1].name : null).filter(Boolean);
    const units = (r.seen.pieces || []).filter(p => p.kind === "unit");
    intel = `<p class="muted">After the last battle · Level ${r.seen.level}</p><div class="iabl"><span>${clsName(r.seen.cls)}</span>${items.map(n => `<span>${esc(n)}</span>`).join("")}${units.map(u => `<span>${esc(UNITS[u.type].name)}${unitUpStars(unitUpTier(r.seen.unitUp, u.type))}</span>`).join("")}${!items.length && !units.length ? `<span class="off">No gear or soldiers</span>` : ""}</div>`;
  } else if (live) intel = `<p class="muted">They didn't fight yesterday, so there's nothing to see yet.</p>`;
  else intel = `<p class="muted">Their soldiers from yesterday are shown around their castle.</p>`;
  const b = bucketOf(id);
  const sh = scoutHintsHTML(id, scoutContext(), 4);
  return head(seen && seen.cls ? spriteURL("c-" + seen.cls, r.color) : null, `${r.name}'s Castle`, `${seen && seen.cls ? clsName(seen.cls) : "Class unknown"} · seems <span class="trust t-${r.trust}">${r.trust === "Unknown" ? "hard to read" : r.trust}</span> toward you`) + `<div class="body">
    <div class="sec"><h3>What you know</h3>${sh ? `<div class="shints">${sh}</div>` : ""}${intel}${rivalHeroData(r) ? `<div class="row"><button class="btn small wood" data-act="rhero" data-v="${esc(r.id)}" data-k="abilities">Hero skills</button><button class="btn small wood" data-act="rhero" data-v="${esc(r.id)}" data-k="items">Hero items</button></div>` : ""}</div>
    <div class="sec"><h3>Tonight</h3><div class="rvlist">${rivalRow(r, true)}</div></div></div>`;
}
// Only the sender and the invited ally can read a private backing request.
function backingInvites() {
  const me = isLive() ? LIVE.uid : "you";
  return liveDiplomacy().filter(d => d.type === "backing" && (d.inviter === me ||
    (d.partner === me && !(d.status === "open" && S?.ignoredBacking?.includes(d.id)))));
}
const pendingBacking = () => backingInvites().filter(d => d.partner === (isLive() ? LIVE.uid : "you") && d.status === "open");
function backingCards() {
  const me = isLive() ? LIVE.uid : "you", invites = backingInvites();
  const nm = id => esc(RIVALS.find(r => r.id === id)?.name || "an ally");
  const busy = isLive() && (DS_BUSY() || LIVE.readOnly);
  const committed = invites.some(d => d.status === "accepted" || (d.status === "open" && d.inviter === me));
  return invites.map(d => {
    const mine = d.inviter === me, ally = mine ? d.partner : d.inviter;
    if (d.status !== "open" && d.status !== "accepted") return "";
    const incoming = !mine && d.status === "open", target = nm(d.target), name = nm(ally);
    const title = incoming ? `${name} plans to betray ${target}. Want to join?` :
      d.status === "open" ? `Waiting for ${name} to back your betrayal of ${target}.` :
      mine ? `${name} stays your ally if you betray ${target}.` :
      `${name} stays your ally if they betray ${target}.`;
    const conflict = !mine && betrayLockedTargets().includes(ally);
    const note = conflict ? "Your betrayal against them conflicts with this agreement." :
      incoming && committed ? "Withdraw your other invitation or agreement first." :
      mine && (betrayLockedTargets().length !== 1 || !betrayLockedTargets().includes(d.target)) ? "Your current plan doesn’t match this invitation. Only sealed orders count." : "";
    const button = (action, label, primary = false) => `<button class="btn small${primary ? " wax" : ""}" data-act="backreply" data-v="${action}" data-k="${esc(d.id)}"${busy || (primary && (committed || conflict)) ? " disabled" : ""}>${label}</button>`;
    return `<div class="sec tight"><h3>Private invitation</h3><div class="invcard"><b>${title}</b>
      ${incoming ? `<p class="muted">No attack needed. Ignoring won’t notify ${name}.</p>` : ""}
      ${note ? `<p class="muted">${note}</p>` : ""}
      <div class="optrow">${incoming ? button("ignoreBacking", "Ignore") + button("acceptBacking", "Stay allied", true) : button("withdrawBacking", d.status === "accepted" ? "End agreement" : "Withdraw invite")}</div>
    </div></div>`;
  }).join("");
}
function backingOffer(target, partners, nm, busy) {
  if (partners.length !== 2) return "";
  const partner = partners.find(id => id !== target), me = isLive() ? LIVE.uid : "you";
  if (backingInvites().some(d => d.status === "accepted" || (d.inviter === me && d.status === "open"))) return "";
  return `<div class="invcard"><b>Stay allied with ${nm(partner)} when you betray ${nm(target)}?</b>
    <p class="muted">Your invite is private. No attack needed from ${nm(partner)}.</p>
    <div class="optrow"><button class="btn small wax" data-act="backinvite" data-v="${esc(target)}" data-k="${esc(partner)}"${busy}>Invite ${nm(partner)}</button></div></div>`;
}
function pactHTML() {
  const ids = carriedPartners(), partners = currentPartners();
  if (!partners.length) return "";
  const nm = id => esc((RIVALS.find(r => r.id === id) || {}).name || "an ally");
  ensureDip();
  const lockedNote = S.locked && ids.length ? `<p class="muted">Draft new orders to change a betrayal. Leaving takes effect even with sealed orders.</p>` : "";
  const bIds = ids.filter(id => S.pactAct[id] === "betray");
  const busy = isLive() && (DS_BUSY() || LIVE.readOnly) ? " disabled" : "";
  const leave = `<button class="btn small" data-act="pleave"${busy}>Leave alliance</button>`;
  const confirm = S.pactAsk === partners.join("|") ? `<div class="warnbox"><b class="wt">Leave now?</b>
    <p class="muted">${isLive() ? (partners.length > 1 ? "Your allies will be notified. " : "Your ally will be notified. ") : ""}You can join another alliance immediately.</p>
    <div class="decision-footer"><button class="btn" data-act="pactno">Cancel</button><button class="btn wax" data-act="pleaveyes"${busy}>Leave now</button></div></div>` : "";
  if (!bIds.length) {
    return `<div class="sec"><h3>Your alliance</h3>${lockedNote}<div class="pact">
      <b>Allied with ${partners.map(nm).join(" &amp; ")}</b>
      <div class="optrow">${leave}
        ${ids.length ? `<button class="btn small wax" data-act="pbetrayopen" ${dis()}>Betray alliance</button>` : ""}
      </div>${confirm}
    </div></div>`;
  }
  const isBoth = ids.length >= 2 && bIds.length >= 2;
  const tid = bIds[0];
  const mode = isBoth ? "base" : (S.pactMode[tid] || "base");
  const tauntKey = isBoth ? "both" : tid;
  const curTaunt = isBoth ? (ids.map(id => (S.pactTaunt || {})[id]).find(Boolean) || "") : ((S.pactTaunt || {})[tid] || "");
  return `<div class="sec"><h3>Betray alliance</h3>${lockedNote}<div class="pact all">
    <div class="spread"><b>Plan betrayal</b><button class="btn small" data-act="pbetraycancel" ${dis()}>Cancel betrayal</button></div>
    <div class="optrow">${leave}</div>${confirm}
    ${ids.length >= 2 ? `<div><small class="muted">Who to betray</small><div class="optrow">
      ${ids.map(id => `<button class="btn small${!isBoth && tid === id ? " on" : ""}" data-act="pbtgt" data-v="${id}" ${dis()}>${nm(id)}</button>`).join("")}
      <button class="btn small${isBoth ? " on" : ""}" data-act="pbtgt" data-v="both" ${dis()}>Both</button>
    </div></div>` : `<p class="muted">Target: <b>${nm(tid)}</b></p>`}
    ${isBoth ? "" : backingOffer(tid, partners, nm, busy)}
    ${isBoth
      ? `<p class="muted">Plant bombs at both castles and detonate them together.</p>`
      : `<div><small class="muted">Method</small><div class="optrow">${BETRAY_MODES.map(([mk, ml]) => `<button class="btn small${mode === mk ? " on" : ""}" data-act="pmode" data-v="${mk}" data-k="${tid}" ${dis()}>${ml}</button>`).join("")}</div>
         <p class="muted">${mode === "hero" ? "Ambush their hero for 50% max HP, then hunt them down." : "Bomb their castle for 50% max HP, then attack."}</p></div>`}
    <div><small class="muted">Betrayal timing</small><div class="optrow">${BETRAY_TIMES.map(sec => `<button class="btn small${normBetrayTime(S.pactTime) === sec ? " on" : ""}" data-act="ptime" data-v="${sec}" ${dis()}>${sec}s</button>`).join("")}</div></div>
    <div class="warnbox"><b class="wt">Timing warning</b><p class="muted">If the battle ends or your target's castle falls before ${normBetrayTime(S.pactTime)}s, the betrayal will fail to trigger — your target will still be notified at the end of the match, you will be branded a Traitor, and you will be cast out of the alliance.</p></div>
    <label class="inline">Betrayal taunt<input type="text" maxlength="60" data-act="ptaunt" data-k="${tauntKey}" placeholder="${esc(DEFAULT_BETRAY_TAUNT)}" value="${esc(curTaunt)}" ${dis()}></label>
  </div></div>`;
}
function diplomacySection(R) {
  const D = R.dip; if (!D) return ""; const N = q => esc((R.names && R.names[q]) || "Someone"), li = [];
  D.offers.forEach(o => li.push(`<li>✉ <b>${N(o.pid)}</b> invited you to ally. ${o.accepted ? `<span class="ok">You allied.</span>` : `<span class="muted">You declined, or the alliance could not form.</span>`}</li>`));
  D.broke.forEach(o => li.push(`<li>✂ <b>${N(o.pid)}</b> broke their pact with you.</li>`));
  D.bets.forEach(o => li.push(o.failed
    ? `<li class="bad">🗡 <b>${N(o.pid)}</b> plotted to betray you at ${o.at || fmt(o.t)}s, but the battle ended before they could strike. They have been branded a Traitor and cast out of the alliance.</li>`
    : `<li class="bad">🗡 <b>${N(o.pid)}</b> betrayed you at ${fmt(o.t)} and ${o.bmode === "hero" ? "backstabbed your hero" : "blew up your keep"}.</li>`));
  return `<div class="sec dipsec"><h3>Diplomacy</h3>${li.length ? `<ul class="pacts">${li.join("")}</ul>` : `<p class="muted">Nobody reached out, broke faith or betrayed you today.</p>`}</div>`;
}
function councilHTML() {
  const live = isLive(), ck = live ? liveClock() : null, pts = live ? standings(ck.week) : {};
  const lords = RIVALS.slice().sort((a, b) => (pts[b.id] || 0) - (pts[a.id] || 0));
  const battles = live ? Object.keys(LIVE.battles).filter(k => LIVE.battles[k].week === ck.week).sort() : [];
  return `
    <p class="muted">Scores and battle history are in the Leaderboard and Battle report (top bar).</p>
    <div class="sec"><h3>Rivals</h3>${lords.map(r => `<button class="lord" data-act="open" data-v="rival" data-k="${r.id}">${crestMark(r.id, r.color)}<span><b>${esc(r.name)}</b> · ${seeArmies() ? clsName(r.cls) : "Class unknown"}</span><span class="trust t-${r.trust}">${bucketOf(r.id) === "ally" ? "Seeking alliance" : bucketOf(r.id) === "hostile" ? "Hostile" : "Neutral"}</span></button>`).join("") || `<p class="muted">No rivals yet.</p>`}</div>
    <div><button class="btn" data-act="open" data-v="game">${live ? "Current war" : "Play with friends"}</button></div>`;
}
function councilSheet() { sheet.tab = sheet.tab || "council"; return ordersSheet(); }
function inviteStatus(r) {
  const o = S.offers[r.id], today = planDayKey(); if (!o) return "";
  return o.day === today ? "Invitation drafted. Goes out tonight" : "Invitation pending. Awaiting their answer";
}
function rivalRow(r, open) {
  const b = bucketOf(r.id), rank = S.lists.hostile.indexOf(r.id) + 1, inc = incomingOffer(r), allied = carriedPartners().includes(r.id) && !pactsEndToday();
  const status = allied ? "Allied" : S.offers[r.id] ? inviteStatus(r) : (b === "hostile" ? (rank === 1 ? "Main target" : `Attack #${rank}`) : "Left alone unless in the way")
    + (inc ? ` · invited you${inc.reply ? ` (${inc.reply === "accept" ? "you accepted" : "you declined"})` : ", answer pending"}` : "");
  const tags = typeof lordTagsHTML === "function" ? lordTagsHTML(r.id) : "";
  return `<div class="rv${open ? " open" : ""}">
    <button class="rvn" data-act="rvopen" data-v="${r.id}">${crestMark(r.id, r.color)}<span><b>${esc(r.name)}${tags}</b><small>${esc(status)}</small></span></button>
    <div class="rvseg"><button class="${b === "hostile" ? "on hostile" : ""}" data-act="rvset" data-k="${r.id}" data-v="hostile" ${dis()}>${b === "hostile" ? `Attack ${rank}` : "Attack"}</button><button class="${b === "neutral" ? "on" : ""}" data-act="rvset" data-k="${r.id}" data-v="neutral" ${dis()}>Ignore</button>${allied || S.offers[r.id] ? "" : `<button class="ally" data-act="invite" data-k="${r.id}" ${dis()}>Invite</button>`}</div>
  </div>`;
}

const TMODES = [["list", "My own list", "Attack the lords you order below, top to bottom."], ["highest", "Highest ranked", "Go after whoever leads the leaderboard."], ["lowest", "Lowest ranked", "Pick on the lord in last place."],
  ["above", "One rank above me", "Chase the lord just ahead of you on the board."], ["below", "One rank below me", "Squash the lord just behind you."], ["toplevel", "Highest level hero", "Hunt the most experienced hero."],
  ["weakhero", "Weakest hero", "Hunt the hero with the least health."], ["weakcastle", "Weakest castle", "The castle with the least health when the battle starts."], ["closest", "Closest castle", "Whoever sits nearest to your castle."]];
const HEADINGS = [["hero", "Hero", "Marches straight at their hero"], ["castle", "Castle", "Marches straight at their castle"], ["near", "Nearest", "Marches at whatever of theirs is closest"], ["centre", "Battleground", "Marches to the central hill and contests it"]];
// the order your army will go after lords while it isn't in a fight (a client-side preview of what the sim decides)
function previewOrder() {
  const st = S.strategy, ids = RIVALS.map(r => r.id).filter(id => S.lists.hostile.includes(id)); if (st.mode === "list") return S.lists.hostile.slice();
  const rk = boardRanks();
  const me = isLive() ? LIVE.uid : "you", R = id => (rk[id] != null ? rk[id] : RIVALS.findIndex(r => r.id === id) + 2), mine = rk[me] != null ? rk[me] : 1, rv = id => RIVALS.find(r => r.id === id), dist = id => Math.hypot(rv(id).pos[0] - CASTLE[0], rv(id).pos[1] - CASTLE[1]);
  const key = { highest: R, lowest: id => -R(id), above: id => Math.abs(R(id) - (mine - 1)) + (R(id) < mine ? 0 : .5), below: id => Math.abs(R(id) - (mine + 1)) + (R(id) > mine ? 0 : .5), toplevel: id => -(rv(id).level || DAY),
    weakhero: id => (CHAMP[rv(id).cls] || CHAMP.warrior).hp * (1 + .08 * ((rv(id).level || DAY) - 1)), weakcastle: id => rv(id).ctier || 1, closest: dist }[st.mode];
  return ids.sort((a, b) => key(a) - key(b));
}
// Pick your targets (PICK_V1): one to three targets a day (at least TARGETS_NEED), in order. Once they have fallen, the army goes for the lord just above on the board.
const TARGETS_NEED = () => 1; // at least one target before sealing; up to pickMax()
const pickMax = () => PICK_MAX; // up to three targets, in order (with zones, the Front goes for the first still standing, then the next)
const targetsReady = () => !pickV1Now() || (S.lists.hostile.length >= TARGETS_NEED() && (!zoneV1Now() || S.tgtOk !== false)); // zones v1: carried-over targets need today's confirm
const ROLE_ICON = { "@hill": "deployed", "@weakcastle": "castle1", "@leader": "board", "@above": "roster", "@nearcastle": "base", "@neararmy": "army" }; // pictures in icons/ui
const roleIco = k => (ROLE_ICON[k] ? `<img alt="" src="icons/ui/${ROLE_ICON[k]}.webp">` : "◎");
const tgtName = id => { const r = RIVALS.find(x => x.id === id); return r ? r.name : PICK_ROLES[id] || ""; };
const tgtMark = id => { const r = RIVALS.find(x => x.id === id); return r ? crestMark(r.id, r.color) : `<i class="rico">${roleIco(id)}</i>`; };
// the three target slots: filled ones can be dragged into order or cleared; empty ones say what to do
function targetSlotsHTML() {
  const hostile = S.lists.hostile, locked = typeof betrayLockedTargets === "function" ? betrayLockedTargets() : [], tags = id => (typeof lordTagsHTML === "function" ? lordTagsHTML(id) : "");
  return `<ol class="tslots" id="tgtlist">${[0, 1, 2].slice(0, pickMax()).map(i => { const id = hostile[i];
    if (id && tgtName(id)) {
      const isLk = locked.includes(id);
      if (isLk) return `<li class="tgt tslot on locked" data-k="${id}"><span class="lock" title="Locked to betrayal target">🔒</span><span class="ord">${i + 1}</span>${tgtMark(id)}<span class="tnm"><b>${esc(tgtName(id))}${tags(id)}</b><small>betrayal</small></span><button class="btn small" data-act="sealgo" data-v="alliances" aria-label="Manage betrayal in Alliances">Allies</button></li>`;
      return `<li class="tgt tslot on" data-k="${id}"><span class="grip" aria-label="Drag to reorder">⠿</span><span class="ord">${i + 1}</span>${tgtMark(id)}<span class="tnm"><b>${esc(tgtName(id))}${PICK_ROLES[id] ? "" : tags(id)}</b>${PICK_ROLES[id] ? `<small>role</small>` : ""}</span><button class="tx" data-act="lmove" data-v="neutral" data-k="${id}" aria-label="Stop attacking ${esc(tgtName(id))}" ${dis()}>✕</button></li>`;
    }
    return `<li class="tslot empty"><span class="ord">${i + 1}</span><span class="tnm">${i === hostile.length ? (i === 0 ? "<b>Pick your first target</b>" : "<b>Pick your next target</b>") : ""}</span><small class="req">${i < TARGETS_NEED() ? "required" : "optional"}</small></li>`; }).join("")}</ol>`;
}
// Scouting hints from yesterday's public battle and map seat geometry (never leaks today's orders)
function scoutContext() {
  const live = isLive(), me = live ? LIVE.uid : "you";
  let b = null;
  try {
    if (live) { const ck = liveClock(), k = Object.keys(LIVE.battles || {}).filter(x => LIVE.battles[x].week === ck.week).sort().pop(); b = k ? LIVE.battles[k] : null; }
    else b = S && S.pHist && S.pHist["day" + (DAY - 1)] || null;
  } catch (e) { b = null; }
  const results = (b && b.results) || [], plans = endOfDayBuilds(b) || [];
  const myRes = results.find(x => x.pid === me) || null, planBy = {};
  plans.forEach(p => { if (p && p.pid) planBy[p.pid] = p; });
  const nbrs = new Set();
  try {
    if (typeof sideNeighbours === "function" && typeof CASTLE !== "undefined" && CASTLE && RIVALS.length) {
      const cs = [CASTLE, ...RIVALS.map(r => r.pos)];
      sideNeighbours(cs, 0, typeof N === "number" ? N : 17).forEach(k => { if (k > 0 && RIVALS[k - 1]) nbrs.add(RIVALS[k - 1].id); });
    }
  } catch (e) {}
  return { me, myRes, planBy, nbrs };
}
function scoutHintsFor(id, ctx) {
  const c = ctx || scoutContext(), out = [], rv = RIVALS.find(r => r.id === id), pl = c.planBy[id] || (rv && rv.seen) || null;
  if (c.myRes && c.myRes.fellBy === id) out.push({ cls: "foe", label: "Razed you", title: "Destroyed your castle in yesterday's battle" });
  else if (pl && Array.isArray(pl.targets) && pl.targets[0] === c.me) out.push({ cls: "foe", label: "Hit you", title: "Targeted you first in yesterday's battle" });
  if (pl && seeArmies()) {
    const pcs = pl.pieces || [], fieldU = pcs.filter(p => p.kind === "unit"), waveU = (pl.waves || []).flatMap(w => (w && w.units) || []), allU = fieldU.concat(waveU);
    const towers = pcs.filter(p => p.kind === "tower").length, walls = pcs.filter(p => p.kind === "wall").length, traps = pcs.filter(p => p.kind === "trap").length;
    const siegeN = allU.filter(u => u.type === "ram" || u.type === "catapult" || u.type === "cart" || u.type === "raider").length;
    const itemsN = (pl.items || []).length, fp = pl.front || pl.armyPlan || "";
    if (siegeN >= 1 || fp === "siege") out.push({ cls: "build", label: "Siege", title: "Fielded siege units or a Siege plan yesterday" });
    else if (towers >= 2 || (towers >= 1 && walls >= 3) || traps >= 3) out.push({ cls: "build", label: "Fortress", title: "Built heavy castle defences yesterday" });
    else if (fp === "hill" || (Array.isArray(pl.targets) && pl.targets.includes("@hill"))) out.push({ cls: "build", label: "Hill", title: "Contested the central hill yesterday" });
    else if (fp === "hunt" || (itemsN >= 3 && allU.length <= 4)) out.push({ cls: "build", label: "Hero carry", title: "Focused heavily on their hero yesterday" });
    else if (allU.length >= 6) out.push({ cls: "build", label: "Swarm", title: `Fielded ${allU.length} soldiers yesterday` });
    else if (towers >= 1 || walls >= 3) out.push({ cls: "build", label: "Fortified", title: "Built walls or towers yesterday" });
  }
  if (c.nbrs.has(id)) out.push({ cls: "flank", label: "Neighbour", title: "Direct neighbour: your Front marches straight along the flank" });
  return out;
}
function scoutHintsHTML(id, ctx, max = 2) {
  return scoutHintsFor(id, ctx).slice(0, max).map(h => `<span class="shint ${h.cls}" title="${esc(h.title)}">${esc(h.label)}</span>`).join("");
}
// the board as it stands: rank, points and a target button for every lord (used on the Strategy tab and the seal screen)
function targetBoardHTML(compact) {
  const rows = rankedRows(), hostile = S.lists.hostile, locked = typeof betrayLockedTargets === "function" ? betrayLockedTargets() : [], full = hostile.length >= pickMax(), bty = bountyMap(), pb = typeof activeBounties === "function" ? activeBounties() : {}, bron = typeof weekBronson === "function" ? weekBronson(rows) : null, tags = id => (typeof lordTagsHTML === "function" ? lordTagsHTML(id, { bronson: bron }) : ""), sc = scoutContext();
  return `<div class="tboard${compact ? " compact" : ""}">${rows.map((r, i) => { const n = hostile.indexOf(r.id) + 1, isLk = locked.includes(r.id), sh = r.me ? "" : scoutHintsHTML(r.id, sc, compact ? 1 : 2), pbg = pb[r.id] || 0;
    return `<div class="tbr${r.me ? " me" : ""}${n ? " on" : ""}"><span class="rk">${i + 1}</span>${crestMark(r.id, r.color, "bcrest", r.banner)}<span class="nm"><b>${esc(r.me ? "You" : r.name)}</b>${tags(r.id)}${r.cls && !compact ? `<small>${esc(CLASSES[r.cls].name)}</small>` : ""}${sh ? `<span class="shints">${sh}</span>` : ""}</span><span class="pt">${r.pts} pts</span><span class="tby r${bountyRank(r.id)}"${bty[r.id] || pbg ? ` title="Bounty: gold for razing their castle"` : ""}>${bty[r.id] ? `♛ +${bty[r.id]}g` : ""}${pbg ? `<span class="tby-pb">🎯 +${pbg}g</span>` : ""}</span>
      ${r.me ? `<span class="tbt self">—</span>` : isLk ? `<button class="tbt on" data-act="sealgo" data-v="alliances" aria-label="Locked to betrayal target: open Alliances">🔒 Target ${n}</button>` : !n && allyShielded(r.id) ? `<button class="tbt ally" data-act="sealgo" data-v="alliances" aria-label="${esc(r.name)} is your ally: open Alliances">${livePactPartners().includes(r.id) ? "🤝 Ally tonight" : "🤝 Ally"}</button>` : n ? `<button class="tbt on" data-act="lmove" data-v="neutral" data-k="${r.id}" ${dis()} aria-label="Stop attacking ${esc(r.name)}">Target ${n} ✕</button>` : `<button class="tbt" data-act="lmove" data-v="hostile" data-k="${r.id}" ${full ? "disabled" : dis()}>Target</button>`}</div>`; }).join("")}</div>`;
}
function isTwoSidesNow() {
  return currentWarModeId() === "twosides" || (typeof CURRENT_MAP_ID === "string" && CURRENT_MAP_ID === "twosides");
}
function defaultLaneForCastle(castle, size) {
  if (!castle || !size) return "mid";
  const r = castle[0];
  return r < size * 0.35 ? "top" : r > size * 0.65 ? "bot" : "mid";
}
function combatLaneHTML() {
  if (!isTwoSidesNow()) return "";
  const lane = ["top", "mid", "bot"].includes(S.strategy?.lane) ? S.strategy.lane : defaultLaneForCastle(CASTLE, N);
  const opts = [
    ["top", "Top lane", "North flank pass"],
    ["mid", "Mid lane", "Centre & The Hill"],
    ["bot", "Bottom lane", "South flank pass"],
  ];
  return `<div class="sec tight"><h3>Combat lane</h3>
    <div class="olist grid3">${opts.map(([k, n, d]) => `<button class="opt${lane === k ? " on" : ""}" data-act="zlane" data-v="${k}" ${dis()}><b>${esc(n)}</b><span>${esc(d)}</span></button>`).join("")}</div>
    <p class="muted">Your army marches and fights along this lane before pushing into enemy keeps. Allies in other lanes will not abandon their lane.</p></div>`;
}
function pickTab() {
  const hostile = S.lists.hostile, roles = Object.keys(PICK_ROLES).filter(k => !hostile.includes(k)), full = hostile.length >= pickMax();
  const dayNo = isLive() ? liveClock().dayNo : DAY, hillPts = dayNo === 7 ? HILL_PTS_FINALE : HILL_PTS;
  const chip = k => `<button class="chip" data-act="lmove" data-v="hostile" data-k="${k}" ${full ? "disabled" : dis()}><i class="rico">${roleIco(k)}</i>${esc(PICK_ROLES[k])}${k === "@hill" ? ` (+${hillPts} pts)` : ""}</button>`;
  // Start expanded when a choice is needed. Keep the player's choice through edits and live refreshes.
  if (sheet.targetsOpen == null) sheet.targetsOpen = !targetsReady();
  return `${combatLaneHTML()}<div class="sec tight"><h3>Today's targets <span class="cnt${hostile.length >= TARGETS_NEED() ? " ok" : ""}">${hostile.length}/${pickMax()}</span></h3>
      <p class="muted">${S.strategy?.front === "hunt" ? "Hunt in order. When a hero falls, move on to the next." : `In order · then ${fallbackLabel()}.`}</p>
      ${zoneV1Now() && S.tgtOk === false && hostile.length ? `<div class="tkeep"><span>Kept from yesterday. Keep them, or change them below.</span><button class="btn small wax" data-act="tgtkeep" ${dis()}>Keep these targets</button></div>` : ""}
      ${targetSlotsHTML()}
      <details class="tgtfold"${sheet.targetsOpen ? " open" : ""}><summary>${hostile.length ? "Change or add targets" : "Choose targets &amp; roles"}</summary>
        ${roles.length ? `<h4 class="minih">By role</h4><div class="chips">${roles.map(chip).join("")}</div>` : ""}
        <h4 class="minih">Lords${Object.keys(bountyMap()).length ? " · ♛ bounty gold" : ""}</h4>${targetBoardHTML()}
      </details></div>
    ${strategyTabRest(S.strategy)}`;
}
function fallbackLabel() {
  const rk = boardRanks();
  const me = isLive() ? LIVE.uid : "you", my = rk[me]; if (!my) return "the nearest castle";
  const want = my === 1 ? 2 : my - 1, id = Object.keys(rk).find(k => rk[k] === want), r = RIVALS.find(x => x.id === id);
  return my === 1 ? (r ? esc(r.name) + ", in second place" : "the lord in second place") : (r ? esc(r.name) + ", just above you" : "the lord just above you");
}
function strategyTab() {
  if (pickV1Now()) return pickTab();
  const st = S.strategy, tm = TMODES.find(x => x[0] === st.mode) || TMODES[0], hostile = S.lists.hostile, idle = RIVALS.filter(r => !hostile.includes(r.id));
  const row = (id, i) => { const r = RIVALS.find(x => x.id === id); if (!r) return "";
    return `<li class="tgt cp" data-k="${id}"><span class="grip" aria-label="Drag to reorder">⠿</span><span class="ord">${i + 1}</span>${crestMark(r.id, r.color)}<span class="tn"><b>${esc(r.name)}</b></span><button class="btn small" data-act="lmove" data-v="neutral" data-k="${id}" aria-label="Stop attacking ${esc(r.name)}" ${dis()}>✕</button></li>`; };
  return `${combatLaneHTML()}<div class="sec tight"><h3>1 · Who to attack <small class="hnote">drives direction out of combat</small></h3><select class="wide" data-act="tmodeset" ${dis()}>${TMODES.map(([k, n]) => `<option value="${k}"${st.mode === k ? " selected" : ""}>${n}</option>`).join("")}</select>${st.mode === "list" ? "" : `<p class="muted">${esc(tm[2])}</p>`}
      ${st.mode === "list" ? `<ol class="tgts cpl" id="tgtlist">${hostile.map(row).join("") || `<li class="muted">Nobody. Your army will pick the nearest castle.</li>`}</ol>` : `<p class="muted">Order tonight: <b>${previewOrder().map(id => esc(RIVALS.find(r => r.id === id).name)).join(" → ") || "nobody"}</b></p>`}
      ${idle.length ? `<div class="chips"><span class="muted">${st.mode === "list" ? "Not attacking:" : "Left out:"}</span>${idle.map(r => `<button class="chip" data-act="lmove" data-v="hostile" data-k="${r.id}" ${dis()}>${crestMark(r.id, r.color)}${esc(r.name)} +</button>`).join("")}</div>` : ""}</div>
    ${strategyTabRest(st)}`;
}
const ordersV2Now = () => (isLive() ? ordersV2For(liveClock().planDay) : true); // orders v2: army plan and fall-back replace the heading, battle commands and soldiers' own orders
const STANCE_V2 = { aggressive: "Heals at home below 12% health", skirmish: "Heals at home below 30% health", cautious: "Heals at home below 45% health" };
// zones v1: the Front's plan, the army temper, and what each zone holds today
function zoneJobsHTML() {
  const j = myJobs();
  const cell = z => `<span class="zj"><i style="background:${ZONE_COL[z]}"></i>${ZONE_INFO[z][0]} <b>${j[z]}</b>${j.hero === z ? " + hero" : ""}</span>`;
  const warn = j.front === 0 && j.hero !== "front" ? "Nobody is in your Front, so nothing marches on your target." : j.front === 0 ? "Your Front is just your hero. Place a soldier away from the castle." : "";
  return `<div class="zjobs">${ZONES.map(cell).join("")}</div>${warn ? `<p class="zwarn">⚠ ${warn}</p>` : ""}`;
}
function zoneOrdersHTML(st) {
  const fr = FRONT_PLANS.includes(st.front) ? st.front : "assault";
  const dayNo = isLive() ? liveClock().dayNo : DAY, hillPts = dayNo === 7 ? HILL_PTS_FINALE : HILL_PTS;
  const opt = (act, k, cur, [n, d], extra = "") => `<button class="opt${cur === k ? " on" : ""}" data-act="${act}" data-v="${k}"${extra} ${dis()}><b>${esc(n)}</b><span>${esc(d)}</span></button>`;
  return `<div class="sec tight"><h3>Front plan</h3><div class="olist grid3">${FRONT_PLANS.map(k => opt("zfront", k, fr, FRONT_INFO[k])).join("")}</div><p class="muted">Target <b>The Hill</b> in Targets above (+${hillPts} pts for ${HILL_CAPTURE_SECS}s uncontested capture).</p>${zoneJobsHTML()}</div>`;
}
function temperCardHTML() {
  if (!zoneV1Now()) return "";
  const st = S.strategy || {}, tp = TEMPERS.includes(st.temper) ? st.temper : "steady";
  return `<div class="sec tight"><h3>Army temper</h3><div class="olist grid3">${TEMPERS.map(k => `<button class="opt${tp === k ? " on" : ""}" data-act="ztemper" data-v="${k}" ${dis()}><b>${esc(TEMPER_INFO[k][0])}</b></button>`).join("")}</div><p class="muted">${esc(TEMPER_INFO[tp][1])}.</p></div>`;
}
function strategyTabRest(st) {
  if (zoneV1Now()) return zoneOrdersHTML(st);
  if (ordersV2Now()) { const pl = st.plan || "conquest", fb = st.fallback || "none", opt = (act, k, cur, [n, d]) => `<button class="opt${cur === k ? " on" : ""}" data-act="${act}" data-v="${k}" ${dis()}><b>${esc(n)}</b><span>${esc(d)}</span></button>`;
    return `<div class="sec tight"><h3>2 · Army plan</h3><div class="olist">${ARMY_PLANS.map(k => opt("aplan", k, pl, ARMY_PLAN_INFO[k])).join("")}</div>
      <label class="inline"><input type="checkbox" data-act="hillfirst" ${st.heading === "centre" ? "checked" : ""} ${dis()}> Hold the hill for 2 minutes first</label></div>
    <div class="sec tight"><h3>3 · Army falls back when</h3><div class="olist">${FALL_BACKS.map(k => opt("fback", k, fb, FALL_BACK_INFO[k])).join("")}</div></div>
    <div class="sec tight"><h3>4 · Hero stance</h3><div class="seg3">${STANCES.map(([k, n]) => `<button class="btn small${S.stance === k ? " on" : ""}" data-act="stance" data-v="${k}" ${dis()}>${n}</button>`).join("")}</div><p class="muted">${esc(STANCE_V2[S.stance] || "")}.</p></div>`; }
  const hn = { hero: "Straight at their hero", castle: "Straight at their castle (the default)", near: "Whatever of theirs is closest", centre: "Hold the central hill for 2 minutes first" }[st.heading] || "";
  return `<div class="sec tight"><h3>2 · On reaching a target, go for</h3><div class="seg3 two">${HEADINGS.map(([k, n]) => `<button class="btn small${st.heading === k ? " on" : ""}" data-act="heading" data-v="${k}" ${dis()}>${n}</button>`).join("")}</div><p class="muted">${esc(hn)}.${st.heading === "centre" ? " Your army skips its targets and holds the hill, fighting anything that comes near. After 2 minutes it marches on its targets. Heroes on the hill earn 25% more gold and XP." : ""}</p></div>
    <div class="sec tight"><h3>3 · Stance</h3><div class="seg3">${STANCES.map(([k, n]) => `<button class="btn small${S.stance === k ? " on" : ""}" data-act="stance" data-v="${k}" ${dis()}>${n}</button>`).join("")}</div><p class="muted">${esc(STANCES.find(x => x[0] === S.stance)[2])}.</p></div>`;
}
const allyV2Now = () => (isLive() ? allyV2For(liveClock().planDay) : true); // alliances v2: groups that all agree, shared top places, lone wolves
// everyone in the war this device knows of, by id
function allyLords() { const live = isLive(), me = live ? LIVE.uid : "you"; return { me, all: [{ id: me, name: live ? MY_NAME : "You", color: MY_COLOR, banner: S && S.banner }, ...RIVALS] }; }
function liveTeamChoicesMap() {
  if (!isLive() || !LIVE || !LIVE.players) return null;
  const out = {};
  Object.entries(LIVE.players).forEach(([u, p]) => { if (p && p.team) out[u] = p.team; });
  return Object.keys(out).length ? out : null;
}
function fixedTeamPairsNow() {
  const mId = currentWarModeId(), mDef = typeof modeDef === "function" ? modeDef(mId) : null;
  if (!mDef || !mDef.fixedTeams || typeof modeTeams !== "function") return null;
  const uids = isLive() ? rosterFor(liveClock().week).map(p => p.uid) : ["you", ...RIVALS.map(r => r.id)];
  const teams = modeTeams(uids, mId, liveTeamChoicesMap()) || [];
  const pairs = [];
  teams.forEach(t => {
    for (let i = 0; i < t.pids.length; i++) for (let j = i + 1; j < t.pids.length; j++) {
      pairs.push([t.pids[i], t.pids[j]].sort().join("|"));
    }
  });
  return pairs;
}
const allyPairsNow = () => fixedTeamPairsNow() || (isLive() ? activePairs(liveClock().planDay) : (S.pairs || []));
// the lords in id's alliance (id included), from the pacts that stand right now
function allyGroup(id, src = allyPairsNow()) { const seen = new Set([id]), q = [id]; while (q.length) { const x = q.shift(); src.forEach(k => { const [a, b] = k.split("|"); const o = a === x ? b : b === x ? a : null; if (o && !seen.has(o)) { seen.add(o); q.push(o); } }); } return [...seen]; }
function knownAlliances() {
  const { me, all } = allyLords(), byId = Object.fromEntries(all.map(p => [p.id, p])), src = allyPairsWithLive().filter(k => k.split("|").every(id => byId[id]));
  const done = new Set(), teams = [];
  all.forEach(p => { if (done.has(p.id)) return; const g = allyGroup(p.id, src); g.forEach(x => done.add(x)); if (g.length > 1) teams.push({ ids: g, lords: g.map(x => byId[x]), whole: g.every(x => g.every(y => x === y || src.includes([x, y].sort().join("|")))) }); });
  teams.sort((a, b) => b.ids.length - a.ids.length || (b.ids.includes(me) - a.ids.includes(me)));
  const tCols = typeof teamColsForMode === "function" ? teamColsForMode(currentWarModeId()) : TEAM_COLS;
  teams.forEach((t, i) => { t.col = tCols[i % tCols.length]; });
  crestAnimals(teams);
  const inTeam = new Set(teams.flatMap(t => t.lords.map(p => p.id)));
  const live = isLive(), fk = live ? feudsBefore(liveClock().planDay, liveClock().week) : (S.feuds || []), feuds = fk.map(k => k.split("|").map(id => byId[id])).filter(x => x[0] && x[1]);
  return { teams, alone: all.filter(p => !inTeam.has(p.id)), me, feuds, byId };
}
// the alliance history of this war, day by day: who allied, who parted, who betrayed whom
function allyHistory() {
  const live = isLive(), recs = live ? Object.keys(LIVE.battles).filter(k => LIVE.battles[k].week === liveClock().week).sort().map(k => { const b = LIVE.battles[k];
      const start = (b.pairs || []).map(pair => pair.split("|").sort().join("|"));
      return { day: b.day, start, end: b.pairsEnd || [], feuds: b.feuds || [], by: Object.fromEntries((b.results || []).filter(r => r.treachery).map(r => [r.pid, r.treachery])), wolves: (b.results || []).filter(r => r.lone).map(r => r.pid) }; })
    : (S.allyLog || []);
  const out = []; let prevEnd = [], prevFeuds = [];
  recs.forEach(r => { const ev = [];
    { const fresh = r.start.filter(k => !prevEnd.includes(k)), seen = new Set(), formed = []; // pacts made the same day that join into one alliance read as one line
      fresh.flatMap(k => k.split("|")).forEach(x => { if (seen.has(x)) return; const g = allyGroup(x, fresh); g.forEach(y => seen.add(y)); const e = { kind: "ally", ids: g }; formed.push(e); ev.push(e); });
      if (formed.length) crestAnimals(formed); }
    if (r.day < 7) {
      const parted = prevEnd.filter(k => !r.start.includes(k)).concat(r.start.filter(k => !r.end.includes(k) && !r.feuds.includes(k)));
      parted.forEach(k => ev.push({ kind: "part", ids: k.split("|") }));
    } else if (r.start.length) ev.push({ kind: "final" });
    r.feuds.filter(k => !prevFeuds.includes(k)).forEach(k => { const ids = k.split("|"), by = ids.find(x => r.by[x]); ev.push({ kind: "betray", ids: by ? [by, ids.find(x => x !== by)] : ids, known: !!by }); });
    if ((r.wolves || []).length) ev.push({ kind: "wolf", ids: r.wolves });
    if (ev.length) out.push({ day: r.day, ev }); prevEnd = r.end; prevFeuds = prevFeuds.concat(r.feuds); });
  return out.reverse();
}
// consistent outlined alliance card: unified TEAM_COLS crest + leader-based name + optional right action + member crest chips underneath
function allianceCardHTML(title, sub, lords, animal, me, rightHTML = "", noteHTML = "", teamCol = null) {
  const nm = p => esc(p.id === me ? "You" : p.name), chip = p => `<span class="tm">${crestMark(p.id, p.color, "bcrest", p.banner)}${nm(p)}</span>`;
  const mine = lords.some(p => p.id === me), col = teamCol || TEAM_COLS[0];
  return `<div class="ateam${mine ? " mine" : ""}"><div class="ateam-hd">${crestSVG([col], animal, 28, null, true)}<div class="ateam-tx"><b>${esc(title)}</b>${sub ? `<small>${sub}</small>` : ""}</div>${rightHTML ? `<span class="ateam-act">${rightHTML}</span>` : ""}</div><div class="ateam-mems">${lords.map(chip).join("")}</div>${noteHTML}</div>`;
}
// one line of the alliance history, with each lord as a crest chip (the Allies screen and the Daily Noticeboard)
function allyLineFn(byId, me) {
  const nm = p => esc(p.id === me ? "You" : p.name), chip = p => `<span class="tm">${crestMark(p.id, p.color, "bcrest", p.banner)}${nm(p)}</span>`;
  const who = id => byId[id] ? chip(byId[id]) : `<span class="tm">A lord</span>`;
  const list = ids => ids.length > 1 ? ids.slice(0, -1).map(who).join(", ") + " and " + who(ids[ids.length - 1]) : ids.map(who).join("");
  const allyCard = e => { const an = e.animal || crestAnimals([{ ids: e.ids }])[0].animal, lords = e.ids.map(id => byId[id] || { id, name: "A lord", color: "#888" });
    return allianceCardHTML(allianceTitle(lords[0].name), "New alliance", lords, an, me); };
  return e => e.kind === "ally" ? allyCard(e) : e.kind === "part" ? `✋ ${who(e.ids[0])} and ${who(e.ids[1])} parted ways` : e.kind === "final" ? "⚑ Every pact ended for the final day" : e.kind === "wolf" ? `🐺 ${list(e.ids)} fought as the lone wolf` : e.known ? `💣 ${who(e.ids[0])} betrayed ${who(e.ids[1])}` : `💣 ${who(e.ids[0])} and ${who(e.ids[1])} fell out in a betrayal`;
}
// the alliance changes at the last battle fought: [] when nothing changed, null before the first battle
function lastAllyChanges() {
  const live = isLive(), last = live ? (LIVE.battles[latestBattleKey()] || {}).day : ((S.allyLog || []).slice(-1)[0] || {}).day;
  if (!last) return null; const h = allyHistory()[0]; return h && h.day === last ? h.ev : [];
}
function formingAlliancesHTML(onlyMine) {
  const { me, byId } = knownAlliances();
  const raw = livePactsNow().filter(p => !onlyMine || (p.members || []).includes(me));
  if (!raw.length) return "";
  const seen = new Set(), groups = [];
  raw.forEach(p => {
    const ids = [...new Set(p.members || [])].filter(id => byId[id]).sort();
    const k = ids.join(","); if (ids.length < 2 || seen.has(k)) return; seen.add(k);
    // Multiple agreements can pay dowries to form a single house. Show that house once.
    if (raw.some(q => (q.members || []).length > ids.length && ids.every(id => q.members.includes(id)))) return;
    groups.push({ ids, lords: ids.map(id => byId[id]), pub: !!p.public, mine: ids.includes(me) });
  });
  if (!groups.length) return "";
  groups.sort((a, b) => b.ids.length - a.ids.length || (b.mine - a.mine));
  groups.forEach((g, i) => { g.col = TEAM_COLS[i % TEAM_COLS.length]; });
  crestAnimals(groups);
  const pubMode = !!(isLive() && LIVE.config && LIVE.config.publicAlliances);
  return `<div class="sec tight"><h3>Starting tonight</h3>
    <div class="agrid">${groups.map(t => allianceCardHTML(allianceTitle(t.lords[0].name), `${t.mine ? "Your alliance · " : ""}${t.lords.length} lords · ${t.pub || pubMode ? "public live" : "private until battle"}`, t.lords, t.animal, me, "", "", t.col)).join("")}</div></div>`;
}
function knownAlliancesHTML() {
  const { teams, alone, me, feuds, byId } = knownAlliances(), nm = p => esc(p.id === me ? "You" : p.name);
  const chip = p => `<span class="tm">${crestMark(p.id, p.color, "bcrest", p.banner)}${nm(p)}</span>`;
  const hist = allyHistory(), line = allyLineFn(byId, me);
  const betrayer = (a, b) => { const e = hist.flatMap(h => h.ev).find(x => x.kind === "betray" && x.known && x.ids.includes(a.id) && x.ids.includes(b.id)); return e ? [byId[e.ids[0]], byId[e.ids[1]]] : null; };
  const v2 = allyV2Now(), wolf = v2 && alone.length === 1 && teams.length > 0, foes = teams.reduce((n, t) => n + t.lords.length, 0);
  return `<div class="sec"><h3>Alliances in the war</h3>
    ${teams.length ? `<div class="agrid">${teams.map(t => allianceCardHTML(allianceTitle(t.lords[0].name), `${t.lords.some(p => p.id === me) ? "Your alliance · " : ""}${t.lords.length} lords`, t.lords, t.animal, me, "", t.whole ? "" : `<p class="muted anote">Not all of them are allied to each other, so some of their armies still fight.</p>`, t.col)).join("")}</div>` : `<p class="muted">No alliances stand right now. Everyone is on their own.</p>`}
    ${alone.length ? `<div class="ateam solo"><small>Standing alone${wolf ? " · lone wolf" : ""}</small><div>${alone.map(chip).join("")}</div></div>` : ""}
    ${wolf ? `<p class="note gold"><b>🐺 ${nm(alone[0])} — Lone Wolf</b> (+${Math.round(Math.min(LONE_WOLF_CAP, foes * LONE_WOLF_STEP) * 100)}% damage & health vs ${foes} allied lords).</p>` : ""}
    ${feuds.length ? `<div class="ateam solo"><small>Bad blood · never allies again</small><div>${feuds.map(([a, b]) => { const bt = betrayer(a, b); return `<span class="tm">${bt ? `${chip(bt[0])} betrayed ${chip(bt[1])}` : `${chip(a)} ⚔ ${chip(b)}`}</span>`; }).join("")}</div></div>` : ""}</div>
    ${hist.length ? `<div class="sec"><h3>Alliance history</h3><div class="ahist">${hist.map(h => `<div class="ahday"><b>Day ${h.day}</b><ul>${h.ev.map(e => `<li>${line(e)}</li>`).join("")}</ul></div>`).join("")}</div></div>` : ""}`;
}
function liveDiplomacyTab() {
  const { me, byId } = knownAlliances(), busy = DS_BUSY() ? " disabled" : "";
  const pairsNow = allyPairsWithLive(), myGroup = allyGroup(me, pairsNow), pubMode = !!(isLive() && LIVE.config && LIVE.config.publicAlliances);
  const nmOf = id => esc(id === me ? "You" : (byId[id] && byId[id].name) || "A lord");
  const colOf = id => (byId[id] && byId[id].color) || "#888";
  const approvalsHTML = p => `<div class="aans"><small>Approvals</small>${(p.visibleTo || []).map(id => { const ok = !!(p.approvals || {})[id];
    return `<span class="aan ${ok ? "ok" : "wait"}">${crestMark(id, colOf(id))}${nmOf(id)}<b>${ok ? "✓ Approved" : "Waiting"}</b></span>`; }).join("")}</div>`;
  const inc = myPendingApprovals(), out = myOutgoingProposals(), curLive = currentPartners();
  const pastOffers = (LIVE.diplomacy || []).filter(d => d.type === "proposal" && (d.status === "declined" || (d.status === "expired" && d.expiredReason !== "already_allied")) && (d.visibleTo || []).includes(me))
    .sort((a, b) => (b.resolvedAt || 0) - (a.resolvedAt || 0)).slice(0, 4);
  const pastHTML = pastOffers.length ? `<div class="sec tight"><h3>Recent offer history</h3>${pastOffers.map(p => {
    const who = p.status === "declined" ? p.declinedBy : p.expiredBy;
    const targets = (p.toMembers || []).map(nmOf).join(" & ");
    const msg = p.status === "declined"
      ? `${nmOf(who || (p.toMembers || [])[0])} declined the alliance offer${p.createdBy !== me ? ` from ${nmOf(p.createdBy)}` : ""}.`
      : p.expiredReason === "joined_other"
        ? `${nmOf(who || (p.toMembers || [])[0])} joined another alliance — offer to ${targets} expired.`
        : `Alliance offer to ${targets} expired.`;
    return `<div class="invcard"><p class="muted" style="margin:0">${msg}</p></div>`;
  }).join("")}</div>` : "";
  const incHTML = inc.length ? `<div class="sec tight"><h3>Invitations &amp; approvals <span class="cnt">${inc.length}</span></h3>${inc.map(p => {
    const isAlly = (p.fromMembers || []).includes(me);
    const title = isAlly ? `${nmOf(p.createdBy)} wants to invite ${(p.toMembers || []).map(nmOf).join(" & ")}` : `${(p.fromMembers || []).map(nmOf).join(" & ")} invited you to ally`;
    const leaving = !isAlly && curLive.length && curLive.some(id => !p.toMembers.includes(id));
    return `<div class="invcard"><div class="spread"><span><b>${title}</b></span></div>
      ${leaving ? `<p class="muted">If approved, you’ll part with ${curLive.filter(id => !p.toMembers.includes(id)).map(nmOf).join(" & ")} immediately. They’ll be notified.</p>` : ""}
      ${approvalsHTML(p)}<div class="decision-footer">
        <button class="btn" data-act="dipact" data-v="decline" data-k="${esc(p.id)}"${busy}>Decline</button>
        <button class="btn wax" data-act="dipact" data-v="approve" data-k="${esc(p.id)}"${busy}>${leaving ? "Accept &amp; switch" : "Approve"}</button></div></div>`; }).join("")}</div>` : "";
  const outHTML = out.length ? `<div class="sec tight"><h3>Your open proposal</h3>${out.map(p => {
    const staged = !(p.fromMembers || []).every(u => (p.approvals || {})[u]);
    return `<div class="invcard"><div class="spread"><span><b>Proposing alliance with ${(p.toMembers || []).map(nmOf).join(" & ")}</b></span></div>
      ${staged ? `<p class="muted">Waiting for your ally to approve before sending to ${(p.toMembers || []).map(nmOf).join(" & ")}.</p>` : ""}
      ${approvalsHTML(p)}${p.createdBy === me ? `<div class="row"><button class="btn small" data-act="dipact" data-v="withdraw" data-k="${esc(p.id)}"${busy}>Withdraw</button></div>` : ""}</div>`; }).join("")}</div>` : "";
  // Available targets to invite: solo lords or existing 2-lord alliances not already in myGroup
  const seenG = new Set(myGroup), houses = [], solos = [];
  RIVALS.forEach(r => { if (seenG.has(r.id)) return; const g = allyGroup(r.id, pairsNow); g.forEach(x => seenG.add(x));
    if (g.length > 1) houses.push({ ids: g, lords: g.map(id => byId[id]).filter(Boolean) }); else solos.push(r); });
  crestAnimals(houses);
  const full = myGroup.length >= BLOC_MAX, hasOpen = out.length > 0, canSend = !full && !hasOpen && !DS_BUSY();
  const houseCard = t => { const tooBig = t.lords.length + myGroup.length > BLOC_MAX;
    const act = tooBig ? `<span class="chip weak">Too large</span>` : `<button class="btn small ally" data-act="dippropose" data-k="${esc(t.lords[0].id)}" ${canSend ? "" : "disabled"}>Request to join</button>`;
    return allianceCardHTML(allianceTitle(t.lords[0].name), `${t.lords.length} lords`, t.lords, t.animal, me, act); };
  return `${finalToday() ? `<p class="twistnote">Final day: pacts hold into tonight's battle, then break when your alliance is the last standing.</p>` : ""}
    ${isLive() ? `<p class="muted">${pubMode ? "Everyone sees new alliances immediately." : "New alliances stay hidden until battle."}</p>` : ""}
    ${departedNotice(unseenDepartures())}${backingCards()}${formingAlliancesHTML(true)}${pactHTML()}${incHTML}${outHTML}${pastHTML}
    <div class="sec tight"><h3>${full ? "Alliance capacity" : myGroup.length > 1 ? `Invite a 3rd lord (${myGroup.length}/${BLOC_MAX})` : "Form or join an alliance"}</h3>
      ${full ? `<p class="muted">Your alliance is full (${BLOC_MAX} of ${BLOC_MAX} lords).</p>`
        : hasOpen ? `<p class="muted">Withdraw your open proposal before inviting someone else.</p>`
        : `${houses.length ? `<div class="agrid alteams">${houses.map(houseCard).join("")}</div>` : ""}
          ${solos.map(r => `<div class="alrow fl"><span class="who">${crestMark(r.id, r.color)}<b>${esc(r.name)}</b></span><button class="btn small ally" data-act="dippropose" data-k="${esc(r.id)}" ${canSend ? "" : "disabled"}>Invite</button></div>`).join("")}
          ${!houses.length && !solos.length ? `<p class="muted">No other lords available to ally with.</p>` : ""}`}</div>`;
}
function currentWarModeId() {
  if (isLive()) return typeof wModeId === "function" ? wModeId(LIVE) : "classic";
  return typeof practiceModeId === "function" ? practiceModeId() : "classic";
}
function fixedTeamsTab() {
  const mId = currentWarModeId(), mDef = typeof modeDef === "function" ? modeDef(mId) : null;
  if (!mDef || !mDef.fixedTeams || typeof modeTeams !== "function") return null;
  const { teams: kaTeams, me, byId } = knownAlliances();
  const uids = isLive() ? rosterFor(liveClock().week).map(p => p.uid) : ["you", ...RIVALS.map(r => r.id)];
  const defs = modeTeams(uids, mId, liveTeamChoicesMap()) || [];
  const tCols = typeof teamColsForMode === "function" ? teamColsForMode(mId) : TEAM_COLS;
  const cards = defs.map((td, idx) => {
    const ka = kaTeams.find(g => g.ids.some(id => td.pids.includes(id)));
    const lords = td.pids.map(id => byId[id] || { id, name: isLive() ? nameOf(id) : id, color: "#888" });
    const col = ka ? ka.col : tCols[idx % tCols.length];
    const animal = ka ? ka.animal : crestAnimals([{ ids: td.pids }])[0].animal;
    const mine = td.pids.includes(me);
    const roleNote = td.role === "rich" ? " · 2× start gold, 1.8× income" : td.role === "poor" ? " · 0.65× start gold, 0.7× income" : "";
    const sub = `${mine ? "Your team · " : ""}${lords.length} lord${lords.length === 1 ? "" : "s"}${roleNote}`;
    const title = typeof animalTeamName === "function" ? animalTeamName(animal) : td.name;
    return allianceCardHTML(title, sub, lords, animal, me, "", "", col);
  });
  return `<p class="twistnote"><b>${esc(mDef.name)}:</b> Teams fight as locked alliances all week with shared crests, banners, and team points.</p>
    <div class="agrid">${cards.join("")}</div>`;
}
function alliancesDiplomacyTab() {
  const fixedHTML = fixedTeamsTab();
  if (fixedHTML) return fixedHTML;
  if (pactsEndToday()) return `<p class="muted">Final day: every pact has ended. Only one banner can win.</p>`;
  if (liveDipMode()) return liveDiplomacyTab();
  const fin = pactsEndToday(), today = planDayKey(), inc = RIVALS.map(r => ({ r, o: incomingOffer(r) })).filter(x => x.o);
  const sent = Object.keys(S.offers).map(id => RIVALS.find(r => r.id === id)).filter(Boolean), carried = carriedPartners();
  const free = RIVALS.filter(r => !S.offers[r.id] && !carried.includes(r.id)), freeIds = new Set(free.map(r => r.id));
  const { teams } = knownAlliances(), meId = allyLords().me;
  const joinTeams = allyV2Now() ? teams.filter(t => !t.lords.some(p => p.id === meId) && t.lords.some(p => freeIds.has(p.id))) : [];
  const inJoinTeam = new Set(joinTeams.flatMap(t => t.lords.map(p => p.id)));
  const soloFree = free.filter(r => !inJoinTeam.has(r.id));
  const nmI = id => esc((RIVALS.find(x => x.id === id) || {}).name || "your ally");
  const groupNote = id => { if (!allyV2Now()) return ""; const theirs = allyGroup(id).filter(x => x !== id), mine = allyGroup(meId).filter(x => x !== meId);
    return (theirs.length ? ` They're allied with ${theirs.map(nmI).join(" and ")}: every member must accept you.` : "") + (mine.length ? ` Your ally ${mine.map(nmI).join(" and ")} must invite them too.` : ""); };
  const sentRow = r => { const o = S.offers[r.id], draft = o.day === today;
    return `<div class="alrow fl"><span class="who">${crestMark(r.id, r.color)}<b>${esc(r.name)}</b></span>
      <span class="alacts">${draft ? `<button class="btn small" data-act="uninvite" data-k="${r.id}" ${dis()}>Withdraw</button>`
        : `<span class="chip weak">Pending</span>`}</span>
      <small class="muted alx">${draft ? "Sent tonight." : "Awaiting reply."}${groupNote(r.id)}</small></div>`; };
  const joinCard = t => { const full = t.lords.length + allyGroup(meId).length > BLOC_MAX, need = t.lords.filter(p => !S.offers[p.id]).length;
    const act = full ? `<span class="chip weak">Full</span>` : `<button class="btn small ally" data-act="invite" data-k="${t.lords[0].id}" ${dis(sent.length + need > MAX_INVITES)}>Request to join</button>`;
    return allianceCardHTML(allianceTitle(t.lords[0].name), `${t.lords.length} lords`, t.lords, t.animal, meId, act); };
  if (fin) return `<p class="muted">Final day: every pact has ended. Only one banner can win.</p>`;
  return `${finalToday() ? `<p class="twistnote">Final day: pacts hold into tonight's battle, then break when your alliance is the last standing.</p>` : ""}
    ${inc.length ? `<div class="sec tight"><h3>Invitations to you <span class="cnt">${inc.length}</span></h3>${inc.map(({ r, o }) => `<div class="alrow fl"><span class="who">${crestMark(r.id, r.color)}<b>${esc(r.name)}</b></span>
      ${o.reply ? `<span class="alacts"><span class="chip ${o.reply === "accept" ? "ok" : "weak"}">${o.reply === "accept" ? "Accepted" : "Declined"}</span><button class="btn small" data-act="ireply" data-k="${r.id}" data-v="${o.reply === "accept" ? "reject" : "accept"}" ${dis()}>Change</button></span>` : ""}
      ${allyAnswersHTML(r.id)}${o.reply ? "" : invitationDecision(r.id)}</div>`).join("")}</div>` : ""}
    ${carried.length ? pactHTML() : ""}
    ${sent.length ? `<div class="sec tight"><h3>Your open invitations <span class="cnt">${sent.length}/${MAX_INVITES}</span></h3>${sent.map(sentRow).join("")}</div>` : ""}
    <div class="sec tight"><h3>Invite a lord <span class="cnt${sent.length >= MAX_INVITES ? "" : " ok"}">${sent.length}/${MAX_INVITES}</span></h3>
      ${joinTeams.length ? `<div class="agrid alteams">${joinTeams.map(joinCard).join("")}</div>` : ""}
      ${soloFree.map(r => `<div class="alrow fl"><span class="who">${crestMark(r.id, r.color)}<b>${esc(r.name)}</b></span><button class="btn small ally" data-act="invite" data-k="${r.id}" ${dis(sent.length >= MAX_INVITES)}>Invite</button></div>`).join("")}
      ${!joinTeams.length && !soloFree.length ? `<p class="muted">Everyone is allied or invited.</p>` : ""}</div>`;
}
function alliancesOverviewTab() {
  return pactsEndToday() ? `<p class="muted">Final day: every pact has ended.</p>` : knownAlliancesHTML();
}
function alliancesTab() { return alliancesDiplomacyTab(); }
const planDayKey = () => (isLive() ? liveClock().planDay : DAY);
const ultCooling = () => false;
const blessLocked = () => { if (!isLive()) return S.blessDone != null && S.blessDone < DAY; const ck = liveClock(); return Object.keys(LIVE.battles).some(k => { const b = LIVE.battles[k]; return b.week === ck.week && k < ck.planDay && b.inputs && (b.inputs.plans || []).some(p => p.pid === LIVE.uid && p.blessing); }); };
const planUlt = () => (typeof ultLearned === "function" && typeof heroV3Now === "function" ? ultLearned() : true);
const planBless = () => (blessLocked() || !BLESSINGS[S.bless] ? null : S.bless);
// the ultimate: automatic on cooldown once learned (shown on the Rituals tab)
function ultPlanHTML() {
  const u = (heroV3Now() && treeUlt()) || CLASSES[S.cls].ult, learned = ultLearned();
  const img = u && u.ic ? spellURL(u.ic, 64) : spellURL(S.cls + "_ult", 64);
  const cdSec = u && u.cd ? Math.round(u.cd * BAL.cd) : null;
  return `<div class="ritcard${learned ? " on" : " off"}">${artImg(img, "ritart")}<div class="ritx"><small>${ultBolt()}Ultimate</small><b>${esc(learned ? u.name : "Not learned yet")}</b>
      <span class="muted">${!learned ? "Unlock at Level 12 with 10 points in one branch." : `Fires automatically on cooldown (${cdSec ? cdSec + "s recharge" : "cooldown-based"}) and can trigger multiple times per battle.`}</span></div></div>
    ${!learned ? `<button class="btn small wood" data-act="openhero" data-v="abilities">Go to Hero Abilities →</button>` : ""}`;
}
// the weekly ritual: one per war week, for a single battle
function blessPlanHTML() {
  const used = blessLocked();
  return `<p class="muted">${used ? "Used this war." : "Choose one for tonight (once per war)."}</p>
    ${Object.entries(BLESSINGS).map(([k, [n, ds]]) => { const on = S.bless === k && !used;
      return `<button class="ritcard btnlike pickable${on ? " on" : ""}${used ? " off" : ""}" data-act="bless" data-v="${on ? "" : k}" ${dis(used)} aria-pressed="${on}">${artImg(ART.bless[k], "ritart")}<span class="ritx"><b>${esc(n)}</b><span class="muted">${esc(ds)}</span></span><span class="cxtick">${on ? "✓" : ""}</span></button>`; }).join("")}`;
}
function ritualsTab() {
  return `<div class="sec tight"><h3>${ultBolt()}Ultimate</h3>${ultPlanHTML()}</div>
  <div class="sec tight"><h3>Weekly ritual</h3>${blessPlanHTML()}</div>`;
}
// the Combat tab's groups: one row each (collapsed), tap one to open its three priority slots
const gprioName = (opts, id) => (opts.find(o => o[0] === id) || [id, id])[1];
function combatGroupsHTML() {
  const open = sheet.gopen, shorten = n => n.replace(/^Enemy /, "").replace(" soldiers", "").replace(" (nearest)", " nearest").replace(" ally (%)", "").replace(" ally", "");
  const grp = ([k, name, sub, opts]) => `<div class="grp${open === k ? " open" : ""}"><button class="gsum" data-act="gtoggle" data-k="${k}" aria-expanded="${open === k}"><span class="ico">${{ hero: "♛", melee: "⚔", ranged: "➶", heal: "✚" }[k]}</span><span class="gn"><b>${name}</b><small>${sub}</small></span><span class="cur">${S.gprio[k].map(id => esc(shorten(gprioName(opts, id)))).join(" → ")}</span><span class="chev">▾</span></button>
    ${open === k ? `<div class="gbody">${[...Array(GPRIO_SLOTS)].map((_, i) => `<label class="prow"><span>${["1st", "2nd", "3rd"][i]}</span><select data-act="gprioset" data-k="${k}" data-v="${i}" ${dis()}>${i ? `<option value=""${S.gprio[k][i] ? "" : " selected"}>None</option>` : ""}${opts.map(([id, n]) => `<option value="${id}"${S.gprio[k][i] === id ? " selected" : ""}>${n}</option>`).join("")}</select></label>`).join("")}
      ${k === "heal" ? `<p class="muted">Heals nearest wounded ally in reach.</p>` : `<p class="muted">Reach: 2 tiles melee, 3 ranged (5 once engaged with your target; Enemy castle locks on within 5 tiles).</p>`}</div>` : ""}</div>`;
  return `<div class="sec tight"><h3>Target priority</h3>${COMBAT_GROUPS.map(grp).join("")}
      <div class="grp fixed"><div class="fx"><span class="ico">⚑</span><span class="gn"><b>Raiders</b><small>fixed</small></span></div><p class="muted">Head for the castle; fight back in melee.</p></div>
      <div class="grp fixed"><div class="fx"><span class="ico">⛫</span><span class="gn"><b>Rams & Powder Carts</b><small>fixed</small></span></div><p class="muted">Roll straight for the castle. Unstoppable.</p></div></div>`;
}
function alliancesBoardTab() {
  const live = isLive();
  if (!live) {
    return `<div class="sec tight"><h3>Alliance Notice Board</h3><p class="muted">The Alliance Notice Board and shared rehearsal plans are available in a friends war once you form an alliance.</p></div>`;
  }
  const me = LIVE.uid;
  const partners = currentPartners();
  if (!partners.length) {
    return `<div class="sec tight"><h3>Alliance Notice Board</h3><p class="muted">You are fighting solo right now. Form an alliance in the <b>Diplomacy</b> tab to unlock private alliance notices and shared battle plans for Rehearse.</p></div>`;
  }
  const dayKey = liveClock().planDay;
  const posts = (LIVE.allianceBoard || []).filter(p => p && (p.uid === me || partners.includes(p.uid)) && p.visibleTo.includes(me));
  const plans = posts.filter(p => p.type === "plan" && p.day === dayKey);
  const notes = posts.filter(p => p.type === "note").slice(0, 30);
  const usePlans = !(S && S.useAllyPlans === false);
  const busy = !!(window.DS && DS.busy);
  const fmtTime = ms => { if (!ms) return ""; try { return new Date(ms).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" }); } catch (e) { return ""; } };
  const nameCol = uid => ({ name: uid === me ? "You" : nameOf(uid), col: teamColour(uid) });
  return `<div class="sec tight">
    <h3>Shared Battle Plans <span class="cnt${plans.length ? " ok" : ""}">${plans.length}</span></h3>
    <p class="muted">Share your current plan for rehearsals. Betrayals, allied targets, bids and bets stay private. Repost to update.</p>
    <div class="row">
      <button class="btn small wax" data-act="allyshareplan" ${busy ? "disabled" : ""}>${busy ? "Sharing…" : "Post my battle plan"}</button>
      <button class="btn small ${usePlans ? "on" : ""}" data-act="allytoggleplans">Use in Rehearse: ${usePlans ? "On" : "Off"}</button>
    </div>
    ${plans.length ? `<div class="ab-list">${plans.map(p => {
      const nc = nameCol(p.uid);
      const units = ((p.plan && p.plan.pieces) || []).filter(pc => pc.kind === "unit").length;
      const cls = p.plan && p.plan.cls && CLASSES[p.plan.cls] ? CLASSES[p.plan.cls].name : "";
      return `<div class="ab-card">
        <div class="ab-head">${crestMark(p.uid, nc.col, "bcrest")}<b>${esc(nc.name)}</b><span class="muted">${esc(cls)}${cls ? " · " : ""}${units} soldier${units === 1 ? "" : "s"} · ${fmtTime(p.createdAt)}</span>${p.uid === me ? `<button class="btn small" data-act="allydelpost" data-v="${esc(p.id)}" ${busy ? "disabled" : ""}>Remove</button>` : ""}</div>
        ${p.summary ? `<div class="ab-txt muted">${esc(p.summary)}</div>` : ""}
      </div>`;
    }).join("")}</div>` : `<p class="muted">No teammates have posted a battle plan for today yet.</p>`}
  </div>
  <div class="sec tight">
    <h3>Alliance Notice Board</h3>
    <p class="muted">Visible only to your alliance: ${partners.map(id => `<b>${esc(nameOf(id))}</b>`).join(", ")}.</p>
    <div class="ab-compose">
      <input id="ally-note-in" type="text" maxlength="280" data-ally-input="1" placeholder="Coordinate targets, waves, or timing…">
      <button class="btn small wood" data-act="allypostnote" ${busy ? "disabled" : ""}>Post</button>
    </div>
    ${notes.length ? `<div class="ab-list">${notes.map(n => {
      const nc = nameCol(n.uid);
      return `<div class="ab-card">
        <div class="ab-head">${crestMark(n.uid, nc.col, "bcrest")}<b>${esc(nc.name)}</b><span class="muted">${fmtTime(n.createdAt)}</span>${n.uid === me ? `<button class="btn small" data-act="allydelpost" data-v="${esc(n.id)}" ${busy ? "disabled" : ""}>✕</button>` : ""}</div>
        <div class="ab-txt">${esc(n.text)}</div>
      </div>`;
    }).join("")}</div>` : `<p class="muted">No messages yet. Post a note to coordinate with your allies.</p>`}
  </div>`;
}
function ordersSheet() {
  ensureDip();
  if (sheet.grp === "alli") {
    const atab = sheet.tab === "overview" ? "overview" : sheet.tab === "board" ? "board" : "alliances";
    const pend = pendingInvites().length + pendingBacking().length;
    const boardN = isLive() ? ((LIVE.allianceBoard || []).filter(p => p && p.day === liveClock().planDay).length) : 0;
    const atabs = [["alliances", `Diplomacy${pend ? `<sup class="dot">${pend}</sup>` : ""}`], ["board", `Board${boardN ? `<sup class="dot">${boardN}</sup>` : ""}`], ["overview", "War Alliances"]];
    const abody = atab === "overview" ? alliancesOverviewTab() : atab === "board" ? alliancesBoardTab() : alliancesDiplomacyTab();
    const alliedIds = [...new Set([...(liveDipMode() ? livePactPartners() : []), ...carriedPartners()])];
    const alliSub = alliedIds.length
      ? `Allied with ${alliedIds.map(id => esc((RIVALS.find(r => r.id === id) || {}).name || "an ally")).join(", ")}`
      : "No active alliance";
    return head(null, "Alliances", alliSub) + `<div class="body">
      <div class="tabs">${atabs.map(([k, l]) => `<button class="${atab === k ? "on" : ""}" data-act="ctab" data-v="${k}">${l}</button>`).join("")}</div>${abody}</div>`;
  }
  const tab = ["strategy", "tactics", "contracts", "rituals"].includes(sheet.tab) ? sheet.tab : "strategy";
  const needTgt = !S.locked && !targetsReady(), needCx = !S.locked && cxOpen();
  const tabs = [
    ["strategy", `Strategy${needTgt ? `<sup class="dot">!</sup>` : ""}`],
    ["tactics", "Combat"],
    ["contracts", `Contracts${needCx ? `<sup class="dot">!</sup>` : ""}`],
    ["rituals", "Rituals"],
  ];
  let body = "";
  if (tab === "strategy") body = strategyTab();
  if (tab === "tactics") body = `${temperCardHTML()}${combatGroupsHTML()}
    ${ordersV2Now() ? "" : `<div class="sec tight"><h3>Battle commands</h3><p class="muted">If this happens mid-battle, do that. Each costs one order seal (${OP_MAX - opUsed()} left).</p>
      ${S.rules.map((r, i) => `<div class="rule"><label><span>If</span><select data-act="rif" data-v="${i}" ${dis()}>${opts(IFS, r.if)}</select></label><label><span>Then</span><select data-act="rthen" data-v="${i}" ${dis()}>${opts(THENS, r.then)}</select></label><button class="btn small" data-act="rdel" data-v="${i}" aria-label="Remove command" ${dis()}>✕</button></div>`).join("")}
      <div><button class="btn wood" data-act="radd" ${dis(opUsed() >= OP_MAX)}>Add command</button></div>
      <p class="muted">Tap a soldier or your hero on the map to give it its own job.</p></div>`}`;
  if (tab === "contracts") body = contractsTab();
  if (tab === "rituals") body = ritualsTab();
  return head(null, "Orders", `${avail()} gold free${reserved() ? `, ${reserved()} offered` : ""}`) + `<div class="body">
    <div class="tabs">${tabs.map(([k, l]) => `<button class="${tab === k ? "on" : ""}" data-act="ctab" data-v="${k}">${l}</button>`).join("")}</div>${body}</div>`;
}
function planJSON() {
  const place = {};
  Object.entries(S.place).forEach(([k, v]) => { const u = findUnit(v), t = findTrap(v); place[k] = v === "champ" ? "champion" : u ? `${u.type}:T${unitUpTier(S.unitUp, u.type)}` : t ? `trap:${t.type}` : v; });
  for (const t of S.traps) if (isGroundTrap(t) && t.tile) {
    const trap = `trap:${t.type}`;
    place[t.tile] = place[t.tile] ? [place[t.tile], trap] : trap;
  }
  return JSON.stringify({ day: DAY, class: S.cls, level: level(), ranks: S.ranks, upgrades: S.picks, castOn: S.triggers, gear: S.gear, defences: S.defences, placements: place, stance: S.stance, advanceOn: S.strategy.heading, attackMode: S.strategy.mode, priority: S.prio, combatPriorities: S.gprio, commands: S.rules,
    attackOrder: S.lists.hostile.map(id => PICK_ROLES[id] || (RIVALS.find(r => r.id === id) || {}).name), neutral: S.lists.neutral.map(id => (RIVALS.find(r => r.id === id) || {}).name),
    allianceOffers: Object.fromEntries(Object.keys(S.offers).map(id => [(RIVALS.find(r => r.id === id) || {}).name, S.offers[id]])),
    allianceTerms: Object.fromEntries(RIVALS.map(r => [r.name, S.terms[r.id]])), soldierOrders: S.uorders }, null, 2);
}
function sealWarnings() { return ""; } // the checklist below carries every reminder now
// the seal checklist: [state, text, where to fix it]; state is "ok", "need" (must fix to seal), "warn" (a reminder) or "info"
function sealChecks() {
  const L = [], ck = (st, t, go) => L.push([st, t, go]), day = isLive() ? liveClock().dayNo : DAY, ct = ctNow();
  const issue = formationIssue(); if (issue) ck("need", esc(issue), "deploy");
  if (!placedAt("champ")) ck("need", "<b>Put your hero on the field</b>", "map"); // only shown when something is wrong
  const un = S.owned.filter(u => !placedAt(u.id) && !inGarrison(u.id)).length;
  if (!S.owned.length) ck("info", "No soldiers recruited", "recruit");
  else ck(un ? "warn" : "ok", un ? `<b>${un} soldier${un > 1 ? "s" : ""} not placed</b>, so ${un > 1 ? "they" : "it"} won't fight` : `All ${S.owned.length} soldier${S.owned.length === 1 ? "" : "s"} placed or in waves`, "deploy");
  const jobs = myJobs(), front = FRONT_INFO[S.strategy?.front] || FRONT_INFO.assault;
  ck("info", `${esc(front[0])} · ${jobs.front} Front · ${jobs.guard} Guard${placedAt("champ") ? " · Hero " + (jobs.hero === "front" ? "at Front" : "on Guard") : ""}`, "strategy");
  ck("info", `Ultimate ${planUlt() ? "active" : "not learned"} · ${planBless() ? esc(BLESSINGS[S.bless][0]) : "No ritual"}`, "rituals");
  const wt = (S.walls || []).concat(S.traps).filter(x => !placedAt(x.id)).length;
  if ((S.walls || []).length || S.traps.length) ck(wt ? "warn" : "ok", wt ? `<b>${wt} wall${wt > 1 ? "s or traps" : " or trap"} not set</b> on the field` : "Walls and traps are set", "map");
  { const at = S.lists.hostile.filter(allyShielded); if (at.length) ck("need", `<b>${at.map(id => esc(tgtName(id))).join(", ")} ${at.length > 1 ? "are allies" : "is an ally"}</b>: take them off your targets, or set the pact to Betray`, "strategy"); }
  const fp = freePts(); ck(fp ? "warn" : "ok", fp ? `<b>${fp} skill point${fp > 1 ? "s" : ""} unspent</b>` : "All skill points spent", "hero");
  if (pickV1Now()) ck(targetsReady() ? "ok" : "need", targetsReady() ? `Targets: ${S.lists.hostile.map(id => esc(tgtName(id))).join(" → ")}` : (zoneV1Now() && S.tgtOk === false && S.lists.hostile.length ? `<b>Confirm today's targets</b> (kept from yesterday: ${S.lists.hostile.map(id => esc(tgtName(id))).join(" → ")})` : `<b>Pick a target</b> (1 to ${PICK_MAX} a day)`), "strategy");
  if (contractsOn() && myOffers().length) { const c = contractParse(S.contract); ck(c ? "ok" : "warn", c ? `Contract: ${esc(c.c.name)}` : "<b>No contract taken</b>", "contracts"); }
  if (day >= 2 && ct < 2) ck("warn", "Castle is still tier 1. A Fortress pays for itself in two days", "castle");
  else if (day >= 4 && ct < 3) ck("warn", "Castle is a Fortress. A Citadel opens tier 3 soldiers and gear", "castle");
  if (liveDipMode()) {
    if (pendingBacking().length) ck("warn", "A private invitation is waiting in Allies.", "alliances");
    const pend = myPendingApprovals().length;
    if (pend) ck("warn", `<b>${pend} alliance proposal${pend > 1 ? "s" : ""} waiting for your reply</b>`, "alliances");
    const forming = livePactPartners(), carried = carriedPartners();
    if (!pactsEndToday()) {
      const names = ids => ids.map(id => esc((RIVALS.find(r => r.id === id) || {}).name || "")).join(", ");
      if (forming.length) ck("ok", `Starting tonight: allied with ${names(forming)}`, "alliances");
      else if (carried.length) ck("ok", `Allied with ${names(carried)}`, "alliances");
      else if (myOutgoingProposals().length) ck("ok", "Open alliance proposal waiting for approval", "alliances");
      else ck("info", "No alliance formed (optional)", "alliances");
    }
  } else {
    const inc = RIVALS.map(r => incomingOffer(r)).filter(Boolean), open = inc.filter(o => !o.reply).length;
    if (inc.length) ck(open ? "warn" : "ok", open ? `<b>${open} alliance offer${open > 1 ? "s" : ""} to answer</b>` : "Alliance offers answered", "alliances");
    if (!pactsEndToday()) { const sent = Object.keys(S.offers || {}).length, carried = carriedPartners().length; ck(sent || carried ? "ok" : "info", carried ? `Allied with ${carriedPartners().map(id => esc((RIVALS.find(r => r.id === id) || {}).name || "")).join(", ")}` : sent ? `${sent} alliance offer${sent > 1 ? "s" : ""} sent` : "No alliance offered (optional)", "alliances"); }
  }
  const bAt = normBetrayTime(S.pactTime);
  if (betrayAllBasesOn()) ck("ok", `Betraying both allied bases (${carriedPartners().length} lords) at ${bAt}s`, "alliances");
  else carriedPartners().filter(id => !pactsEndToday()).forEach(id => { const a = (S.pactAct || {})[id] || "keep", m = (S.pactMode || {})[id] || "base", nm = esc((RIVALS.find(r => r.id === id) || {}).name || "an ally");
    ck("ok", a === "betray" ? `Betraying ${nm}'s ${m === "hero" ? "hero" : "base"} at ${bAt}s` : `Keeping the pact with ${nm}`, "alliances"); });
  if (mercOpen()) { const free = mercV2Now() ? mercToday().open.length : MERC_V1_IDS.filter(id => !mercWait(id)).length, b = bidSummary(); if (free) ck(b ? "ok" : "warn", b ? `Mercenary bid: ${esc(b)}` : "<b>No mercenary bid</b>. Rivals may hire them", "camp"); }
  return L;
}
const GO_LABEL = { rituals: "Rituals", map: "Map", deploy: "Deploy", recruit: "Recruit", hero: "Hero", strategy: "Targets", contracts: "Contracts", castle: "Castle", alliances: "Allies", camp: "Camp" };
const sealInitials = () => { const w = String(typeof MY_NAME === "string" ? MY_NAME : "").replace(/^(ser|lord|lady|baron|dame|count|sir)\s+/i, "").split(/\s+/).filter(Boolean); return (w.length > 1 ? w[0][0] + w[w.length - 1][0] : (w[0] || "Y")[0]).toUpperCase(); }; // the wax seal carries your initials
function sealSheet() {
  if (sealPending()) return head(null, "Saving orders", "Waiting for the server") + `<div class="body"><p role="status">Keep the game open until your seal is confirmed.</p></div>`;
  const auto = autoStartOn(), deadline = auto ? `Auto-advance on · deadline in ${countdown()}` : "";
  if (S.locked) return head(null, "Orders Sealed", deadline || "The battle plays out at dusk") + `<div class="body">
    ${waxSealHTML()}<p class="muted" style="text-align:center">${auto ? autoStartNote(LIVE.config) : "Locked at dusk. Draft changes any time before lock."}</p>
    <p class="muted" style="text-align:center">${ultBolt()}Ultimate: ${planUlt() ? "<b>active</b>" : "not learned"} · Ritual: ${planBless() ? `<b>${esc(BLESSINGS[S.bless][0])}</b>` : "none"}${mercOpen() ? ` · Mercenaries: ${bidSummary() ? `<b>${esc(bidSummary())}</b>` : "no bids"}` : ""}</p>
    <div class="row" style="justify-content:center">${isLive() ? "" : `<button class="btn wax" data-act="battle">Watch tonight's battle</button>`}<button class="btn" data-act="unseal">Draft new orders</button></div>
    ${isLive() ? `<p class="muted" style="text-align:center">${auto ? "Saving a new draft pauses auto-advance until you seal again. Your last seal still counts at the deadline." : `Battle at ${lockLabel(LIVE.config)}.`}</p>` : ""}</div>`;
  const checks = sealChecks(), canSeal = !checks.some(c => c[0] === "need"), left = checks.filter(c => c[0] === "warn").length;
  const seats = auto ? warSeats() : null;
  const warning = !auto ? "" : seats.roster.length < 2 ? "Auto-advance needs an opponent."
    : seats.humans === 1 ? "Your seal will start the battle now." : "Your seal could start the battle now.";
  return head(null, "Seal Your Orders", deadline || `Battle in ${countdown()}`) + `<div class="body">
    ${auto ? `<div class="warnbox"><b class="wt">${warning}</b><p class="muted">${seats.roster.length < 2 ? "A battle needs at least two lords." : autoStartNote(LIVE.config)}</p></div>` : ""}
    ${isLive() && S.sealedSnap ? `<div class="warnbox"><b class="wt">Drafting changes</b><p class="muted">Previous sealed orders stay active until you re-seal.</p></div>` : ""}
    <div class="sec tight"><h3>${auto ? "Battle orders" : "Tonight’s orders"} ${!canSeal ? `<span class="cnt">Action needed</span>` : left ? `<span class="cnt">${left} to check</span>` : `<span class="cnt ok">ready</span>`}</h3>
      <ul class="checks2">${checks.map(([st, t, go]) => `<li class="c-${st}"><i>${st === "ok" ? "✓" : st === "need" ? "!" : st === "warn" ? "!" : "·"}</i><span>${t}</span>${GO_LABEL[go] ? `<button class="btn small ${st === "need" || st === "warn" ? "wax" : "wood"}" data-act="sealgo" data-v="${go}">${go === "strategy" && st === "info" ? "Strategy" : GO_LABEL[go]}</button>` : ""}</li>`).join("")}</ul></div>
    ${abar(`${canSeal ? "" : '<span class="muted">Fix the marked items to seal.</span>'}<button class="btn wax" data-act="seal" ${canSeal ? "" : "disabled"}>Press the seal</button>`)}</div>`;
}
// the wax seal: a pixel blob of wax in the lord's colour, stamped with their initials
function waxSealHTML() { return `<div class="waxseal2" aria-label="Sealed with your initials"><img alt="" src="${waxSealURL(MY_COLOR || "#8a1f17", sealInitials())}"></div>`; }
