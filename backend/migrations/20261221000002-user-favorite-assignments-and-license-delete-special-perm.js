"use strict";

const { v4: uuidv4 } = require("uuid");
const { QueryTypes } = require("sequelize");

const SUPER_ADMIN_ROLE_ID = "00000000-0000-4000-8000-000000000002";

module.exports = {
  async up(queryInterface, Sequelize) {
    const now = new Date();
    const t = await queryInterface.sequelize.transaction();
    try {
      // 1. Create user_favorite_company_assignments (user-specific pinning)
      await queryInterface.createTable(
        "user_favorite_company_assignments",
        {
          favorite_id: {
            type: Sequelize.UUID,
            defaultValue: Sequelize.UUIDV4,
            primaryKey: true,
          },
          user_id: {
            type: Sequelize.UUID,
            allowNull: false,
            references: { model: "users", key: "user_id" },
            onDelete: "CASCADE",
          },
          assignment_id: {
            type: Sequelize.UUID,
            allowNull: false,
            references: { model: "company_production_assignments", key: "assignment_id" },
            onDelete: "CASCADE",
          },
          created_at: {
            type: Sequelize.DATE,
            allowNull: false,
            defaultValue: Sequelize.literal("NOW()"),
          },
        },
        { transaction: t }
      );

      await queryInterface.addIndex(
        "user_favorite_company_assignments",
        ["user_id", "assignment_id"],
        {
          unique: true,
          name: "uq_user_favorite_company_assignment",
          transaction: t,
        }
      );

      // 2. Ensure company_licenses:delete is a special permission and assigned to System Administration / Super Admin
      const existing = await queryInterface.sequelize.query(
        `SELECT permission_id FROM permissions WHERE LOWER(resource) = 'company_licenses' AND LOWER(action) = 'delete' LIMIT 1`,
        { type: QueryTypes.SELECT, transaction: t }
      );

      let permId;
      if (existing.length) {
        permId = existing[0].permission_id;
        await queryInterface.sequelize.query(
          `UPDATE permissions SET permission_tier = 'special', is_active = true, updated_at = :now WHERE permission_id = :permId`,
          { replacements: { now, permId }, transaction: t }
        );
      } else {
        permId = uuidv4();
        await queryInterface.bulkInsert(
          "permissions",
          [
            {
              permission_id: permId,
              resource: "company_licenses",
              action: "delete",
              permission_tier: "special",
              is_active: true,
              created_at: now,
              updated_at: now,
            },
          ],
          { transaction: t }
        );
      }

      const adminRoles = await queryInterface.sequelize.query(
        `SELECT role_id FROM roles
         WHERE role_id = :superAdminId
            OR (scope IN ('private', 'federal', 'global', 'structure')
                AND (LOWER(name) LIKE '%system admin%' OR LOWER(name) LIKE '%super admin%'))`,
        {
          replacements: { superAdminId: SUPER_ADMIN_ROLE_ID },
          type: QueryTypes.SELECT,
          transaction: t,
        }
      );

      for (const r of adminRoles) {
        const exists = await queryInterface.sequelize.query(
          `SELECT 1 FROM role_permissions WHERE role_id = :roleId AND permission_id = :permId LIMIT 1`,
          { replacements: { roleId: r.role_id, permId }, type: QueryTypes.SELECT, transaction: t }
        );
        if (!exists.length) {
          await queryInterface.bulkInsert(
            "role_permissions",
            [
              {
                role_permission_id: uuidv4(),
                role_id: r.role_id,
                permission_id: permId,
                is_active: true,
                created_at: now,
                updated_at: now,
              },
            ],
            { transaction: t }
          );
        }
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
      await queryInterface.dropTable("user_favorite_company_assignments", { transaction: t });
      await t.commit();
    } catch (err) {
      await t.rollback();
      throw err;
    }
  },
};
