"use strict";

/**
 * Add multi-department (`internal_structure_ids`) and multi-user (`assigned_user_ids`)
 * JSONB array columns to `short_term_kpi_assignments` and backfill from existing single columns.
 */
module.exports = {
  async up(queryInterface, Sequelize) {
    const t = await queryInterface.sequelize.transaction();
    try {
      const tableDesc = await queryInterface.describeTable("short_term_kpi_assignments");

      if (!tableDesc.internal_structure_ids) {
        await queryInterface.addColumn(
          "short_term_kpi_assignments",
          "internal_structure_ids",
          {
            type: Sequelize.JSONB,
            allowNull: false,
            defaultValue: [],
          },
          { transaction: t }
        );
      }

      if (!tableDesc.assigned_user_ids) {
        await queryInterface.addColumn(
          "short_term_kpi_assignments",
          "assigned_user_ids",
          {
            type: Sequelize.JSONB,
            allowNull: false,
            defaultValue: [],
          },
          { transaction: t }
        );
      }

      await queryInterface.sequelize.query(
        `UPDATE short_term_kpi_assignments
         SET internal_structure_ids = CASE
           WHEN internal_structure_id IS NOT NULL AND (internal_structure_ids IS NULL OR jsonb_array_length(internal_structure_ids) = 0)
           THEN jsonb_build_array(internal_structure_id::text)
           ELSE COALESCE(internal_structure_ids, '[]'::jsonb)
         END,
         assigned_user_ids = CASE
           WHEN assigned_user_id IS NOT NULL AND (assigned_user_ids IS NULL OR jsonb_array_length(assigned_user_ids) = 0)
           THEN jsonb_build_array(assigned_user_id::text)
           ELSE COALESCE(assigned_user_ids, '[]'::jsonb)
         END`,
        { transaction: t }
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
      const tableDesc = await queryInterface.describeTable("short_term_kpi_assignments");
      if (tableDesc.assigned_user_ids) {
        await queryInterface.removeColumn("short_term_kpi_assignments", "assigned_user_ids", { transaction: t });
      }
      if (tableDesc.internal_structure_ids) {
        await queryInterface.removeColumn("short_term_kpi_assignments", "internal_structure_ids", { transaction: t });
      }
      await t.commit();
    } catch (err) {
      await t.rollback();
      throw err;
    }
  },
};
