"use strict";

const { QueryTypes } = require("sequelize");
const { v4: uuidv4 } = require("uuid");

const PERMISSIONS_TO_ENSURE = [
  { resource: "gold_units", action: "read" },
  { resource: "gold_units", action: "create" },
  { resource: "gold_units", action: "update" },
  { resource: "gold_units", action: "deactivate" },
  { resource: "gold_units", action: "manage" },
  { resource: "unit_categories", action: "read" },
  { resource: "unit_categories", action: "create" },
  { resource: "unit_categories", action: "update" },
  { resource: "unit_categories", action: "manage" },
];

module.exports = {
  async up(queryInterface) {
    await queryInterface.sequelize.transaction(async (t) => {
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
      await queryInterface.sequelize.query(
        `DELETE FROM permissions WHERE resource = 'unit_categories'`,
        { transaction: t }
      );
    });
  },
};
