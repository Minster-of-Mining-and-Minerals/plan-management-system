"use strict";

const { v4: uuidv4 } = require("uuid");
const { QueryTypes } = require("sequelize");

const GCL_ADMIN_ROLE_ID = "50000000-0000-4000-8000-000000000001";

const REQUIRED_GCL_PERMS = [
  { resource: "gcl_users", action: "create" },
  { resource: "gcl_users", action: "read" },
  { resource: "gcl_users", action: "update" },
  { resource: "gcl_users", action: "delete" },
  { resource: "gcl_users", action: "assign_role" },
  { resource: "gcl_users", action: "manage" },
  { resource: "gcl_roles", action: "create" },
  { resource: "gcl_roles", action: "read" },
  { resource: "gcl_roles", action: "update" },
  { resource: "gcl_roles", action: "delete" },
  { resource: "gcl_roles", action: "manage" },
  { resource: "gcl_permission_groups", action: "create" },
  { resource: "gcl_permission_groups", action: "read" },
  { resource: "gcl_permission_groups", action: "update" },
  { resource: "gcl_permission_groups", action: "delete" },
  { resource: "gcl_permission_groups", action: "manage" },
  { resource: "gcl_permissions", action: "read" },
  { resource: "gcl_permissions", action: "manage" },
  { resource: "gcl_branding", action: "read" },
  { resource: "gcl_branding", action: "update" },
  { resource: "gcl_branding", action: "manage" },
];

module.exports = {
  async up(queryInterface) {
    const now = new Date();
    const roleRows = await queryInterface.sequelize.query(
      `SELECT role_id FROM roles WHERE role_id = :roleId LIMIT 1`,
      { replacements: { roleId: GCL_ADMIN_ROLE_ID }, type: QueryTypes.SELECT }
    );
    if (!roleRows || roleRows.length === 0) return;

    for (const p of REQUIRED_GCL_PERMS) {
      let existingPerm = await queryInterface.sequelize.query(
        `SELECT permission_id FROM permissions WHERE LOWER(resource) = LOWER(:resource) AND LOWER(action) = LOWER(:action) LIMIT 1`,
        { replacements: p, type: QueryTypes.SELECT }
      );
      let permId;
      if (existingPerm && existingPerm.length > 0) {
        permId = existingPerm[0].permission_id;
      } else {
        permId = uuidv4();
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
      }

      const rp = await queryInterface.sequelize.query(
        `SELECT role_permission_id FROM role_permissions WHERE role_id = :roleId AND permission_id = :permId LIMIT 1`,
        { replacements: { roleId: GCL_ADMIN_ROLE_ID, permId }, type: QueryTypes.SELECT }
      );
      if (!rp || rp.length === 0) {
        await queryInterface.bulkInsert("role_permissions", [
          {
            role_permission_id: uuidv4(),
            role_id: GCL_ADMIN_ROLE_ID,
            permission_id: permId,
            is_active: true,
            created_at: now,
            updated_at: now,
          },
        ]);
      }
    }
  },

  async down() {},
};
