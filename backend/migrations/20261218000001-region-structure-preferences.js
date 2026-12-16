"use strict";

/**
 * Add per-region `structure_preferences` JSONB column on `regions` so each region
 * can independently configure its External Structure sidebar label and depth names
 * (e.g. Zone -> City Administration, Woreda -> Sub-City).
 */

const { QueryTypes } = require("sequelize");

module.exports = {
  async up(queryInterface, Sequelize) {
    const t = await queryInterface.sequelize.transaction();
    try {
      const cols = await queryInterface.sequelize.query(
        `SELECT column_name FROM information_schema.columns
         WHERE table_schema = current_schema() AND table_name = 'regions'`,
        { type: QueryTypes.SELECT, transaction: t }
      );
      const hasCol = cols.some((c) => c.column_name === "structure_preferences");
      if (!hasCol) {
        await queryInterface.addColumn(
          "regions",
          "structure_preferences",
          {
            type: Sequelize.JSONB,
            allowNull: false,
            defaultValue: {},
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
      await queryInterface.removeColumn("regions", "structure_preferences", { transaction: t });
      await t.commit();
    } catch (err) {
      await t.rollback();
      throw err;
    }
  },
};
