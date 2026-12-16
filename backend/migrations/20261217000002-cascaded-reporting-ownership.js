"use strict";

/**
 * Cascaded reporting.
 * - owner_region_id on plans, KPIs, categories, assignments and published records
 *   (NULL = federal, which is every existing row).
 * - linked_requirement_id on KPIs: the KPI of the level above that a region / zone
 *   KPI rolls up into (results of the units below are summed for it).
 * - regional_sub_reporting:read / :manage permissions, granted to Super Admin and
 *   regional admin roles (manage), and to roles that manage regional national
 *   reporting (read).
 */

const { v4: uuidv4 } = require("uuid");
const { QueryTypes } = require("sequelize");

const SUPER_ADMIN_ROLE_ID = "00000000-0000-4000-8000-000000000002";
const TABLES = [
  "national_reporting_plans",
  "national_reporting_requirements",
  "national_reporting_custom_categories",
  "national_reporting_assignments",
  "national_published_records",
];

async function columnsOf(q, table) {
  const rows = await q(
    `SELECT column_name FROM information_schema.columns WHERE table_schema = current_schema() AND table_name = :table`,
    { replacements: { table }, type: QueryTypes.SELECT }
  );
  return Object.fromEntries(rows.map((r) => [r.column_name, true]));
}

module.exports = {
  async up(queryInterface, Sequelize) {
    const t = await queryInterface.sequelize.transaction();
    const q = (sql, opts = {}) => queryInterface.sequelize.query(sql, { transaction: t, ...opts });
    try {
      for (const table of TABLES) {
        const cols = await columnsOf(q, table);
        if (!cols.owner_region_id) {
          await queryInterface.addColumn(
            table,
            "owner_region_id",
            {
              type: Sequelize.UUID,
              allowNull: true,
              references: { model: "regions", key: "region_id" },
              onUpdate: "CASCADE",
              onDelete: "CASCADE",
            },
            { transaction: t }
          );
        }
        await q(`CREATE INDEX IF NOT EXISTS ${table}_owner_region_id_idx ON ${table} (owner_region_id)`);
      }

      const reqCols = await columnsOf(q, "national_reporting_requirements");
      if (!reqCols.linked_requirement_id) {
        await queryInterface.addColumn(
          "national_reporting_requirements",
          "linked_requirement_id",
          {
            type: Sequelize.UUID,
            allowNull: true,
            references: { model: "national_reporting_requirements", key: "requirement_id" },
            onUpdate: "CASCADE",
            onDelete: "SET NULL",
          },
          { transaction: t }
        );
      }
      await q(
        `CREATE INDEX IF NOT EXISTS national_reporting_requirements_linked_idx ON national_reporting_requirements (linked_requirement_id)`
      );

      // Permissions
      const now = new Date();
      const ensure = async (action) => {
        const found = await q(
          `SELECT permission_id FROM permissions WHERE LOWER(resource) = 'regional_sub_reporting' AND LOWER(action) = :action LIMIT 1`,
          { replacements: { action }, type: QueryTypes.SELECT }
        );
        if (found[0]) return found[0].permission_id;
        const id = uuidv4();
        await queryInterface.bulkInsert(
          "permissions",
          [{ permission_id: id, resource: "regional_sub_reporting", action, permission_tier: "standard", is_active: true, created_at: now, updated_at: now }],
          { transaction: t }
        );
        return id;
      };
      const readId = await ensure("read");
      const manageId = await ensure("manage");

      const grant = async (roleIds, permIds) => {
        for (const roleId of roleIds) {
          for (const permId of permIds) {
            const has = await q(
              `SELECT 1 FROM role_permissions WHERE role_id = :roleId AND permission_id = :permId LIMIT 1`,
              { replacements: { roleId, permId }, type: QueryTypes.SELECT }
            );
            if (!has.length) {
              await queryInterface.bulkInsert(
                "role_permissions",
                [{ role_permission_id: uuidv4(), role_id: roleId, permission_id: permId, created_at: now, updated_at: now }],
                { transaction: t }
              );
            }
          }
        }
      };

      const roleIdsWith = async (resource, action) =>
        (
          await q(
            `SELECT DISTINCT r.role_id FROM roles r
               JOIN role_permissions rp ON rp.role_id = r.role_id
               JOIN permissions p ON p.permission_id = rp.permission_id
              WHERE r.scope = 'regional' AND r.deleted_at IS NULL
                AND LOWER(p.resource) = :resource AND LOWER(p.action) = :action`,
            { replacements: { resource, action }, type: QueryTypes.SELECT }
          )
        ).map((r) => r.role_id);

      const admins = await roleIdsWith("regional_users", "manage");
      const superAdmin = (
        await q(`SELECT role_id FROM roles WHERE role_id = :id`, {
          replacements: { id: SUPER_ADMIN_ROLE_ID },
          type: QueryTypes.SELECT,
        })
      ).map((r) => r.role_id);
      await grant([...superAdmin, ...admins], [readId, manageId]);
      const reporters = await roleIdsWith("regional_national_reporting", "manage");
      await grant(reporters, [readId]);

      await t.commit();
    } catch (err) {
      await t.rollback();
      throw err;
    }
  },

  async down() {
    // No-op: unit-owned reporting data may exist.
  },
};
