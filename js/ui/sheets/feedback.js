// Ideas, Feedback & Fixes (bug reports) boards, accessible from Settings or via shareable /?board=... links.
// Anyone signed in can view, submit, and thumbs-up entries (most popular rise to the top).
// Only admin accounts can change status, add admin notes, or delete entries.

const FB_DRAFT = { title: "", body: "", noteId: null, noteText: "" };

const FB_META = {
  idea: {
    tab: "ideas",
    title: "Ideas board",
    sub: "Suggest & vote on new features",
    intro: "Share ideas and thumbs-up your favourites. Top ideas rise to the top.",
    addBtn: "+ Add idea",
    submitBtn: "Submit idea",
    titlePh: "Short title for your idea…",
    bodyPh: "Extra details (optional)…",
    empty: "No ideas yet. Tap Add idea above to suggest the first one!",
    doneHeading: "Completed",
    noun: "ideas",
    statuses: { open: "Open", planned: "Planned", done: "Done" },
  },
  feedback: {
    tab: "feedback",
    title: "Feedback board",
    sub: "Share general thoughts & suggestions",
    intro: "Share feedback and thumbs-up points you agree with.",
    addBtn: "+ Add feedback",
    submitBtn: "Submit feedback",
    titlePh: "Short summary of your feedback…",
    bodyPh: "Extra details (optional)…",
    empty: "No feedback yet. Tap Add feedback above to share your thoughts!",
    doneHeading: "Resolved",
    noun: "feedback",
    statuses: { open: "Open", planned: "Reviewed", done: "Done" },
  },
  bug: {
    tab: "fixes",
    title: "Fixes board",
    sub: "Report bugs & track fixes",
    intro: "Report bugs and upvote ones you've hit.",
    addBtn: "+ Report bug",
    submitBtn: "Submit bug",
    titlePh: "Short summary of the bug…",
    bodyPh: "What happened and how can we reproduce it? (optional)",
    empty: "No bugs reported yet. Tap Report bug above if you spot something.",
    doneHeading: "Fixed",
    noun: "bug reports",
    statuses: { open: "Open", planned: "In progress", done: "Fixed" },
  },
};

const fbThumbSVG = `<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path fill="currentColor" d="M2 21h4V9H2v12zm20-11c0-1.1-.9-2-2-2h-6.31l.95-4.57.03-.32c0-.41-.17-.79-.44-1.06L13.17 1 7.59 6.59C7.22 6.95 7 7.45 7 8v10c0 1.1.9 2 2 2h9c.83 0 1.54-.5 1.84-1.22l3.02-7.05c.09-.23.14-.47.14-.73v-1z"/></svg>`;

function fbVoteCount(item) {
  return item && item.votes && typeof item.votes === "object" ? Object.keys(item.votes).length : 0;
}

function fbDateLabel(ms) {
  if (!ms || typeof ms !== "number") return "";
  try {
    return new Date(ms).toLocaleDateString(undefined, { day: "numeric", month: "short" });
  } catch (e) {
    return "";
  }
}

function fbKind() {
  const t = (sheet && (sheet.tab || sheet.id)) || "ideas";
  if (t === "fixes" || t === "bug" || t === "bugs") return "bug";
  if (t === "feedback") return "feedback";
  return "idea";
}

function fbShareURL(kind) {
  const tab = (FB_META[kind] || FB_META.idea).tab;
  const base = typeof location !== "undefined" && location.origin && location.origin !== "null" ? location.origin : "https://daily-siege.web.app";
  return `${base}/?board=${tab}`;
}

function fbInitialBoard() {
  try {
    const m = location.search.match(/[?&]board=(ideas|feedback|fixes|bugs)\b/i);
    if (!m) return null;
    const raw = m[1].toLowerCase();
    const tab = raw === "bugs" ? "fixes" : raw;
    try { history.replaceState(null, "", location.pathname + (window.DS && DS.emulator ? "?emulator=1" : "")); } catch (e) {}
    return tab;
  } catch (e) {
    return null;
  }
}

function fbItemKind(item) {
  if (item && item.kind === "bug") return "bug";
  if (item && item.kind === "feedback") return "feedback";
  return "idea";
}

