"use strict";

module.exports = {
  async up(queryInterface, Sequelize) {
    const t = await queryInterface.sequelize.transaction();
    try {
      const regTable = await queryInterface.describeTable("regional_plan_versions");
      if (!regTable.reporting_window_override_until) {
        await queryInterface.addColumn(
          "regional_plan_versions",
          "reporting_window_override_until",
          { type: Sequelize.DATE, allowNull: true },
          { transaction: t }
        );
      }
      if (!regTable.reporting_window_override_reason) {
        await queryInterface.addColumn(
          "regional_plan_versions",
          "reporting_window_override_reason",
          { type: Sequelize.TEXT, allowNull: true },
          { transaction: t }
        );
      }

      await queryInterface.sequelize.query(
        `UPDATE planning_configurations SET enforce_reporting_window = true WHERE enforce_reporting_window = false`,
        { transaction: t }
      );
      await queryInterface.sequelize.query(
        `UPDATE regional_planning_configurations SET enforce_reporting_window = true WHERE enforce_reporting_window = false`,
        { transaction: t }
      );

      await t.commit();
    } catch (err) {
      await t.rollback();
      throw err;
    }
  },

  async down(queryInterface) {
    const regTable = await queryInterface.describeTable("regional_plan_versions");
    if (regTable.reporting_window_override_reason) {
      await queryInterface.removeColumn("regional_plan_versions", "reporting_window_override_reason");
    }
    if (regTable.reporting_window_override_until) {
      await queryInterface.removeColumn("regional_plan_versions", "reporting_window_override_until");
    }
  },
};
