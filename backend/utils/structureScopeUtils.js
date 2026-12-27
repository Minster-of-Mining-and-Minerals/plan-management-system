"use strict";

const { Op } = require("sequelize");
const {
  SUPER_ADMIN_ROLE_ID,
  SUPER_ADMIN_ROLE_NAME,
  ROLE_SCOPE,
  STRUCTURE_ASSIGNABLE_GLOBAL_ROLE_IDS,
  SYSTEM_PROTECTED_ROLE_IDS,
  PURCHASING_CENTER_ROLE_IDS,
} = require("../constants/systemRoles");
const { collectDescendantIds } = require("./structureLifecycleUtils");

function isSuperAdminActor(req) {
  return (
    Array.isArray(req.user?.roles) &&
    req.user.roles.some(
      (name) => String(name).toLowerCase() === SUPER_ADMIN_ROLE_NAME.toLowerCase()
    )
  );
}

function getActorStructureId(req) {
  return req.user?.government_structure_id ?? null;
}

function resolveManageableStructureId(req, requestedStructureId, structureIndex = null) {
  if (isSuperAdminActor(req)) {
    return requestedStructureId || getActorStructureId(req) || null;
  }

  const actorStructureId = getActorStructureId(req);
  if (!actorStructureId) {
    const error = new Error("Your account is not linked to a structure.");
    error.status = 403;
    throw error;
  }

  if (structureIndex) {
    const visibleIds = buildVisibleGovernmentStructureIdSet(
      structureIndex,
      actorStructureId
    );
    if (requestedStructureId) {
      if (!visibleIds.has(requestedStructureId)) {
        const error = new Error("Access denied: cannot manage another structure.");
        error.status = 403;
        throw error;
      }
      return requestedStructureId;
    }
    return actorStructureId;
  }

  if (requestedStructureId && requestedStructureId !== actorStructureId) {
    const error = new Error("Access denied: cannot manage another structure.");
    error.status = 403;
    throw error;
  }

  return actorStructureId;
}

/**
 * Role visibility:
 * - Super Admin (no structure filter): all roles including private
 * - Super Admin (structure filter): structure roles + global roles for that context
 * - Structure managers: structure roles + global User role only
 */
function buildRoleVisibilityWhere(req, structureId) {
  if (isSuperAdminActor(req) && !structureId) {
    return {
      scope: {
        [Op.in]: [ROLE_SCOPE.GLOBAL, ROLE_SCOPE.PRIVATE, ROLE_SCOPE.STRUCTURE],
      },
    };
  }

  if (!structureId) {
    const error = new Error("government_structure_id is required.");
    error.status = 400;
    throw error;
  }

  return {
    [Op.or]: [
      {
        scope: ROLE_SCOPE.STRUCTURE,
        government_structure_id: structureId,
      },
      {
        scope: ROLE_SCOPE.GLOBAL,
      },
    ],
  };
}

function assertRoleAccessible(role, req, structureId) {
  if (!role) {
    const error = new Error("Role not found.");
    error.status = 404;
    throw error;
  }

  if (role.scope === ROLE_SCOPE.PRIVATE) {
    if (!isSuperAdminActor(req)) {
      const error = new Error("Access denied: private roles are restricted to Super Admin.");
      error.status = 403;
      throw error;
    }
    return;
  }

  if (role.scope === ROLE_SCOPE.GLOBAL) {
    return;
  }

  if (role.scope === ROLE_SCOPE.REGIONAL) {
    if (isSuperAdminActor(req)) {
      return;
    }
    if (isRegionalActor(req)) {
      if (role.region_id && req.user.region_id && role.region_id !== req.user.region_id) {
        const error = new Error("Access denied: role belongs to another region.");
        error.status = 403;
        throw error;
      }
      return;
    }
    const perms = (req.user?.permissions || []).map((p) => String(p).toLowerCase());
    const hasRegionalManage =
      perms.includes("regional_roles:read") ||
      perms.includes("regional_roles:manage") ||
      perms.includes("regional_users:read") ||
      perms.includes("regional_users:manage") ||
      perms.includes("regions:read") ||
      perms.includes("regions:manage") ||
      perms.includes("roles:read") ||
      perms.includes("roles:manage") ||
      perms.includes("users:read") ||
      perms.includes("users:manage");
    if (!hasRegionalManage) {
      const error = new Error("Access denied: regional roles are restricted to regional administrators.");
      error.status = 403;
      throw error;
    }
    return;
  }

  if (role.scope === ROLE_SCOPE.COMPANY) {
    if (isSuperAdminActor(req)) {
      return;
    }
    if (isCompanyActor(req)) {
      if (role.company_id && req.user.company_id && role.company_id !== req.user.company_id) {
        const error = new Error("Access denied: role belongs to another company.");
        error.status = 403;
        throw error;
      }
      return;
    }
    const perms = (req.user?.permissions || []).map((p) => String(p).toLowerCase());
    const hasCompanyManage =
      perms.includes("company_roles:read") ||
      perms.includes("company_roles:manage") ||
      perms.includes("company_users:read") ||
      perms.includes("company_users:manage") ||
      perms.includes("companies:read") ||
      perms.includes("companies:manage") ||
      perms.includes("roles:read") ||
      perms.includes("roles:manage") ||
      perms.includes("users:read") ||
      perms.includes("users:manage");
    if (!hasCompanyManage) {
      const error = new Error("Access denied: company roles are restricted to company administrators.");
      error.status = 403;
      throw error;
    }
    return;
  }

  if (role.scope === ROLE_SCOPE.PURCHASING_CENTER) {
    if (isSuperAdminActor(req)) {
      return;
    }
    if (isPurchasingCenterActor(req)) {
      if (role.purchasing_center_id && req.user.purchasing_center_id && role.purchasing_center_id !== req.user.purchasing_center_id) {
        const error = new Error("Access denied: role belongs to another purchasing center.");
        error.status = 403;
        throw error;
      }
      return;
    }
    const perms = (req.user?.permissions || []).map((p) => String(p).toLowerCase());
    const hasPurchasingCenterManage =
      perms.includes("purchasing_center_roles:read") ||
      perms.includes("purchasing_center_roles:manage") ||
      perms.includes("purchasing_center_users:read") ||
      perms.includes("purchasing_center_users:manage") ||
      perms.includes("purchasing_centers:read") ||
      perms.includes("purchasing_centers:manage") ||
      perms.includes("roles:read") ||
      perms.includes("roles:manage") ||
      perms.includes("users:read") ||
      perms.includes("users:manage");
    if (!hasPurchasingCenterManage) {
      const error = new Error("Access denied: purchasing center roles are restricted to purchasing center administrators.");
      error.status = 403;
      throw error;
    }
    return;
  }

  if (role.scope === ROLE_SCOPE.GCL_PRODUCER) {
    if (isSuperAdminActor(req)) {
      return;
    }
    if (isGclProducerActor(req)) {
      if (role.gcl_producer_id && req.user.gcl_producer_id && role.gcl_producer_id !== req.user.gcl_producer_id) {
        const error = new Error("Access denied: role belongs to another GCL producer.");
        error.status = 403;
        throw error;
      }
      return;
    }
    const perms = (req.user?.permissions || []).map((p) => String(p).toLowerCase());
    const hasGclManage =
      perms.includes("gcl_roles:read") ||
      perms.includes("gcl_roles:manage") ||
      perms.includes("gcl_users:read") ||
      perms.includes("gcl_users:manage") ||
      perms.includes("gcl_producers:read") ||
      perms.includes("gcl_producers:manage") ||
      perms.includes("roles:read") ||
      perms.includes("roles:manage") ||
      perms.includes("users:read") ||
      perms.includes("users:manage");
    if (!hasGclManage) {
      const error = new Error("Access denied: GCL producer roles are restricted to GCL producer administrators.");
      error.status = 403;
      throw error;
    }
    return;
  }

  if (!structureId) {
    const error = new Error("Structure context is required.");
    error.status = 400;
    throw error;
  }

  if (
    role.scope !== ROLE_SCOPE.STRUCTURE ||
    role.government_structure_id !== structureId
  ) {
    const error = new Error("Access denied: role belongs to another structure.");
    error.status = 403;
    throw error;
  }
}