function fbSortItems(items) {
  return items.slice().sort((a, b) => {
    const aDone = a.status === "done" ? 1 : 0;
    const bDone = b.status === "done" ? 1 : 0;
    if (aDone !== bDone) return aDone - bDone;
    const vd = fbVoteCount(b) - fbVoteCount(a);
    if (vd !== 0) return vd;
    return (b.createdAt || 0) - (a.createdAt || 0);
  });
}

function fbCardHTML(item, kind, uid, isAdmin) {
  const votes = fbVoteCount(item);
  const voted = !!(uid && item.votes && item.votes[uid]);
  const st = ["open", "planned", "done"].includes(item.status) ? item.status : "open";
  const labels = FB_META[kind].statuses;
  const managing = isAdmin && sheet && sheet.manage === item.id;
  const delConfirm = managing && sheet.delConfirm === item.id;
  const noteVal = managing && FB_DRAFT.noteId === item.id ? FB_DRAFT.noteText : (item.adminNote || "");
  const bodyHTML = item.body ? `<p class="fb-body">${esc(item.body).replace(/\n/g, "<br>")}</p>` : "";
  const noteHTML = item.adminNote ? `<p class="fb-note"><b>Admin:</b> ${esc(item.adminNote)}</p>` : "";
  const dt = fbDateLabel(item.createdAt);

  return `<article class="fb-card${st === "done" ? " done" : ""}">
    <button type="button" class="fb-vote${voted ? " on" : ""}" data-act="fbvote" data-v="${esc(item.id)}" aria-pressed="${voted}" aria-label="${voted ? "Remove vote" : "Upvote"} (${votes})">
      ${fbThumbSVG}
      <b>${votes}</b>
    </button>
    <div class="fb-main">
      <div class="fb-head">
        <b class="fb-title">${esc(item.title || "")}</b>
        ${st !== "open" ? `<span class="fb-st st-${st}">${esc(labels[st])}</span>` : ""}
      </div>
      ${bodyHTML}
      ${noteHTML}
      <div class="fb-meta">
        <span>by ${esc(item.authorName || "Player")}${dt ? " · " + esc(dt) : ""}</span>
        ${isAdmin ? `<button type="button" class="fb-mlink${managing ? " on" : ""}" data-act="fbmanage" data-v="${esc(item.id)}">${managing ? "Close" : "Manage"}</button>` : ""}
      </div>
      ${managing ? `<div class="fb-adm">
        <div class="fb-strow">
          ${["open", "planned", "done"].map(s => `<button type="button" class="btn small${st === s ? " on" : ""}" data-act="fbstatus" data-v="${esc(item.id)}" data-k="${s}">${esc(labels[s])}</button>`).join("")}
        </div>
        <div class="fb-noterow">
          <input id="fb-note" class="fb-in" type="text" maxlength="500" data-fb-input="1" placeholder="Admin note (optional)…" value="${esc(noteVal)}">
          <button type="button" class="btn small" data-act="fbnotesave" data-v="${esc(item.id)}"${window.DS && DS.busy === "fbupd" ? " disabled" : ""}>Save</button>
        </div>
        <div class="fb-delrow">
          <button type="button" class="btn small${delConfirm ? " wax" : ""}" data-act="fbdel" data-v="${esc(item.id)}"${window.DS && DS.busy === "fbdel" ? " disabled" : ""}>${delConfirm ? "Tap again to delete" : "Delete"}</button>
        </div>
      </div>` : ""}
    </div>
  </article>`;
}

