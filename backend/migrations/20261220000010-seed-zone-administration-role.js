"use strict";

const { v4: uuidv4 } = require("uuid");
const { QueryTypes } = require("sequelize");

const ZONE_ADMINISTRATION_ROLE_ID = "30000000-0000-4000-8000-000000000002";

module.exports = {
  async up(queryInterface) {
    const now = new Date();
    const t = await queryInterface.sequelize.transaction();
    try {
      const existing = await queryInterface.sequelize.query(
        `SELECT role_id FROM roles WHERE LOWER(name) = LOWER('Zone Administration') AND scope = 'zone' AND region_id IS NULL LIMIT 1`,
        { type: QueryTypes.SELECT, transaction: t }
      );
      let roleId = existing[0]?.role_id;
      if (!roleId) {
        roleId = ZONE_ADMINISTRATION_ROLE_ID;
        await queryInterface.bulkInsert(
          "roles",
          [
            {
              role_id: roleId,
              name: "Zone Administration",
              description: "Default administration role for Zone / City Administration management.",
              scope: "zone",
              region_id: null,
              government_structure_id: null,
              company_id: null,
              purchasing_center_id: null,
              is_active: true,
              created_at: now,
              updated_at: now,
            },
          ],
          { transaction: t }
        );
      }

      const zoneAndWoredaPerms = await queryInterface.sequelize.query(
        `SELECT permission_id FROM permissions WHERE resource LIKE 'zone\\_%' OR resource LIKE 'woreda\\_%'`,
        { type: QueryTypes.SELECT, transaction: t }
      );
      for (const p of zoneAndWoredaPerms) {
        const exists = await queryInterface.sequelize.query(
          `SELECT 1 FROM role_permissions WHERE role_id = :roleId AND permission_id = :permId LIMIT 1`,
          { replacements: { roleId, permId: p.permission_id }, type: QueryTypes.SELECT, transaction: t }
        );
        if (!exists.length) {
          await queryInterface.bulkInsert(
            "role_permissions",
            [
              {
                role_permission_id: uuidv4(),
                role_id: roleId,
                permission_id: p.permission_id,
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

  async down() {},
};
