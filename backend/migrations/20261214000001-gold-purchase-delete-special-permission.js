"use strict";

/**
 * Gold Purchasing: special permission `gold_purchases:delete` for permanent deletion
 * of gold purchase records, granted by default to System Administration / Super Admin roles.
 */

const { v4: uuidv4 } = require("uuid");
const { QueryTypes } = require("sequelize");

const SUPER_ADMIN_ROLE_ID = "00000000-0000-4000-8000-000000000002";
const PERMISSION = {
  resource: "gold_purchases",
  action: "delete",
  permission_tier: "special",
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
      } else {
        await queryInterface.sequelize.query(
          `UPDATE permissions
           SET permission_tier = :permission_tier, is_active = true, updated_at = :now
           WHERE permission_id = :permId`,
          {
            replacements: { permission_tier: PERMISSION.permission_tier, now, permId },
            transaction: t,
          }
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
          `SELECT role_permission_id FROM role_permissions
           WHERE role_id = :roleId AND permission_id = :permId
           LIMIT 1`,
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

      await t.commit();
    } catch (err) {
      await t.rollback();
      throw err;
    }
  },

  async down(queryInterface) {
    const t = await queryInterface.sequelize.transaction();
    try {
      const existing = await queryInterface.sequelize.query(
        `SELECT permission_id FROM permissions
         WHERE LOWER(resource) = LOWER(:resource) AND LOWER(action) = LOWER(:action)
         LIMIT 1`,
        { replacements: PERMISSION, type: QueryTypes.SELECT, transaction: t }
      );
      const permId = existing[0]?.permission_id;
      if (permId) {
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
    } catch (err) {
      await t.rollback();
      throw err;
    }
  },
};
