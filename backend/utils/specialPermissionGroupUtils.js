"use strict";

const {
  Permission,
  PermissionGroup,
  InternalStructure,
  InternalStructurePermissionGroup,
  GovernmentStructurePermissionGroup,
} = require("../models");

const GROUP_KIND = {
  STANDARD: "standard",
  SPECIAL: "special",
  REGIONAL: "regional",
  COMPANY: "company",
  PURCHASING_CENTER: "purchasing_center",
  GCL_PRODUCER: "gcl_producer",
};

const PERMISSION_TIER = {
  STANDARD: "standard",
  SPECIAL: "special",
};

const VIEW_SECTOR_PLAN_HIERARCHY_KEY = "plan:view_sector_plan_hierarchy";
const VIEW_FULL_PLAN_HIERARCHY_KEY = "plan:view_full_plan_hierarchy";
const VALIDATE_APPROVAL_KEY = "plan:validate_approval";
const PUBLISH_SECTOR_AGGREGATION_KEY = "plan:publish_sector_aggregation";

const SPECIAL_PERMISSION_KEYS = new Set([
  "plans:edit_finalized",
  "plan:override_parent_achievement",
  "plan:bypass_achievement_assignment",
  VALIDATE_APPROVAL_KEY,
  PUBLISH_SECTOR_AGGREGATION_KEY,
  VIEW_SECTOR_PLAN_HIERARCHY_KEY,
  VIEW_FULL_PLAN_HIERARCHY_KEY,
]);

function normalizeGroupKind(groupKind) {
  const value = String(groupKind || GROUP_KIND.STANDARD).trim().toLowerCase();
  if (value === GROUP_KIND.SPECIAL) return GROUP_KIND.SPECIAL;
  if (value === GROUP_KIND.REGIONAL) return GROUP_KIND.REGIONAL;
  if (value === GROUP_KIND.COMPANY) return GROUP_KIND.COMPANY;
  if (value === GROUP_KIND.PURCHASING_CENTER) return GROUP_KIND.PURCHASING_CENTER;
  if (value === GROUP_KIND.GCL_PRODUCER) return GROUP_KIND.GCL_PRODUCER;
  return GROUP_KIND.STANDARD;
}

function normalizePermissionTier(permissionTier) {
  const value = String(permissionTier || PERMISSION_TIER.STANDARD).trim().toLowerCase();
  return value === PERMISSION_TIER.SPECIAL ? PERMISSION_TIER.SPECIAL : PERMISSION_TIER.STANDARD;
}

function expectedTierForGroupKind(groupKind) {
  return normalizeGroupKind(groupKind) === GROUP_KIND.SPECIAL
    ? PERMISSION_TIER.SPECIAL
    : PERMISSION_TIER.STANDARD;
}

function buildPermissionScopeError(message, status = 400) {
  const error = new Error(message);
  error.status = status;
  return error;
}