function assertCompanyRoleAssignable(role, req) {
  if (!role) {
    const error = new Error("Role not found.");
    error.status = 404;
    throw error;
  }

  if (role.scope !== ROLE_SCOPE.COMPANY && !STRUCTURE_ASSIGNABLE_GLOBAL_ROLE_IDS.has(role.role_id)) {
    const error = new Error("Access denied: only company-scoped roles can be assigned to company accounts.");
    error.status = 403;
    throw error;
  }

  if (isSuperAdminActor(req)) {
    return;
  }

  const perms = (req.user?.permissions || []).map((p) => String(p).toLowerCase());

  if (isCompanyActor(req)) {
    const hasRoleAssign =
      perms.includes("company_users:assign_role") ||
      perms.includes("company_users:create") ||
      perms.includes("company_users:update") ||
      perms.includes("company_users:manage") ||
      perms.includes("company_roles:manage") ||
      perms.includes("roles:manage");
    if (!hasRoleAssign) {
      const error = new Error("Access denied: missing company user role assignment permission.");
      error.status = 403;
      throw error;
    }
    return;
  }

  const hasFederalCompanyPerm =
    perms.includes("company_users:assign_role") ||
    perms.includes("company_users:create") ||
    perms.includes("company_users:update") ||
    perms.includes("company_users:manage") ||
    perms.includes("users:manage") ||
    perms.includes("users:update") ||
    perms.includes("users:create") ||
    perms.includes("users:assign_role") ||
    perms.includes("companies:manage");
  if (!hasFederalCompanyPerm) {
    const error = new Error("Access denied: federal account lacks company user management permission.");
    error.status = 403;
    throw error;
  }
}

function assertPurchasingCenterRoleAssignable(role, req) {
  if (!role) {
    const error = new Error("Role not found.");
    error.status = 404;
    throw error;
  }

  if (role.scope !== ROLE_SCOPE.PURCHASING_CENTER && !STRUCTURE_ASSIGNABLE_GLOBAL_ROLE_IDS.has(role.role_id)) {
    const error = new Error("Access denied: only purchasing-center-scoped roles can be assigned to purchasing center accounts.");
    error.status = 403;
    throw error;
  }

  if (isSuperAdminActor(req)) {
    return;
  }

  const perms = (req.user?.permissions || []).map((p) => String(p).toLowerCase());

  if (isPurchasingCenterActor(req)) {
    const hasRoleAssign =
      perms.includes("purchasing_center_users:assign_role") ||
      perms.includes("purchasing_center_users:create") ||
      perms.includes("purchasing_center_users:update") ||
      perms.includes("purchasing_center_users:manage") ||
      perms.includes("purchasing_center_roles:manage") ||
      perms.includes("roles:manage");
    if (!hasRoleAssign) {
      const error = new Error("Access denied: missing purchasing center user role assignment permission.");
      error.status = 403;
      throw error;
    }
    return;
  }

  const hasFederalPcPerm =
    perms.includes("purchasing_center_users:assign_role") ||
    perms.includes("purchasing_center_users:create") ||
    perms.includes("purchasing_center_users:update") ||
    perms.includes("purchasing_center_users:manage") ||
    perms.includes("users:manage") ||
    perms.includes("users:update") ||
    perms.includes("users:create") ||
    perms.includes("users:assign_role") ||
    perms.includes("purchasing_centers:manage");
  if (!hasFederalPcPerm) {
    const error = new Error("Access denied: federal account lacks purchasing center user management permission.");
    error.status = 403;
    throw error;
  }
}

/**
 * @param {object} role
 * @param {object} req
 * @param {string|null} [targetRegionId] Region of the user receiving the role.
 *   Defaults to the acting regional user's own region.
 */
