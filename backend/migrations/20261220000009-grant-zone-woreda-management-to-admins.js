"use strict";

const { v4: uuidv4 } = require("uuid");
const { QueryTypes } = require("sequelize");

const REGIONAL_ADMIN_ROLE_ID = "20000000-0000-4000-8000-000000000001";
const ZONE_ADMIN_ROLE_ID = "30000000-0000-4000-8000-000000000001";

module.exports = {
  async up(queryInterface) {
    const now = new Date();
    const t = await queryInterface.sequelize.transaction();
    try {
      // Ensure Regional Administrator roles have regional_external_structure + regional_users/roles/structures/branding/permissions + zone_*/woreda_*
      const regionalAdminRoles = await queryInterface.sequelize.query(
        `SELECT role_id FROM roles WHERE role_id = :regId OR (scope = 'regional' AND LOWER(name) LIKE '%admin%')`,
        { replacements: { regId: REGIONAL_ADMIN_ROLE_ID }, type: QueryTypes.SELECT, transaction: t }
      );
      const regionalPerms = await queryInterface.sequelize.query(
        `SELECT permission_id FROM permissions
          WHERE resource LIKE 'regional\\_%' OR resource LIKE 'zone\\_%' OR resource LIKE 'woreda\\_%'`,
        { type: QueryTypes.SELECT, transaction: t }
      );

      for (const r of regionalAdminRoles) {
        for (const p of regionalPerms) {
          const exists = await queryInterface.sequelize.query(
            `SELECT 1 FROM role_permissions WHERE role_id = :roleId AND permission_id = :permId LIMIT 1`,
            { replacements: { roleId: r.role_id, permId: p.permission_id }, type: QueryTypes.SELECT, transaction: t }
          );
          if (!exists.length) {
            await queryInterface.bulkInsert(
              "role_permissions",
              [
                {
                  role_permission_id: uuidv4(),
                  role_id: r.role_id,
                  permission_id: p.permission_id,
                  created_at: now,
                  updated_at: now,
                },
              ],
              { transaction: t }
            );
          }
        }
      }

      // Ensure Zone Administrator roles also have woreda_* permissions to manage woredas
      const zoneAdminRoles = await queryInterface.sequelize.query(
        `SELECT role_id FROM roles WHERE role_id = :zoneId OR (scope = 'zone' AND LOWER(name) LIKE '%admin%')`,
        { replacements: { zoneId: ZONE_ADMIN_ROLE_ID }, type: QueryTypes.SELECT, transaction: t }
      );
      const woredaPerms = await queryInterface.sequelize.query(
        `SELECT permission_id FROM permissions WHERE resource LIKE 'zone\\_%' OR resource LIKE 'woreda\\_%'`,
        { type: QueryTypes.SELECT, transaction: t }
      );

      for (const r of zoneAdminRoles) {
        for (const p of woredaPerms) {
          const exists = await queryInterface.sequelize.query(
            `SELECT 1 FROM role_permissions WHERE role_id = :roleId AND permission_id = :permId LIMIT 1`,
            { replacements: { roleId: r.role_id, permId: p.permission_id }, type: QueryTypes.SELECT, transaction: t }
          );
          if (!exists.length) {
            await queryInterface.bulkInsert(
              "role_permissions",
              [
                {
                  role_permission_id: uuidv4(),
                  role_id: r.role_id,
                  permission_id: p.permission_id,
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

  async down() {},
};
