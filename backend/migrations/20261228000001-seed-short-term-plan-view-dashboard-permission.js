"use strict";

const { v4: uuidv4 } = require("uuid");
const { QueryTypes } = require("sequelize");

module.exports = {
  async up(queryInterface) {
    const now = new Date();
    const resource = "short_term_plan";
    const action = "view_dashboard";

    const existingPerm = await queryInterface.sequelize.query(
      `SELECT permission_id FROM permissions WHERE LOWER(resource) = :resource AND LOWER(action) = :action LIMIT 1`,
      { replacements: { resource, action }, type: QueryTypes.SELECT }
    );

    let permId;
    if (existingPerm && existingPerm.length > 0) {
      permId = existingPerm[0].permission_id;
    } else {
      permId = uuidv4();
      await queryInterface.bulkInsert("permissions", [
        {
          permission_id: permId,
          resource,
          action,
          permission_tier: "standard",
          is_active: true,
          created_at: now,
          updated_at: now,
        },
      ]);
    }

    // Assign to Administrator / Super Admin roles (and any role with short_term_plan:manage)
    const targetRoles = await queryInterface.sequelize.query(
      `SELECT DISTINCT r.role_id
       FROM roles r
       LEFT JOIN role_permissions rp ON rp.role_id = r.role_id AND rp.is_active = true
       LEFT JOIN permissions p ON p.permission_id = rp.permission_id
       WHERE r.is_active = true
         AND (
           (
             LOWER(r.name) IN ('super admin', 'system administrator', 'administrator', 'admin')
             AND COALESCE(r.scope, 'global') IN ('global', 'private', 'structure')
           )
           OR (LOWER(p.resource) = 'short_term_plan' AND LOWER(p.action) = 'manage')
         )`,
      { type: QueryTypes.SELECT }
    );

    for (const r of targetRoles) {
      const existingLink = await queryInterface.sequelize.query(
        `SELECT role_permission_id FROM role_permissions WHERE role_id = :roleId AND permission_id = :permId LIMIT 1`,
        { replacements: { roleId: r.role_id, permId }, type: QueryTypes.SELECT }
      );
      if (!existingLink || existingLink.length === 0) {
        await queryInterface.bulkInsert("role_permissions", [
          {
            role_permission_id: uuidv4(),
            role_id: r.role_id,
            permission_id: permId,
            is_active: true,
            created_at: now,
            updated_at: now,
          },
        ]);
      } else {
        await queryInterface.sequelize.query(
          `UPDATE role_permissions SET is_active = true, updated_at = :now WHERE role_id = :roleId AND permission_id = :permId`,
          { replacements: { now, roleId: r.role_id, permId } }
        );
      }
    }
  },

  async down(queryInterface) {
    const existingPerm = await queryInterface.sequelize.query(
      `SELECT permission_id FROM permissions WHERE LOWER(resource) = 'short_term_plan' AND LOWER(action) = 'view_dashboard' LIMIT 1`,
      { type: QueryTypes.SELECT }
    );
    if (existingPerm && existingPerm.length > 0) {
      const permId = existingPerm[0].permission_id;
      await queryInterface.sequelize.query(
        `DELETE FROM role_permissions WHERE permission_id = :permId`,
        { replacements: { permId } }
      );
      await queryInterface.sequelize.query(
        `DELETE FROM permissions WHERE permission_id = :permId`,
        { replacements: { permId } }
      );
    }
  },
};
