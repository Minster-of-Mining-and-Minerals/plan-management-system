"use strict";
/**
 * Company Managers.
 * - permission_groups.system_key: marks built-in groups that only Super Admin may change.
 * - company_support:read / :manage permissions (support tools for company managers:
 *   company sessions, activity log, Company Management sidebar section).
 * - The "Company Managers" group (system_key = 'company_managers') holding every
 *   company management permission. Super Admin adds federal users to it.
 * Existing roles are not changed.
 */
const { v4: uuidv4 } = require("uuid");
const { QueryTypes } = require("sequelize");

const SUPER_ADMIN_ROLE_ID = "00000000-0000-4000-8000-000000000002";
const GROUP_ID = "30000000-0000-4000-8000-000000000001";
const GROUP_KEY = "company_managers";

// Every action of these resources goes into the group.
const FULL_RESOURCES = [
  "companies",
  "company_branding",
  "company_dashboard",
  "company_licenses",
  "company_permission_groups",
  "company_permissions",
  "company_plan_rules",
  "company_planning_config",
  "company_production",
  "company_production_reports",
  "company_production_responsibilities",
  "company_production_targets",
  "company_roles",
  "company_structures",
  "company_users",
  "license_types",
  "production_dashboard",
  "production_frequencies",
  "production_items",
  "company_support",
];
// Company plans are run by the companies themselves: managers can only view them.
const EXTRA = [["company_plans", "read"]];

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
      const cols = await columnsOf(q, "permission_groups");
      if (!cols.system_key) {
        await queryInterface.addColumn(
          "permission_groups",
          "system_key",
          { type: Sequelize.STRING(50), allowNull: true },
          { transaction: t }
        );
      }
      await q(
        `CREATE UNIQUE INDEX IF NOT EXISTS permission_groups_system_key_unique
           ON permission_groups (system_key) WHERE system_key IS NOT NULL`
      );

      const now = new Date();
      const ensurePermission = async (resource, action) => {
        const found = await q(
          `SELECT permission_id FROM permissions WHERE LOWER(resource) = :resource AND LOWER(action) = :action LIMIT 1`,
          { replacements: { resource, action }, type: QueryTypes.SELECT }
        );
        if (found[0]) return found[0].permission_id;
        const id = uuidv4();
        await queryInterface.bulkInsert(
          "permissions",
          [{ permission_id: id, resource, action, permission_tier: "standard", is_active: true, created_at: now, updated_at: now }],
          { transaction: t }
        );
        return id;
      };
      const supportRead = await ensurePermission("company_support", "read");
      const supportManage = await ensurePermission("company_support", "manage");

      // Super Admin gets the support permissions (it bypasses checks anyway, but the
      // frontend menus read the permission list).
      const superAdmin = await q(`SELECT role_id FROM roles WHERE role_id = :id`, {
        replacements: { id: SUPER_ADMIN_ROLE_ID },
        type: QueryTypes.SELECT,
      });
      if (superAdmin.length) {
        for (const permId of [supportRead, supportManage]) {
          const has = await q(
            `SELECT 1 FROM role_permissions WHERE role_id = :roleId AND permission_id = :permId LIMIT 1`,
            { replacements: { roleId: SUPER_ADMIN_ROLE_ID, permId }, type: QueryTypes.SELECT }
          );
          if (!has.length) {
            await queryInterface.bulkInsert(
              "role_permissions",
              [{ role_permission_id: uuidv4(), role_id: SUPER_ADMIN_ROLE_ID, permission_id: permId, is_active: true, created_at: now, updated_at: now }],
              { transaction: t }
            );
          }
        }
      }

      // The group
      const existing = await q(
        `SELECT permission_group_id FROM permission_groups WHERE system_key = :key OR permission_group_id = :id LIMIT 1`,
        { replacements: { key: GROUP_KEY, id: GROUP_ID }, type: QueryTypes.SELECT }
      );
      let groupId = existing[0] && existing[0].permission_group_id;
      if (!groupId) {
        groupId = GROUP_ID;
        await queryInterface.bulkInsert(
          "permission_groups",
          [
            {
              permission_group_id: groupId,
              name: "Company Managers",
              description:
                "Federal staff who create, configure, manage and support all companies. Members are added by Super Admin only.",
              region_id: null,
              company_id: null,
              purchasing_center_id: null,
              is_active: true,
              group_kind: "standard",
              system_key: GROUP_KEY,
              created_at: now,
              updated_at: now,
            },
          ],
          { transaction: t }
        );
      } else {
        await q(`UPDATE permission_groups SET system_key = :key WHERE permission_group_id = :id`, {
          replacements: { key: GROUP_KEY, id: groupId },
        });
      }

      const perms = await q(
        `SELECT permission_id FROM permissions
          WHERE LOWER(resource) IN (:resources)
             OR (LOWER(resource), LOWER(action)) IN (${EXTRA.map((_, i) => `(:r${i}, :a${i})`).join(", ")})`,
        {
          replacements: {
            resources: FULL_RESOURCES,
            ...Object.fromEntries(EXTRA.flatMap(([r, a], i) => [[`r${i}`, r], [`a${i}`, a]])),
          },
          type: QueryTypes.SELECT,
        }
      );
      for (const { permission_id } of perms) {
        await q(
          `INSERT INTO permission_group_permissions (permission_group_id, permission_id, created_at)
           VALUES (:groupId, :permission_id, NOW())
           ON CONFLICT (permission_group_id, permission_id) DO NOTHING`,
          { replacements: { groupId, permission_id } }
        );
      }

      await t.commit();
    } catch (error) {
      await t.rollback();
      throw error;
    }
  },

  async down() {
    // Intentionally a no-op: removing the group would silently take access away
    // from the users Super Admin added to it.
  },
};
