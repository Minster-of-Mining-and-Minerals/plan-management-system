"use strict";

/**
 * External structure: zones under a region, woredas under a zone.
 * A unit can only create / change units directly below it, and woredas can't have any.
 */

const { Op } = require("sequelize");
const { Region, RegionalStructure, RegionalBrandingSetting, User, sequelize } = require("../models");
const regionalPlanService = require("./regionalPlanService");
const {
  childLevelOf,
  levelLabel,
  normalizeStructurePreferences,
  getStructurePreferencesForUnit,
  clearHierarchyCache,
} = require("../utils/unitHierarchy");

function httpError(status, message) {
  const e = new Error(message);
  e.status = status;
  return e;
}

/**
 * Tree of units below rootId (rootId included as the root node).
 * Each node: { region_id, name, code, unit_level, parent_region_id, is_active,
 *   users_count, departments_count, children: [...] }
 */
async function getTree(rootId, { includeRoot = true } = {}) {
  const [rows] = await sequelize.query(
    `WITH RECURSIVE t AS (
        SELECT region_id, name, code, description, unit_level, parent_region_id, is_active, structure_preferences, created_at
          FROM regions WHERE region_id = :rootId AND deleted_at IS NULL
        UNION ALL
        SELECT r.region_id, r.name, r.code, r.description, r.unit_level, r.parent_region_id, r.is_active, r.structure_preferences, r.created_at
          FROM regions r JOIN t ON r.parent_region_id = t.region_id
         WHERE r.deleted_at IS NULL
     )
     SELECT t.*,
       (SELECT COUNT(*) FROM users u WHERE u.region_id = t.region_id AND u.is_active = true)::int AS users_count,
       (SELECT COUNT(*) FROM regional_structures s WHERE s.region_id = t.region_id AND s.deleted_at IS NULL)::int AS departments_count
       FROM t ORDER BY t.name ASC`,
    { replacements: { rootId } }
  );
  if (!rows.length) throw httpError(404, "Unit not found.");
  const prefs = await getStructurePreferencesForUnit(rootId);
  return buildTree(rows, rootId, includeRoot, prefs);
}

function buildTree(rows, rootId, includeRoot, defaultPrefs = null) {
  const byId = new Map();
  const rawAllowById = new Map();
  rows.forEach((r) => {
    if (r.structure_preferences && typeof r.structure_preferences.allow_sub_units === "boolean") {
      rawAllowById.set(r.region_id, r.structure_preferences.allow_sub_units);
    }
    const unitPrefs = defaultPrefs
      ? {
          ...defaultPrefs,
          ...(rawAllowById.has(r.region_id) ? { allow_sub_units: rawAllowById.get(r.region_id) } : {}),
        }
      : normalizeStructurePreferences(r.structure_preferences);
    byId.set(r.region_id, {
      ...r,
      unit_level: r.unit_level || "region",
      unit_level_label: levelLabel(r.unit_level, unitPrefs),
      child_unit_level: childLevelOf(r.unit_level, unitPrefs),
      structure_preferences: unitPrefs,
      children: [],
    });
  });
  let root = null;
  for (const node of byId.values()) {
    if (node.region_id === rootId) root = node;
    else if (byId.has(node.parent_region_id)) byId.get(node.parent_region_id).children.push(node);
  }
  const propagatePrefs = (node, prefs) => {
    const effectiveAllow = rawAllowById.has(node.region_id)
      ? rawAllowById.get(node.region_id)
      : prefs.allow_sub_units;
    const nodePrefs = { ...prefs, allow_sub_units: effectiveAllow };
    node.structure_preferences = nodePrefs;
    node.unit_level_label = levelLabel(node.unit_level, nodePrefs);
    node.child_unit_level = childLevelOf(node.unit_level, nodePrefs);
    node.children.forEach((c) => propagatePrefs(c, nodePrefs));
  };
  if (root && !defaultPrefs) {
    // Federal tree: each top-level region carries its own structure_preferences down to its subtree
    root.children.forEach((regionNode) => {
      propagatePrefs(regionNode, normalizeStructurePreferences(regionNode.structure_preferences));
    });
  }
  const countDesc = (n) => n.children.reduce((acc, c) => acc + 1 + countDesc(c), 0);
  for (const node of byId.values()) node.descendants_count = countDesc(node);
  return includeRoot ? root : root?.children || [];
}

