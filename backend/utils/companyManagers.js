"use strict";

/**
 * Company Managers: the built-in permission group (system_key = "company_managers")
 * whose members manage and support all companies. Only Super Admin adds or removes
 * members or changes the group; nobody can delete it.
 */

const COMPANY_MANAGERS_KEY = "company_managers";

function isSuperAdminReq(req) {
  return (
    Array.isArray(req?.user?.roles) &&
    req.user.roles.some((name) => String(name).toLowerCase() === "super admin")
  );
}

function actorPermissions(req) {
  return (req?.user?.permissions || []).map((p) => String(p).toLowerCase());
}

/** Federal account = not tied to a region, company or purchasing center. */
function isFederalAccount(user) {
  return Boolean(user) && !user.company_id && !user.region_id && !user.purchasing_center_id;
}

/** company_support:read (or :manage). Super Admin always. Federal accounts only. */
function hasCompanySupport(req, action = "read") {
  if (isSuperAdminReq(req)) return true;
  if (!isFederalAccount(req?.user) || req.user.is_company || req.user.is_regional || req.user.is_purchasing_center) {
    return false;
  }
  const perms = actorPermissions(req);
  if (perms.includes("company_support:manage")) return true;
  return action === "read" && perms.includes("company_support:read");
}

async function getCompanyManagersGroup(options = {}) {
  const { PermissionGroup } = require("../models");
  return PermissionGroup.findOne({ where: { system_key: COMPANY_MANAGERS_KEY }, ...options });
}

/**
 * Throws 403 when a built-in group is changed by someone other than Super Admin,
 * and always when a built-in group would be deleted.
 */
async function assertSystemGroupChangeAllowed(permissionGroupId, req, operation = "update") {
  if (!permissionGroupId) return null;
  const { PermissionGroup } = require("../models");
  const group = await PermissionGroup.findByPk(permissionGroupId, {
    attributes: ["permission_group_id", "name", "system_key"],
  });
  if (!group || !group.system_key) return group;
  if (operation === "delete") {
    const error = new Error(`"${group.name}" is a built-in group and cannot be deleted.`);
    error.status = 403;
    throw error;
  }
  if (!isSuperAdminReq(req)) {
    const error = new Error(`Only Super Admin can change the "${group.name}" group.`);
    error.status = 403;
    throw error;
  }
  return group;
}

module.exports = {
  COMPANY_MANAGERS_KEY,
  isSuperAdminReq,
  isFederalAccount,
  hasCompanySupport,
  getCompanyManagersGroup,
  assertSystemGroupChangeAllowed,
};
