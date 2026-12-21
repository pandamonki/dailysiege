// Hosting deploys replace dist/. Rebuild its immutable replay assets from the
// mainline commits that could have fought battles, not just today's checkout.
// Read old sources as data. Never execute code from a historical checkout.
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import engine from "../functions/lib/replay-engine.js";

const root = fileURLToPath(new URL("../", import.meta.url));
const manifest = "functions/lib/engine-files.json", worker = "functions/lib/replay-worker.js";
const git = (...args) => execFileSync("git", args, { cwd: root, encoding: "utf8" }).trim();

// Read all scripts in a single Git invocation, preserving exact file boundaries.
function filesAt(ref, paths) {
  const data = execFileSync("git", ["cat-file", "--batch"], {
    cwd: root, input: paths.map(p => ref + ":" + p + "\n").join(""), maxBuffer: 16 * 1024 * 1024,
  });
  let pos = 0;
  return paths.map(p => {
    const end = data.indexOf(10, pos), [, type, size] = data.toString("utf8", pos, end).split(" ");
    if (type !== "blob") throw new Error("Missing replay source " + ref + ":" + p);
    pos = end + 1 + Number(size) + 1;
    return data.toString("utf8", end + 1, pos - 1);
  });
}

// Record the maximum HP at each change for the current replay inspector. These
// two insertions from cf437bc6 only observe frames, leaving combat untouched.
function recordHealth(source) {
  const meta = "  const meta = () => ents.map(e => ({";
  const frame = "      let fl = e.dead ? 1 : 0;";
  return source
    .replace(meta, `  const maxHpHistory = [];
${meta} maxHpHistory: maxHpHistory[e.id],`)
    .replace(frame, `      const maxhp = Math.round(e.maxhp), history = maxHpHistory[i] || (maxHpHistory[i] = []);
      if (!history.length || history[history.length - 1].maxhp !== maxhp) history.push({ t, maxhp });
${frame}`);
}

function archivedEngine(ref, formatRef = ref, { omit = [], observeHealth = false } = {}) {
  const [list, entry] = formatRef ? filesAt(formatRef, [manifest, worker])
    : [manifest, worker].map(p => readFileSync(path.join(root, p), "utf8"));
  const { SIM_FILES, WORLD_FILES } = JSON.parse(list);
  const paths = [...SIM_FILES, ...WORLD_FILES].filter(p => !omit.includes(p));
  const scripts = filesAt(ref, paths);
  if (observeHealth) {
    const index = paths.indexOf("js/sim/battle.js");
    scripts[index] = recordHealth(scripts[index]);
  }
  return engine.replayEngine([...scripts, entry]);
}

export function *replayArchive({ full = false } = {}) {
  const current = engine.currentEngine();
  yield current;
  const seen = new Set([current.id]);
  // Shallow CI and source-only installs can test the current worker. Never
  // publish a production build from one, or older assets would disappear.
  if (!existsSync(path.join(root, ".git")) || git("rev-parse", "--is-shallow-repository") === "true") {
    if (full) throw new Error("Deploy requires the full Git history for saved battle replays.");
    return;
  }

  const first = git("log", "--first-parent", "--diff-filter=A", "-1", "--format=%H", "--", manifest);
  // Battles before snapshots use the first release's worker. The first result
  // includes the corrected sudden-death placements and predates tavern bets.
  const recovered = [
    ["2edc388e70c1b456fa4867be8ffcc015b4acf5d8", "e8633613038869e5dbd33d708d63916cc5c90554dc095aa0617dea8763eb230c", { omit: ["js/config/bets.js"], observeHealth: true }],
    ["1208442114985e014d01dbbb22d6c803f7781a73", "2046b4e2322626c373ee806e51dcbd32bd94b79b2ef1e9af791789c06ba557ab", { observeHealth: true }],
    ["9f7678764a16e1b6b4ec75ba6af81d59dbaf8d14", "d6b626494a3463b7c9806e242b68942cc9c7dca6dabdcac3dc5b8b372c73e3f1", { observeHealth: true }],
    ["484cc9921957eed1e683b2639ce54d430e068907", "a6dc94523e6a9717827cac3232cec50e374d800424c75cb10737ee1cb7cb2ff7"],
  ];
  for (const [ref, id, options] of recovered) {
    const restored = archivedEngine(ref, first, options);
    if (restored.id !== id) throw new Error("Recovered replay engine changed for " + ref);
    if (!seen.has(restored.id)) { seen.add(restored.id); yield restored; }
  }

  if (!first) {
    if (full) throw new Error("No committed replay manifest found.");
    return;
  }
  const revisions = git("log", "--first-parent", "--format=%H", first + "..HEAD", "--",
    manifest, worker, "js/config", "js/sim", "js/core", "js/net/clock.js", "js/net/world.js");
  for (const ref of [first, ...revisions.split("\n").filter(Boolean)]) {
    const snapshot = archivedEngine(ref);
    if (!seen.has(snapshot.id)) { seen.add(snapshot.id); yield snapshot; }
  }
}
