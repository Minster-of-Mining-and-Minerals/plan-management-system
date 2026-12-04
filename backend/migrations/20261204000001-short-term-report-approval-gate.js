"use strict";

/**
 * Short-term plan reporting: approval gate.
 *
 * - New permission short_term_plan:approve (granted to Super Admin).
 * - short_term_period_reports gains approver_structure_id (the department whose
 *   approvers must approve the report) and review_comment.
 * - Review history table short_term_report_reviews.
 * - Reports submitted before this change count as approved, so existing
 *   dashboards keep their figures.
 *
 * Report review_status values from now on:
 *   pending_approval | approved | rejected
 */

const { v4: uuidv4 } = require("uuid");
const { QueryTypes } = require("sequelize");

const SUPER_ADMIN_ROLE_ID = "00000000-0000-4000-8000-000000000002";
const PERMISSION = { resource: "short_term_plan", action: "approve", permission_tier: "standard" };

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

      const superAdmin = await queryInterface.sequelize.query(
        `SELECT role_id FROM roles WHERE role_id = :roleId LIMIT 1`,
        { replacements: { roleId: SUPER_ADMIN_ROLE_ID }, type: QueryTypes.SELECT, transaction: t }
      );
      if (superAdmin.length) {
        const granted = await queryInterface.sequelize.query(
          `SELECT role_permission_id FROM role_permissions WHERE role_id = :roleId AND permission_id = :permId LIMIT 1`,
          { replacements: { roleId: SUPER_ADMIN_ROLE_ID, permId }, type: QueryTypes.SELECT, transaction: t }
        );
        if (!granted.length) {
          await queryInterface.bulkInsert(
            "role_permissions",
            [
              {
                role_permission_id: uuidv4(),
                role_id: SUPER_ADMIN_ROLE_ID,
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
      if (!reportCols.approver_structure_id) {
        await queryInterface.addColumn(
          "short_term_period_reports",
          "approver_structure_id",
          {
            type: Sequelize.UUID,
            allowNull: true,
            references: { model: "internal_structures", key: "internal_structure_id" },
            onUpdate: "CASCADE",
            onDelete: "SET NULL",
          },
          { transaction: t }
        );
      }
      if (!reportCols.review_comment) {
        await queryInterface.addColumn(
          "short_term_period_reports",
          "review_comment",
          { type: Sequelize.TEXT, allowNull: true },
          { transaction: t }
        );
      }

      // 3. Existing reports count as approved
      await queryInterface.sequelize.query(
        `UPDATE short_term_period_reports
           SET review_status = 'approved',
               reviewed_at = COALESCE(reviewed_at, submitted_at)
         WHERE review_status IS NULL OR review_status = 'submitted'`,
        { transaction: t }
      );
      await queryInterface.changeColumn(
        "short_term_period_reports",
        "review_status",
        { type: Sequelize.STRING(30), allowNull: false, defaultValue: "pending_approval" },
        { transaction: t }
      );
      await queryInterface.addIndex("short_term_period_reports", ["approver_structure_id", "review_status"], {
        name: "short_term_period_reports_approver_status_idx",
        transaction: t,
      });

      // 4. Review history
      await queryInterface.createTable(
        "short_term_report_reviews",
        {
          review_id: { type: Sequelize.UUID, primaryKey: true, allowNull: false },
          report_id: {
            type: Sequelize.UUID,
            allowNull: false,
            references: { model: "short_term_period_reports", key: "report_id" },
            onUpdate: "CASCADE",
            onDelete: "CASCADE",
          },
          action: { type: Sequelize.STRING(30), allowNull: false },
          actor_id: {
            type: Sequelize.UUID,
            allowNull: true,
            references: { model: "users", key: "user_id" },
            onUpdate: "CASCADE",
            onDelete: "SET NULL",
          },
          approver_structure_id: { type: Sequelize.UUID, allowNull: true },
          comment: { type: Sequelize.TEXT, allowNull: true },
          created_at: { type: Sequelize.DATE, allowNull: false, defaultValue: Sequelize.fn("NOW") },
        },
        { transaction: t }
      );
      await queryInterface.addIndex("short_term_report_reviews", ["report_id"], {
        name: "short_term_report_reviews_report_idx",
        transaction: t,
      });

      await t.commit();
    } catch (err) {
      await t.rollback();
      throw err;
    }
  },

  async down(queryInterface, Sequelize) {
    const t = await queryInterface.sequelize.transaction();
    try {
      await queryInterface.dropTable("short_term_report_reviews", { transaction: t });
      await queryInterface.removeIndex("short_term_period_reports", "short_term_period_reports_approver_status_idx", {
        transaction: t,
      });
      await queryInterface.changeColumn(
        "short_term_period_reports",
        "review_status",
        { type: Sequelize.STRING(30), allowNull: false, defaultValue: "submitted" },
        { transaction: t }
      );
      await queryInterface.removeColumn("short_term_period_reports", "review_comment", { transaction: t });
      await queryInterface.removeColumn("short_term_period_reports", "approver_structure_id", { transaction: t });
      await queryInterface.sequelize.query(
        `DELETE FROM role_permissions WHERE permission_id IN (
           SELECT permission_id FROM permissions WHERE LOWER(resource) = 'short_term_plan' AND LOWER(action) = 'approve')`,
        { transaction: t }
      );
      await queryInterface.sequelize.query(
        `DELETE FROM permissions WHERE LOWER(resource) = 'short_term_plan' AND LOWER(action) = 'approve'`,
        { transaction: t }
      );
      await t.commit();
    } catch (err) {
      await t.rollback();
      throw err;
    }
  },
};
