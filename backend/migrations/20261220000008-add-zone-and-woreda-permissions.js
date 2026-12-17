"use strict";

const { v4: uuidv4 } = require("uuid");
const { QueryTypes } = require("sequelize");

const SUPER_ADMIN_ROLE_ID = "00000000-0000-4000-8000-000000000002";
const REGIONAL_ADMIN_ROLE_ID = "20000000-0000-4000-8000-000000000001";
const ZONE_ADMIN_ROLE_ID = "30000000-0000-4000-8000-000000000001";
const WOREDA_ADMIN_ROLE_ID = "40000000-0000-4000-8000-000000000001";

const ZONE_RESOURCE_ACTIONS = {
  zone_dashboard: ["view"],
  zone_structures: ["read", "create", "update", "delete", "manage"],
  zone_users: ["read", "create", "update", "delete", "manage"],
  zone_roles: ["read", "create", "update", "delete", "manage"],
  zone_permissions: ["read", "manage"],
  zone_branding: ["read", "update", "manage"],
  zone_external_structure: ["read", "create", "update", "delete", "manage"],
  zone_plans: [
    "read",
    "create",
    "update",
    "delete",
    "finalize",
    "manage",
    "execute_achievement",
    "approve_achievement",
    "validate_achievement",
    "reopen_period",
  ],
  zone_national_reporting: ["read", "create", "update", "submit", "publish", "export", "manage"],
  zone_issues: ["read", "create", "update", "resolve", "escalate", "manage"],
};

const WOREDA_RESOURCE_ACTIONS = {
  woreda_dashboard: ["view"],
  woreda_structures: ["read", "create", "update", "delete", "manage"],
  woreda_users: ["read", "create", "update", "delete", "manage"],
  woreda_roles: ["read", "create", "update", "delete", "manage"],
  woreda_permissions: ["read", "manage"],
  woreda_branding: ["read", "update", "manage"],
  woreda_plans: [
    "read",
    "create",
    "update",
    "delete",
    "finalize",
    "manage",
    "execute_achievement",
    "approve_achievement",
    "validate_achievement",
    "reopen_period",
  ],
  woreda_national_reporting: ["read", "create", "update", "submit", "publish", "export", "manage"],
  woreda_issues: ["read", "create", "update", "resolve", "escalate", "manage"],
};

async function ensurePermission(queryInterface, resource, action, now, t) {
  const existing = await queryInterface.sequelize.query(
    `SELECT permission_id FROM permissions
      WHERE LOWER(resource) = LOWER(:resource) AND LOWER(action) = LOWER(:action)
      LIMIT 1`,
    { replacements: { resource, action }, type: QueryTypes.SELECT, transaction: t }
  );
  if (existing[0]?.permission_id) return existing[0].permission_id;
  const permId = uuidv4();
  await queryInterface.bulkInsert(
    "permissions",
    [
      {
        permission_id: permId,
        resource,
        action,
        permission_tier: "standard",
        is_active: true,
        created_at: now,
        updated_at: now,
      },
    ],
    { transaction: t }
  );
  return permId;
}

async function ensureRole(queryInterface, roleId, name, description, scope, now, t) {
  const existing = await queryInterface.sequelize.query(
    `SELECT role_id FROM roles WHERE role_id = :roleId OR (LOWER(name) = LOWER(:name) AND scope = :scope AND region_id IS NULL) LIMIT 1`,
    { replacements: { roleId, name, scope }, type: QueryTypes.SELECT, transaction: t }
  );
  if (existing[0]?.role_id) return existing[0].role_id;
  await queryInterface.bulkInsert(
    "roles",
    [
      {
        role_id: roleId,
        name,
        description,
        scope,
        region_id: null,
        government_structure_id: null,
        company_id: null,
        purchasing_center_id: null,
        is_active: true,
        created_at: now,
        updated_at: now,
      },
    ],
    { transaction: t }
  );
  return roleId;
}

async function grantPermissionToRole(queryInterface, roleId, permId, now, t) {
  const exists = await queryInterface.sequelize.query(
    `SELECT 1 FROM role_permissions WHERE role_id = :roleId AND permission_id = :permId LIMIT 1`,
    { replacements: { roleId, permId }, type: QueryTypes.SELECT, transaction: t }
  );
  if (!exists.length) {
    await queryInterface.bulkInsert(
      "role_permissions",
      [
        {
          role_permission_id: uuidv4(),
          role_id: roleId,
          permission_id: permId,
          created_at: now,
          updated_at: now,
        },
      ],
      { transaction: t }
    );
  }
}

module.exports = {
  async up(queryInterface) {
    const now = new Date();
    const t = await queryInterface.sequelize.transaction();
    try {
      const zonePermIds = [];
      for (const [resource, actions] of Object.entries(ZONE_RESOURCE_ACTIONS)) {
        for (const action of actions) {
          const permId = await ensurePermission(queryInterface, resource, action, now, t);
          zonePermIds.push({ resource, action, permId });
        }
      }

      const woredaPermIds = [];
      for (const [resource, actions] of Object.entries(WOREDA_RESOURCE_ACTIONS)) {
        for (const action of actions) {
          const permId = await ensurePermission(queryInterface, resource, action, now, t);
          woredaPermIds.push({ resource, action, permId });
        }
      }

      const zoneAdminId = await ensureRole(
        queryInterface,
        ZONE_ADMIN_ROLE_ID,
        "Zone Administrator",
        "Default administrator role for Zone / City Administration units with full zone-level permissions.",
        "zone",
        now,
        t
      );
      const woredaAdminId = await ensureRole(
        queryInterface,
        WOREDA_ADMIN_ROLE_ID,
        "Woreda Administrator",
        "Default administrator role for Woreda / Sub-City units with full woreda-level permissions.",
        "woreda",
        now,
        t
      );

      for (const { permId } of zonePermIds) {
        await grantPermissionToRole(queryInterface, zoneAdminId, permId, now, t);
      }
      for (const { permId } of woredaPermIds) {
        await grantPermissionToRole(queryInterface, woredaAdminId, permId, now, t);
      }

      // Grant Zone & Woreda admin management permissions to Super Admin and Regional Admin roles
      const adminRoles = await queryInterface.sequelize.query(
        `SELECT role_id FROM roles WHERE role_id IN (:superId, :regId) OR LOWER(name) IN ('super admin', 'system administrator', 'regional admin', 'regional administrator')`,
        {
          replacements: { superId: SUPER_ADMIN_ROLE_ID, regId: REGIONAL_ADMIN_ROLE_ID },
          type: QueryTypes.SELECT,
          transaction: t,
        }
      );
      for (const r of adminRoles) {
        for (const { permId } of zonePermIds) {
          await grantPermissionToRole(queryInterface, r.role_id, permId, now, t);
        }
        for (const { permId } of woredaPermIds) {
          await grantPermissionToRole(queryInterface, r.role_id, permId, now, t);
        }
      }

      await t.commit();
    } catch (err) {
      await t.rollback();
      throw err;
    }
  },

  async down() {
    // Keep seeded permissions/roles intact on rollback to avoid breaking active assignments
  },
};
