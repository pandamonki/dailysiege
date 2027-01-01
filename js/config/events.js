// Temporary special events registry and live configuration overrides.
// Pure and deterministic: never touches Date, DOM, storage, or Math.random.
// Dates are inclusive YYYY-MM-DD strings compared lexicographically.

const EVENT_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const EVENT_ID_RE = /^[a-z0-9][a-z0-9_-]{1,31}$/;
const EVENT_MAX_CUSTOM = 20;

const EVENT_FEATURE_DEFS = {
  santaBoss: { label: "Santa on the Hill", desc: "Neutral armoured Santa boss guards the central hill each battle." },
  festiveMap: { label: "Winter Map & Snow", desc: "Snowy battlefield, decorated Christmas trees, and gentle snowfall." },
  festiveHats: { label: "Festive Hero Hats", desc: "Christmas hats on every hero sprite." },
  allowPaladin: { label: "Paladin Hero Class", desc: "Enable Paladin in hero selection and bot rosters." },
  allowNecromancer: { label: "Necromancer Hero Class", desc: "Enable Necromancer in hero selection and bot rosters." },
  allowWarModes: { label: "Extra War Modes", desc: "Enable Ranked Climb, Teams of 2, Teams of 3, Two Sides, and Rich vs Poor modes for all players." },
  allowCustomMaps: { label: "Custom Battlefield Maps", desc: "Enable Timberwall, Three Trails, Linear Ladder, Two Sides, and Figure-8 maps for all players." },
};

const EVENT_CATALOG = [
  {
    id: "christmas",
    name: "Christmas",
    summary: "Snowy winter map, decorated trees, festive hero hats, and Santa on the central hill.",
    defaultEnabled: false,
    defaultStartDate: "2026-12-19",
    defaultEndDate: "",
    featureKeys: ["santaBoss", "festiveMap", "festiveHats"],
    defaultFeatures: { santaBoss: true, festiveMap: true, festiveHats: true },
  },
  {
    id: "new_year",
    name: "New Year's",
    summary: "New Year seasonal event schedule. Toggle and set dates now; ready for New Year visuals and bonuses.",
    defaultEnabled: false,
    defaultStartDate: "",
    defaultEndDate: "",
    featureKeys: [],
    defaultFeatures: {},
  },
  {
    id: "easter",
    name: "Easter",
    summary: "Easter seasonal event schedule. Toggle and set dates now; ready for Easter visuals and bonuses.",
    defaultEnabled: false,
    defaultStartDate: "",
    defaultEndDate: "",
    featureKeys: [],
    defaultFeatures: {},
  },
  {
    id: "new_heroes",
    name: "Paladin & Necromancer",
    summary: "Enable the Paladin and Necromancer hero classes for all players (off by default; always available to owner accounts for testing).",
    defaultEnabled: false,
    defaultStartDate: "",
    defaultEndDate: "",
    featureKeys: ["allowPaladin", "allowNecromancer"],
    defaultFeatures: { allowPaladin: true, allowNecromancer: true },
  },
  {
    id: "modes_and_maps",
    name: "War Modes & Custom Maps",
    summary: "Enable extra war modes (Ranked Climb, Teams, Two Sides, Rich vs Poor) and custom battlefield maps for all players (off by default; always available to owner accounts for testing).",
    defaultEnabled: false,
    defaultStartDate: "",
    defaultEndDate: "",
    featureKeys: ["allowWarModes", "allowCustomMaps"],
    defaultFeatures: { allowWarModes: true, allowCustomMaps: true },
  },
];

const EVENT_CATALOG_MAP = Object.fromEntries(EVENT_CATALOG.map(e => [e.id, e]));

function defaultEventsMap() {
  const out = {};
  for (let i = 0; i < EVENT_CATALOG.length; i++) {
    const def = EVENT_CATALOG[i];
    out[def.id] = {
      id: def.id,
      name: def.name,
      summary: def.summary,
      enabled: !!def.defaultEnabled,
      startDate: def.defaultStartDate || "",
      endDate: def.defaultEndDate || "",
      features: { ...(def.defaultFeatures || {}) },
      custom: false,
    };
  }
  return out;
}

let ACTIVE_EVENTS = defaultEventsMap();

function cleanEventDate(raw) {
  const s = String(raw || "").trim();
  if (!s) return "";
  if (!EVENT_DATE_RE.test(s)) return null;
  const parts = s.split("-");
  const y = Number(parts[0]), m = Number(parts[1]), d = Number(parts[2]);
  if (y < 2020 || y > 2100 || m < 1 || m > 12 || d < 1 || d > 31) return null;
  const maxDay = m === 2 ? ((y % 4 === 0 && (y % 100 !== 0 || y % 400 === 0)) ? 29 : 28) : ([4, 6, 9, 11].includes(m) ? 30 : 31);
  if (d > maxDay) return null;
  return s;
}

