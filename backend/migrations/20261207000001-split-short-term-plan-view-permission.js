"use strict";

/**
 * Split `short_term_plan:view` into `short_term_plan:view_all` and `short_term_plan:view_own`.
 *
 * - Ensures `short_term_plan:view_all` and `short_term_plan:view_own` exist.
 * - Any role or permission group currently holding `short_term_plan:view` is granted BOTH
 *   `short_term_plan:view_all` and `short_term_plan:view_own`.
 * - Ensures Super Admin has both `view_all` and `view_own`.
 * - Removes `short_term_plan:view` from `role_permissions`, `permission_group_permissions`, and `permissions`.
 */

const { v4: uuidv4 } = require("uuid");
const { QueryTypes } = require("sequelize");

const SUPER_ADMIN_ROLE_ID = "00000000-0000-4000-8000-000000000002";

async function ensurePermissionRow(queryInterface, resource, action, now, transaction) {
  const existing = await queryInterface.sequelize.query(
    `SELECT permission_id FROM permissions WHERE LOWER(resource) = LOWER(:resource) AND LOWER(action) = LOWER(:action) LIMIT 1`,
    { replacements: { resource, action }, type: QueryTypes.SELECT, transaction }
  );
  if (existing.length > 0) {
    return existing[0].permission_id;
  }
  const permissionId = uuidv4();
  await queryInterface.bulkInsert(
    "permissions",
    [
      {
        permission_id: permissionId,
        resource,
        action,
        permission_tier: "standard",
        is_active: true,
        created_at: now,
        updated_at: now,
      },
    ],
    { transaction }
  );
  return permissionId;
}

module.exports = {
  async up(queryInterface) {
    const now = new Date();
    const t = await queryInterface.sequelize.transaction();
    try {
      const viewAllId = await ensurePermissionRow(queryInterface, "short_term_plan", "view_all", now, t);
      const viewOwnId = await ensurePermissionRow(queryInterface, "short_term_plan", "view_own", now, t);

      const oldViewRows = await queryInterface.sequelize.query(
        `SELECT permission_id FROM permissions WHERE LOWER(resource) = 'short_term_plan' AND LOWER(action) = 'view'`,
        { type: QueryTypes.SELECT, transaction: t }
      );
      const oldViewIds = oldViewRows.map((r) => r.permission_id);

      if (oldViewIds.length > 0) {
        // 1. Migrate role_permissions holding short_term_plan:view -> view_all + view_own
        const roleHolders = await queryInterface.sequelize.query(
          `SELECT DISTINCT role_id FROM role_permissions WHERE permission_id IN (:oldViewIds)`,
          { replacements: { oldViewIds }, type: QueryTypes.SELECT, transaction: t }
        );
        for (const { role_id } of roleHolders) {
          for (const targetPermId of [viewAllId, viewOwnId]) {
            const exists = await queryInterface.sequelize.query(
              `SELECT role_permission_id FROM role_permissions WHERE role_id = :role_id AND permission_id = :targetPermId LIMIT 1`,
              { replacements: { role_id, targetPermId }, type: QueryTypes.SELECT, transaction: t }
            );
            if (!exists.length) {
              await queryInterface.bulkInsert(
                "role_permissions",
                [
                  {
                    role_permission_id: uuidv4(),
                    role_id,
                    permission_id: targetPermId,
                    created_at: now,
                    updated_at: now,
                  },
                ],
                { transaction: t }
              );
            }
          }
        }

        // 2. Migrate permission_group_permissions holding short_term_plan:view -> view_all + view_own
        const groupHolders = await queryInterface.sequelize.query(
          `SELECT DISTINCT permission_group_id FROM permission_group_permissions WHERE permission_id IN (:oldViewIds)`,
          { replacements: { oldViewIds }, type: QueryTypes.SELECT, transaction: t }
        );
        for (const { permission_group_id } of groupHolders) {
          for (const targetPermId of [viewAllId, viewOwnId]) {
            const exists = await queryInterface.sequelize.query(
              `SELECT permission_group_id FROM permission_group_permissions WHERE permission_group_id = :permission_group_id AND permission_id = :targetPermId LIMIT 1`,
              { replacements: { permission_group_id, targetPermId }, type: QueryTypes.SELECT, transaction: t }
            );
            if (!exists.length) {
              await queryInterface.bulkInsert(
                "permission_group_permissions",
                [
                  {
                    permission_group_id,
                    permission_id: targetPermId,
                    created_at: now,
                  },
                ],
                { transaction: t }
              );
            }
          }
        }

        // 3. Remove old short_term_plan:view links & permission rows
        await queryInterface.sequelize.query(
          `DELETE FROM role_permissions WHERE permission_id IN (:oldViewIds)`,
          { replacements: { oldViewIds }, transaction: t }
        );
        await queryInterface.sequelize.query(
          `DELETE FROM permission_group_permissions WHERE permission_id IN (:oldViewIds)`,
          { replacements: { oldViewIds }, transaction: t }
        );
        await queryInterface.sequelize.query(
          `DELETE FROM permissions WHERE permission_id IN (:oldViewIds)`,
          { replacements: { oldViewIds }, transaction: t }
        );
      }

      // 4. Ensure Super Admin has both view_all and view_own
      const superAdmin = await queryInterface.sequelize.query(
        `SELECT role_id FROM roles WHERE role_id = :roleId LIMIT 1`,
        { replacements: { roleId: SUPER_ADMIN_ROLE_ID }, type: QueryTypes.SELECT, transaction: t }
      );
      if (superAdmin.length > 0) {
        for (const targetPermId of [viewAllId, viewOwnId]) {
          const exists = await queryInterface.sequelize.query(
            `SELECT role_permission_id FROM role_permissions WHERE role_id = :roleId AND permission_id = :targetPermId LIMIT 1`,
            { replacements: { roleId: SUPER_ADMIN_ROLE_ID, targetPermId }, type: QueryTypes.SELECT, transaction: t }
          );
          if (!exists.length) {
            await queryInterface.bulkInsert(
              "role_permissions",
              [
                {
                  role_permission_id: uuidv4(),
                  role_id: SUPER_ADMIN_ROLE_ID,
                  permission_id: targetPermId,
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

  async down() {
    // Non-destructive down
  },
};
