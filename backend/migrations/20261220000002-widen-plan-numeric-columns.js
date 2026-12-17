"use strict";

/**
 * Widen numeric/decimal columns in regional, national, company, and reporting
 * plan tables to at least NUMERIC(32, 4) (28 integer digits, supporting >= 24 zeros)
 * so values above 1,000,000+ never trigger PostgreSQL "numeric field overflow".
 */

const { QueryTypes } = require("sequelize");

const TARGET_TABLES = [
  "regional_plan_nodes",
  "plan_nodes",
  "company_plan_nodes",
  "plan_period_target_baselines",
  "target_allocation_histories",
  "target_reallocation_requests",
  "national_reporting_assignments",
  "national_published_records",
  "regional_requirement_mappings",
  "short_term_kpis",
  "short_term_kpi_assignments",
  "short_term_period_reports",
  "company_production_targets",
  "company_production_reports",
  "company_production_target_amendments",
];

module.exports = {
  async up(queryInterface) {
    const t = await queryInterface.sequelize.transaction();
    const q = (sql, opts = {}) => queryInterface.sequelize.query(sql, { transaction: t, ...opts });
    try {
      const cols = await q(
        `SELECT table_name, column_name, numeric_precision, numeric_scale
           FROM information_schema.columns
          WHERE table_schema = current_schema()
            AND table_name IN (:tables)
            AND data_type = 'numeric'
            AND (numeric_precision IS NULL OR numeric_precision < 32)`,
        { replacements: { tables: TARGET_TABLES }, type: QueryTypes.SELECT }
      );

      for (const col of cols) {
        const scale = Number.isInteger(Number(col.numeric_scale)) ? Number(col.numeric_scale) : 4;
        const targetPrecision = Math.max(32, 26 + scale);
        await q(
          `ALTER TABLE "${col.table_name}" ALTER COLUMN "${col.column_name}" TYPE NUMERIC(${targetPrecision}, ${scale})`
        );
      }

      await t.commit();
    } catch (err) {
      await t.rollback();
      throw err;
    }
  },

  async down() {
    // No-op: shrinking numeric precision could fail if large values are stored.
  },
};
