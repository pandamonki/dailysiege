// Free item spinner: raising a castle to Fortress or Citadel offers a pick of three different items of the matching tier

const SPIN_DAYS = { 2: 1, 5: 2 };  // day of the week -> item tier on offer
const SPIN_GOLD = 200;
// A deferred gift can become entirely duplicates before it is opened.
const spinGoldAvailable = () => !!S.spin && (S.items.length >= ITEM_SLOTS || S.spin.offer.every(k => ownsHeroItem(S, k)));
const spinPool = (tier, owned) => Object.keys(ITEMS).filter(k => { const it = ITEMS[k]; return it.tier === tier && !it.fixed && !it.unique && k !== "rapier" && !(owned || []).includes(k); });
const spinHash = s => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return h >>> 0; };
// the three offered items are fixed by the player, the week, the day and the tier, so closing or reloading the game never rerolls them
function rollSpin(seed, tier, owned) {
  const pool = spinPool(tier, owned), rng = mulberry(spinHash(seed));
  for (let i = pool.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [pool[i], pool[j]] = [pool[j], pool[i]]; }
  return pool.slice(0, 3);
}
// what today's spin is for this lord: null for none, "wait" until yesterday's result is in, else { tier, bonus }
function spinPlan() {
  const day = curDayNo(), base = SPIN_DAYS[day]; if (!base) return null;
  if (!isLive()) return { tier: base, bonus: false };
  const ck = liveClock(); if (!LIVE.battles[addDays(ck.planDay, -1)]) return "wait";
  const ids = rosterFor(ck.week).map(p => p.uid), pts = standings(ck.week), order = ids.slice().sort((x, y) => (pts[x] || 0) - (pts[y] || 0)), n = order.length, i = order.indexOf(LIVE.uid);
  if (i < 0) return null;
  if (n >= 5 && i >= n - 2) return null;                      // the top two have no need of charity
  if (n >= 3 && i === 0) return { tier: Math.min(3, base + 1), bonus: true }; // the lord at the bottom gets a better draw
  return { tier: base, bonus: false };
}
// a gift that was never claimed lasts for the week it was won. The offline practice game keeps its save from week to week, so a Friday gift
// left unclaimed used to come back the next Wednesday and Thursday
function spinStale() {
  const sp = S && S.spin; if (!sp) return false;
  if (isLive()) return !!sp.week && sp.week !== liveClock().week;
  return sp.day > curDayNo() || (sp.at && Date.now() - sp.at > 6 * 864e5);
}
// true when a spin should open now. It opens once by itself; if it is closed it waits behind the gift button (spinopen) until it is claimed.
function spinCheck() {
  if (!S) return false;
  if (S.spin && spinStale()) S.spin = null;
  if (S.spin) { if (S.spin.shown) return false; S.spin.shown = true; return true; }
  if (S.lobbyPrep || S.ob) return false;
  const day = curDayNo(); if (!SPIN_DAYS[day] || (S.spinSeen || {})[day]) return false;
  const plan = spinPlan(); if (plan === "wait") return false;
  S.spinSeen = S.spinSeen || {}; S.spinSeen[day] = 1; if (!plan) return false;
  if (!S.spinSeed) S.spinSeed = Math.floor(Math.random() * 1e9);
  const seed = (isLive() ? LIVE.uid + "|" + liveClock().week : "p" + S.spinSeed) + "|" + day + "|" + plan.tier;
  S.spin = { tier: plan.tier, day, bonus: plan.bonus, offer: rollSpin(seed, plan.tier, S.items.concat(S.rapierPack || [])), week: isLive() ? liveClock().week : null, at: Date.now(), shown: true };
  return true;
}
function endSpin() { S.spin = null; sheet = (sheet && sheet.back) || null; }
// A claimed gift survives both a manual reset and an abandoned draft.
// Only refund a sale if that version of the inventory held the sold item.
function keepGiftOnReset(gift, replaced) {
  for (const snap of planBackups()) {
    const items = snap.items;
    if (ownsHeroItem(snap, gift)) continue;
    // An item equipped in the draft may still be in the opening backpack.
    // On reset the gift takes its place there, preserving six active slots.
    const canSwap = k => k && !(k === "rapier" && snap.rapierPack);
    const sold = canSwap(replaced) && ownsHeroItem(snap, replaced) ? replaced :
      items.length >= ITEM_SLOTS && [...items, snap.rapierPack].find(k => canSwap(k) && !ownsHeroItem(S, k));
    if (sold) {
      if (isLive()) {
        const swaps = S.giftSwaps || (S.giftSwaps = []);
        if (!swaps.some(s => s.day === S.day && s.sold === sold && s.gift === gift)) swaps.push({ day: S.day, sold, gift });
      }
      snap.gold += itemRefund(sold, snap);
      if (snap.itemBought) delete snap.itemBought[sold];
      if (sold === snap.rapierPack) { snap.rapierPack = gift; continue; }
      items.splice(items.indexOf(sold), 1);
    }
    if (items.length < ITEM_SLOTS) items.push(gift);
  }
}

