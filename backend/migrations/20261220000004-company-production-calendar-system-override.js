"use strict";

/**
 * Add calendar_system_override ('EC' | 'GC' | NULL) to company_production_assignments
 * so company production schedules can be configured with Ethiopian Calendar (Pagume
 * merged into Nehase) or Gregorian Calendar independently per assignment/frequency.
 */

const { QueryTypes } = require("sequelize");

module.exports = {
  async up(queryInterface, Sequelize) {
    const t = await queryInterface.sequelize.transaction();
    try {
      const cols = await queryInterface.sequelize.query(
        `SELECT column_name FROM information_schema.columns
          WHERE table_schema = current_schema() AND table_name = 'company_production_assignments'`,
        { type: QueryTypes.SELECT, transaction: t }
      );
      const hasCol = cols.some((c) => c.column_name === "calendar_system_override");
      if (!hasCol) {
        await queryInterface.addColumn(
          "company_production_assignments",
          "calendar_system_override",
          {
            type: Sequelize.STRING(10),
            allowNull: true,
            defaultValue: null,
          },
          { transaction: t }
        );
      }
      await t.commit();
    } catch (err) {
      await t.rollback();
      throw err;
    }
  },

  async down(queryInterface) {
    const t = await queryInterface.sequelize.transaction();
    try {
      await queryInterface.removeColumn("company_production_assignments", "calendar_system_override", {
        transaction: t,
      });
      await t.commit();
    } catch (err) {
      await t.rollback();
      throw err;
    }
  },
};
