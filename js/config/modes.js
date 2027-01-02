// War Mode definitions and pure deterministic helpers for Daily Siege.
// Pure classic script — strictly deterministic (no DOM, Date, Math.random, or forbidden Math.*).

const MODE_DEFS = {
  classic: {
    id: "classic",
    name: "Classic",
    short: "Classic",
    desc: "Free-for-all siege with alliances, betrayals, and static shuffled castles.",
    maps: ["classic", "timberwall", "organic3"],
    defaultMap: "classic",
    rankedSeats: false,
    climbBonus: false,
    fixedTeams: false,
  },
  ranked_climb: {
    id: "ranked_climb",
    name: "Ranked Climb",
    short: "Climb",
    desc: "Castles move by rank after each battle. Razing higher-ranked castles earns escalating Climb points (+2, +4, +6…).",
    maps: ["ladder", "figure8", "classic", "timberwall", "organic3"],
    defaultMap: "ladder",
    rankedSeats: true,
    climbBonus: true,
    fixedTeams: false,
  },
  teams2: {
    id: "teams2",
    name: "Teams of 2",
    short: "Teams (2)",
    desc: "Fixed locked teams of 2 lords fighting together all week with no betrayal.",
    maps: ["classic", "timberwall", "organic3"],
    defaultMap: "classic",
    rankedSeats: false,
    climbBonus: false,
    fixedTeams: true,
    teamSize: 2,
  },
  teams3: {
    id: "teams3",
    name: "Teams of 3",
    short: "Teams (3)",
    desc: "Fixed locked teams of 3 lords fighting together all week with no betrayal.",
    maps: ["classic", "timberwall", "organic3"],
    defaultMap: "classic",
    rankedSeats: false,
    climbBonus: false,
    fixedTeams: true,
    teamSize: 3,
  },
  twosides: {
    id: "twosides",
    name: "Two Sides",
    short: "Two Sides",
    desc: "The war splits into two opposing factions fighting across three lanes on the Two Sides battlefield with locked alliances.",
    maps: ["twosides"],
    defaultMap: "twosides",
    rankedSeats: false,
    climbBonus: false,
    fixedTeams: true,
    twoSides: true,
  },
  richpoor: {
    id: "richpoor",
    name: "Rich vs Poor",
    short: "Rich vs Poor",
    desc: "A small wealthy faction with boosted gold and income faces a larger, poorer rebellion.",
    maps: ["classic", "timberwall", "organic3"],
    defaultMap: "classic",
    rankedSeats: false,
    climbBonus: false,
    fixedTeams: true,
    twoSides: true,
    richPoor: true,
  },
};

const MODE_IDS = Object.keys(MODE_DEFS);
const normModeId = id => (id && MODE_DEFS[id] ? id : "classic");
const modeDef = id => MODE_DEFS[normModeId(id)];
const mapsForMode = modeId => modeDef(modeId).maps.slice();
function validMapForMode(mapId, modeId) {
  const m = modeDef(modeId);
  return m.maps.includes(mapId) ? mapId : m.defaultMap;
}
function enabledModes(dayKey) {
  const d = dayKey !== undefined ? dayKey : (typeof currentEventDay === "function" ? currentEventDay() : "");
  const allModes = typeof anyEventFeatureActive === "function" && anyEventFeatureActive("allowWarModes", d);
  if (!allModes) return ["classic"];
  const allMaps = anyEventFeatureActive("allowCustomMaps", d);
  return allMaps ? MODE_IDS.slice() : MODE_IDS.filter(id => id !== "twosides");
}
function enabledMapsForMode(modeId, dayKey) {
  const d = dayKey !== undefined ? dayKey : (typeof currentEventDay === "function" ? currentEventDay() : "");
  const allMaps = typeof anyEventFeatureActive === "function" && anyEventFeatureActive("allowCustomMaps", d);
  const list = mapsForMode(modeId);
  if (allMaps) return list;
  return list.includes("classic") ? ["classic"] : [modeDef(modeId).defaultMap];
}

// Economy multipliers for a player's faction role (used in Rich vs Poor).
const RICH_ECON = { startMul: 2.0, baseMul: 1.8, role: "rich", label: "Rich" };
const POOR_ECON = { startMul: 0.65, baseMul: 0.7, role: "poor", label: "Poor" };
const STD_ECON = { startMul: 1, baseMul: 1, role: null, label: "" };