const REEL_N = 24, REEL_PX = 52, REEL_SETTLE = 3.7; // images on each reel, the height of one, and the seconds before everything has stopped
// Open the gift from its button (it was closed, or came in while something else was open)
function spinOpen() { if (S && S.spin) sheet = { type: "spin" }; }
// The gift screen: three reels and one description panel. It starts on "Roll for your gift"; Roll sets the reels spinning, Stop slows them
// down until they land on the three items (always the same three: the roll is for show, the offer is fixed by rollSpin). The first item is
// picked with a golden glow; tapping another shows its description instead, and the one button takes whichever is picked.
// stage lives on the gift itself once it has landed (rolled), so closing and reopening never asks for a second roll.
function spinStage() { const sp = S.spin; if (sp.rolled) return sheet.t0 && Date.now() - sheet.t0 < REEL_SETTLE * 1000 ? "stopping" : "done"; return sheet.stage === "spin" ? "spin" : "ready"; }
function spinSheet() {
  const sp = S.spin, pool = spinPool(sp.tier, []), pend = sheet.pend;
  const close = `<button class="x" data-act="close" aria-label="Close for now">✕</button>`;
  // slots full: the choice of what to replace comes first, so it is never hidden below the three items
  if (pend) return `<header><div><h2>Day ${sp.day} gift</h2><div class="sub">Your item slots are full</div></div>${close}</header><div class="body">
    <p class="note gold"><b>Pick an item to swap for ${esc(ITEMS[pend].name)}.</b> Today's purchases refund in full. Older items sell for half price.${S.rapierPack ? " Your Rapier slot is reserved for the backpack item if you lose the sword." : ""}</p>
    <div class="islots rep">${S.items.filter(j => j !== "rapier" || !S.rapierPack).map(j => `<button class="islot" data-act="spinrep" data-v="${j}"><img alt="" src="${itemURL(j)}"><b>${esc(ITEMS[j].name)}</b><span class="muted">+${itemRefund(j)}g</span></button>`).join("")}</div>
    <div class="row"><button class="btn" data-act="spinno">Choose differently</button></div></div>`;
  // The page redraws whenever any lord's data changes. renderSheet leaves this sheet alone while its markup is unchanged (see render.js), so a redraw never restarts the reels.
  const stage = spinStage(), available = sp.offer.find(k => !ownsHeroItem(S, k));
  const pick = sp.offer.includes(sheet.sel) ? sheet.sel : available || sp.offer[0];
  const loop = i => { const imgs = Array.from({ length: 8 }, (_, j) => pool[(j * 5 + i * 3 + j * j) % pool.length]); return `<div class="strip loop" style="--d:${(.5 + .07 * i).toFixed(2)}s;--end:-${8 * REEL_PX}px">${imgs.concat(imgs).map(k => `<img alt="" src="${itemURL(k, REEL_PX)}">`).join("")}</div>`; };
  const land = (k, i) => `<div class="strip" style="--d:${(1.5 + .55 * i).toFixed(2)}s;--end:-${(REEL_N - 1) * REEL_PX}px">${Array.from({ length: REEL_N }, (_, j) => `<img alt="" src="${itemURL(j === REEL_N - 1 ? k : pool[(j * 7 + i * 3 + j * j) % pool.length], REEL_PX)}">`).join("")}</div>`;
  const reels = sp.offer.map((k, i) => stage === "ready" ? `<div class="reel idle"><span>?</span></div>`
    : stage === "spin" ? `<div class="reel">${loop(i)}</div>`
    : `<button class="reel pick${k === pick && stage === "done" ? " on" : ""}" data-act="spinsel" data-v="${k}" aria-label="${esc(ITEMS[k].name)}" aria-pressed="${k === pick}">${land(k, i)}</button>`).join("");
  const desc = stage === "done" || stage === "stopping" ? `<div class="spindesc"><b>${esc(ITEMS[pick].name)}</b><span class="muted">${esc(itemDesc(pick))}</span></div>`
    : `<div class="spindesc"><b>${stage === "spin" ? "Spinning…" : "Roll for your gift"}</b><span class="muted">${stage === "spin" ? "Tap Stop to reveal" : `Tier ${sp.tier} gift`}</span></div>`;
  const btn = stage === "ready" ? `<button class="btn wax" data-act="spinroll">🎲 Roll</button>` : stage === "spin" ? `<button class="btn wax" data-act="spinstop">Stop</button>`
    : ownsHeroItem(S, pick) ? '<button class="btn" disabled>Already owned</button>'
    : `<button class="btn wax" data-act="spinpick" data-v="${pick}" aria-label="Pick ${esc(ITEMS[pick].name)}">Pick item</button>`;
  return `<header><div><h2>Day ${sp.day} gift</h2><div class="sub">${sp.bonus ? "Underdog bonus: " : ""}one free tier ${sp.tier} item</div></div>${close}</header><div class="body">
    <div class="spin st-${stage}${stage === "stopping" ? " go" : ""}">
      <div class="spinrow">${reels}</div>
      <div class="spinlow">${desc}<div class="spinbtns">${btn}</div></div></div>
    ${spinGoldAvailable() && (stage === "done" || stage === "stopping") ? `<p class="muted">${available ? "Item slots full. Pick one to swap." : "You already own every item on offer."}</p><div class="row"><b id="gift-gold">${SPIN_GOLD} gold</b><button class="btn" data-act="spingold" aria-describedby="gift-gold">Take gold instead</button></div>` : ""}</div>`;
}
