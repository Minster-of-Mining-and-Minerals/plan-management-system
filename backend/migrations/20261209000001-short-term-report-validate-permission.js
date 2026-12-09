"use strict";

/**
 * Short-term plan reporting: validation permission & final validation gate.
 *
 * - New permission short_term_plan:validate (granted to Super Admin).
 * - short_term_period_reports gains validated_by and validated_at.
 * - Report review_status values:
 *   pending_approval | pending_validation | approved | rejected
 */

const { v4: uuidv4 } = require("uuid");
const { QueryTypes } = require("sequelize");

const SUPER_ADMIN_ROLE_ID = "00000000-0000-4000-8000-000000000002";
const PERMISSION = { resource: "short_term_plan", action: "validate", permission_tier: "standard" };

module.exports = {
  async up(queryInterface, Sequelize) {
    const now = new Date();
    const t = await queryInterface.sequelize.transaction();
    try {
      // 1. Permission
      const existing = await queryInterface.sequelize.query(
        `SELECT permission_id FROM permissions WHERE LOWER(resource) = LOWER(:resource) AND LOWER(action) = LOWER(:action) LIMIT 1`,
        { replacements: PERMISSION, type: QueryTypes.SELECT, transaction: t }
      );
      let permId = existing[0]?.permission_id;
      if (!permId) {
        permId = uuidv4();
        await queryInterface.bulkInsert(
          "permissions",
          [
            {
              permission_id: permId,
              resource: PERMISSION.resource,
              action: PERMISSION.action,
              permission_tier: PERMISSION.permission_tier,
              is_active: true,
              created_at: now,
              updated_at: now,
            },
          ],
          { transaction: t }
        );
      }

      const targetRoles = await queryInterface.sequelize.query(
        `SELECT role_id, name FROM roles
         WHERE role_id = :roleId
            OR LOWER(name) LIKE '%system%admin%'
            OR LOWER(name) LIKE '%super%admin%'`,
        { replacements: { roleId: SUPER_ADMIN_ROLE_ID }, type: QueryTypes.SELECT, transaction: t }
      );
      for (const role of targetRoles) {
        const granted = await queryInterface.sequelize.query(
          `SELECT role_permission_id FROM role_permissions WHERE role_id = :roleId AND permission_id = :permId LIMIT 1`,
          { replacements: { roleId: role.role_id, permId }, type: QueryTypes.SELECT, transaction: t }
        );
        if (!granted.length) {
          await queryInterface.bulkInsert(
            "role_permissions",
            [
              {
                role_permission_id: uuidv4(),
                role_id: role.role_id,
                permission_id: permId,
                created_at: now,
                updated_at: now,
              },
            ],
            { transaction: t }
          );
        }
      }

      // 2. Report columns
      const reportCols = await queryInterface.describeTable("short_term_period_reports");
      if (!reportCols.validated_by) {
        await queryInterface.addColumn(
          "short_term_period_reports",
          "validated_by",
          {
            type: Sequelize.UUID,
            allowNull: true,
            references: { model: "users", key: "user_id" },
            onUpdate: "CASCADE",
            onDelete: "SET NULL",
          },
          { transaction: t }
        );
      }
      if (!reportCols.validated_at) {
        await queryInterface.addColumn(
          "short_term_period_reports",
          "validated_at",
          { type: Sequelize.DATE, allowNull: true },
          { transaction: t }
        );
      }

      await t.commit();
    } catch (err) {
      await t.rollback();
      throw err;
    }
  },

  async down(queryInterface) {
    const t = await queryInterface.sequelize.transaction();
    try {
      const reportCols = await queryInterface.describeTable("short_term_period_reports");
      if (reportCols.validated_at) {
        await queryInterface.removeColumn("short_term_period_reports", "validated_at", { transaction: t });
      }
      if (reportCols.validated_by) {
        await queryInterface.removeColumn("short_term_period_reports", "validated_by", { transaction: t });
      }
      await queryInterface.sequelize.query(
        `DELETE FROM role_permissions WHERE permission_id IN (
           SELECT permission_id FROM permissions WHERE LOWER(resource) = 'short_term_plan' AND LOWER(action) = 'validate')`,
        { transaction: t }
      );
      await queryInterface.sequelize.query(
        `DELETE FROM permissions WHERE LOWER(resource) = 'short_term_plan' AND LOWER(action) = 'validate'`,
        { transaction: t }
      );
      await t.commit();
    } catch (err) {
      await t.rollback();
      throw err;
    }
  },
};