/** Federal view: every region with its zones and woredas. */
async function getFederalTree() {
  const [rows] = await sequelize.query(
    `SELECT r.region_id, r.name, r.code, r.description, r.unit_level, r.parent_region_id, r.is_active, r.structure_preferences, r.created_at,
       (SELECT COUNT(*) FROM users u WHERE u.region_id = r.region_id AND u.is_active = true)::int AS users_count,
       (SELECT COUNT(*) FROM regional_structures s WHERE s.region_id = r.region_id AND s.deleted_at IS NULL)::int AS departments_count
       FROM regions r WHERE r.deleted_at IS NULL ORDER BY r.name ASC`
  );
  const virtualRoot = "__all__";
  const patched = rows.map((r) => ({ ...r, parent_region_id: r.parent_region_id || virtualRoot }));
  patched.push({ region_id: virtualRoot, name: "All Regions", unit_level: "root", parent_region_id: null, is_active: true });
  const root = buildTree(patched, virtualRoot, true);
  return root.children;
}

async function assertDirectChild(parentId, unitId) {
  const unit = await Region.findByPk(unitId);
  if (!unit || unit.parent_region_id !== parentId) {
    throw httpError(404, "Unit not found under this region/zone.");
  }
  return unit;
}

async function createChildUnit(parentId, payload = {}) {
  const parent = await Region.findByPk(parentId);
  if (!parent) throw httpError(404, "Parent unit not found.");
  if (!parent.is_active) throw httpError(400, "Cannot add units under an inactive unit.");

  const prefs = await getStructurePreferencesForUnit(parentId);
  const rawChildLevel = childLevelOf(parent.unit_level);
  if (!rawChildLevel) throw httpError(400, `${levelLabel("woreda", prefs)} units cannot have an external structure.`);
  if (rawChildLevel === "woreda" && prefs.allow_sub_units === false) {
    throw httpError(
      400,
      `Sub-units (${levelLabel("woreda", prefs)}) under ${levelLabel("zone", prefs)} are disabled by the top region configuration.`
    );
  }
  const level = rawChildLevel;

  const lbl = levelLabel(level, prefs);
  const name = String(payload.name || "").trim();
  const code = String(payload.code || "").trim().toUpperCase();
  if (!name) throw httpError(400, `${lbl} name is required.`);
  if (!code) throw httpError(400, `${lbl} code is required.`);

  const dupCode = await Region.findOne({ where: { code } });
  if (dupCode) throw httpError(400, `The code '${code}' is already used by '${dupCode.name}'.`);
  const dupName = await Region.findOne({
    where: { parent_region_id: parentId, name: { [Op.iLike]: name } },
  });
  if (dupName) throw httpError(400, `A ${lbl.toLowerCase()} named '${name}' already exists here.`);

  const parentBranding = await RegionalBrandingSetting.findOne({ where: { region_id: parentId } });

  const zoneAllowSubUnits =
    level === "zone"
      ? typeof payload.allow_sub_units === "boolean"
        ? payload.allow_sub_units
        : prefs.allow_sub_units !== false
      : undefined;

  const unit = await sequelize.transaction(async (t) => {
    const created = await Region.create(
      {
        name,
        code,
        description: payload.description?.trim() || null,
        unit_level: level,
        parent_region_id: parentId,
        is_active: true,
        national_reporting_method: "form_based",
        form_reporting_active: true,
        ...(level === "zone" ? { structure_preferences: { allow_sub_units: zoneAllowSubUnits } } : {}),
      },
      { transaction: t }
    );

    await RegionalBrandingSetting.create(
      {
        region_id: created.region_id,
        system_name_full: `${name} ${lbl} PMS`,
        system_name_short: `${code} PMS`,
        system_tagline: `${lbl} Planning and Reporting — ${name}`,
        logo_primary_path: parentBranding?.logo_primary_path || "/logo-only.png",
        primary_color: parentBranding?.primary_color || "#0C4A6E",
        secondary_color: parentBranding?.secondary_color || "#64748B",
        accent_color: parentBranding?.accent_color || "#CA8A04",
      },
      { transaction: t }
    );

    // Same defaults as a region (plan management is hidden for zones/woredas for now)
    await regionalPlanService.initializeRegionalPlanningDefaults(created.region_id, t);
    return created;
  });

  clearHierarchyCache();
  return unit;
}