function validateEventConfig(raw) {
  const clean = defaultEventsMap();
  const errors = [];
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return { clean, errors };
  const keys = Object.keys(raw).sort();
  let customCount = 0;
  for (let i = 0; i < keys.length; i++) {
    const id = keys[i];
    const item = raw[id];
    if (!item || typeof item !== "object" || Array.isArray(item)) {
      errors.push(`Invalid event entry: ${id}`);
      continue;
    }
    const builtIn = EVENT_CATALOG_MAP[id];
    if (!builtIn) {
      if (!EVENT_ID_RE.test(id)) {
        errors.push(`Invalid event ID: ${id}`);
        continue;
      }
      customCount++;
      if (customCount > EVENT_MAX_CUSTOM) {
        errors.push(`At most ${EVENT_MAX_CUSTOM} custom events are allowed.`);
        continue;
      }
    }
    const startDate = cleanEventDate(item.startDate);
    if (startDate === null) {
      errors.push(`${builtIn ? builtIn.name : id}: invalid start date (use YYYY-MM-DD).`);
      continue;
    }
    const endDate = cleanEventDate(item.endDate);
    if (endDate === null) {
      errors.push(`${builtIn ? builtIn.name : id}: invalid end date (use YYYY-MM-DD).`);
      continue;
    }
    if (startDate && endDate && endDate < startDate) {
      errors.push(`${builtIn ? builtIn.name : (item.name || id)}: end date must be on or after start date.`);
      continue;
    }
    const allowedFeatures = builtIn ? builtIn.featureKeys : Object.keys(EVENT_FEATURE_DEFS);
    const rawFeats = (item.features && typeof item.features === "object" && !Array.isArray(item.features)) ? item.features : {};
    const features = {};
    for (let j = 0; j < allowedFeatures.length; j++) {
      const fk = allowedFeatures[j];
      if (builtIn) {
        features[fk] = Object.hasOwn(rawFeats, fk) ? !!rawFeats[fk] : !!builtIn.defaultFeatures[fk];
      } else if (rawFeats[fk] === true) {
        features[fk] = true;
      }
    }
    if (builtIn) {
      clean[id] = {
        id: builtIn.id,
        name: builtIn.name,
        summary: builtIn.summary,
        enabled: !!item.enabled,
        startDate,
        endDate,
        features,
        custom: false,
      };
    } else {
      const name = String(item.name || "").trim().slice(0, 60);
      if (!name) {
        errors.push(`Event "${id}" needs a name.`);
        continue;
      }
      const summary = String(item.summary || "").trim().slice(0, 200);
      clean[id] = {
        id,
        name,
        summary,
        enabled: !!item.enabled,
        startDate,
        endDate,
        features,
        custom: true,
      };
    }
  }
  return { clean, errors };
}

function normalizeEventConfig(raw) {
  return validateEventConfig(raw).clean;
}

function applyEventConfig(raw) {
  ACTIVE_EVENTS = normalizeEventConfig(raw);
  return ACTIVE_EVENTS;
}

function isEventActive(eventId, dayKey) {
  const ev = ACTIVE_EVENTS && ACTIVE_EVENTS[eventId];
  if (!ev || !ev.enabled) return false;
  const d = String(dayKey || "");
  if (d) {
    if (ev.startDate && d < ev.startDate) return false;
    if (ev.endDate && d > ev.endDate) return false;
  }
  return true;
}

function isEventFeatureActive(eventId, featureKey, dayKey) {
  if (!isEventActive(eventId, dayKey)) return false;
  const ev = ACTIVE_EVENTS[eventId];
  if (!featureKey) return true;
  return !!(ev.features && ev.features[featureKey]);
}

// Checks whether any active event enables a given game feature (e.g. "santaBoss", "festiveMap", "festiveHats").
function anyEventFeatureActive(featureKey, dayKey) {
  if (!ACTIVE_EVENTS) return false;
  const keys = Object.keys(ACTIVE_EVENTS);
  for (let i = 0; i < keys.length; i++) {
    const id = keys[i];
    if (isEventFeatureActive(id, featureKey, dayKey)) return true;
  }
  return false;
}

function eventStatusOn(ev, dayKey) {
  if (!ev || !ev.enabled) return "disabled";
  const d = String(dayKey || "");
  if (d && ev.startDate && d < ev.startDate) return "scheduled";
  if (d && ev.endDate && d > ev.endDate) return "ended";
  return "active";
}
