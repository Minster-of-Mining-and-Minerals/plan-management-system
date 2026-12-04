"use strict";

module.exports = {
  async up(queryInterface, Sequelize) {
    const table = await queryInterface.describeTable("short_term_plan_configurations");
    if (!table.government_structure_id) {
      await queryInterface.addColumn("short_term_plan_configurations", "government_structure_id", {
        type: Sequelize.UUID,
        allowNull: true,
        references: {
          model: "government_structures",
          key: "government_structure_id",
        },
        onUpdate: "CASCADE",
        onDelete: "CASCADE",
      });
    }

    // Drop old global unique constraint/index on code if present, then add scoped unique index
    await queryInterface.sequelize.query(`
      ALTER TABLE short_term_plan_configurations
      DROP CONSTRAINT IF EXISTS short_term_plan_configurations_code_key;
    `);
    await queryInterface.sequelize.query(`
      DROP INDEX IF EXISTS short_term_plan_configurations_code;
    `);
    await queryInterface.sequelize.query(`
      CREATE UNIQUE INDEX IF NOT EXISTS uq_short_term_plan_configs_sector_code
      ON short_term_plan_configurations (
        COALESCE(government_structure_id, '00000000-0000-0000-0000-000000000000'::uuid),
        code
      )
      WHERE deleted_at IS NULL;
    `);
  },

  async down(queryInterface) {
    await queryInterface.sequelize.query(`
      DROP INDEX IF EXISTS uq_short_term_plan_configs_sector_code;
    `);
    const table = await queryInterface.describeTable("short_term_plan_configurations");
    if (table.government_structure_id) {
      await queryInterface.removeColumn("short_term_plan_configurations", "government_structure_id");
    }
  },
};
