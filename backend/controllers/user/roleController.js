// controllers/roleController.js
const { Role, Permission, RolePermission, UserRoles, GovernmentStructure } = require("../../models");
const { v4: uuidv4 } = require("uuid");
const { Op } = require("sequelize");
const { ROLE_SCOPE } = require("../../constants/systemRoles");
const { assertPermissionIdsAllowedForStructure } = require("../../utils/structureEffectivePermissionsUtils");
const {
  isSuperAdminActor,
  resolveManageableStructureId,
  buildRoleVisibilityWhere,
  assertRoleAccessible,
  assertRoleAssignable,
  assertRoleModifiable,
  assertRoleDeletable,
  sendScopeError,
} = require("../../utils/structureScopeUtils");

async function assertValidPermissionIds(permissionIds, transaction, { allowRegional = false, allowCompany = false, allowPurchasingCenter = false } = {}) {
  if (!permissionIds?.length) return;

  const uniqueIds = [...new Set(permissionIds)];
  const where = {
    permission_id: uniqueIds,
    is_active: true,
  };
  const exclusions = [];
  if (!allowRegional) {
    exclusions.push(
      { resource: { [Op.notLike]: "regional_%" } },
      { resource: { [Op.ne]: "regions" } }
    );
  }
  if (!allowCompany) {
    exclusions.push(
      { resource: { [Op.notLike]: "company_%" } },
      { resource: { [Op.ne]: "companies" } }
    );
  }
  if (!allowPurchasingCenter) {
    exclusions.push(
      { resource: { [Op.notLike]: "purchasing_center_%" } },
      { resource: { [Op.ne]: "purchasing_centers" } }
    );
  }
  exclusions.push({
    resource: { [Op.notLike]: "gcl_%" },
  });
  if (exclusions.length > 0) {
    where[Op.and] = exclusions;
  }
  const found = await Permission.findAll({
    where,
    transaction,
  });

  if (found.length !== uniqueIds.length) {
    const error = new Error("One or more permissions are invalid or inactive.");
    error.status = 400;
    throw error;
  }
}

async function assertValidScopedPermissionIds(permissionIds, prefix, errorMsg, transaction) {
  if (!permissionIds?.length) return;

  const uniqueIds = [...new Set(permissionIds)];
  const found = await Permission.findAll({
    where: {
      permission_id: uniqueIds,
      is_active: true,
      resource: { [Op.like]: `${prefix}%` },
    },
    transaction,
  });

  if (found.length !== uniqueIds.length) {
    const error = new Error(errorMsg);
    error.status = 400;
    throw error;
  }
}

async function assertValidRegionalPermissionIds(permissionIds, transaction) {
  if (!permissionIds?.length) return;

  const uniqueIds = [...new Set(permissionIds)];
  const found = await Permission.findAll({
    where: {
      permission_id: uniqueIds,
      is_active: true,
      [Op.or]: [
        { resource: { [Op.like]: "regional_%" } },
        { resource: "regions" },
      ],
    },
    transaction,
  });

  if (found.length !== uniqueIds.length) {
    const error = new Error("Regional roles can only be assigned regional permissions.");
    error.status = 400;
    throw error;
  }
}

async function assertValidCompanyPermissionIds(permissionIds, transaction) {
  if (!permissionIds?.length) return;

  const uniqueIds = [...new Set(permissionIds)];
  const found = await Permission.findAll({
    where: {
      permission_id: uniqueIds,
      is_active: true,
      [Op.or]: [
        { resource: { [Op.like]: "company_%" } },
        { resource: "companies" },
      ],
    },
    transaction,
  });

  if (found.length !== uniqueIds.length) {
    const error = new Error("Company roles can only be assigned company permissions.");
    error.status = 400;
    throw error;
  }
}

async function assertValidPurchasingCenterPermissionIds(permissionIds, transaction) {
  if (!permissionIds?.length) return;

  const uniqueIds = [...new Set(permissionIds)];
  const found = await Permission.findAll({
    where: {
      permission_id: uniqueIds,
      is_active: true,
      [Op.or]: [
        { resource: { [Op.like]: "purchasing_center_%" } },
        { resource: "purchasing_centers" },
      ],
    },
    transaction,
  });

  if (found.length !== uniqueIds.length) {
    const error = new Error("Purchasing center roles can only be assigned purchasing center permissions.");
    error.status = 400;
    throw error;
  }
}