function assertRegionalRoleAssignable(role, req, targetRegionId = null) {
  if (!role) {
    const error = new Error("Role not found.");
    error.status = 404;
    throw error;
  }

  const allowedScopes = new Set([
    ROLE_SCOPE.REGIONAL,
    ROLE_SCOPE.ZONE,
    ROLE_SCOPE.WOREDA,
  ]);
  if (!allowedScopes.has(role.scope) && !STRUCTURE_ASSIGNABLE_GLOBAL_ROLE_IDS.has(role.role_id)) {
    if (role.name && role.name.toLowerCase().startsWith("regional")) {
      role.scope = ROLE_SCOPE.REGIONAL;
      role.save().catch((err) => console.error("Failed to auto-heal role scope:", err));
    } else {
      const error = new Error("Access denied: only regional, zone, or woreda-scoped roles can be assigned to regional accounts.");
      error.status = 403;
      throw error;
    }
  }

  // A role created by a region belongs to that region only. Roles with no
  // region_id were created by the federal level and are shared by all regions.
  const regionForAssignment =
    targetRegionId || (isRegionalActor(req) ? req.user?.region_id : null);
  if (role.region_id && regionForAssignment && role.region_id !== regionForAssignment) {
    const error = new Error("Access denied: role belongs to another region.");
    error.status = 403;
    throw error;
  }

  if (isSuperAdminActor(req)) {
    return;
  }

  const perms = (req.user?.permissions || []).map((p) => String(p).toLowerCase());

  if (isRegionalActor(req)) {
    const hasRoleAssign =
      perms.includes("regional_users:assign_role") ||
      perms.includes("regional_users:create") ||
      perms.includes("regional_users:update") ||
      perms.includes("regional_users:manage") ||
      perms.includes("roles:manage");
    if (!hasRoleAssign) {
      const error = new Error("Access denied: missing regional user role assignment permission.");
      error.status = 403;
      throw error;
    }
    return;
  }

  const hasFederalRegionalPerm =
    perms.includes("regional_users:assign_role") ||
    perms.includes("regional_users:create") ||
    perms.includes("regional_users:update") ||
    perms.includes("regional_users:manage") ||
    perms.includes("users:manage") ||
    perms.includes("users:update") ||
    perms.includes("users:create") ||
    perms.includes("users:assign_role") ||
    perms.includes("regions:manage");
  if (!hasFederalRegionalPerm) {
    const error = new Error("Access denied: federal account lacks regional user management permission.");
    error.status = 403;
    throw error;
  }
}

function assertRoleAssignable(role, structureId, req) {
  assertRoleAccessible(role, req, structureId);

  if (role.role_id === SUPER_ADMIN_ROLE_ID && !isSuperAdminActor(req)) {
    const error = new Error("Only Super Admin can assign the Super Admin role.");
    error.status = 403;
    throw error;
  }
}

function assertRoleModifiable(role, req) {
  if (role.scope === ROLE_SCOPE.STRUCTURE) {
    return;
  }

  if (role.scope === ROLE_SCOPE.GLOBAL || role.scope === ROLE_SCOPE.PRIVATE) {
    if (!isSuperAdminActor(req)) {
      const error = new Error("Only Super Admin can modify global or private roles.");
      error.status = 403;
      throw error;
    }
    return;
  }

  if (role.scope === ROLE_SCOPE.REGIONAL) {
    if (isSuperAdminActor(req)) {
      return;
    }
    if (isRegionalActor(req)) {
      if (!role.region_id) {
        const error = new Error("System regional template roles cannot be modified.");
        error.status = 403;
        throw error;
      }
      if (role.region_id !== req.user.region_id) {
        const error = new Error("Access denied: role belongs to another region.");
        error.status = 403;
        throw error;
      }
      return;
    }
    const perms = (req.user?.permissions || []).map((p) => String(p).toLowerCase());
    if (
      perms.includes("regional_roles:update") ||
      perms.includes("regional_roles:manage") ||
      perms.includes("regional_users:manage") ||
      perms.includes("regional_users:update") ||
      perms.includes("roles:update") ||
      perms.includes("roles:manage") ||
      perms.includes("regions:manage")
    ) {
      return;
    }
    const error = new Error("Access denied: missing permission to modify regional roles.");
    error.status = 403;
    throw error;
  }

  if (role.scope === ROLE_SCOPE.COMPANY) {
    if (isSuperAdminActor(req)) {
      return;
    }
    if (isCompanyActor(req)) {
      if (!role.company_id) {
        const error = new Error("System company template roles cannot be modified.");
        error.status = 403;
        throw error;
      }
      if (role.company_id !== req.user.company_id) {
        const error = new Error("Access denied: role belongs to another company.");
        error.status = 403;
        throw error;
      }
      return;
    }
    const perms = (req.user?.permissions || []).map((p) => String(p).toLowerCase());
    if (
      perms.includes("company_roles:update") ||
      perms.includes("company_roles:manage") ||
      perms.includes("company_users:manage") ||
      perms.includes("company_users:update") ||
      perms.includes("roles:update") ||
      perms.includes("roles:manage") ||
      perms.includes("companies:manage")
    ) {
      return;
    }
    const error = new Error("Access denied: missing permission to modify company roles.");
    error.status = 403;
    throw error;
  }

  if (role.scope === ROLE_SCOPE.PURCHASING_CENTER) {
    if (isSuperAdminActor(req)) {
      return;
    }
    if (isPurchasingCenterActor(req)) {
      if (!role.purchasing_center_id) {
        const error = new Error("System purchasing center template roles cannot be modified.");
        error.status = 403;
        throw error;
      }
      if (role.purchasing_center_id !== req.user.purchasing_center_id) {
        const error = new Error("Access denied: role belongs to another purchasing center.");
        error.status = 403;
        throw error;
      }
      return;
    }
    const perms = (req.user?.permissions || []).map((p) => String(p).toLowerCase());
    if (
      perms.includes("purchasing_center_roles:update") ||
      perms.includes("purchasing_center_roles:manage") ||
      perms.includes("purchasing_center_users:manage") ||
      perms.includes("purchasing_center_users:update") ||
      perms.includes("roles:update") ||
      perms.includes("roles:manage") ||
      perms.includes("purchasing_centers:manage")
    ) {
      return;
    }
    const error = new Error("Access denied: missing permission to modify purchasing center roles.");
    error.status = 403;
    throw error;
  }

  if (role.scope === ROLE_SCOPE.GCL_PRODUCER) {
    if (isSuperAdminActor(req)) {
      return;
    }
    if (isGclProducerActor(req)) {
      if (!role.gcl_producer_id) {
        const error = new Error("System GCL producer template roles cannot be modified.");
        error.status = 403;
        throw error;
      }
      if (role.gcl_producer_id !== req.user.gcl_producer_id) {
        const error = new Error("Access denied: role belongs to another GCL producer.");
        error.status = 403;
        throw error;
      }
      return;
    }
    const perms = (req.user?.permissions || []).map((p) => String(p).toLowerCase());
    if (
      perms.includes("gcl_roles:update") ||
      perms.includes("gcl_roles:manage") ||
      perms.includes("gcl_users:manage") ||
      perms.includes("gcl_users:update") ||
      perms.includes("roles:update") ||
      perms.includes("roles:manage") ||
      perms.includes("gcl_producers:manage")
    ) {
      return;
    }
    const error = new Error("Access denied: missing permission to modify GCL producer roles.");
    error.status = 403;
    throw error;
  }

  const error = new Error("Unsupported role scope.");
  error.status = 400;
  throw error;
}

