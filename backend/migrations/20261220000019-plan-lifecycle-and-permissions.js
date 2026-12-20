"use strict";

const { QueryTypes } = require("sequelize");
const { v4: uuidv4 } = require("uuid");

const PERMISSIONS_TO_ENSURE = [
  { resource: "national_reporting", action: "initiate" },
  { resource: "national_reporting", action: "close" },
  { resource: "company_reporting_plans", action: "initiate" },
  { resource: "company_reporting_plans", action: "close" },
];

module.exports = {
  async up(queryInterface) {
    await queryInterface.sequelize.transaction(async (t) => {
      // 1. Add lifecycle columns to national_reporting_plans & company_reporting_plans
      for (const table of ["national_reporting_plans", "company_reporting_plans"]) {
        await queryInterface.sequelize.query(
          `
          ALTER TABLE ${table}
          ADD COLUMN IF NOT EXISTS extended_until DATE,
          ADD COLUMN IF NOT EXISTS initiated_at TIMESTAMPTZ,
          ADD COLUMN IF NOT EXISTS initiated_by UUID,
          ADD COLUMN IF NOT EXISTS closed_at TIMESTAMPTZ,
          ADD COLUMN IF NOT EXISTS closed_by UUID;
          `,
          { transaction: t }
        );
      }

      // 2. Seed permissions & assign to Super Admin and federal Administration roles
      const now = new Date();
      const permIds = [];

      for (const { resource, action } of PERMISSIONS_TO_ENSURE) {
        const existing = await queryInterface.sequelize.query(
          `SELECT permission_id FROM permissions WHERE resource = :resource AND action = :action LIMIT 1`,
          { replacements: { resource, action }, type: QueryTypes.SELECT, transaction: t }
        );
        if (existing.length) {
          permIds.push(existing[0].permission_id);
        } else {
          const pid = uuidv4();
          await queryInterface.bulkInsert(
            "permissions",
            [
              {
                permission_id: pid,
                resource,
                action,
                created_at: now,
                updated_at: now,
              },
            ],
            { transaction: t }
          );
          permIds.push(pid);
        }
      }

      const adminRoles = await queryInterface.sequelize.query(
        `SELECT role_id FROM roles WHERE name = 'Super Admin' OR (scope = 'federal' AND LOWER(name) LIKE '%admin%')`,
        { type: QueryTypes.SELECT, transaction: t }
      );

      for (const role of adminRoles) {
        for (const pid of permIds) {
          const exists = await queryInterface.sequelize.query(
            `SELECT 1 FROM role_permissions WHERE role_id = :rid AND permission_id = :pid LIMIT 1`,
            { replacements: { rid: role.role_id, pid }, type: QueryTypes.SELECT, transaction: t }
          );
          if (!exists.length) {
            await queryInterface.bulkInsert(
              "role_permissions",
              [
                {
                  role_permission_id: uuidv4(),
                  role_id: role.role_id,
                  permission_id: pid,
                  created_at: now,
                  updated_at: now,
                },
              ],
              { transaction: t }
            );
          }
        }
      }
    });
  },

  async down(queryInterface) {
    await queryInterface.sequelize.transaction(async (t) => {
      for (const table of ["national_reporting_plans", "company_reporting_plans"]) {
        await queryInterface.sequelize.query(
          `
          ALTER TABLE ${table}
          DROP COLUMN IF EXISTS extended_until,
          DROP COLUMN IF EXISTS initiated_at,
          DROP COLUMN IF EXISTS initiated_by,
          DROP COLUMN IF EXISTS closed_at,
          DROP COLUMN IF EXISTS closed_by;
          `,
          { transaction: t }
        );
      }
      await queryInterface.sequelize.query(
        `DELETE FROM permissions WHERE (resource = 'national_reporting' AND action IN ('initiate', 'close')) OR resource = 'company_reporting_plans'`,
        { transaction: t }
      );
    });
  },
};
