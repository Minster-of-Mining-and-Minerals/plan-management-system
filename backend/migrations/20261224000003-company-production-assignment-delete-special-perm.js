"use strict";

const { v4: uuidv4 } = require("uuid");
const { QueryTypes } = require("sequelize");

const SUPER_ADMIN_ROLE_ID = "00000000-0000-4000-8000-000000000002";

module.exports = {
  async up(queryInterface) {
    const now = new Date();
    const t = await queryInterface.sequelize.transaction();
    try {
      const existing = await queryInterface.sequelize.query(
        `SELECT permission_id FROM permissions WHERE LOWER(resource) = 'company_production_assignments' AND LOWER(action) = 'delete' LIMIT 1`,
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
              resource: "company_production_assignments",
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
    } catch (error) {
      await t.rollback();
      throw error;
    }
  },

  async down(queryInterface) {
    const t = await queryInterface.sequelize.transaction();
    try {
      const existing = await queryInterface.sequelize.query(
        `SELECT permission_id FROM permissions WHERE LOWER(resource) = 'company_production_assignments' AND LOWER(action) = 'delete' LIMIT 1`,
        { type: QueryTypes.SELECT, transaction: t }
      );
      if (existing.length) {
        const permId = existing[0].permission_id;
        await queryInterface.sequelize.query(
          `DELETE FROM role_permissions WHERE permission_id = :permId`,
          { replacements: { permId }, transaction: t }
        );
        await queryInterface.sequelize.query(
          `DELETE FROM permissions WHERE permission_id = :permId`,
          { replacements: { permId }, transaction: t }
        );
      }
      await t.commit();
    } catch (error) {
      await t.rollback();
      throw error;
    }
  },
};