function assertRoleDeletable(role, req) {
  if (SYSTEM_PROTECTED_ROLE_IDS.has(role.role_id)) {
    const error = new Error("System roles cannot be deleted.");
    error.status = 403;
    throw error;
  }

  if (
    role.scope !== ROLE_SCOPE.STRUCTURE &&
    role.scope !== ROLE_SCOPE.REGIONAL &&
    role.scope !== ROLE_SCOPE.COMPANY &&
    role.scope !== ROLE_SCOPE.PURCHASING_CENTER &&
    role.scope !== ROLE_SCOPE.GCL_PRODUCER
  ) {
    const error = new Error("Only structure-scoped, regional-scoped, company-scoped, purchasing-center-scoped, or GCL-producer-scoped roles can be deleted.");
    error.status = 403;
    throw error;
  }

  if (role.scope === ROLE_SCOPE.REGIONAL) {
    if (!role.region_id && !isSuperAdminActor(req)) {
      const error = new Error("System regional template roles cannot be deleted.");
      error.status = 403;
      throw error;
    }
    if (role.region_id && isRegionalActor(req) && role.region_id !== req.user?.region_id) {
      const error = new Error("Access denied: role belongs to another region.");
      error.status = 403;
      throw error;
    }
  }

  if (role.scope === ROLE_SCOPE.COMPANY) {
    if (!role.company_id && !isSuperAdminActor(req)) {
      const error = new Error("System company template roles cannot be deleted.");
      error.status = 403;
      throw error;
    }
    if (role.company_id && isCompanyActor(req) && role.company_id !== req.user?.company_id) {
      const error = new Error("Access denied: role belongs to another company.");
      error.status = 403;
      throw error;
    }
  }

  if (role.scope === ROLE_SCOPE.PURCHASING_CENTER) {
    if (!role.purchasing_center_id && !isSuperAdminActor(req)) {
      const error = new Error("System purchasing center template roles cannot be deleted.");
      error.status = 403;
      throw error;
    }
    if (role.purchasing_center_id && isPurchasingCenterActor(req) && role.purchasing_center_id !== req.user?.purchasing_center_id) {
      const error = new Error("Access denied: role belongs to another purchasing center.");
      error.status = 403;
      throw error;
    }
  }

  if (role.scope === ROLE_SCOPE.GCL_PRODUCER) {
    if (!role.gcl_producer_id && !isSuperAdminActor(req)) {
      const error = new Error("System GCL producer template roles cannot be deleted.");
      error.status = 403;
      throw error;
    }
    if (role.gcl_producer_id && isGclProducerActor(req) && role.gcl_producer_id !== req.user?.gcl_producer_id) {
      const error = new Error("Access denied: role belongs to another GCL producer.");
      error.status = 403;
      throw error;
    }
  }
}

function assertUserInStructure(user, structureId, req, structureIndex = null) {
  if (isSuperAdminActor(req)) {
    if (!structureId || !user.government_structure_id) {
      return;
    }
    if (user.government_structure_id !== structureId) {
      const error = new Error("Access denied: user belongs to another structure.");
      error.status = 403;
      throw error;
    }
    return;
  }

  const actorStructureId = getActorStructureId(req);
  if (!actorStructureId) {
    const error = new Error("Your account is not linked to a structure.");
    error.status = 403;
    throw error;
  }

  if (!user.government_structure_id) {
    const error = new Error("Access denied: user belongs to another structure.");
    error.status = 403;
    throw error;
  }

  if (structureIndex) {
    const visibleIds = buildVisibleGovernmentStructureIdSet(
      structureIndex,
      actorStructureId
    );
    if (!visibleIds.has(user.government_structure_id)) {
      const error = new Error("Access denied: user belongs to another structure.");
      error.status = 403;
      throw error;
    }
    return;
  }

  if (user.government_structure_id !== actorStructureId) {
    const error = new Error("Access denied: user belongs to another structure.");
    error.status = 403;
    throw error;
  }
}

function sendScopeError(res, error) {
  return res.status(error.status || 403).json({
    success: false,
    message: error.message,
    ...(error.unauthorizedPermissionIds
      ? { unauthorized_permission_ids: error.unauthorizedPermissionIds }
      : {}),
  });
}

/**
 * Root of the visible government-structure subtree.
 * Super Admin: null (no filter). Sector users: their government_structure_id.
 */
function resolveVisibleGovernmentStructureRootId(req) {
  if (isSuperAdminActor(req)) {
    return null;
  }

  const actorStructureId = getActorStructureId(req);
  if (!actorStructureId) {
    const error = new Error("Your account is not linked to a structure.");
    error.status = 403;
    throw error;
  }

  return actorStructureId;
}

/**
 * Keep only rootId and its descendants within a flat structure list.
 */
function filterGovernmentStructuresToSubtree(allStructures, rootId) {
  if (!rootId) {
    return allStructures;
  }

  const root = allStructures.find(
    (structure) => structure.government_structure_id === rootId
  );
  if (!root) {
    return [];
  }

  const descendantIds = collectDescendantIds(
    rootId,
    allStructures,
    "government_structure_id"
  );
  const visibleIds = new Set([rootId, ...descendantIds]);

  return allStructures.filter((structure) =>
    visibleIds.has(structure.government_structure_id)
  );
}

function buildVisibleGovernmentStructureIdSet(structureIndex, rootId) {
  return new Set(
    filterGovernmentStructuresToSubtree(structureIndex, rootId).map(
      (structure) => structure.government_structure_id
    )
  );
}

/**
 * Resolve government_structure_id filter for user listings.
 * Returns null for Super Admin with no filter (all users), else an array of sector IDs.
 */