async function assertPermissionIdsMatchGroupKind(
  permissionIds,
  groupKind,
  options = {}
) {
  if (!permissionIds?.length) {
    return;
  }

  const normalizedKind = normalizeGroupKind(groupKind);
  if (normalizedKind === GROUP_KIND.REGIONAL) {
    const permissions = await Permission.findAll({
      where: { permission_id: permissionIds },
      attributes: ["permission_id", "resource", "action", "permission_tier"],
      transaction: options.transaction,
    });
    const nonRegional = permissions.filter(
      (p) => !p.resource.startsWith("regional_") && p.resource !== "regions"
    );
    if (nonRegional.length > 0) {
      throw buildPermissionScopeError(
        "Regional permission groups may only include regional permissions.",
        400
      );
    }
    return;
  }

  if (normalizedKind === GROUP_KIND.COMPANY) {
    const permissions = await Permission.findAll({
      where: { permission_id: permissionIds },
      attributes: ["permission_id", "resource", "action", "permission_tier"],
      transaction: options.transaction,
    });
    const nonCompany = permissions.filter(
      (p) => !p.resource.startsWith("company_") && p.resource !== "companies"
    );
    if (nonCompany.length > 0) {
      throw buildPermissionScopeError(
        "Company permission groups may only include company permissions.",
        400
      );
    }
    return;
  }

  if (normalizedKind === GROUP_KIND.PURCHASING_CENTER) {
    const permissions = await Permission.findAll({
      where: { permission_id: permissionIds },
      attributes: ["permission_id", "resource", "action", "permission_tier"],
      transaction: options.transaction,
    });
    const nonPC = permissions.filter(
      (p) => !p.resource.startsWith("purchasing_center_") && p.resource !== "purchasing_centers"
    );
    if (nonPC.length > 0) {
      throw buildPermissionScopeError(
        "Purchasing center permission groups may only include purchasing center permissions.",
        400
      );
    }
    return;
  }

  if (normalizedKind === GROUP_KIND.GCL_PRODUCER) {
    const permissions = await Permission.findAll({
      where: { permission_id: permissionIds },
      attributes: ["permission_id", "resource", "action", "permission_tier"],
      transaction: options.transaction,
    });
    const nonGcl = permissions.filter(
      (p) => !p.resource.startsWith("gcl_") || p.resource === "gcl_producers" || p.resource === "gcl_operations"
    );
    if (nonGcl.length > 0) {
      throw buildPermissionScopeError(
        "GCL producer permission groups may only include GCL producer permissions.",
        400
      );
    }
    return;
  }

  const expectedTier = expectedTierForGroupKind(groupKind);
  const permissions = await Permission.findAll({
    where: { permission_id: permissionIds },
    attributes: ["permission_id", "resource", "action", "permission_tier"],
    transaction: options.transaction,
  });

  const mismatched = permissions.filter(
    (permission) => normalizePermissionTier(permission.permission_tier) !== expectedTier
  );

  if (mismatched.length > 0) {
    const label =
      expectedTier === PERMISSION_TIER.SPECIAL ? "special" : "standard";
    throw buildPermissionScopeError(
      `Permission group kind '${normalizeGroupKind(groupKind)}' may only include ${label} permissions.`,
      400
    );
  }
}

async function assertGroupIsSpecial(permissionGroup, options = {}) {
  const group =
    typeof permissionGroup === "string"
      ? await PermissionGroup.findByPk(permissionGroup, {
          transaction: options.transaction,
        })
      : permissionGroup;

  if (!group) {
    throw buildPermissionScopeError("Permission group not found.", 404);
  }

  if (normalizeGroupKind(group.group_kind) !== GROUP_KIND.SPECIAL) {
    throw buildPermissionScopeError(
      "Only special permission groups can have department members.",
      400
    );
  }

  return group;
}

const { Op } = require("sequelize");

async function loadDepartmentPermissionGroupsBatch(internalStructureIds, options = {}) {
  const uniqueIds = [...new Set((internalStructureIds || []).filter(Boolean))];
  const resultMap = new Map();
  for (const id of uniqueIds) {
    resultMap.set(id, []);
  }

  if (uniqueIds.length === 0) {
    return resultMap;
  }

  const links = await InternalStructurePermissionGroup.findAll({
    where: { internal_structure_id: { [Op.in]: uniqueIds } },
    include: [
      {
        model: PermissionGroup,
        as: "permissionGroup",
        required: true,
        where: { is_active: true, group_kind: GROUP_KIND.SPECIAL },
        include: [
          {
            model: Permission,
            as: "permissions",
            attributes: ["resource", "action", "is_active", "permission_tier"],
            through: { attributes: [] },
          },
        ],
      },
    ],
    transaction: options.transaction,
  });

  for (const link of links) {
    if (link.permissionGroup && resultMap.has(link.internal_structure_id)) {
      resultMap.get(link.internal_structure_id).push(link.permissionGroup);
    }
  }

  return resultMap;
}

