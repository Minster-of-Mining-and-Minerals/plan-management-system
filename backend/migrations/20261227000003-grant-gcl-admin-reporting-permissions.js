"use strict";

const { v4: uuidv4 } = require("uuid");
const { QueryTypes } = require("sequelize");

const SUPER_ADMIN_ROLE_ID = "00000000-0000-4000-8000-000000000002";
const GCL_ADMIN_ROLE_ID = "50000000-0000-4000-8000-000000000001";
const GCL_OFFICER_ROLE_ID = "50000000-0000-4000-8000-000000000002";

const GCL_ADMIN_PORTAL_PERMISSIONS = [
  "gcl_dashboard:view",
  "gcl_reporting_plans:read",
  "gcl_production_items:read",
  "gcl_assignments:read",
  "gcl_daily_reports:read",
  "gcl_daily_reports:create",
  "gcl_daily_reports:update",
  "gcl_daily_reports:submit",
  "gcl_daily_reports:approve",
  "gcl_daily_reports:manage",
  "gcl_structures:read",
  "gcl_structures:create",
  "gcl_structures:update",
  "gcl_structures:delete",
  "gcl_structures:manage",
  "gcl_users:read",
  "gcl_users:create",
  "gcl_users:update",
  "gcl_users:delete",
  "gcl_users:assign_role",
  "gcl_users:manage",
  "gcl_roles:read",
  "gcl_roles:create",
  "gcl_roles:update",
  "gcl_roles:delete",
  "gcl_roles:manage",
  "gcl_permission_groups:read",
  "gcl_permission_groups:create",
  "gcl_permission_groups:update",
  "gcl_permission_groups:delete",
  "gcl_permission_groups:manage",
  "gcl_permissions:read",
  "gcl_permissions:manage",
  "gcl_branding:read",
  "gcl_branding:update",
  "gcl_branding:manage",
  "gcl_audit_logs:read",
];

const GCL_OFFICER_PORTAL_PERMISSIONS = [
  "gcl_dashboard:view",
  "gcl_reporting_plans:read",
  "gcl_production_items:read",
  "gcl_assignments:read",
  "gcl_daily_reports:read",
  "gcl_daily_reports:create",
  "gcl_daily_reports:update",
  "gcl_daily_reports:submit",
];

async function ensurePermission(queryInterface, resource, action, now) {
  const existing = await queryInterface.sequelize.query(
    `SELECT permission_id FROM permissions WHERE LOWER(resource) = LOWER(:resource) AND LOWER(action) = LOWER(:action) LIMIT 1`,
    { replacements: { resource, action }, type: QueryTypes.SELECT }
  );
  if (existing && existing.length > 0) return existing[0].permission_id;

  const permId = uuidv4();
  await queryInterface.bulkInsert("permissions", [
    {
      permission_id: permId,
      resource,
      action,
      permission_tier: "standard",
      is_active: true,
      created_at: now,
      updated_at: now,
    },
  ]);
  return permId;
}

async function grantPermissionToRole(queryInterface, roleId, permId, now) {
  const existing = await queryInterface.sequelize.query(
    `SELECT role_permission_id FROM role_permissions WHERE role_id = :roleId AND permission_id = :permId LIMIT 1`,
    { replacements: { roleId, permId }, type: QueryTypes.SELECT }
  );
  if (!existing || existing.length === 0) {
    await queryInterface.bulkInsert("role_permissions", [
      {
        role_permission_id: uuidv4(),
        role_id: roleId,
        permission_id: permId,
        is_active: true,
        created_at: now,
        updated_at: now,
      },
    ]);
  }
}

module.exports = {
  async up(queryInterface) {
    const now = new Date();
    const permIdMap = {};

    for (const key of GCL_ADMIN_PORTAL_PERMISSIONS) {
      const [resource, action] = key.split(":");
      permIdMap[key] = await ensurePermission(queryInterface, resource, action, now);
    }

    // 1. Grant all GCL portal & reporting permissions to GCL Admin & any gcl_producer admin role
    const gclAdminRoles = await queryInterface.sequelize.query(
      `SELECT role_id FROM roles
       WHERE deleted_at IS NULL
         AND (role_id = :gclAdminId OR (scope = 'gcl_producer' AND LOWER(name) LIKE '%admin%'))`,
      { replacements: { gclAdminId: GCL_ADMIN_ROLE_ID }, type: QueryTypes.SELECT }
    );
    for (const role of gclAdminRoles) {
      for (const pid of Object.values(permIdMap)) {
        await grantPermissionToRole(queryInterface, role.role_id, pid, now);
      }
    }

    // 2. Grant reporting & read permissions to GCL Officer roles
    const gclOfficerRoles = await queryInterface.sequelize.query(
      `SELECT role_id FROM roles
       WHERE deleted_at IS NULL
         AND (role_id = :gclOfficerId OR (scope = 'gcl_producer' AND (LOWER(name) LIKE '%officer%' OR LOWER(name) LIKE '%reporter%')))`,
      { replacements: { gclOfficerId: GCL_OFFICER_ROLE_ID }, type: QueryTypes.SELECT }
    );
    for (const role of gclOfficerRoles) {
      for (const key of GCL_OFFICER_PORTAL_PERMISSIONS) {
        if (permIdMap[key]) await grantPermissionToRole(queryInterface, role.role_id, permIdMap[key], now);
      }
    }

    // 3. Grant all GCL permissions to Super Admin & System Admin roles
    const systemAdminRoles = await queryInterface.sequelize.query(
      `SELECT role_id FROM roles
       WHERE deleted_at IS NULL
         AND (role_id = :superAdminId OR (scope IN ('private', 'federal', 'global', 'structure') AND (LOWER(name) LIKE '%system admin%' OR LOWER(name) LIKE '%super admin%')))`,
      { replacements: { superAdminId: SUPER_ADMIN_ROLE_ID }, type: QueryTypes.SELECT }
    );
    const allGclPerms = await queryInterface.sequelize.query(
      `SELECT permission_id FROM permissions WHERE LOWER(resource) LIKE 'gcl_%'`,
      { type: QueryTypes.SELECT }
    );
    for (const role of systemAdminRoles) {
      for (const p of allGclPerms) {
        await grantPermissionToRole(queryInterface, role.role_id, p.permission_id, now);
      }
    }
  },

  async down() {
    // Additive permission grants; keep intact
  },
};