/**
 * Sector ids a list query may return.
 * By default a sector includes all of its child sectors. With
 * options.selfOnly the result is limited to the one sector itself
 * (the requested sector, or the actor's own sector when none is requested);
 * access checks are unchanged.
 */
function resolveUserGovernmentStructureFilter(
  req,
  requestedStructureId,
  structureIndex,
  options = {}
) {
  const selfOnly = Boolean(options.selfOnly);

  if (isSuperAdminActor(req)) {
    if (!requestedStructureId) {
      return null;
    }
    assertGovernmentStructureAccessible(req, requestedStructureId, structureIndex);
    if (selfOnly) {
      return [requestedStructureId];
    }
    return [
      ...buildVisibleGovernmentStructureIdSet(
        structureIndex,
        requestedStructureId
      ),
    ];
  }

  const actorStructureId = resolveVisibleGovernmentStructureRootId(req);
  const actorVisible = buildVisibleGovernmentStructureIdSet(
    structureIndex,
    actorStructureId
  );

  if (requestedStructureId) {
    if (!actorVisible.has(requestedStructureId)) {
      const error = new Error("Access denied: sector is outside your scope.");
      error.status = 403;
      throw error;
    }
    if (selfOnly) {
      return [requestedStructureId];
    }
    return [
      ...buildVisibleGovernmentStructureIdSet(
        structureIndex,
        requestedStructureId
      ),
    ];
  }

  if (selfOnly && actorStructureId) {
    return [actorStructureId];
  }

  return [...actorVisible];
}

function assertGovernmentStructureAccessible(req, structureId, allStructures) {
  if (!structureId) {
    return;
  }

  if (isSuperAdminActor(req)) {
    return;
  }

  const rootId = resolveVisibleGovernmentStructureRootId(req);
  const visible = filterGovernmentStructuresToSubtree(allStructures, rootId);
  const visibleIds = new Set(
    visible.map((structure) => structure.government_structure_id)
  );

  if (!visibleIds.has(structureId)) {
    const error = new Error("Access denied: sector is outside your scope.");
    error.status = 403;
    throw error;
  }
}

function assertGovernmentStructureParentAllowed(req, parentId, allStructures) {
  if (!parentId) {
    if (!isSuperAdminActor(req)) {
      const error = new Error("Only Super Admin can create root-level sectors.");
      error.status = 403;
      throw error;
    }
    return;
  }

  assertGovernmentStructureAccessible(req, parentId, allStructures);
}

/**
 * Plan rule visibility:
 * - Super Admin (no structure filter): all rules
 * - Otherwise: global rules + rules scoped to the visible subtree
 */
function buildPlanRuleVisibilityWhere(req, structureId, structureIndex) {
  if (isSuperAdminActor(req) && !structureId) {
    return { owned_by_plan_version_id: null };
  }

  if (!structureId) {
    const error = new Error("government_structure_id is required.");
    error.status = 400;
    throw error;
  }

  if (!structureIndex) {
    const error = new Error("Structure index is required.");
    error.status = 500;
    throw error;
  }

  const visibleIds = buildVisibleGovernmentStructureIdSet(structureIndex, structureId);

  return {
    owned_by_plan_version_id: null,
    [Op.or]: [
      { government_structure_id: null },
      { government_structure_id: { [Op.in]: [...visibleIds] } },
    ],
  };
}

function assertPlanRuleAccessible(rule, req, structureId, structureIndex) {
  if (!rule) {
    const error = new Error("Plan rule not found.");
    error.status = 404;
    throw error;
  }

  if (!rule.government_structure_id) {
    return;
  }

  if (isSuperAdminActor(req) && !structureId) {
    return;
  }

  const rootId = structureId || getActorStructureId(req);
  if (!rootId) {
    const error = new Error("Structure context is required.");
    error.status = 400;
    throw error;
  }

  const visibleIds = buildVisibleGovernmentStructureIdSet(structureIndex, rootId);
  if (!visibleIds.has(rule.government_structure_id)) {
    const error = new Error("Access denied: plan rule belongs to another structure.");
    error.status = 403;
    throw error;
  }
}

function assertPlanRuleModifiable(rule, req, structureIndex) {
  if (!rule.government_structure_id) {
    if (!isSuperAdminActor(req)) {
      const error = new Error("Only Super Admin can modify global plan rules.");
      error.status = 403;
      throw error;
    }
    return;
  }

  if (isSuperAdminActor(req)) {
    return;
  }

  const actorStructureId = getActorStructureId(req);
  if (!actorStructureId) {
    const error = new Error("Your account is not linked to a structure.");
    error.status = 403;
    throw error;
  }

  const visibleIds = buildVisibleGovernmentStructureIdSet(
    structureIndex,
    actorStructureId
  );
  if (!visibleIds.has(rule.government_structure_id)) {
    const error = new Error("Access denied: plan rule belongs to another structure.");
    error.status = 403;
    throw error;
  }
}

function assertPlanRuleDeletable(rule, req, structureIndex) {
  if (!rule.government_structure_id) {
    const error = new Error("Global plan rules cannot be deleted.");
    error.status = 403;
    throw error;
  }

  assertPlanRuleModifiable(rule, req, structureIndex);
}

function isRegionalActor(req) {
  return Boolean(req.user?.region_id);
}

function isCompanyActor(req) {
  return Boolean(req.user?.company_id);
}

function isPurchasingCenterActor(req) {
  return Boolean(req.user?.purchasing_center_id);
}

function isGclProducerActor(req) {
  return Boolean(req.user?.gcl_producer_id);
}

function isFederalActor(req) {
  return Boolean(req.user?.government_structure_id);
}

function getUserDomain(user) {
  if (
    Array.isArray(user?.roles) &&
    user.roles.some((name) => String(name).toLowerCase() === "super admin")
  ) {
    return "super_admin";
  }
  if (user?.purchasing_center_id) {
    return "purchasing_center";
  }
  if (user?.gcl_producer_id) {
    return "gcl_producer";
  }
  if (user?.region_id) {
    return "regional";
  }
  if (user?.company_id) {
    return "company";
  }
  if (user?.government_structure_id) {
    return "federal";
  }
  return "unassigned";
}

