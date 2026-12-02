"use strict";

module.exports = {
  async up(queryInterface, Sequelize) {
    const tables = ["planning_configurations", "regional_planning_configurations"];
    for (const table of tables) {
      const desc = await queryInterface.describeTable(table);
      if (!desc.enforce_reporting_window) {
        await queryInterface.addColumn(table, "enforce_reporting_window", {
          type: Sequelize.BOOLEAN,
          allowNull: false,
          defaultValue: false,
        });
      }
      if (!desc.reporting_window_configs) {
        await queryInterface.addColumn(table, "reporting_window_configs", {
          type: Sequelize.JSONB,
          allowNull: false,
          defaultValue: {},
        });
      }
    }
  },

  async down(queryInterface) {
    const tables = ["planning_configurations", "regional_planning_configurations"];
    for (const table of tables) {
      const desc = await queryInterface.describeTable(table);
      if (desc.reporting_window_configs) {
        await queryInterface.removeColumn(table, "reporting_window_configs");
      }
      if (desc.enforce_reporting_window) {
        await queryInterface.removeColumn(table, "enforce_reporting_window");
      }
    }
  },
};