async function loadGovernmentStructurePermissionGroupsBatch(
  governmentStructureIds,
  options = {}
) {
  const uniqueIds = [...new Set((governmentStructureIds || []).filter(Boolean))];
  const resultMap = new Map();
  for (const id of uniqueIds) {
    resultMap.set(id, []);
  }

  if (uniqueIds.length === 0) {
    return resultMap;
  }

  // GovernmentStructurePermissionGroup is a join table with no associations
  // defined, so fetch links and groups separately and join in memory.
  const links = await GovernmentStructurePermissionGroup.findAll({
    where: { government_structure_id: { [Op.in]: uniqueIds } },
    attributes: ["government_structure_id", "permission_group_id"],
    transaction: options.transaction,
  });

  if (links.length === 0) {
    return resultMap;
  }

  const groupIds = [...new Set(links.map((l) => l.permission_group_id))];
  const groups = await PermissionGroup.findAll({
    where: { permission_group_id: { [Op.in]: groupIds }, is_active: true },
    attributes: ["permission_group_id"],
    include: [
      {
        model: Permission,
        as: "permissions",
        attributes: ["resource", "action", "is_active"],
        through: { attributes: [] },
        where: { is_active: true },
      },
    ],
    transaction: options.transaction,
  });

  const permissionsByGroup = new Map();
  for (const group of groups) {
    const plain = group.toJSON ? group.toJSON() : group;
    permissionsByGroup.set(plain.permission_group_id, plain.permissions || []);
  }

  for (const link of links) {
    const plain = link.toJSON ? link.toJSON() : link;
    const groupId = plain.permission_group_id;
    const groupPerms = permissionsByGroup.get(groupId) || [];
    if (resultMap.has(plain.government_structure_id)) {
      resultMap.get(plain.government_structure_id).push({
        permission_group_id: groupId,
        is_active: true,
        permissions: groupPerms,
      });
    }
  }

  return resultMap;
}

async function loadDepartmentPermissionGroups(internalStructureId, options = {}) {
  if (!internalStructureId) {
    return [];
  }

  const cache = options.cache || options.departmentGroupCache;
  if (cache && cache.has(internalStructureId)) {
    const cached = cache.get(internalStructureId) || [];
    return cached.map((g) => (g && typeof g.toJSON === "function" ? g.toJSON() : { ...g }));
  }

  const batchMap = await loadDepartmentPermissionGroupsBatch(
    [internalStructureId],
    options
  );
  const groups = batchMap.get(internalStructureId) || [];

  if (cache) {
    cache.set(internalStructureId, groups);
  }

  return groups.map((g) => (g && typeof g.toJSON === "function" ? g.toJSON() : { ...g }));
}

async function assertInternalStructuresFitPermissionGroup(
  permissionGroupId,
  internalStructureIds,
  options = {}
) {
  const group = await assertGroupIsSpecial(permissionGroupId, options);

  const structures = await InternalStructure.findAll({
    where: { internal_structure_id: internalStructureIds },
    attributes: ["internal_structure_id", "government_structure_id", "name"],
    transaction: options.transaction,
  });

  if (structures.length !== internalStructureIds.length) {
    throw buildPermissionScopeError("One or more departments were not found.", 404);
  }

  const { GovernmentStructurePermissionGroup } = require("../models");
  const structureLinks = await GovernmentStructurePermissionGroup.findAll({
    where: { permission_group_id: group.permission_group_id },
    attributes: ["government_structure_id"],
    transaction: options.transaction,
  });

  const allowedStructureIds = new Set(
    structureLinks.map((link) => link.government_structure_id)
  );

  if (allowedStructureIds.size === 0) {
    throw buildPermissionScopeError(
      "Permission group is not assigned to any government structure.",
      400
    );
  }

  const invalid = structures.filter(
    (structure) => !allowedStructureIds.has(structure.government_structure_id)
  );

  if (invalid.length > 0) {
    throw buildPermissionScopeError(
      "One or more departments do not belong to a structure linked to this permission group.",
      403
    );
  }
}

function filterPermissionsByTier(permissions, tier) {
  const normalizedTier = normalizePermissionTier(tier);
  return (permissions || []).filter(
    (permission) =>
      normalizePermissionTier(permission.permission_tier) === normalizedTier
  );
}

module.exports = {
  GROUP_KIND,
  PERMISSION_TIER,
  VIEW_SECTOR_PLAN_HIERARCHY_KEY,
  VIEW_FULL_PLAN_HIERARCHY_KEY,
  VALIDATE_APPROVAL_KEY,
  PUBLISH_SECTOR_AGGREGATION_KEY,
  SPECIAL_PERMISSION_KEYS,
  normalizeGroupKind,
  normalizePermissionTier,
  expectedTierForGroupKind,
  filterPermissionsByTier,
  assertPermissionIdsMatchGroupKind,
  assertGroupIsSpecial,
  loadDepartmentPermissionGroups,
  loadDepartmentPermissionGroupsBatch,
  loadGovernmentStructurePermissionGroupsBatch,
  assertInternalStructuresFitPermissionGroup,
};