function assertCompanyAccessible(req, companyId, requiredAction = "read") {
  if (!companyId) {
    const error = new Error("Company ID is required.");
    error.status = 400;
    throw error;
  }

  if (isSuperAdminActor(req)) {
    return;
  }

  if (isCompanyActor(req)) {
    if (req.user.company_id !== companyId) {
      const error = new Error("Access denied: you do not have permission to access another company.");
      error.status = 403;
      throw error;
    }
    return;
  }

  if (isRegionalActor(req)) {
    const error = new Error("Access denied: regional accounts cannot access company domain resources.");
    error.status = 403;
    throw error;
  }

  // Federal actor acting under explicit company-management permissions
  const actionLower = String(requiredAction).toLowerCase();
  const perms = (req.user?.permissions || []).map((p) => String(p).toLowerCase());
  const hasExplicitCompanyPerm =
    perms.includes(`companies:${actionLower}`) ||
    perms.includes("companies:manage") ||
    perms.includes(`company_structures:${actionLower}`) ||
    perms.includes("company_structures:manage") ||
    perms.includes(`company_branding:${actionLower}`) ||
    perms.includes("company_branding:manage") ||
    perms.includes(`company_users:${actionLower}`) ||
    perms.includes("company_users:manage") ||
    perms.includes(`company_roles:${actionLower}`) ||
    perms.includes("company_roles:manage") ||
    perms.includes(`company_permission_groups:${actionLower}`) ||
    perms.includes("company_permission_groups:manage") ||
    perms.includes(`company_plans:${actionLower}`) ||
    perms.includes("company_plans:manage") ||
    perms.includes(`company_plan_rules:${actionLower}`) ||
    perms.includes(`company_planning_config:${actionLower}`);

  if (!hasExplicitCompanyPerm) {
    const error = new Error("Access denied: federal account lacks company management permission.");
    error.status = 403;
    throw error;
  }
}

function assertCompanyUserManageable(targetUser, req, action = "read") {
  if (!targetUser) {
    const error = new Error("User not found.");
    error.status = 404;
    throw error;
  }

  if (isSuperAdminActor(req)) {
    return;
  }

  if (isCompanyActor(req)) {
    const belongsToCompany =
      targetUser.company_id === req.user.company_id ||
      (Array.isArray(targetUser.companyMemberships) &&
        targetUser.companyMemberships.some(
          (m) => m.is_active !== false && m.company_id === req.user.company_id
        ));
    if (!belongsToCompany) {
      const error = new Error("Access denied: cannot manage users of another company.");
      error.status = 403;
      throw error;
    }
    return;
  }

  if (isRegionalActor(req)) {
    const error = new Error("Access denied: regional accounts cannot manage company users.");
    error.status = 403;
    throw error;
  }

  if (isPurchasingCenterActor(req)) {
    const error = new Error("Access denied: purchasing center accounts cannot manage company users.");
    error.status = 403;
    throw error;
  }

  const actionLower = String(action).toLowerCase();
  const perms = (req.user?.permissions || []).map((p) => String(p).toLowerCase());
  const hasExplicitPerm =
    perms.includes(`company_users:${actionLower}`) ||
    perms.includes("company_users:manage") ||
    perms.includes("companies:manage");

  if (!hasExplicitPerm) {
    const error = new Error("Access denied: federal account lacks company user management permission.");
    error.status = 403;
    throw error;
  }
}

/**
 * Regional-domain users may READ (GET only) data of units below their own unit
 * (region -> its zones and woredas, zone -> its woredas). Never write.
 */
function isDescendantRegion(req, regionId) {
  if (!isRegionalActor(req) || !regionId) return false;
  const ids = req.user?.descendant_region_ids || [];
  return ids.includes(regionId);
}

function canReadDescendantRegion(req, regionId, requiredAction = "read") {
  if (!isDescendantRegion(req, regionId)) return false;
  if (String(requiredAction || "read").toLowerCase() !== "read") return false;
  if (req.method && req.method.toUpperCase() !== "GET") return false;
  return true;
}

function canManageDescendantRegion(req, regionId, requiredAction = "read") {
  if (!isDescendantRegion(req, regionId)) return false;
  const actionLower = String(requiredAction || "read").toLowerCase();
  const perms = req.user?.permissions || [];
  return (
    perms.includes("regional_external_structure:manage") ||
    perms.includes(`regional_external_structure:${actionLower}`) ||
    perms.includes(`regional_structures:${actionLower}`) ||
    perms.includes("regional_structures:manage") ||
    perms.includes(`zone_structures:${actionLower}`) ||
    perms.includes("zone_structures:manage") ||
    perms.includes(`woreda_structures:${actionLower}`) ||
    perms.includes("woreda_structures:manage") ||
    perms.includes(`regional_users:${actionLower}`) ||
    perms.includes("regional_users:manage") ||
    perms.includes(`zone_users:${actionLower}`) ||
    perms.includes("zone_users:manage") ||
    perms.includes(`woreda_users:${actionLower}`) ||
    perms.includes("woreda_users:manage") ||
    perms.includes(`regional_branding:${actionLower}`) ||
    perms.includes("regional_branding:manage") ||
    perms.includes(`zone_branding:${actionLower}`) ||
    perms.includes("zone_branding:manage") ||
    perms.includes(`woreda_branding:${actionLower}`) ||
    perms.includes("woreda_branding:manage")
  );
}

function assertRegionAccessible(req, regionId, requiredAction = "read") {
  if (!regionId) {
    const error = new Error("Region ID is required.");
    error.status = 400;
    throw error;
  }

  if (isSuperAdminActor(req)) {
    return;
  }

  if (isRegionalActor(req)) {
    if (req.user.region_id !== regionId) {
      if (canReadDescendantRegion(req, regionId, requiredAction)) return;
      if (canManageDescendantRegion(req, regionId, requiredAction)) return;
      const error = new Error("Access denied: you do not have permission to access another region.");
      error.status = 403;
      throw error;
    }
    return;
  }

  if (isCompanyActor(req)) {
    const error = new Error("Access denied: company accounts cannot access regional domain resources.");
    error.status = 403;
    throw error;
  }

  if (isPurchasingCenterActor(req)) {
    const error = new Error("Access denied: purchasing center accounts cannot access regional domain resources.");
    error.status = 403;
    throw error;
  }

  // Federal actor acting under explicit regional-management permissions
  const actionLower = String(requiredAction).toLowerCase();
  const perms = req.user?.permissions || [];
  const hasExplicitRegionalPerm =
    perms.includes(`regions:${actionLower}`) ||
    perms.includes("regions:manage") ||
    perms.includes(`regional_structures:${actionLower}`) ||
    perms.includes("regional_structures:manage") ||
    perms.includes(`regional_branding:${actionLower}`) ||
    perms.includes("regional_branding:manage") ||
    perms.includes(`regional_users:${actionLower}`) ||
    perms.includes("regional_users:manage") ||
    perms.includes(`regional_plans:${actionLower}`) ||
    perms.includes("regional_plans:manage") ||
    (actionLower === "update" && perms.includes("regional_plans:finalize")) ||
    perms.includes(`regional_plan_rules:${actionLower}`) ||
    perms.includes(`regional_planning_config:${actionLower}`);

  if (!hasExplicitRegionalPerm) {
    const error = new Error("Access denied: federal account lacks regional management permission.");
    error.status = 403;
    throw error;
  }
}

