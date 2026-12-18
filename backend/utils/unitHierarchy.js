"use strict";

/**
 * Administrative unit hierarchy helpers (region -> zone -> woreda).
 * Zones and woredas are rows in `regions` with unit_level + parent_region_id.
 */

const UNIT_LEVELS = ["region", "zone", "woreda"];
const CHILD_LEVEL = { region: "zone", zone: "woreda", woreda: null };
const LEVEL_LABEL = { region: "Region", zone: "Zone", woreda: "Woreda" };

const CACHE_TTL_MS = 30 * 1000;
const descendantCache = new Map(); // regionId -> { at, ids }
const unitCache = new Map(); // regionId -> { at, unit }

function getDb() {
  // Lazy require to avoid circular imports with models/index.js
  return require("../models");
}

function childLevelOf(level, prefs = null) {
  const next = CHILD_LEVEL[level || "region"] || null;
  if (next === "woreda" && prefs && prefs.allow_sub_units === false) {
    return null;
  }
  return next;
}

function normalizeStructurePreferences(raw) {
  const src = raw && typeof raw === "object" ? raw : {};
  const clean = (val, fallback) => {
    const s = typeof val === "string" ? val.trim() : "";
    return s || fallback;
  };
  return {
    external_structure_label: clean(src.external_structure_label, "External Structure"),
    region_label: "Region",
    zone_label: clean(src.zone_label, "Zone"),
    woreda_label: clean(src.woreda_label, "Woreda"),
    allow_sub_units: src.allow_sub_units !== false,
  };
}

function levelLabel(level, prefs = null) {
  const key = level || "region";
  if (prefs) {
    if (key === "zone" && prefs.zone_label) return prefs.zone_label;
    if (key === "woreda" && prefs.woreda_label) return prefs.woreda_label;
    if (key === "region" && prefs.region_label) return prefs.region_label;
  }
  return LEVEL_LABEL[key] || "Region";
}

function clearHierarchyCache() {
  descendantCache.clear();
  unitCache.clear();
}

/** Basic unit info: { region_id, name, unit_level, parent_region_id, is_active } (cached). */
async function getUnitInfo(regionId) {
  if (!regionId) return null;
  const hit = unitCache.get(regionId);
  if (hit && Date.now() - hit.at < CACHE_TTL_MS) return hit.unit;
  const { sequelize } = getDb();
  const [rows] = await sequelize.query(
    `SELECT region_id, name, code, unit_level, parent_region_id, is_active, structure_preferences
       FROM regions WHERE region_id = :id AND deleted_at IS NULL`,
    { replacements: { id: regionId } }
  );
  const unit = rows[0] || null;
  unitCache.set(regionId, { at: Date.now(), unit });
  return unit;
}

/** IDs of every unit below regionId (not including regionId). Cached briefly. */
async function getDescendantIds(regionId) {
  if (!regionId) return [];
  const hit = descendantCache.get(regionId);
  if (hit && Date.now() - hit.at < CACHE_TTL_MS) return hit.ids;
  const { sequelize } = getDb();
  const [rows] = await sequelize.query(
    `WITH RECURSIVE sub AS (
        SELECT region_id FROM regions WHERE parent_region_id = :id AND deleted_at IS NULL
        UNION ALL
        SELECT r.region_id FROM regions r JOIN sub s ON r.parent_region_id = s.region_id
         WHERE r.deleted_at IS NULL
     ) SELECT region_id FROM sub`,
    { replacements: { id: regionId } }
  );
  const ids = rows.map((r) => r.region_id);
  descendantCache.set(regionId, { at: Date.now(), ids });
  return ids;
}

/** Units above regionId, nearest first. */
async function getAncestors(regionId) {
  const out = [];
  let cur = await getUnitInfo(regionId);
  let guard = 0;
  while (cur && cur.parent_region_id && guard < 5) {
    const parent = await getUnitInfo(cur.parent_region_id);
    if (!parent) break;
    out.push(parent);
    cur = parent;
    guard += 1;
  }
  return out;
}

async function isDescendantOf(ancestorId, regionId) {
  if (!ancestorId || !regionId || ancestorId === regionId) return false;
  const ids = await getDescendantIds(ancestorId);
  return ids.includes(regionId);
}

/** Resolve effective structure_preferences for any unit by walking up to its root region,
 *  preserving per-zone `allow_sub_units` override when explicitly set on the zone. */
async function getStructurePreferencesForUnit(regionId) {
  if (!regionId) return normalizeStructurePreferences(null);
  const unit = await getUnitInfo(regionId);
  if (!unit) return normalizeStructurePreferences(null);
  if (!unit.parent_region_id || (unit.unit_level || "region") === "region") {
    return normalizeStructurePreferences(unit.structure_preferences);
  }
  const ancestors = await getAncestors(regionId);
  const root = ancestors[ancestors.length - 1] || unit;
  const prefs = normalizeStructurePreferences(root.structure_preferences);
  // Check the zone (either `unit` itself if zone, or `unit`'s parent if woreda) for per-zone allow_sub_units override
  const zoneUnit = (unit.unit_level || "") === "zone" ? unit : ancestors.find((a) => a.unit_level === "zone");
  if (zoneUnit && zoneUnit.structure_preferences && typeof zoneUnit.structure_preferences.allow_sub_units === "boolean") {
    prefs.allow_sub_units = zoneUnit.structure_preferences.allow_sub_units;
  }
  return prefs;
}

module.exports = {
  UNIT_LEVELS,
  childLevelOf,
  levelLabel,
  normalizeStructurePreferences,
  getStructurePreferencesForUnit,
  clearHierarchyCache,
  getUnitInfo,
  getDescendantIds,
  getAncestors,
  isDescendantOf,
};
