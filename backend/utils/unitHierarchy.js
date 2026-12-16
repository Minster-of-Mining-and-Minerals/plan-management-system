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

function childLevelOf(level) {
  return CHILD_LEVEL[level || "region"] || null;
}

function levelLabel(level) {
  return LEVEL_LABEL[level || "region"] || "Region";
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
    `SELECT region_id, name, code, unit_level, parent_region_id, is_active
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

module.exports = {
  UNIT_LEVELS,
  childLevelOf,
  levelLabel,
  clearHierarchyCache,
  getUnitInfo,
  getDescendantIds,
  getAncestors,
  isDescendantOf,
};