function assertRegionalUserManageable(targetUser, req, action = "read") {
  if (!targetUser) {
    const error = new Error("User not found.");
    error.status = 404;
    throw error;
  }

  if (isSuperAdminActor(req)) {
    return;
  }

  const actionLower = String(action).toLowerCase();
  const perms = req.user?.permissions || [];

  if (isRegionalActor(req)) {
    const isOwn = targetUser.region_id === req.user.region_id;
    const isDesc = isDescendantRegion(req, targetUser.region_id);
    if (!isOwn && !isDesc) {
      const error = new Error("Access denied: you do not have permission to access another region.");
      error.status = 403;
      throw error;
    }

    const hasRegionalUserPerm =
      perms.includes(`regional_users:${actionLower}`) ||
      perms.includes("regional_users:manage") ||
      perms.includes(`zone_users:${actionLower}`) ||
      perms.includes("zone_users:manage") ||
      perms.includes(`woreda_users:${actionLower}`) ||
      perms.includes("woreda_users:manage") ||
      (isDesc &&
        (perms.includes("regional_external_structure:manage") ||
          perms.includes(`regional_external_structure:${actionLower}`)));

    if (!hasRegionalUserPerm) {
      const error = new Error(`Access denied: missing regional user ${actionLower} permission.`);
      error.status = 403;
      throw error;
    }
    return;
  }

  if (isCompanyActor(req)) {
    const error = new Error("Access denied: company accounts cannot manage regional users.");
    error.status = 403;
    throw error;
  }

  if (isPurchasingCenterActor(req)) {
    const error = new Error("Access denied: purchasing center accounts cannot manage regional users.");
    error.status = 403;
    throw error;
  }

  // Federal actor managing regional accounts
  const hasFederalRegionalUserPerm =
    perms.includes(`regional_users:${actionLower}`) ||
    perms.includes("regional_users:manage") ||
    perms.includes(`users:${actionLower}`) ||
    perms.includes("users:manage") ||
    perms.includes("regions:manage");

  if (!hasFederalRegionalUserPerm) {
    const error = new Error("Access denied: federal account lacks regional user management permission.");
    error.status = 403;
    throw error;
  }
}

function assertFederalAccessible(req) {
  if (isSuperAdminActor(req)) {
    return;
  }

  if (isRegionalActor(req)) {
    const error = new Error("Access denied: regional users cannot access federal organizational resources.");
    error.status = 403;
    throw error;
  }

  if (isCompanyActor(req)) {
    const error = new Error("Access denied: company users cannot access federal organizational resources.");
    error.status = 403;
    throw error;
  }

  if (isPurchasingCenterActor(req)) {
    const error = new Error("Access denied: purchasing center users cannot access federal organizational resources.");
    error.status = 403;
    throw error;
  }
}

function assertPurchasingCenterAccessible(req, purchasingCenterId, requiredAction = "read") {
  if (!purchasingCenterId) {
    const error = new Error("Purchasing Center ID is required.");
    error.status = 400;
    throw error;
  }

  if (isSuperAdminActor(req)) {
    return;
  }

  if (isPurchasingCenterActor(req)) {
    if (req.user.purchasing_center_id !== purchasingCenterId) {
      const error = new Error("Access denied: you do not have permission to access another purchasing center.");
      error.status = 403;
      throw error;
    }
    return;
  }

  if (isRegionalActor(req)) {
    const error = new Error("Access denied: regional accounts cannot access purchasing center domain resources.");
    error.status = 403;
    throw error;
  }

  if (isCompanyActor(req)) {
    const error = new Error("Access denied: company accounts cannot access purchasing center domain resources.");
    error.status = 403;
    throw error;
  }

  // Federal actor acting under explicit purchasing center management permissions
  const actionLower = String(requiredAction).toLowerCase();
  const perms = (req.user?.permissions || []).map((p) => String(p).toLowerCase());
  const hasExplicitPerm =
    perms.includes(`purchasing_centers:${actionLower}`) ||
    perms.includes("purchasing_centers:manage") ||
    perms.includes(`purchasing_center_dashboard:${actionLower}`) ||
    perms.includes("purchasing_center_dashboard:view") ||
    perms.includes("purchasing_center_dashboard:manage") ||
    perms.includes("gold_oversight:read") ||
    perms.includes("gold_operations:read") ||
    perms.includes(`purchasing_center_branding:${actionLower}`) ||
    perms.includes("purchasing_center_branding:manage") ||
    perms.includes(`purchasing_center_users:${actionLower}`) ||
    perms.includes("purchasing_center_users:manage") ||
    perms.includes(`purchasing_center_roles:${actionLower}`) ||
    perms.includes("purchasing_center_roles:manage") ||
    perms.includes(`purchasing_center_permission_groups:${actionLower}`) ||
    perms.includes("purchasing_center_permission_groups:manage");

  if (!hasExplicitPerm) {
    const error = new Error("Access denied: federal account lacks purchasing center management permission.");
    error.status = 403;
    throw error;
  }
}

