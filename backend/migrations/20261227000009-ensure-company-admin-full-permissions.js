"use strict";

const { v4: uuidv4 } = require("uuid");
const { QueryTypes } = require("sequelize");

const COMPANY_ADMIN_ROLE_ID = "30000000-0000-4000-8000-000000000001";

const COMPANY_SIDE_PERMISSIONS = [
  { resource: "company_users", action: "create" },
  { resource: "company_users", action: "read" },
  { resource: "company_users", action: "update" },
  { resource: "company_users", action: "delete" },
  { resource: "company_users", action: "assign_role" },
  { resource: "company_users", action: "manage" },
  { resource: "company_roles", action: "create" },
  { resource: "company_roles", action: "read" },
  { resource: "company_roles", action: "update" },
  { resource: "company_roles", action: "delete" },
  { resource: "company_roles", action: "manage" },
  { resource: "company_permission_groups", action: "create" },
  { resource: "company_permission_groups", action: "read" },
  { resource: "company_permission_groups", action: "update" },
  { resource: "company_permission_groups", action: "delete" },
  { resource: "company_permission_groups", action: "manage" },
  { resource: "company_permissions", action: "read" },
  { resource: "company_permissions", action: "manage" },
  { resource: "company_structures", action: "create" },
  { resource: "company_structures", action: "read" },
  { resource: "company_structures", action: "update" },
  { resource: "company_structures", action: "delete" },
  { resource: "company_structures", action: "manage" },
  { resource: "company_branding", action: "read" },
  { resource: "company_branding", action: "update" },
  { resource: "company_branding", action: "manage" },
  { resource: "company_plans", action: "create" },
  { resource: "company_plans", action: "read" },
  { resource: "company_plans", action: "update" },
  { resource: "company_plans", action: "delete" },
  { resource: "company_plans", action: "manage" },
  { resource: "company_production", action: "create" },
  { resource: "company_production", action: "read" },
  { resource: "company_production", action: "update" },
  { resource: "company_production", action: "submit" },
  { resource: "company_production", action: "manage" },
  { resource: "company_licenses", action: "read" },
  { resource: "company_licenses", action: "manage" },
  { resource: "company_sessions", action: "read" },
  { resource: "company_sessions", action: "manage" },
  { resource: "company_audit_logs", action: "read" },
  { resource: "production_reports", action: "create" },
  { resource: "production_reports", action: "read" },
  { resource: "production_reports", action: "update" },
  { resource: "production_reports", action: "submit" },
  { resource: "production_reports", action: "manage" },
  { resource: "sessions", action: "read" },
  { resource: "sessions", action: "manage" },
  { resource: "audit_logs", action: "read" },
  { resource: "settings", action: "read" },
  { resource: "settings", action: "update" },
];

module.exports = {
  async up(queryInterface) {
    const now = new Date();
    const adminRoles = await queryInterface.sequelize.query(
      `SELECT role_id FROM roles WHERE role_id = :roleId OR (scope = 'company' AND LOWER(name) LIKE '%admin%') OR name = 'Company Administrator'`,
      { replacements: { roleId: COMPANY_ADMIN_ROLE_ID }, type: QueryTypes.SELECT }
    );
    if (!adminRoles || adminRoles.length === 0) return;

    const permIds = [];
    for (const p of COMPANY_SIDE_PERMISSIONS) {
      const existingPerm = await queryInterface.sequelize.query(
        `SELECT permission_id FROM permissions WHERE LOWER(resource) = LOWER(:resource) AND LOWER(action) = LOWER(:action) LIMIT 1`,
        { replacements: p, type: QueryTypes.SELECT }
      );
      if (existingPerm && existingPerm.length > 0) {
        permIds.push(existingPerm[0].permission_id);
      } else {
        const permId = uuidv4();
        await queryInterface.bulkInsert("permissions", [
          {
            permission_id: permId,
            resource: p.resource,
            action: p.action,
            permission_tier: "standard",
            is_active: true,
            created_at: now,
            updated_at: now,
          },
        ]);
        permIds.push(permId);
      }
    }

    for (const r of adminRoles) {
      for (const permId of permIds) {
        const existingRp = await queryInterface.sequelize.query(
          `SELECT role_permission_id FROM role_permissions WHERE role_id = :roleId AND permission_id = :permId LIMIT 1`,
          { replacements: { roleId: r.role_id, permId }, type: QueryTypes.SELECT }
        );
        if (!existingRp || existingRp.length === 0) {
          await queryInterface.bulkInsert("role_permissions", [
            {
              role_permission_id: uuidv4(),
              role_id: r.role_id,
              permission_id: permId,
              is_active: true,
              created_at: now,
              updated_at: now,
            },
          ]);
        }
      }
    }
  },

  async down() {},
};