async function assertValidGclProducerPermissionIds(permissionIds, transaction) {
  if (!permissionIds?.length) return;

  const uniqueIds = [...new Set(permissionIds)];
  const found = await Permission.findAll({
    where: {
      permission_id: uniqueIds,
      is_active: true,
      resource: { [Op.like]: "gcl_%" },
      [Op.and]: [{ resource: { [Op.notIn]: ["gcl_producers", "gcl_operations"] } }],
    },
    transaction,
  });

  if (found.length !== uniqueIds.length) {
    const error = new Error("GCL producer roles can only be assigned GCL producer permissions.");
    error.status = 400;
    throw error;
  }
}

function parsePermissionIds(permission_ids) {
  if (!permission_ids) return [];
  let permissionIds = permission_ids;
  if (typeof permissionIds === "string") {
    try {
      permissionIds = JSON.parse(permissionIds);
    } catch {
      permissionIds = permissionIds.split(",").map((i) => i.trim());
    }
  }
  return Array.isArray(permissionIds) ? permissionIds : [];
}

async function assertUniqueRoleName(name, government_structure_id, scope, transaction, excludeRoleId, region_id = null, company_id = null, purchasing_center_id = null, gcl_producer_id = null) {
  const where = {
    name,
    scope,
    deleted_at: null,
    ...(excludeRoleId ? { role_id: { [Op.ne]: excludeRoleId } } : {}),
  };

  if (scope === ROLE_SCOPE.STRUCTURE) {
    where.government_structure_id = government_structure_id;
  } else if (scope === ROLE_SCOPE.REGIONAL || scope === "regional") {
    where.government_structure_id = null;
    where.region_id = region_id || null;
  } else if (scope === ROLE_SCOPE.COMPANY || scope === "company") {
    where.government_structure_id = null;
    where.company_id = company_id || null;
  } else if (scope === ROLE_SCOPE.PURCHASING_CENTER || scope === "purchasing_center") {
    where.government_structure_id = null;
    where.purchasing_center_id = purchasing_center_id || null;
  } else if (scope === ROLE_SCOPE.GCL_PRODUCER || scope === "gcl_producer") {
    where.government_structure_id = null;
    where.gcl_producer_id = gcl_producer_id || null;
  } else {
    where.government_structure_id = null;
  }

  const existing = await Role.findOne({ where, transaction });
  if (existing) {
    const error = new Error("Role name already exists for this scope.");
    error.status = 400;
    throw error;
  }
}

