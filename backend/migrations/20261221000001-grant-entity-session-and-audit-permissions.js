"use strict";

const { v4: uuidv4 } = require("uuid");
const { QueryTypes } = require("sequelize");

const USER_SESSION_ADMIN_ACTIONS = [
  "view",
  "terminate",
  "terminate_all",
  "restrict_device",
  "unrestrict_device",
  "restrict_ip",
  "unrestrict_ip",
  "view_audit",
];

module.exports = {
  async up(queryInterface) {
    const now = new Date();
    const t = await queryInterface.sequelize.transaction();
    try {
      const grantPermissionsToRoles = async (permIds, whereSql) => {
        if (!permIds.length) return;
        const roles = await queryInterface.sequelize.query(
          `SELECT role_id FROM roles WHERE ${whereSql}`,
          { type: QueryTypes.SELECT, transaction: t }
        );
        for (const r of roles) {
          for (const permId of permIds) {
            const exists = await queryInterface.sequelize.query(
              `SELECT 1 FROM role_permissions WHERE role_id = :roleId AND permission_id = :permId LIMIT 1`,
              {
                replacements: { roleId: r.role_id, permId },
                type: QueryTypes.SELECT,
                transaction: t,
              }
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
        }
      };

      // 1. Ensure user_session admin permissions exist and grant to all entity admin roles
      const sessionPermIds = [];
      for (const action of USER_SESSION_ADMIN_ACTIONS) {
        const existing = await queryInterface.sequelize.query(
          `SELECT permission_id FROM permissions WHERE LOWER(resource) = 'user_session' AND LOWER(action) = :action LIMIT 1`,
          { replacements: { action }, type: QueryTypes.SELECT, transaction: t }
        );
        if (existing.length) {
          sessionPermIds.push(existing[0].permission_id);
        } else {
          const id = uuidv4();
          await queryInterface.bulkInsert(
            "permissions",
            [
              {
                permission_id: id,
                resource: "user_session",
                action,
                permission_tier: "standard",
                is_active: true,
                created_at: now,
                updated_at: now,
              },
            ],
            { transaction: t }
          );
          sessionPermIds.push(id);
        }
      }

      await grantPermissionsToRoles(
        sessionPermIds,
        `role_id IN (
          '20000000-0000-4000-8000-000000000001',
          '30000000-0000-4000-8000-000000000001',
          '40000000-0000-4000-8000-000000000001'
        )
        OR (scope IN ('company', 'regional', 'zone', 'woreda', 'purchasing_center') AND LOWER(name) LIKE '%admin%')
        OR name IN (
          'Company Administrator',
          'Regional Administrator',
          'Zone Administration',
          'Zone Administrator',
          'Woreda Administrator',
          'Purchasing Center Administrator'
        )`
      );

      // 2. Ensure entity audit log read permissions are granted to corresponding entity admin roles
      const auditResources = [
        {
          resource: "company_audit_logs",
          whereSql: `role_id = '30000000-0000-4000-8000-000000000001' OR (scope = 'company' AND LOWER(name) LIKE '%admin%') OR name = 'Company Administrator'`,
        },
        {
          resource: "regional_audit_logs",
          whereSql: `role_id = '20000000-0000-4000-8000-000000000001' OR (scope IN ('regional', 'zone', 'woreda') AND LOWER(name) LIKE '%admin%') OR name IN ('Regional Administrator', 'Zone Administration', 'Zone Administrator', 'Woreda Administrator')`,
        },
        {
          resource: "purchasing_center_audit_logs",
          whereSql: `role_id = '40000000-0000-4000-8000-000000000001' OR (scope = 'purchasing_center' AND LOWER(name) LIKE '%admin%') OR name = 'Purchasing Center Administrator'`,
        },
      ];

      for (const item of auditResources) {
        const permRows = await queryInterface.sequelize.query(
          `SELECT permission_id FROM permissions WHERE LOWER(resource) = :resource AND LOWER(action) = 'read' LIMIT 1`,
          { replacements: { resource: item.resource }, type: QueryTypes.SELECT, transaction: t }
        );
        if (permRows.length) {
          await grantPermissionsToRoles([permRows[0].permission_id], item.whereSql);
        }
      }

      await t.commit();
    } catch (err) {
      await t.rollback();
      throw err;
    }
  },

  async down(queryInterface) {
    // Non-destructive down: leave existing permissions intact
    return Promise.resolve();
  },
};
