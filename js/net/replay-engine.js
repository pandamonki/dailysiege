// One verified engine per distinct set of simulation scripts, shared by all
// battles. The one recovered result predates engineId. Match its exact server
// fingerprint, never a date, war number, player, or client version.
const RECOVERED_ENGINES = {
  "7dab0beaeb44985c": "a6dc94523e6a9717827cac3232cec50e374d800424c75cb10737ee1cb7cb2ff7",
};
const ENGINE_LOADS = new Map();
const ENGINE_CACHE = "ds-replay-engines"; // survives replacement of the service worker's app shell

async function loadReplayEngine(id) {
  const url = new URL("assets/replays/" + id + ".js", location.href).href;
  // Cache storage is optional, e.g. private browsing. Verify even a cached
  // script before executing it. A bad cache entry can be repaired by fetching.
  const verified = async response => {
    if (!response?.ok) return null;
    const bytes = await response.arrayBuffer();
    const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", bytes));
    if (Array.from(digest, b => b.toString(16).padStart(2, "0")).join("") !== id) return null;
    return new Blob([bytes], { type: "text/javascript" });
  };
  let cache;
  try {
    cache = await caches.open(ENGINE_CACHE);
    const hit = await verified(await cache.match(url));
    if (hit) return hit;
  } catch { /* use the network */ }
  const controller = new AbortController(), timer = setTimeout(() => controller.abort(), 20000);
  try {
    const blob = await verified(await fetch(url, { signal: controller.signal, redirect: "error" }));
    if (!blob) throw new Error("Replay engine unavailable or invalid");
    try { await cache?.put(url, new Response(blob)); } catch { /* out of space */ }
    return blob;
  } finally { clearTimeout(timer); }
}

async function runSavedReplay(dayKey, battle, saved, fast = false) {
  const id = battle.engineId ?? RECOVERED_ENGINES[battle.resultHash];
  if (id == null) {
    // Unpinned battles can only be shown if they reproduce the official result.
    const res = runBattle(saved.plans, daySeed(dayKey), { ...saved, finalDay: saved.final, fast });
    return { res, hash: battleHash(res) };
  }
  if (typeof id !== "string" || !/^[a-f0-9]{64}$/.test(id)) throw new Error("Invalid replay engine");
  if (!ENGINE_LOADS.has(id)) {
    ENGINE_LOADS.set(id, loadReplayEngine(id).finally(() => ENGINE_LOADS.delete(id)));
  }
  const url = URL.createObjectURL(await ENGINE_LOADS.get(id));
  let worker, timer;
  try {
    worker = new Worker(url);
    return await new Promise((resolve, reject) => {
      timer = setTimeout(() => reject(new Error("Replay timed out")), 60000);
      worker.onerror = worker.onmessageerror = () => reject(new Error("Replay worker failed"));
      worker.onmessage = e => resolve(e.data);
      worker.postMessage({ day: dayKey, saved, fast });
    });
  } finally {
    clearTimeout(timer);
    worker?.terminate();
    URL.revokeObjectURL(url);
  }
}
