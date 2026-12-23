// Appended to the shared scripts for replay only. Run the original seed and outcome
// functions here too, so future changes to either cannot affect this replay.
/* global self, runBattle, daySeed, battleHash, applyBalanceOverrides, ACTIVE_BALANCE_OVERRIDES */
self.onmessage = ({ data: { day, saved, fast } }) => {
  if (typeof applyBalanceOverrides === "function" && (saved.balanceOverrides || Object.keys(ACTIVE_BALANCE_OVERRIDES).length)) {
    applyBalanceOverrides(saved.balanceOverrides || null);
  }
  const res = runBattle(saved.plans, daySeed(day), { ...saved, finalDay: saved.final, fast });
  self.postMessage({ res, hash: battleHash(res) });
};
