// Hosting and Cloud Functions independently derive the same asset name from
// the exact scripts fought, in load order. No game or player data is included.
const { createHash } = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");
const { SIM_FILES, WORLD_FILES, ROOT } = require("./game");

function replayEngine(scripts) {
  // This framing is part of the archive format. The worker itself is versioned
  // alongside the scripts. Normalize checkouts with Windows line endings.
  const source = scripts.map(s => s.replace(/\r\n/g, "\n")).join("\n;\n");
  return { id: createHash("sha256").update(source).digest("hex"), source };
}

function currentEngine() {
  const scripts = [...SIM_FILES, ...WORLD_FILES].map(file => fs.readFileSync(path.join(ROOT, file), "utf8"));
  return replayEngine([...scripts, fs.readFileSync(path.join(__dirname, "replay-worker.js"), "utf8")]);
}

module.exports = { currentEngine, replayEngine };
