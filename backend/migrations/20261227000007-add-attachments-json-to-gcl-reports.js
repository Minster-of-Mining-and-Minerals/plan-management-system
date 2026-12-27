"use strict";

module.exports = {
  async up(queryInterface, Sequelize) {
    const tableInfo = await queryInterface.describeTable("gcl_daily_reports");
    if (!tableInfo.attachments_json) {
      await queryInterface.addColumn("gcl_daily_reports", "attachments_json", {
        type: Sequelize.JSONB,
        allowNull: false,
        defaultValue: [],
      });
    }
  },

  async down(queryInterface) {
    const tableInfo = await queryInterface.describeTable("gcl_daily_reports");
    if (tableInfo.attachments_json) {
      await queryInterface.removeColumn("gcl_daily_reports", "attachments_json");
    }
  },
};