async function updateChildUnit(parentId, unitId, payload = {}) {
  const unit = await assertDirectChild(parentId, unitId);
  const updates = {};
  if (payload.name !== undefined) {
    const name = String(payload.name).trim();
    if (!name) throw httpError(400, "Name cannot be empty.");
    const dup = await Region.findOne({
      where: { parent_region_id: parentId, name: { [Op.iLike]: name }, region_id: { [Op.ne]: unitId } },
    });
    if (dup) throw httpError(400, `'${name}' already exists here.`);
    updates.name = name;
  }
  if (payload.code !== undefined) {
    const code = String(payload.code).trim().toUpperCase();
    if (!code) throw httpError(400, "Code cannot be empty.");
    const dup = await Region.findOne({ where: { code, region_id: { [Op.ne]: unitId } } });
    if (dup) throw httpError(400, `The code '${code}' is already used by '${dup.name}'.`);
    updates.code = code;
  }
  if (payload.description !== undefined) updates.description = payload.description?.trim() || null;
  if (unit.unit_level === "zone" && typeof payload.allow_sub_units === "boolean") {
    updates.structure_preferences = {
      ...(unit.structure_preferences && typeof unit.structure_preferences === "object" ? unit.structure_preferences : {}),
      allow_sub_units: payload.allow_sub_units,
    };
  }
  await unit.update(updates);
  clearHierarchyCache();
  return unit;
}

async function setChildUnitStatus(parentId, unitId, isActive) {
  const unit = await assertDirectChild(parentId, unitId);
  await unit.update({ is_active: Boolean(isActive) });
  clearHierarchyCache();
  return unit;
}

async function deleteChildUnit(parentId, unitId) {
  const unit = await assertDirectChild(parentId, unitId);
  const [users, children, departments] = await Promise.all([
    User.count({ where: { region_id: unitId } }),
    Region.count({ where: { parent_region_id: unitId } }),
    RegionalStructure.count({ where: { region_id: unitId } }),
  ]);
  if (users || children || departments) {
    throw httpError(
      400,
      `Cannot delete '${unit.name}': it still has ${users} user(s), ${children} unit(s) below it and ${departments} department(s). Deactivate it instead.`
    );
  }
  await unit.destroy();
  clearHierarchyCache();
  return { success: true };
}

async function updateStructurePreferences(regionId, payload = {}) {
  const region = await Region.findByPk(regionId);
  if (!region) throw httpError(404, "Region not found.");
  if ((region.unit_level || "region") !== "region") {
    throw httpError(400, "Structure naming preferences can only be configured at the Region level.");
  }

  const cleanOpt = (v) => {
    const s = typeof v === "string" ? v.trim() : "";
    return s.length > 0 ? s.slice(0, 80) : null;
  };

  const nextPrefs = {};
  const extLabel = cleanOpt(payload.external_structure_label);
  const zoneLabel = cleanOpt(payload.zone_label);
  const woredaLabel = cleanOpt(payload.woreda_label);
  if (extLabel) nextPrefs.external_structure_label = extLabel;
  if (zoneLabel) nextPrefs.zone_label = zoneLabel;
  if (woredaLabel) nextPrefs.woreda_label = woredaLabel;
  if (typeof payload.allow_sub_units === "boolean") {
    nextPrefs.allow_sub_units = payload.allow_sub_units;
  } else if (region.structure_preferences && typeof region.structure_preferences.allow_sub_units === "boolean") {
    nextPrefs.allow_sub_units = region.structure_preferences.allow_sub_units;
  }

  await region.update({ structure_preferences: nextPrefs });
  clearHierarchyCache();
  return normalizeStructurePreferences(nextPrefs);
}

module.exports = {
  getTree,
  getFederalTree,
  createChildUnit,
  updateChildUnit,
  setChildUnitStatus,
  deleteChildUnit,
  updateStructurePreferences,
};
