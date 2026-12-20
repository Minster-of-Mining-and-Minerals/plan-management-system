"use strict";

const { v4: uuidv4 } = require("uuid");
const { QueryTypes } = require("sequelize");

const ENTITY_PERMISSIONS = [
  {
    resource: "company_audit_logs",
    action: "read",
    description: "Read company-scoped audit logs",
  },
  {
    resource: "regional_audit_logs",
    action: "read",
    description: "Read regional, zone, and woreda-scoped audit logs",
  },
  {
    resource: "purchasing_center_audit_logs",
    action: "read",
    description: "Read purchasing center-scoped audit logs",
  },
];

module.exports = {
  async up(queryInterface) {
    const now = new Date();
    const t = await queryInterface.sequelize.transaction();
    try {
      const permIds = {};

      for (const p of ENTITY_PERMISSIONS) {
        const existing = await queryInterface.sequelize.query(
          `SELECT permission_id FROM permissions WHERE resource = :resource AND action = :action LIMIT 1`,
          { replacements: { resource: p.resource, action: p.action }, type: QueryTypes.SELECT, transaction: t }
        );
        if (existing.length) {
          permIds[p.resource] = existing[0].permission_id;
        } else {
          const id = uuidv4();
          await queryInterface.bulkInsert(
            "permissions",
            [
              {
                permission_id: id,
                resource: p.resource,
                action: p.action,
                created_at: now,
                updated_at: now,
              },
            ],
            { transaction: t }
          );
          permIds[p.resource] = id;
        }
      }

      const grantToRoles = async (permId, whereSql) => {
        const roles = await queryInterface.sequelize.query(
          `SELECT role_id FROM roles WHERE ${whereSql}`,
          { type: QueryTypes.SELECT, transaction: t }
        );
        for (const r of roles) {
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
                  created_at: now,
                  updated_at: now,
                },
              ],
              { transaction: t }
            );
          }
        }
      };

      await grantToRoles(
        permIds.company_audit_logs,
        `(scope = 'company' AND LOWER(name) LIKE '%admin%') OR name = 'Company Administrator'`
      );
      await grantToRoles(
        permIds.regional_audit_logs,
        `role_id IN ('20000000-0000-4000-8000-000000000001', '30000000-0000-4000-8000-000000000001') OR (scope IN ('regional', 'zone', 'woreda') AND LOWER(name) LIKE '%admin%') OR name IN ('Regional Administrator', 'Zone Administration', 'Zone Administrator', 'Woreda Administrator')`
      );
      await grantToRoles(
        permIds.purchasing_center_audit_logs,
        `(scope = 'purchasing_center' AND LOWER(name) LIKE '%admin%') OR name = 'Purchasing Center Administrator'`
      );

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
        `DELETE FROM role_permissions WHERE permission_id IN (SELECT permission_id FROM permissions WHERE resource IN ('company_audit_logs', 'regional_audit_logs', 'purchasing_center_audit_logs'))`,
        { transaction: t }
      );
      await queryInterface.sequelize.query(
        `DELETE FROM permissions WHERE resource IN ('company_audit_logs', 'regional_audit_logs', 'purchasing_center_audit_logs')`,
        { transaction: t }
      );
      await t.commit();
    } catch (err) {
      await t.rollback();
      throw err;
    }
  },
};