const createRole = async (req, res) => {
  const t = await Role.sequelize.transaction();
  try {
    const { name, description, permission_ids, government_structure_id: bodyStructureId, scope: bodyScope } =
      req.body;
    const permissionIds = parsePermissionIds(permission_ids);

    const actorPerms = new Set((req.user?.permissions || []).map((p) => String(p).toLowerCase()));
    const hasAnyPerm = (keys) => keys.some((k) => actorPerms.has(k));

    const actorUnitLevel = String(req.user?.unit_level || "").toLowerCase();
    const isZoneScope =
      bodyScope === ROLE_SCOPE.ZONE ||
      bodyScope === "zone" ||
      (!bodyScope && req.user?.is_regional && actorUnitLevel === "zone");
    const isWoredaScope =
      bodyScope === ROLE_SCOPE.WOREDA ||
      bodyScope === "woreda" ||
      (!bodyScope && req.user?.is_regional && actorUnitLevel === "woreda");
    const isRegionalActor = Boolean(
      !isZoneScope &&
      !isWoredaScope &&
      (req.user?.is_regional || bodyScope === ROLE_SCOPE.REGIONAL || bodyScope === "regional")
    );
    if (isZoneScope || isWoredaScope) {
      const targetScope = isZoneScope ? ROLE_SCOPE.ZONE : ROLE_SCOPE.WOREDA;
      const permPrefix = isZoneScope ? "zone_" : "woreda_";
      const requestedRegionId = req.body.region_id || (req.user?.is_regional ? req.user.region_id : null);
      const isDescendant =
        Boolean(requestedRegionId) &&
        Array.isArray(req.user?.descendant_region_ids) &&
        req.user.descendant_region_ids.includes(requestedRegionId);
      const isOwnUnit = Boolean(requestedRegionId && req.user?.region_id === requestedRegionId);
      if (
        !isSuperAdminActor(req) &&
        req.user?.is_regional &&
        !isOwnUnit &&
        !isDescendant
      ) {
        await t.rollback();
        return res.status(403).json({
          success: false,
          message: "Access denied: target unit is outside your administrative subtree.",
        });
      }

      await assertUniqueRoleName(name, null, targetScope, t, null, requestedRegionId);
      await assertValidScopedPermissionIds(
        permissionIds,
        permPrefix,
        `${isZoneScope ? "Zone" : "Woreda"} roles can only be assigned ${isZoneScope ? "zone" : "woreda"} permissions.`,
        t
      );

      const role = await Role.create(
        {
          role_id: uuidv4(),
          name,
          description,
          scope: targetScope,
          region_id: requestedRegionId,
          government_structure_id: null,
          is_active: true,
          created_at: new Date(),
          updated_at: new Date(),
        },
        { transaction: t }
      );

      if (permissionIds.length > 0) {
        const rolePermissions = permissionIds.map((pid) => ({
          role_permission_id: uuidv4(),
          role_id: role.role_id,
          permission_id: pid,
          is_active: true,
          created_at: new Date(),
          updated_at: new Date(),
        }));
        await RolePermission.bulkCreate(rolePermissions, { transaction: t });
      }

      await t.commit();
      const createdRole = await Role.findOne({
        where: { role_id: role.role_id },
        include: [
          {
            model: RolePermission,
            as: "rolePermissions",
            required: false,
            where: { is_active: true },
            include: [
              {
                model: Permission,
                as: "permission",
                attributes: ["permission_id", "resource", "action"],
              },
            ],
          },
        ],
      });
      return res.status(201).json({
        success: true,
        message: "Role created successfully",
        data: createdRole,
      });
    }

    if (isRegionalActor) {
      if (
        !isSuperAdminActor(req) &&
        !req.user?.is_regional &&
        !hasAnyPerm(["regional_roles:create", "regional_roles:manage", "regions:manage"])
      ) {
        await t.rollback();
        return res.status(403).json({
          success: false,
          message: "Access denied: missing permission to create regional roles.",
        });
      }
      const regionId = req.user?.is_regional ? req.user.region_id : (req.body.region_id || null);
      if (req.user?.is_regional && !regionId) {
        await t.rollback();
        return res.status(400).json({
          success: false,
          message: "Regional administrator must have a valid region_id.",
        });
      }

      await assertUniqueRoleName(name, null, ROLE_SCOPE.REGIONAL, t, null, regionId);
      await assertValidRegionalPermissionIds(permissionIds, t);

      const role = await Role.create(
        {
          role_id: uuidv4(),
          name,
          description,
          scope: ROLE_SCOPE.REGIONAL,
          region_id: regionId,
          government_structure_id: null,
          is_active: true,
          created_at: new Date(),
          updated_at: new Date(),
        },
        { transaction: t }
      );

      if (permissionIds.length > 0) {
        const rolePermissions = permissionIds.map((pid) => ({
          role_permission_id: uuidv4(),
          role_id: role.role_id,
          permission_id: pid,
          is_active: true,
          created_at: new Date(),
          updated_at: new Date(),
        }));
        await RolePermission.bulkCreate(rolePermissions, { transaction: t });
      }

      await t.commit();

      const createdRole = await Role.findOne({
        where: { role_id: role.role_id },
        include: [
          {
            model: RolePermission,
            as: "rolePermissions",
            required: false,
            where: { is_active: true },
            include: [
              {
                model: Permission,
                as: "permission",
                attributes: ["permission_id", "resource", "action"],
              },
            ],
          },
        ],
      });

      return res.status(201).json({
        success: true,
        message: "Regional role created successfully",
        data: createdRole,
      });
    }

    const isGclProducerActor = Boolean(
      req.user?.is_gcl_producer || bodyScope === ROLE_SCOPE.GCL_PRODUCER || bodyScope === "gcl_producer"
    );
    if (isGclProducerActor) {
      if (
        !isSuperAdminActor(req) &&
        !req.user?.is_gcl_producer &&
        !hasAnyPerm(["gcl_roles:create", "gcl_roles:manage", "gcl_producers:manage"])
      ) {
        await t.rollback();
        return res.status(403).json({
          success: false,
          message: "Access denied: missing permission to create GCL producer roles.",
        });
      }
      const gclProducerId = req.user?.is_gcl_producer
        ? req.user.gcl_producer_id
        : (req.body.gcl_producer_id || null);
      if (req.user?.is_gcl_producer && !gclProducerId) {
        await t.rollback();
        return res.status(400).json({
          success: false,
          message: "GCL producer administrator must have a valid gcl_producer_id.",
        });
      }

      await assertUniqueRoleName(name, null, ROLE_SCOPE.GCL_PRODUCER, t, null, null, null, null, gclProducerId);
      await assertValidGclProducerPermissionIds(permissionIds, t);

      const role = await Role.create(
        {
          role_id: uuidv4(),
          name,
          description,
          scope: ROLE_SCOPE.GCL_PRODUCER,
          gcl_producer_id: gclProducerId,
          company_id: null,
          region_id: null,
          government_structure_id: null,
          is_active: true,
          created_at: new Date(),
          updated_at: new Date(),
        },
        { transaction: t }
      );

      if (permissionIds.length > 0) {
        const rolePermissions = permissionIds.map((pid) => ({
          role_permission_id: uuidv4(),
          role_id: role.role_id,
          permission_id: pid,
          is_active: true,
          created_at: new Date(),
          updated_at: new Date(),
        }));
        await RolePermission.bulkCreate(rolePermissions, { transaction: t });
      }

      await t.commit();
      const createdRole = await Role.findByPk(role.role_id, {
        include: [
          {
            model: RolePermission,
            as: "rolePermissions",
            where: { is_active: true },
            required: false,
            include: [{ model: Permission, as: "permission" }],
          },
        ],
      });
      return res.status(201).json({
        success: true,
        message: "GCL producer role created successfully",
        data: createdRole,
      });
    }

    const isCompanyActor = Boolean(req.user?.is_company || bodyScope === ROLE_SCOPE.COMPANY || bodyScope === "company");
    if (isCompanyActor) {
      if (
        !isSuperAdminActor(req) &&
        !req.user?.is_company &&
        !hasAnyPerm(["company_roles:create", "company_roles:manage", "companies:manage"])
      ) {
        await t.rollback();
        return res.status(403).json({
          success: false,
          message: "Access denied: missing permission to create company roles.",
        });
      }
      const companyId = req.user?.is_company ? req.user.company_id : (req.body.company_id || null);
      if (req.user?.is_company && !companyId) {
        await t.rollback();
        return res.status(400).json({
          success: false,
          message: "Company administrator must have a valid company_id.",
        });
      }

      await assertUniqueRoleName(name, null, ROLE_SCOPE.COMPANY, t, null, null, companyId);
      await assertValidCompanyPermissionIds(permissionIds, t);

      const role = await Role.create(
        {
          role_id: uuidv4(),
          name,
          description,
          scope: ROLE_SCOPE.COMPANY,
          company_id: companyId,
          region_id: null,
          government_structure_id: null,
          is_active: true,
          created_at: new Date(),
          updated_at: new Date(),
        },
        { transaction: t }
      );

      if (permissionIds.length > 0) {
        const rolePermissions = permissionIds.map((pid) => ({
          role_permission_id: uuidv4(),
          role_id: role.role_id,
          permission_id: pid,
          is_active: true,
          created_at: new Date(),
          updated_at: new Date(),
        }));
        await RolePermission.bulkCreate(rolePermissions, { transaction: t });
      }

      await t.commit();

      const createdRole = await Role.findOne({
        where: { role_id: role.role_id },
        include: [
          {
            model: RolePermission,
            as: "rolePermissions",
            required: false,
            where: { is_active: true },
            include: [
              {
                model: Permission,
                as: "permission",
                attributes: ["permission_id", "resource", "action"],
              },
            ],
          },
        ],
      });

      return res.status(201).json({
        success: true,
        message: "Company role created successfully",
        data: createdRole,
      });
    }

    const isPCActor = Boolean(req.user?.is_purchasing_center || bodyScope === ROLE_SCOPE.PURCHASING_CENTER || bodyScope === "purchasing_center");
    if (isPCActor) {
      if (
        !isSuperAdminActor(req) &&
        !req.user?.is_purchasing_center &&
        !hasAnyPerm(["purchasing_center_roles:create", "purchasing_center_roles:manage", "purchasing_centers:manage"])
      ) {
        await t.rollback();
        return res.status(403).json({
          success: false,
          message: "Access denied: missing permission to create purchasing center roles.",
        });
      }
      const pcId = req.user?.is_purchasing_center ? req.user.purchasing_center_id : (req.body.purchasing_center_id || null);
      if (req.user?.is_purchasing_center && !pcId) {
        await t.rollback();
        return res.status(400).json({
          success: false,
          message: "Purchasing center administrator must have a valid purchasing_center_id.",
        });
      }

      await assertUniqueRoleName(name, null, ROLE_SCOPE.PURCHASING_CENTER, t, null, null, null, pcId);
      await assertValidPurchasingCenterPermissionIds(permissionIds, t);

      const role = await Role.create(
        {
          role_id: uuidv4(),
          name,
          description,
          scope: ROLE_SCOPE.PURCHASING_CENTER,
          purchasing_center_id: pcId,
          company_id: null,
          region_id: null,
          government_structure_id: null,
          is_active: true,
          created_at: new Date(),
          updated_at: new Date(),
        },
        { transaction: t }
      );

      if (permissionIds.length > 0) {
        const rolePermissions = permissionIds.map((pid) => ({
          role_permission_id: uuidv4(),
          role_id: role.role_id,
          permission_id: pid,
          is_active: true,
          created_at: new Date(),
          updated_at: new Date(),
        }));
        await RolePermission.bulkCreate(rolePermissions, { transaction: t });
      }

      await t.commit();

      const createdRole = await Role.findOne({
        where: { role_id: role.role_id },
        include: [
          {
            model: RolePermission,
            as: "rolePermissions",
            required: false,
            where: { is_active: true },
            include: [
              {
                model: Permission,
                as: "permission",
                attributes: ["permission_id", "resource", "action"],
              },
            ],
          },
        ],
      });

      return res.status(201).json({
        success: true,
        message: "Purchasing center role created successfully",
        data: createdRole,
      });
    }

    let structureId;
    try {
      structureId = resolveManageableStructureId(req, bodyStructureId);
    } catch (error) {
      if (!isSuperAdminActor(req)) {
        await t.rollback();
        return sendScopeError(res, error);
      }
    }

    if (!structureId && !isSuperAdminActor(req)) {
      await t.rollback();
      return res.status(400).json({
        success: false,
        message: "government_structure_id is required to create a structure role.",
      });
    }

    const roleScope = structureId ? ROLE_SCOPE.STRUCTURE : ROLE_SCOPE.GLOBAL;

    await assertUniqueRoleName(name, structureId || null, roleScope, t);
    if (structureId) {
      await assertPermissionIdsAllowedForStructure(permissionIds, structureId, {
        transaction: t,
      });
    } else {
      await assertValidPermissionIds(permissionIds, t, {
        allowRegional: true,
        allowCompany: true,
        allowPurchasingCenter: true,
      });
    }

    const role = await Role.create(
      {
        role_id: uuidv4(),
        name,
        description,
        scope: roleScope,
        government_structure_id: structureId || null,
        is_active: true,
        created_at: new Date(),
        updated_at: new Date(),
      },
      { transaction: t }
    );

    if (permissionIds.length > 0) {
      const rolePermissions = permissionIds.map((pid) => ({
        role_permission_id: uuidv4(),
        role_id: role.role_id,
        permission_id: pid,
        is_active: true,
        created_at: new Date(),
        updated_at: new Date(),
      }));
      await RolePermission.bulkCreate(rolePermissions, { transaction: t });
    }

    await t.commit();

    const createdRole = await Role.findOne({
      where: { role_id: role.role_id },
      include: [
        {
          model: RolePermission,
          as: "rolePermissions",
          required: false,
          where: { is_active: true },
          include: [
            {
              model: Permission,
              as: "permission",
              attributes: ["permission_id", "resource", "action"],
            },
          ],
        },
      ],
    });

    return res.status(201).json({
      success: true,
      message: "Role created successfully",
      data: createdRole,
    });
  } catch (error) {
    if (!t.finished) await t.rollback();
    if (error.status) {
      return sendScopeError(res, error);
    }
    console.error("Error creating role:", error);
    return res.status(500).json({
      success: false,
      message: "Error creating role",
      error: error.message,
    });
  }
};

