"use strict";

/**
 * External structure: zones and woredas under regions.
 *
 * A zone or woreda is stored as a row in `regions` (so every feature keyed by
 * region_id works for it), with:
 *   - unit_level:        'region' | 'zone' | 'woreda'  (existing rows = 'region')
 *   - parent_region_id:  the unit directly above (null for regions)
 *
 * Names only have to be unique under the same parent. Codes stay unique everywhere.
 * Adds the regional_external_structure permissions and grants them to Super Admin
 * and to regional roles that already manage regional users (the admin roles).
 */

const { v4: uuidv4 } = require("uuid");
const { QueryTypes } = require("sequelize");

const SUPER_ADMIN_ROLE_ID = "00000000-0000-4000-8000-000000000002";
const RESOURCE = "regional_external_structure";
const ACTIONS = ["read", "create", "update", "delete", "manage"];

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
      const cols = await columnsOf(q, "regions");
      if (!cols.unit_level) {
        await queryInterface.addColumn(
          "regions",
          "unit_level",
          { type: Sequelize.STRING(20), allowNull: false, defaultValue: "region" },
          { transaction: t }
        );
      }
      if (!cols.parent_region_id) {
        await queryInterface.addColumn(
          "regions",
          "parent_region_id",
          {
            type: Sequelize.UUID,
            allowNull: true,
            references: { model: "regions", key: "region_id" },
            onUpdate: "CASCADE",
            onDelete: "RESTRICT",
          },
          { transaction: t }
        );
      }
      await q(`CREATE INDEX IF NOT EXISTS regions_parent_region_id_idx ON regions (parent_region_id)`);
      await q(`CREATE INDEX IF NOT EXISTS regions_unit_level_idx ON regions (unit_level)`);

      // Drop every unique constraint / index that covers only the name column.
      const nameConstraints = await q(
        `SELECT con.conname AS name
           FROM pg_constraint con
           JOIN pg_class rel ON rel.oid = con.conrelid
          WHERE rel.relname = 'regions' AND con.contype = 'u'
            AND array_length(con.conkey, 1) = 1
            AND (SELECT attname FROM pg_attribute WHERE attrelid = rel.oid AND attnum = con.conkey[1]) = 'name'`,
        { type: QueryTypes.SELECT }
      );
      for (const c of nameConstraints) {
        await q(`ALTER TABLE regions DROP CONSTRAINT IF EXISTS "${c.name}"`);
      }
      const nameIndexes = await q(
        `SELECT i.relname AS name
           FROM pg_index ix
           JOIN pg_class i ON i.oid = ix.indexrelid
           JOIN pg_class t ON t.oid = ix.indrelid
          WHERE t.relname = 'regions' AND ix.indisunique AND NOT ix.indisprimary
            AND ix.indnatts = 1
            AND (SELECT attname FROM pg_attribute WHERE attrelid = t.oid AND attnum = ix.indkey[0]) = 'name'`,
        { type: QueryTypes.SELECT }
      );
      for (const i of nameIndexes) {
        await q(`DROP INDEX IF EXISTS "${i.name}"`);
      }
      await q(
        `CREATE UNIQUE INDEX IF NOT EXISTS regions_parent_name_unique
           ON regions (COALESCE(parent_region_id, '00000000-0000-0000-0000-000000000000'::uuid), LOWER(name))
         WHERE deleted_at IS NULL`
      );

      // Permissions
      const now = new Date();
      const permIds = [];
      for (const action of ACTIONS) {
        const existing = await q(
          `SELECT permission_id FROM permissions WHERE LOWER(resource) = :resource AND LOWER(action) = :action LIMIT 1`,
          { replacements: { resource: RESOURCE, action }, type: QueryTypes.SELECT }
        );
        let id = existing[0]?.permission_id;
        if (!id) {
          id = uuidv4();
          await queryInterface.bulkInsert(
            "permissions",
            [{ permission_id: id, resource: RESOURCE, action, permission_tier: "standard", is_active: true, created_at: now, updated_at: now }],
            { transaction: t }
          );
        }
        permIds.push(id);
      }

      const roles = await q(
        `SELECT DISTINCT r.role_id FROM roles r
          WHERE r.role_id = :superAdmin
             OR (r.scope = 'regional' AND r.deleted_at IS NULL AND EXISTS (
                  SELECT 1 FROM role_permissions rp JOIN permissions p ON p.permission_id = rp.permission_id
                   WHERE rp.role_id = r.role_id AND LOWER(p.resource) = 'regional_users' AND LOWER(p.action) = 'manage'))`,
        { replacements: { superAdmin: SUPER_ADMIN_ROLE_ID }, type: QueryTypes.SELECT }
      );
      for (const role of roles) {
        for (const permId of permIds) {
          const has = await q(
            `SELECT 1 FROM role_permissions WHERE role_id = :roleId AND permission_id = :permId LIMIT 1`,
            { replacements: { roleId: role.role_id, permId }, type: QueryTypes.SELECT }
          );
          if (!has.length) {
            await queryInterface.bulkInsert(
              "role_permissions",
              [{ role_permission_id: uuidv4(), role_id: role.role_id, permission_id: permId, created_at: now, updated_at: now }],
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
    // Intentionally a no-op: zones/woredas may hold real data once created.
  },
};
