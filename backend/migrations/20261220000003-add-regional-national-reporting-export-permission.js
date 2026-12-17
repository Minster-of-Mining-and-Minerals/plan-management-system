"use strict";

/**
 * Add regional_national_reporting:export permission and grant it to all
 * Regional Administrator roles (and Super Admin / System Admin roles).
 */

const { v4: uuidv4 } = require("uuid");
const { QueryTypes } = require("sequelize");

const SUPER_ADMIN_ROLE_ID = "00000000-0000-4000-8000-000000000002";
const REGIONAL_ADMIN_ROLE_ID = "20000000-0000-4000-8000-000000000001";
const PERMISSION = {
  resource: "regional_national_reporting",
  action: "export",
  permission_tier: "standard",
};

module.exports = {
  async up(queryInterface) {
    const now = new Date();
    const t = await queryInterface.sequelize.transaction();
    try {
      const existing = await queryInterface.sequelize.query(
        `SELECT permission_id FROM permissions
          WHERE LOWER(resource) = LOWER(:resource) AND LOWER(action) = LOWER(:action)
          LIMIT 1`,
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

      // Grant to all Regional Administrator roles (and Super/System Admin)
      const targetRoles = await queryInterface.sequelize.query(
        `SELECT DISTINCT role_id
           FROM roles
          WHERE deleted_at IS NULL
            AND (
              role_id IN (:superAdminId, :regionalAdminId)
              OR (scope = 'regional' AND LOWER(name) LIKE '%admin%')
              OR LOWER(name) LIKE '%system%admin%'
              OR LOWER(name) LIKE '%super%admin%'
            )`,
        {
          replacements: {
            superAdminId: SUPER_ADMIN_ROLE_ID,
            regionalAdminId: REGIONAL_ADMIN_ROLE_ID,
          },
          type: QueryTypes.SELECT,
          transaction: t,
        }
      );

      for (const role of targetRoles) {
        const hasPerm = await queryInterface.sequelize.query(
          `SELECT role_permission_id FROM role_permissions
            WHERE role_id = :roleId AND permission_id = :permId LIMIT 1`,
          { replacements: { roleId: role.role_id, permId }, type: QueryTypes.SELECT, transaction: t }
        );
        if (!hasPerm.length) {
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

      await t.commit();
    } catch (err) {
      await t.rollback();
      throw err;
    }
  },

  async down(queryInterface) {
    const t = await queryInterface.sequelize.transaction();
    try {
      await queryInterface.sequelize.query(
        `DELETE FROM role_permissions
          WHERE permission_id IN (
            SELECT permission_id FROM permissions
             WHERE LOWER(resource) = 'regional_national_reporting' AND LOWER(action) = 'export'
          )`,
        { transaction: t }
      );
      await queryInterface.sequelize.query(
        `DELETE FROM permissions
          WHERE LOWER(resource) = 'regional_national_reporting' AND LOWER(action) = 'export'`,
        { transaction: t }
      );
      await t.commit();
    } catch (err) {
      await t.rollback();
      throw err;
    }
  },
};
