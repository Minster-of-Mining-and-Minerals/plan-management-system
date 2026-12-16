"use strict";

/**
 * Independent regional configuration & per-owner uniqueness for Regional KPI.
 * - Adds owner_region_id to national_reporting_period_configs and
 *   national_reporting_custom_units (NULL = federal).
 * - Replaces global unique constraints on frequency / unit_code / category code /
 *   requirement code with per-owner unique indexes so regions never collide or share.
 */

const { QueryTypes } = require("sequelize");

const ZERO_UUID = "00000000-0000-0000-0000-000000000000";

async function columnsOf(q, table) {
  const rows = await q(
    `SELECT column_name FROM information_schema.columns WHERE table_schema = current_schema() AND table_name = :table`,
    { replacements: { table }, type: QueryTypes.SELECT }
  );
  return Object.fromEntries(rows.map((r) => [r.column_name, true]));
}

async function dropSingleColUniqueConstraints(q, table, column) {
  const rows = await q(
    `SELECT c.conname
       FROM pg_constraint c
       JOIN pg_class t ON t.oid = c.conrelid
       JOIN pg_namespace n ON n.oid = t.relnamespace
       JOIN pg_attribute a ON a.attrelid = t.oid AND a.attnum = ANY(c.conkey)
      WHERE n.nspname = current_schema()
        AND t.relname = :table
        AND c.contype = 'u'
        AND array_length(c.conkey, 1) = 1
        AND a.attname = :column`,
    { replacements: { table, column }, type: QueryTypes.SELECT }
  );
  for (const r of rows) {
    await q(`ALTER TABLE "${table}" DROP CONSTRAINT IF EXISTS "${r.conname}"`);
  }

  const idxRows = await q(
    `SELECT i.relname AS index_name
       FROM pg_index ix
       JOIN pg_class t ON t.oid = ix.indrelid
       JOIN pg_class i ON i.oid = ix.indexrelid
       JOIN pg_namespace n ON n.oid = t.relnamespace
       JOIN pg_attribute a ON a.attrelid = t.oid AND a.attnum = ANY(ix.indkey)
      WHERE n.nspname = current_schema()
        AND t.relname = :table
        AND ix.indisunique = true
        AND ix.indisprimary = false
        AND array_length(ix.indkey, 1) = 1
        AND a.attname = :column`,
    { replacements: { table, column }, type: QueryTypes.SELECT }
  );
  for (const r of idxRows) {
    await q(`DROP INDEX IF EXISTS "${r.index_name}"`);
  }
}

module.exports = {
  async up(queryInterface, Sequelize) {
    const t = await queryInterface.sequelize.transaction();
    const q = (sql, opts = {}) => queryInterface.sequelize.query(sql, { transaction: t, ...opts });
    try {
      for (const table of ["national_reporting_period_configs", "national_reporting_custom_units"]) {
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

      // Per-owner unique indexes
      await dropSingleColUniqueConstraints(q, "national_reporting_period_configs", "frequency");
      await q(
        `CREATE UNIQUE INDEX IF NOT EXISTS nr_period_configs_owner_freq_uidx ON national_reporting_period_configs (COALESCE(owner_region_id, '${ZERO_UUID}'), frequency)`
      );

      await dropSingleColUniqueConstraints(q, "national_reporting_custom_units", "unit_code");
      await q(
        `CREATE UNIQUE INDEX IF NOT EXISTS nr_custom_units_owner_code_uidx ON national_reporting_custom_units (COALESCE(owner_region_id, '${ZERO_UUID}'), unit_code)`
      );

      await dropSingleColUniqueConstraints(q, "national_reporting_custom_categories", "code");
      await q(
        `CREATE UNIQUE INDEX IF NOT EXISTS nr_custom_cats_owner_code_uidx ON national_reporting_custom_categories (COALESCE(owner_region_id, '${ZERO_UUID}'), code)`
      );

      await dropSingleColUniqueConstraints(q, "national_reporting_requirements", "code");
      await q(
        `CREATE UNIQUE INDEX IF NOT EXISTS nr_requirements_owner_code_uidx ON national_reporting_requirements (COALESCE(owner_region_id, '${ZERO_UUID}'), code)`
      );

      await t.commit();
    } catch (err) {
      await t.rollback();
      throw err;
    }
  },

  async down() {
    // No-op: per-region data may exist.
  },
};