const getRoles = async (req, res) => {
  try {
    const { is_active, government_structure_id: queryStructureId, scope } = req.query;
    const whereClause = {};

    if (is_active !== undefined) {
      whereClause.is_active = is_active === "true";
    }

    if (scope === "zone" || scope === ROLE_SCOPE.ZONE) {
      whereClause.scope = ROLE_SCOPE.ZONE;
      if (req.query.region_id) {
        whereClause[Op.or] = [
          { region_id: req.query.region_id },
          { region_id: null },
        ];
      }
    } else if (scope === "woreda" || scope === ROLE_SCOPE.WOREDA) {
      whereClause.scope = ROLE_SCOPE.WOREDA;
      if (req.query.region_id) {
        whereClause[Op.or] = [
          { region_id: req.query.region_id },
          { region_id: null },
        ];
      }
    } else if (scope === "regional" || scope === ROLE_SCOPE.REGIONAL || req.user?.is_regional) {
      whereClause.scope = ROLE_SCOPE.REGIONAL;
      if (req.user?.is_regional) {
        const targetRId = req.query.region_id && Array.isArray(req.user.descendant_region_ids) && req.user.descendant_region_ids.includes(req.query.region_id)
          ? req.query.region_id
          : req.user.region_id;
        whereClause[Op.or] = [
          { region_id: targetRId },
          { region_id: null },
        ];
      } else if (req.query.region_id) {
        whereClause[Op.or] = [
          { region_id: req.query.region_id },
          { region_id: null },
        ];
      } else {
        whereClause.region_id = null;
      }
    } else if (
      scope === "company" ||
      scope === ROLE_SCOPE.COMPANY ||
      req.user?.is_company ||
      // Asking for a specific company's roles means company roles only.
      (!scope && req.query.company_id)
    ) {
      whereClause.scope = ROLE_SCOPE.COMPANY;
      if (req.user?.is_company) {
        whereClause[Op.or] = [
          { company_id: req.user.company_id },
          { company_id: null },
        ];
      } else if (req.query.company_id) {
        whereClause[Op.or] = [
          { company_id: req.query.company_id },
          { company_id: null },
        ];
      } else {
        whereClause.company_id = null;
      }
    } else if (scope === "gcl_producer" || scope === ROLE_SCOPE.GCL_PRODUCER || req.user?.is_gcl_producer || (!scope && req.query.gcl_producer_id)) {
      whereClause.scope = ROLE_SCOPE.GCL_PRODUCER;
      if (req.user?.is_gcl_producer) {
        whereClause[Op.or] = [
          { gcl_producer_id: req.user.gcl_producer_id },
          { gcl_producer_id: null },
        ];
      } else if (req.query.gcl_producer_id) {
        whereClause[Op.or] = [
          { gcl_producer_id: req.query.gcl_producer_id },
          { gcl_producer_id: null },
        ];
      } else {
        whereClause.gcl_producer_id = null;
      }
    } else if (scope === "purchasing_center" || scope === ROLE_SCOPE.PURCHASING_CENTER || req.user?.is_purchasing_center) {
      whereClause.scope = ROLE_SCOPE.PURCHASING_CENTER;
      if (req.user?.is_purchasing_center) {
        whereClause[Op.or] = [
          { purchasing_center_id: req.user.purchasing_center_id },
          { purchasing_center_id: null },
        ];
      } else if (req.query.purchasing_center_id) {
        whereClause[Op.or] = [
          { purchasing_center_id: req.query.purchasing_center_id },
          { purchasing_center_id: null },
        ];
      } else {
        whereClause.purchasing_center_id = null;
      }
    } else {
      let structureId;
      try {
        structureId = resolveManageableStructureId(req, queryStructureId);
      } catch (error) {
        return sendScopeError(res, error);
      }

      try {
        Object.assign(whereClause, buildRoleVisibilityWhere(req, structureId));
      } catch (error) {
        return sendScopeError(res, error);
      }
    }

    const roles = await Role.findAll({
      where: whereClause,
      include: [
        {
          model: GovernmentStructure,
          as: "governmentStructure",
          attributes: ["government_structure_id", "name", "level"],
          required: false,
        },
        {
          model: RolePermission,
          as: "rolePermissions",
          required: false,
          where: { is_active: true },
          include: [
            {
              model: Permission,
              as: "permission",
              attributes: ["permission_id", "resource", "action"],
            },
          ],
        },
      ],
      order: [["created_at", "DESC"]],
    });

    const serializedRoles = roles.map((r) => {
      const json = r.toJSON();
      json.permissions_count = Array.isArray(json.rolePermissions)
        ? json.rolePermissions.filter((rp) => rp.is_active !== false).length
        : 0;
      return json;
    });

    return res.status(200).json({
      success: true,
      count: serializedRoles.length,
      data: serializedRoles,
    });
  } catch (error) {
    console.error("Error fetching roles:", error);
    return res.status(500).json({
      success: false,
      message: "Internal server error",
      error: error.message,
    });
  }
};