function feedbackSheet() {
  const kind = fbKind();
  const meta = FB_META[kind];
  const ds = window.DS;
  const hasDb = !!(ds && ds.available !== false && typeof ds.watchFeedback === "function");
  const user = ds && ds.user;
  const uid = user ? user.uid : null;
  const isAdmin = !!(ds && typeof ds.isFeedbackAdmin === "function" && ds.isFeedbackAdmin());
  const fb = (ds && ds.feedback) || { items: [], loaded: false, loading: false, error: null };

  if (hasDb && user && !fb.unsub && !fb.loading && !fb.error) {
    ds.watchFeedback();
  }

  const all = fb.items || [];
  const ideaCount = all.filter(x => fbItemKind(x) === "idea").length;
  const fbCount = all.filter(x => fbItemKind(x) === "feedback").length;
  const bugCount = all.filter(x => fbItemKind(x) === "bug").length;

  const tabs = `<div class="tabs">
    <button class="${kind === "idea" ? "on" : ""}" data-act="ctab" data-v="ideas">Ideas${fb.loaded ? ` (${ideaCount})` : ""}</button>
    <button class="${kind === "feedback" ? "on" : ""}" data-act="ctab" data-v="feedback">Feedback${fb.loaded ? ` (${fbCount})` : ""}</button>
    <button class="${kind === "bug" ? "on" : ""}" data-act="ctab" data-v="fixes">Fixes${fb.loaded ? ` (${bugCount})` : ""}</button>
  </div>`;

  let content = "";
  if (!hasDb) {
    content = `<div class="sec"><p class="muted">The Ideas, Feedback and Fixes boards are available in the live Daily Siege app. Sign in to submit posts and vote on favourites.</p></div>`;
  } else if (!user) {
    content = `<div class="sec"><p>Sign in to view submitted ${meta.noun}, add your own, and vote for the ones you want most.</p>
      <div class="row"><button class="btn wax" data-act="fbsignin">Sign in</button></div></div>`;
  } else {
    const items = fbSortItems(all.filter(x => fbItemKind(x) === kind));
    const openItems = items.filter(x => x.status !== "done");
    const doneItems = items.filter(x => x.status === "done");
    const compose = !!(sheet && sheet.compose);
    const busy = ds.busy === "fbadd";

    const bar = `<div class="fb-bar">
      <p class="muted">${meta.intro}</p>
      ${compose ? "" : `<button type="button" class="btn wax small" data-act="fbcompose">${meta.addBtn}</button>`}
    </div>`;

    const form = compose ? `<div class="sec fb-form">
      <input id="fb-title" class="fb-in" type="text" maxlength="120" data-fb-input="1" placeholder="${meta.titlePh}" value="${esc(FB_DRAFT.title)}">
      <textarea id="fb-body" class="fb-in fb-ta" rows="3" maxlength="1000" data-fb-input="1" placeholder="${meta.bodyPh}">${esc(FB_DRAFT.body)}</textarea>
      ${busy ? '<p role="status">Submitting…</p>' : ""}
      <div class="decision-footer"><button type="button" class="btn" data-act="fbcompose"${busy ? " disabled" : ""}>Cancel</button>
        <button type="button" class="btn wax" data-act="fbsubmit"${busy ? " disabled" : ""}>${meta.submitBtn}</button></div>
    </div>` : "";

    let listHTML = "";
    if (fb.error) {
      listHTML = `<div class="sec"><p class="muted">${esc(fb.error)}</p><div class="row"><button type="button" class="btn small" data-act="fbretry">Try again</button></div></div>`;
    } else if (!fb.loaded && fb.loading) {
      listHTML = `<div class="sec"><p class="muted">Loading ${meta.noun}…</p></div>`;
    } else if (!items.length) {
      listHTML = `<div class="sec fb-empty"><p class="muted">${meta.empty}</p></div>`;
    } else {
      listHTML = (openItems.length ? `<div class="fb-list">${openItems.map(it => fbCardHTML(it, kind, uid, isAdmin)).join("")}</div>` : "")
        + (doneItems.length ? `<div class="fb-sec"><h3>${meta.doneHeading}</h3><div class="fb-list">${doneItems.map(it => fbCardHTML(it, kind, uid, isAdmin)).join("")}</div></div>` : "");
    }

    content = bar + form + listHTML;
  }

  return head(null, meta.title, meta.sub)
    + `<div class="fb-tabs">${tabs}</div>`
    + `<div class="body">${content}<div class="spread"><button class="btn small" data-act="menuback">← Back</button><button type="button" class="btn small" data-act="fbshare">Share board link</button></div></div>`;
}