// Selectable team slots for fixed-team modes (used in Lobby team picker and modeTeams).
function modeTeamSlots(n, modeId) {
  const m = modeDef(modeId);
  if (!m.fixedTeams || n < 2) return null;
  if (m.richPoor) {
    const richCount = Math.max(1, Math.min(n - 1, Math.floor(n / 3)));
    return [
      { id: "rich", name: "The Wealthy", role: "rich", cap: richCount },
      { id: "poor", name: "The Rebels", role: "poor", cap: n - richCount },
    ];
  }
  if (m.twoSides) {
    const half = Math.ceil(n / 2);
    return [
      { id: "west", name: "Red Team (West)", role: "west", cap: half },
      { id: "east", name: "Blue Team (East)", role: "east", cap: n - half },
    ];
  }
  const sz = m.teamSize || 2;
  const teamCount = Math.max(2, Math.round(n / sz));
  const slots = [];
  let rem = n;
  for (let t = 0; t < teamCount; t++) {
    const take = Math.ceil(rem / (teamCount - t));
    slots.push({ id: "team" + (t + 1), name: "Team " + (t + 1), role: "team" + (t + 1), cap: take });
    rem -= take;
  }
  return slots.filter(s => s.cap > 0);
}

// Deterministic team partitioning for fixed-team modes.
// Respects optional player-chosen teamChoices ({ uid: teamId }) up to each team's cap, then auto-fills remaining lords.
// Returns array of teams: [{ id, name, role, pids: [...] }, ...] or null for non-team modes.
function modeTeams(uids, modeId, teamChoices = null) {
  const m = modeDef(modeId);
  if (!m.fixedTeams || !Array.isArray(uids) || uids.length < 2) return null;
  const slots = modeTeamSlots(uids.length, modeId);
  if (!slots || !slots.length) return null;
  const teams = slots.map(s => ({ id: s.id, name: s.name, role: s.role, pids: [] }));
  const byId = Object.fromEntries(teams.map((t, i) => [t.id, { team: t, cap: slots[i].cap }]));
  const hasChoices = teamChoices && typeof teamChoices === "object" && Object.keys(teamChoices).length > 0;
  if (!hasChoices) {
    let idx = 0;
    slots.forEach((s, i) => {
      teams[i].pids = uids.slice(idx, idx + s.cap);
      idx += s.cap;
    });
    return teams.filter(t => t.pids.length > 0);
  }
  const placed = new Set();
  for (const uid of uids) {
    const want = teamChoices[uid];
    const slot = want && byId[want];
    if (slot && slot.team.pids.length < slot.cap) {
      slot.team.pids.push(uid);
      placed.add(uid);
    }
  }
  for (const uid of uids) {
    if (placed.has(uid)) continue;
    const open = slots.findIndex((s, i) => teams[i].pids.length < s.cap);
    if (open >= 0) teams[open].pids.push(uid);
  }
  return teams.filter(t => t.pids.length > 0);
}

// Look up a lord's economy modifiers in a war mode (respecting optional lobby teamChoices).
function modeEconomyFor(uid, uids, modeId, teamChoices = null) {
  const m = modeDef(modeId);
  if (!m.richPoor) return STD_ECON;
  const teams = modeTeams(uids, modeId, teamChoices);
  if (!teams) return STD_ECON;
  if (teams[0].pids.includes(uid)) return RICH_ECON;
  if (teams[1].pids.includes(uid)) return POOR_ECON;
  return STD_ECON;
}

// Compute the seat order for a given day in Ranked Climb mode.
// Day 1 uses the base roster order; Days 2+ sort strictly by standings rank (1st at index 0).
function rankOrderedRoster(roster, dayNo, pts, stats, seedKey, modeId) {
  const m = modeDef(modeId);
  if (!m.rankedSeats || dayNo <= 1 || !Array.isArray(roster) || roster.length < 2) return roster;
  const pids = roster.map(p => p.uid || p.id);
  const hasAnyPts = pids.some(id => (pts && pts[id] || 0) > 0);
  if (!hasAnyPts) return roster;
  const byId = Object.fromEntries(roster.map(p => [p.uid || p.id, p]));
  const sorted = pids.slice().sort((a, b) => {
    const dp = ((pts && pts[b]) || 0) - ((pts && pts[a]) || 0);
    if (dp) return dp;
    if (typeof compareStandings === "function" && stats) return compareStandings(a, b, stats, seedKey);
    return a < b ? -1 : a > b ? 1 : 0;
  });
  return sorted.map(id => byId[id]);
}

// League label for a seat index on Figure-8 (King of the Hill).
function figure8Role(seatIdx, total) {
  if (total < 2) return { league: "top", isKing: true, label: "The King" };
  const nTop = Math.ceil(total / 2);
  if (seatIdx === 0) return { league: "top", isKing: true, label: "The King" };
  if (seatIdx < nTop) return { league: "top", isKing: false, label: "Top League" };
  return { league: "bottom", isKing: false, label: "Bottom League" };
}