const getRoleById = async (req, res) => {
  try {
    const { id } = req.params;
    const { government_structure_id: queryStructureId } = req.query;

    let structureId = null;
    if (!req.user?.is_regional && !req.user?.is_company && !req.user?.is_purchasing_center && !req.user?.is_gcl_producer) {
      try {
        structureId = resolveManageableStructureId(req, queryStructureId);
      } catch (error) {
        if (!isSuperAdminActor(req)) {
          return sendScopeError(res, error);
        }
      }
    }

    const role = await Role.findOne({
      where: { role_id: id, is_active: true },
      include: [
        {
          model: RolePermission,
          as: "rolePermissions",
          required: false,
          where: { is_active: true },
          include: [
            {
              model: Permission,
              as: "permission",
              attributes: ["permission_id", "resource", "action"],
            },
          ],
        },
      ],
    });

    if (!role) {
      return res.status(404).json({
        success: false,
        message: "Role not found",
      });
    }

    try {
      assertRoleAccessible(role, req, structureId || role.government_structure_id);
    } catch (error) {
      return sendScopeError(res, error);
    }

    const json = role.toJSON();
    json.permissions_count = Array.isArray(json.rolePermissions)
      ? json.rolePermissions.filter((rp) => rp.is_active !== false).length
      : 0;

    return res.status(200).json({
      success: true,
      data: json,
    });
  } catch (error) {
    console.error("Error fetching role:", error);
    return res.status(500).json({
      success: false,
      message: "Internal server error",
      error: error.message,
    });
  }
};

