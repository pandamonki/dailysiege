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

function archivedEngine(ref, formatRef = ref) {
  const [list, entry] = formatRef ? filesAt(formatRef, [manifest, worker])
    : [manifest, worker].map(p => readFileSync(path.join(root, p), "utf8"));
  const { SIM_FILES, WORLD_FILES } = JSON.parse(list);
  return engine.replayEngine([...filesAt(ref, [...SIM_FILES, ...WORLD_FILES]), entry]);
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
  // The verified Day 4 result predates snapshots. Its exact server sources
  // use the same file list as the first snapshot release.
  const restored = archivedEngine("484cc9921957eed1e683b2639ce54d430e068907", first);
  if (restored.id !== "a6dc94523e6a9717827cac3232cec50e374d800424c75cb10737ee1cb7cb2ff7") {
    throw new Error("Recovered replay engine changed");
  }
  if (!seen.has(restored.id)) { seen.add(restored.id); yield restored; }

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
