"use strict";

const { v4: uuidv4 } = require("uuid");
const { QueryTypes } = require("sequelize");

const SUPER_ADMIN_ROLE_ID = "00000000-0000-4000-8000-000000000002";
const REGIONAL_ADMIN_ROLE_ID = "20000000-0000-4000-8000-000000000001";

const PERMISSIONS_TO_SEED = [
  {
    resource: "plan",
    action: "reopen_period",
    permission_tier: "standard",
    grantRegionalAdmin: false,
  },
  {
    resource: "regional_plans",
    action: "reopen_period",
    permission_tier: "standard",
    grantRegionalAdmin: true,
  },
];

module.exports = {
  async up(queryInterface, Sequelize) {
    const t = await queryInterface.sequelize.transaction();
    try {
      const tableDesc = await queryInterface.describeTable("plan_versions");
      if (!tableDesc.reporting_window_override_until) {
        await queryInterface.addColumn(
          "plan_versions",
          "reporting_window_override_until",
          { type: Sequelize.DATE, allowNull: true },
          { transaction: t }
        );
      }
      if (!tableDesc.reporting_window_override_reason) {
        await queryInterface.addColumn(
          "plan_versions",
          "reporting_window_override_reason",
          { type: Sequelize.TEXT, allowNull: true },
          { transaction: t }
        );
      }

      const now = new Date();
      for (const perm of PERMISSIONS_TO_SEED) {
        const existing = await queryInterface.sequelize.query(
          `SELECT permission_id FROM permissions
            WHERE LOWER(resource) = LOWER(:resource) AND LOWER(action) = LOWER(:action)
            LIMIT 1`,
          { replacements: perm, type: QueryTypes.SELECT, transaction: t }
        );
        let permId = existing[0]?.permission_id;
        if (!permId) {
          permId = uuidv4();
          await queryInterface.bulkInsert(
            "permissions",
            [
              {
                permission_id: permId,
                resource: perm.resource,
                action: perm.action,
                permission_tier: perm.permission_tier,
                is_active: true,
                created_at: now,
                updated_at: now,
              },
            ],
            { transaction: t }
          );
        }

        const roleConditions = [`role_id = '${SUPER_ADMIN_ROLE_ID}'`, `LOWER(name) IN ('super admin', 'system administrator', 'administrator')`];
        if (perm.grantRegionalAdmin) {
          roleConditions.push(`role_id = '${REGIONAL_ADMIN_ROLE_ID}'`);
          roleConditions.push(`LOWER(name) IN ('regional admin', 'regional administrator')`);
        }

        const roles = await queryInterface.sequelize.query(
          `SELECT role_id FROM roles WHERE ${roleConditions.join(" OR ")}`,
          { type: QueryTypes.SELECT, transaction: t }
        );

        for (const r of roles) {
          const existsRp = await queryInterface.sequelize.query(
            `SELECT 1 FROM role_permissions WHERE role_id = :roleId AND permission_id = :permId LIMIT 1`,
            { replacements: { roleId: r.role_id, permId }, type: QueryTypes.SELECT, transaction: t }
          );
          if (!existsRp.length) {
            await queryInterface.bulkInsert(
              "role_permissions",
              [
                {
                  role_permission_id: uuidv4(),
                  role_id: r.role_id,
                  permission_id: permId,
                  created_at: now,
                  updated_at: now,
                },
              ],
              { transaction: t }
            );
          }
        }
      }

      await t.commit();
    } catch (err) {
      await t.rollback();
      throw err;
    }
  },

  async down(queryInterface) {
    const tableDesc = await queryInterface.describeTable("plan_versions");
    if (tableDesc.reporting_window_override_reason) {
      await queryInterface.removeColumn("plan_versions", "reporting_window_override_reason");
    }
    if (tableDesc.reporting_window_override_until) {
      await queryInterface.removeColumn("plan_versions", "reporting_window_override_until");
    }
  },
};