const updateRole = async (req, res) => {
  const t = await Role.sequelize.transaction();
  try {
    const { id } = req.params;
    const { name, description, permission_ids, government_structure_id: queryStructureId } =
      req.body;

    let structureId = null;
    if (!req.user?.is_regional && !req.user?.is_company && !req.user?.is_purchasing_center && !req.user?.is_gcl_producer) {
      try {
        structureId = resolveManageableStructureId(req, queryStructureId);
      } catch (error) {
        if (!isSuperAdminActor(req)) {
          await t.rollback();
          return sendScopeError(res, error);
        }
      }
    }

    const role = await Role.findOne({
      where: { role_id: id, is_active: true },
      transaction: t,
    });

    if (!role) {
      await t.rollback();
      return res.status(404).json({
        success: false,
        message: "Role not found",
      });
    }

    try {
      assertRoleAccessible(role, req, structureId || role.government_structure_id);
    } catch (error) {
      await t.rollback();
      return sendScopeError(res, error);
    }

    try {
      assertRoleModifiable(role, req);
    } catch (error) {
      await t.rollback();
      return sendScopeError(res, error);
    }

    if (name && name !== role.name) {
      await assertUniqueRoleName(
        name,
        role.government_structure_id,
        role.scope,
        t,
        id,
        role.region_id,
        role.company_id,
        role.purchasing_center_id,
        role.gcl_producer_id
      );
    }

    await role.update(
      {
        name: name || role.name,
        description: description ?? role.description,
        updated_at: new Date(),
      },
      { transaction: t }
    );

    if (Array.isArray(permission_ids)) {
      const permissionIds = parsePermissionIds(permission_ids);

      if (role.scope === ROLE_SCOPE.STRUCTURE) {
        await assertPermissionIdsAllowedForStructure(
          permissionIds,
          role.government_structure_id,
          { transaction: t }
        );
      } else if (role.scope === ROLE_SCOPE.REGIONAL || role.scope === "regional") {
        await assertValidRegionalPermissionIds(permissionIds, t);
      } else if (role.scope === ROLE_SCOPE.COMPANY || role.scope === "company") {
        await assertValidCompanyPermissionIds(permissionIds, t);
      } else if (role.scope === ROLE_SCOPE.PURCHASING_CENTER || role.scope === "purchasing_center") {
        await assertValidPurchasingCenterPermissionIds(permissionIds, t);
      } else if (role.scope === ROLE_SCOPE.GCL_PRODUCER || role.scope === "gcl_producer") {
        await assertValidGclProducerPermissionIds(permissionIds, t);
      } else {
        await assertValidPermissionIds(permissionIds, t, {
          allowRegional: true,
          allowCompany: true,
          allowPurchasingCenter: true,
        });
      }

      await RolePermission.update(
        { is_active: false, updated_at: new Date() },
        { where: { role_id: id }, transaction: t }
      );

      if (permissionIds.length > 0) {
        const rolePerms = permissionIds.map((pid) => ({
          role_permission_id: uuidv4(),
          role_id: id,
          permission_id: pid,
          is_active: true,
          created_at: new Date(),
          updated_at: new Date(),
        }));
        await RolePermission.bulkCreate(rolePerms, { transaction: t });
      }
    }

    await t.commit();

    try {
      const { reconcilePendingReports } = require("../../services/shortTermReportApprovalService");
      reconcilePendingReports({ sectorId: role?.government_structure_id || null }).catch((err) =>
        console.error("Short-term gate reconciliation after updateRole failed:", err.message)
      );
    } catch (_) {}

    const updatedRole = await Role.findOne({
      where: { role_id: id },
      include: [
        {
          model: RolePermission,
          as: "rolePermissions",
          where: { is_active: true },
          required: false,
          include: [{ model: Permission, as: "permission" }],
        },
      ],
    });

    const json = updatedRole ? updatedRole.toJSON() : null;
    if (json) {
      json.permissions_count = Array.isArray(json.rolePermissions)
        ? json.rolePermissions.filter((rp) => rp.is_active !== false).length
        : 0;
    }

    return res.status(200).json({
      success: true,
      message: "Role updated successfully",
      data: json,
    });
  } catch (error) {
    if (!t.finished) await t.rollback();
    if (error.status) {
      return sendScopeError(res, error);
    }
    console.error("Error updating role:", error);
    return res.status(500).json({
      success: false,
      message: "Error updating role",
      error: error.message,
    });
  }
};

