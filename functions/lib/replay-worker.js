// Appended to the shared scripts for replay only. Run the original seed and outcome
// functions here too, so future changes to either cannot affect this replay.
/* global self, runBattle, daySeed, battleHash */
self.onmessage = ({ data: { day, saved, fast } }) => {
  const res = runBattle(saved.plans, daySeed(day), { ...saved, finalDay: saved.final, fast });
  self.postMessage({ res, hash: battleHash(res) });
};
