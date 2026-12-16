"use strict";

/**
 * Cascaded reporting: a region (or zone) runs its own reporting framework for
 * the units directly below it, with the same screens and API as federal.
 *
 * Mounted at /api/regional/sub-reporting/:ownerRegionId
 * Everything is scoped to owner_region_id = :ownerRegionId.
 */

const { buildNationalReportingRouter } = require("./nationalReportingRoutes");
const { reportingScopeMiddleware } = require("../../utils/reportingScope");
const { sendPermissionDenied } = require("../../utils/permissionDeniedUtils");
const { getUnitInfo, getAncestors } = require("../../utils/unitHierarchy");
const { isSuperAdminActor } = require("../../utils/structureScopeUtils");

const READ_ACTIONS = new Set(["read_requirement", "read_dashboard", "read_published", "read_assignment"]);

function permsOf(req) {
  return (req.user?.permissions || []).map((p) => String(p).toLowerCase());
}

/** Translate a federal "national_reporting:<action>" check into the unit's own permission. */
function mapPermission(resource, action) {
  const res = String(resource || "").toLowerCase();
  const act = String(action || "").toLowerCase();
  if (res !== "national_reporting") return [`${res}:${act}`, `${res}:manage`];
  return READ_ACTIONS.has(act)
    ? ["regional_sub_reporting:read", "regional_sub_reporting:manage"]
    : ["regional_sub_reporting:manage"];
}

function allowed(req, keys) {
  if (isSuperAdminActor(req)) return true;
  const perms = permsOf(req);
  return keys.some((k) => perms.includes(k));
}

const checkPermission = (resource, action) => (req, res, next) => {
  const keys = mapPermission(resource, action);
  if (allowed(req, keys)) return next();
  return sendPermissionDenied(res, { message: "Access denied", permissions: keys, mode: "any" });
};

const checkAnyPermission = (checks) => (req, res, next) => {
  const keys = (checks || []).flatMap((c) =>
    Array.isArray(c) ? mapPermission(c[0], c[1]) : mapPermission(c.resource, c.action)
  );
  if (allowed(req, keys)) return next();
  return sendPermissionDenied(res, { message: "Access denied", permissions: keys, mode: "any" });
};

function httpError(status, message) {
  const e = new Error(message);
  e.status = status;
  return e;
}

/** Who may use the framework of :ownerRegionId */
const accessGuard = async (req, res, next) => {
  try {
    const ownerId = req.params.ownerRegionId;
    const unit = await getUnitInfo(ownerId);
    if (!unit) throw httpError(404, "Unit not found.");
    const isRead = req.method === "GET";

    if (isSuperAdminActor(req)) return next();

    if (req.user?.is_regional) {
      const own = req.user.region_id === ownerId;
      const below = (req.user.descendant_region_ids || []).includes(ownerId);
      if (!own && !(below && isRead)) {
        throw httpError(403, "You can only manage the reporting of your own unit.");
      }
      if (!isRead && unit.unit_level === "woreda") {
        throw httpError(400, "Woredas have no units below them to assign reporting to.");
      }
      return next();
    }

    // Federal users may look (read only) at a region's / zone's own reporting
    const perms = permsOf(req);
    const federalRead = perms.some((p) => p.startsWith("national_reporting:read"));
    if (!req.user?.is_company && !req.user?.is_purchasing_center && isRead && federalRead) return next();

    throw httpError(403, "Access denied.");
  } catch (err) {
    return res.status(err.status || 500).json({ success: false, message: err.message });
  }
};

/** Units, period settings and measurement categories are shared and stay federal-managed. */
const sharedConfigGuard = (req, res, next) => {
  const path = req.path || "";
  if (req.method !== "GET" && (path.startsWith("/period-configs") || path.startsWith("/units-catalog"))) {
    return res.status(403).json({
      success: false,
      message: "Reporting periods and measurement units are managed by the federal level.",
    });
  }
  return next();
};

/** :regionId in /regions/:regionId/config must be the unit itself (read) or a unit directly below it. */
const unitParam = (mode) => async (req, res, next) => {
  try {
    const ownerId = req.params.ownerRegionId;
    const target = await getUnitInfo(req.params.regionId);
    const ok =
      target &&
      (target.parent_region_id === ownerId || (mode === "read" && target.region_id === ownerId));
    if (!ok) throw httpError(403, "You can only configure units directly below your unit.");
    return next();
  } catch (err) {
    return res.status(err.status || 500).json({ success: false, message: err.message });
  }
};

const scope = reportingScopeMiddleware(async (req) => {
  const ownerId = req.params.ownerRegionId;
  const ancestors = await getAncestors(ownerId);
  return {
    ownerId,
    // Categories of federal, the units above and this unit are visible
    categoryOwnerIds: [null, ...ancestors.map((a) => a.region_id), ownerId],
  };
});

module.exports = buildNationalReportingRouter({
  checkPermission,
  checkAnyPermission,
  before: [accessGuard, sharedConfigGuard, scope],
  unitParam,
});
