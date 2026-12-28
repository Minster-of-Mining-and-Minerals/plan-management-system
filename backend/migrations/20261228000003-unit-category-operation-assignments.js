"use strict";

/**
 * Adds multi-operation assignment (`assigned_operations`) to `unit_categories`
 * and backfills default assignments for Gold Operation, GCL Operation, and Production.
 */
module.exports = {
  async up(queryInterface) {
    await queryInterface.sequelize.transaction(async (transaction) => {
      await queryInterface.sequelize.query(
        `
        ALTER TABLE unit_categories
        ADD COLUMN IF NOT EXISTS assigned_operations JSONB NOT NULL DEFAULT '[]'::jsonb;
        `,
        { transaction }
      );

      // Default assignments by category code (only populate if currently empty '[]')
      await queryInterface.sequelize.query(
        `
        UPDATE unit_categories
        SET assigned_operations = '["gold_operation","production","gcl_operation"]'::jsonb,
            updated_at = NOW()
        WHERE LOWER(code) = 'mass'
          AND (assigned_operations IS NULL OR jsonb_array_length(assigned_operations) = 0);
        `,
        { transaction }
      );

      await queryInterface.sequelize.query(
        `
        UPDATE unit_categories
        SET assigned_operations = '["production","gcl_operation"]'::jsonb,
            updated_at = NOW()
        WHERE LOWER(code) = 'volume'
          AND (assigned_operations IS NULL OR jsonb_array_length(assigned_operations) = 0);
        `,
        { transaction }
      );

      await queryInterface.sequelize.query(
        `
        UPDATE unit_categories
        SET assigned_operations = '["gcl_operation"]'::jsonb,
            updated_at = NOW()
        WHERE LOWER(code) IN ('energy', 'count', 'duration')
          AND (assigned_operations IS NULL OR jsonb_array_length(assigned_operations) = 0);
        `,
        { transaction }
      );

      await queryInterface.sequelize.query(
        `
        UPDATE unit_categories
        SET assigned_operations = '["production"]'::jsonb,
            updated_at = NOW()
        WHERE assigned_operations IS NULL OR jsonb_array_length(assigned_operations) = 0;
        `,
        { transaction }
      );
    });
  },

  async down() {
    // Non-destructive rollback intentionally omitted
  },
};
