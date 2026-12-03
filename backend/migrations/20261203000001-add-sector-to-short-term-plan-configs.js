"use strict";

const NULL_SECTOR_UUID = "00000000-0000-0000-0000-000000000000";

module.exports = {
  async up(queryInterface, Sequelize) {
    // 1. Sector-scoping column on short_term_plan_configurations.
    // NULL = global default configuration available to every sector.
    await queryInterface.addColumn(
      "short_term_plan_configurations",
      "government_structure_id",
      {
        type: Sequelize.UUID,
        allowNull: true,
        references: {
          model: "government_structures",
          key: "government_structure_id",
        },
        onDelete: "SET NULL",
      }
    );

    // 2. Replace the global unique constraint on `code` with a scoped unique
    // index so each sector can reuse codes while global (NULL sector) configs
    // stay globally unique against each other.
    await queryInterface.removeIndex("short_term_plan_configurations", ["code"]);
    await queryInterface.sequelize.query(
      `CREATE UNIQUE INDEX uniq_short_term_plan_configurations_sector_code
       ON short_term_plan_configurations (
         COALESCE(government_structure_id, '${NULL_SECTOR_UUID}'),
         code
       )`
    );
  },

  async down(queryInterface, Sequelize) {
    await queryInterface.sequelize.query(
      `DROP INDEX IF EXISTS uniq_short_term_plan_configurations_sector_code`
    );
    await queryInterface.addIndex(
      "short_term_plan_configurations",
      ["code"],
      { unique: true }
    );
    await queryInterface.removeColumn(
      "short_term_plan_configurations",
      "government_structure_id"
    );
  },
};