const deleteRole = async (req, res) => {
  const t = await Role.sequelize.transaction();
  try {
    const { id } = req.params;
    const { government_structure_id: queryStructureId } = req.query;

    let structureId = null;
    if (!req.user?.is_regional && !req.user?.is_company) {
      try {
        structureId = resolveManageableStructureId(req, queryStructureId);
      } catch (error) {
        if (!isSuperAdminActor(req)) {
          await t.rollback();
          return sendScopeError(res, error);
        }
      }
    }

    const role = await Role.findOne({
      where: { role_id: id, is_active: true },
      transaction: t,
    });

    if (!role) {
      await t.rollback();
      return res.status(404).json({
        success: false,
        message: "Role not found",
      });
    }

    try {
      assertRoleAccessible(role, req, structureId || role.government_structure_id);
    } catch (error) {
      await t.rollback();
      return sendScopeError(res, error);
    }

    try {
      assertRoleDeletable(role, req);
    } catch (error) {
      await t.rollback();
      return sendScopeError(res, error);
    }

    const roleInUse = await UserRoles.findOne({
      where: { role_id: id, is_active: true },
      transaction: t,
    });

    if (roleInUse) {
      await t.rollback();
      return res.status(400).json({
        success: false,
        message: "Cannot delete role. It is currently assigned to users.",
      });
    }

    await role.update(
      {
        is_active: false,
        deleted_at: new Date(),
        updated_at: new Date(),
      },
      { transaction: t }
    );

    await t.commit();

    return res.status(200).json({
      success: true,
      message: "Role deleted successfully",
    });
  } catch (error) {
    if (!t.finished) await t.rollback();
    console.error("Error deleting role:", error);
    return res.status(500).json({
      success: false,
      message: "Error deleting role",
      error: error.message,
    });
  }
};

module.exports = {
  createRole,
  getRoles,
  getRoleById,
  updateRole,
  deleteRole,
};