function assertPurchasingCenterUserManageable(targetUser, req, action = "read") {
  if (!targetUser) {
    const error = new Error("User not found.");
    error.status = 404;
    throw error;
  }

  if (isSuperAdminActor(req)) {
    return;
  }

  if (isPurchasingCenterActor(req)) {
    if (targetUser.purchasing_center_id !== req.user.purchasing_center_id) {
      const error = new Error("Access denied: cannot manage users of another purchasing center.");
      error.status = 403;
      throw error;
    }
    return;
  }

  if (isRegionalActor(req)) {
    const error = new Error("Access denied: regional accounts cannot manage purchasing center users.");
    error.status = 403;
    throw error;
  }

  if (isCompanyActor(req)) {
    const error = new Error("Access denied: company accounts cannot manage purchasing center users.");
    error.status = 403;
    throw error;
  }

  const actionLower = String(action).toLowerCase();
  const perms = (req.user?.permissions || []).map((p) => String(p).toLowerCase());
  const hasExplicitPerm =
    perms.includes(`purchasing_center_users:${actionLower}`) ||
    perms.includes("purchasing_center_users:manage") ||
    perms.includes("purchasing_centers:manage");

  if (!hasExplicitPerm) {
    const error = new Error("Access denied: federal account lacks purchasing center user management permission.");
    error.status = 403;
    throw error;
  }
}

function assertGclProducerAccessible(req, gclProducerId, requiredAction = "read") {
  if (!gclProducerId) {
    const error = new Error("GCL Producer context is required.");
    error.status = 400;
    throw error;
  }
  if (isSuperAdminActor(req)) return;
  if (isGclProducerActor(req)) {
    if (req.user.gcl_producer_id !== gclProducerId) {
      const error = new Error("Access denied: you cannot access another GCL producer.");
      error.status = 403;
      throw error;
    }
    return;
  }
  const perms = (req.user?.permissions || []).map((p) => String(p).toLowerCase());
  const act = String(requiredAction || "read").toLowerCase();
  const hasPerm =
    perms.includes(`gcl_producers:${act}`) ||
    perms.includes("gcl_producers:manage") ||
    perms.includes("gcl_operations:manage");
  if (!hasPerm) {
    const error = new Error("Access denied: missing GCL producer permission.");
    error.status = 403;
    throw error;
  }
}

function assertGclProducerUserManageable(targetUser, req, action = "read") {
  if (isSuperAdminActor(req)) return;
  if (isGclProducerActor(req)) {
    if (targetUser.gcl_producer_id !== req.user.gcl_producer_id) {
      const error = new Error("Access denied: user belongs to another GCL producer.");
      error.status = 403;
      throw error;
    }
    return;
  }
  const perms = (req.user?.permissions || []).map((p) => String(p).toLowerCase());
  const act = String(action || "read").toLowerCase();
  const hasPerm =
    perms.includes(`gcl_users:${act}`) ||
    perms.includes("gcl_users:manage") ||
    perms.includes("gcl_producers:manage") ||
    perms.includes("users:manage");
  if (!hasPerm) {
    const error = new Error("Access denied: missing GCL user management permission.");
    error.status = 403;
    throw error;
  }
}

function assertGclProducerRoleAssignable(role, req) {
  if (!role) {
    const error = new Error("Role not found.");
    error.status = 404;
    throw error;
  }
  if (role.scope !== ROLE_SCOPE.GCL_PRODUCER && !STRUCTURE_ASSIGNABLE_GLOBAL_ROLE_IDS.has(role.role_id)) {
    const error = new Error("Access denied: only GCL-producer-scoped roles can be assigned to GCL producer accounts.");
    error.status = 403;
    throw error;
  }
  if (isSuperAdminActor(req)) return;
  if (isGclProducerActor(req)) {
    if (role.gcl_producer_id && role.gcl_producer_id !== req.user.gcl_producer_id) {
      const error = new Error("Access denied: role belongs to another GCL producer.");
      error.status = 403;
      throw error;
    }
  }
}

function assertUserManageable(targetUser, req, structureIndex, action = "update") {
  if (!targetUser) {
    const error = new Error("User not found.");
    error.status = 404;
    throw error;
  }

  if (targetUser.gcl_producer_id) {
    assertGclProducerUserManageable(targetUser, req, action);
    return;
  }

  if (targetUser.purchasing_center_id) {
    assertPurchasingCenterUserManageable(targetUser, req, action);
    return;
  }

  if (targetUser.region_id) {
    assertRegionalUserManageable(targetUser, req, action);
    return;
  }

  if (targetUser.company_id) {
    assertCompanyUserManageable(targetUser, req, action);
    return;
  }

  assertFederalAccessible(req);
  // Changing a federal account needs a federal user permission; company/regional
  // user permissions (e.g. company_users:update held by company managers) don't count.
  if (action !== "read" && !isSuperAdminActor(req)) {
    const perms = (req.user?.permissions || []).map((p) => String(p).toLowerCase());
    if (!perms.includes(`users:${action}`) && !perms.includes("users:manage")) {
      const error = new Error("Access denied: missing permission to manage federal user accounts.");
      error.status = 403;
      throw error;
    }
  }
  assertUserInStructure(targetUser, targetUser.government_structure_id, req, structureIndex);
}

module.exports = {
  isDescendantRegion,
  canReadDescendantRegion,
  canManageDescendantRegion,
  isSuperAdminActor,
  isRegionalActor,
  isCompanyActor,
  isPurchasingCenterActor,
  isGclProducerActor,
  isFederalActor,
  getUserDomain,
  assertRegionAccessible,
  assertRegionalUserManageable,
  assertCompanyAccessible,
  assertCompanyUserManageable,
  assertPurchasingCenterAccessible,
  assertPurchasingCenterUserManageable,
  assertGclProducerAccessible,
  assertGclProducerUserManageable,
  assertFederalAccessible,
  assertUserManageable,
  assertRegionalRoleAssignable,
  assertCompanyRoleAssignable,
  assertPurchasingCenterRoleAssignable,
  assertGclProducerRoleAssignable,
  getActorStructureId,
  resolveManageableStructureId,
  buildRoleVisibilityWhere,
  assertRoleAccessible,
  assertRoleAssignable,
  assertRoleModifiable,
  assertRoleDeletable,
  assertUserInStructure,
  resolveVisibleGovernmentStructureRootId,
  filterGovernmentStructuresToSubtree,
  buildVisibleGovernmentStructureIdSet,
  resolveUserGovernmentStructureFilter,
  assertGovernmentStructureAccessible,
  assertGovernmentStructureParentAllowed,
  buildPlanRuleVisibilityWhere,
  assertPlanRuleAccessible,
  assertPlanRuleModifiable,
  assertPlanRuleDeletable,
  sendScopeError,
};
