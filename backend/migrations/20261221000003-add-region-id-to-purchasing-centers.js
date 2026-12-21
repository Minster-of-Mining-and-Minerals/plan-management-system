"use strict";

module.exports = {
  async up(queryInterface, Sequelize) {
    const t = await queryInterface.sequelize.transaction();
    try {
      const tableInfo = await queryInterface.describeTable("purchasing_centers");
      if (!tableInfo.region_id) {
        await queryInterface.addColumn(
          "purchasing_centers",
          "region_id",
          {
            type: Sequelize.UUID,
            allowNull: true,
            references: { model: "regions", key: "region_id" },
            onDelete: "SET NULL",
            onUpdate: "CASCADE",
          },
          { transaction: t }
        );
        await queryInterface.addIndex("purchasing_centers", ["region_id"], {
          name: "idx_purchasing_centers_region_id",
          transaction: t,
        });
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
      const tableInfo = await queryInterface.describeTable("purchasing_centers");
      if (tableInfo.region_id) {
        await queryInterface.removeColumn("purchasing_centers", "region_id", { transaction: t });
      }
      await t.commit();
    } catch (err) {
      await t.rollback();
      throw err;
    }
  },
};
