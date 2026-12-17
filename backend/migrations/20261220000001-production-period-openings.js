"use strict";
/**
 * Back-reporting on demand: a company (or the ministry) opens a specific past
 * reporting period of an assignment for late submission until a given date.
 */
module.exports = {
  async up(queryInterface, Sequelize) {
    const [rows] = await queryInterface.sequelize.query(
      `SELECT 1 FROM information_schema.tables WHERE table_schema = current_schema() AND table_name = 'production_period_openings'`
    );
    if (rows.length) return;
    await queryInterface.createTable("production_period_openings", {
      opening_id: { type: Sequelize.UUID, primaryKey: true, allowNull: false },
      assignment_id: {
        type: Sequelize.UUID,
        allowNull: false,
        references: { model: "company_production_assignments", key: "assignment_id" },
        onDelete: "CASCADE",
      },
      period_start_date: { type: Sequelize.DATEONLY, allowNull: false },
      period_end_date: { type: Sequelize.DATEONLY, allowNull: false },
      period_label: { type: Sequelize.STRING(150), allowNull: true },
      open_until: { type: Sequelize.DATEONLY, allowNull: false },
      reason: { type: Sequelize.TEXT, allowNull: false },
      opened_by: { type: Sequelize.UUID, allowNull: true },
      revoked_at: { type: Sequelize.DATE, allowNull: true },
      revoked_by: { type: Sequelize.UUID, allowNull: true },
      created_at: { type: Sequelize.DATE, allowNull: false, defaultValue: Sequelize.literal("NOW()") },
      updated_at: { type: Sequelize.DATE, allowNull: false, defaultValue: Sequelize.literal("NOW()") },
    });
    await queryInterface.addIndex("production_period_openings", ["assignment_id", "period_start_date"], {
      name: "production_period_openings_assignment_period_idx",
    });
  },

  async down(queryInterface) {
    await queryInterface.dropTable("production_period_openings");
  },
};
