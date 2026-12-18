"use strict";

const externalStructureService = require("../../services/externalStructureService");
const { hasPermissionWithUnitLevelFallback } = require("../../middlewares/authMiddleware");
const { isDescendantOf } = require("../../utils/unitHierarchy");
const {
  isSuperAdminActor,
  isRegionalActor,
  isCompanyActor,
  isPurchasingCenterActor,
} = require("../../utils/structureScopeUtils");

function hasPerm(req, action) {
  return (
    hasPermissionWithUnitLevelFallback(req, "regional_external_structure", action) ||
    hasPermissionWithUnitLevelFallback(req, "regional_structures", action)
  );
}

function fail(res, error, fallback) {
  if (!error.status) console.error(fallback, error);
  return res.status(error.status || 500).json({ success: false, message: error.message || fallback });
}

/**
 * The unit itself OR a parent unit (e.g. Regional Admin managing child units under its zones)
 * with the external structure permission may manage units directly below `parentId`.
 * Federal admins with REGIONS:MANAGE / super admin may also manage.
 */
async function assertCanManage(req, parentId, action) {
  if (isSuperAdminActor(req)) return;
  if (isCompanyActor(req) || isPurchasingCenterActor(req)) {
    const e = new Error("Access denied.");
    e.status = 403;
    throw e;
  }
  if (isRegionalActor(req)) {
    const isOwn = req.user.region_id === parentId;
    const isDescendant =
      !isOwn &&
      ((Array.isArray(req.user.descendant_region_ids) && req.user.descendant_region_ids.includes(parentId)) ||
        (await isDescendantOf(req.user.region_id, parentId)));
    if (!isOwn && !isDescendant) {
      const e = new Error("You can only manage units within your own administrative hierarchy.");
      e.status = 403;
      throw e;
    }
    if (!hasPerm(req, action)) {
      const e = new Error(`Access denied: missing regional_external_structure:${action} permission.`);
      e.status = 403;
      throw e;
    }
    return;
  }
  const perms = (req.user?.permissions || []).map((p) => String(p).toLowerCase());
  if (!perms.includes("regions:manage") && !perms.includes(`regions:${action}`)) {
    const e = new Error("Access denied: missing region management permission.");
    e.status = 403;
    throw e;
  }
}

async function getTree(req, res) {
  try {
    const tree = await externalStructureService.getTree(req.params.id);
    return res.json({ success: true, data: tree });
  } catch (error) {
    return fail(res, error, "Failed to load external structure.");
  }
}

async function getFederalTree(req, res) {
  try {
    if (isRegionalActor(req) || isCompanyActor(req) || isPurchasingCenterActor(req)) {
      return res.status(403).json({ success: false, message: "Only federal users can view all regions." });
    }
    const perms = (req.user?.permissions || []).map((p) => String(p).toLowerCase());
    if (!isSuperAdminActor(req) && !perms.includes("regions:read") && !perms.includes("regions:manage")) {
      return res.status(403).json({ success: false, message: "Access denied: missing regions:read permission." });
    }
    const tree = await externalStructureService.getFederalTree();
    return res.json({ success: true, data: tree });
  } catch (error) {
    return fail(res, error, "Failed to load regional structure.");
  }
}

async function createChildUnit(req, res) {
  try {
    await assertCanManage(req, req.params.id, "create");
    const unit = await externalStructureService.createChildUnit(req.params.id, req.body);
    return res.status(201).json({ success: true, message: `${unit.name} created.`, data: unit });
  } catch (error) {
    return fail(res, error, "Failed to create unit.");
  }
}

async function updateChildUnit(req, res) {
  try {
    await assertCanManage(req, req.params.id, "update");
    const unit = await externalStructureService.updateChildUnit(req.params.id, req.params.unitId, req.body);
    return res.json({ success: true, message: "Unit updated.", data: unit });
  } catch (error) {
    return fail(res, error, "Failed to update unit.");
  }
}

async function setChildUnitStatus(req, res) {
  try {
    await assertCanManage(req, req.params.id, "update");
    const unit = await externalStructureService.setChildUnitStatus(
      req.params.id,
      req.params.unitId,
      req.body.is_active
    );
    return res.json({
      success: true,
      message: unit.is_active ? "Unit activated." : "Unit deactivated.",
      data: unit,
    });
  } catch (error) {
    return fail(res, error, "Failed to change unit status.");
  }
}

async function deleteChildUnit(req, res) {
  try {
    await assertCanManage(req, req.params.id, "delete");
    const result = await externalStructureService.deleteChildUnit(req.params.id, req.params.unitId);
    return res.json({ success: true, message: "Unit deleted.", data: result });
  } catch (error) {
    return fail(res, error, "Failed to delete unit.");
  }
}

async function updateStructurePreferences(req, res) {
  try {
    await assertCanManage(req, req.params.id, "update");
    const prefs = await externalStructureService.updateStructurePreferences(req.params.id, req.body);
    return res.json({
      success: true,
      message: "Structure naming preferences updated.",
      data: prefs,
    });
  } catch (error) {
    return fail(res, error, "Failed to update structure preferences.");
  }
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
