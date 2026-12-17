"use strict";

module.exports = {
  async up(queryInterface, Sequelize) {
    const t = await queryInterface.sequelize.transaction();
    try {
      const tableDesc = await queryInterface.describeTable("license_document_reports");
      if (!tableDesc.assignment_id) {
        await queryInterface.addColumn(
          "license_document_reports",
          "assignment_id",
          {
            type: Sequelize.UUID,
            allowNull: true,
            references: {
              model: "license_production_assignments",
              key: "assignment_id",
            },
            onUpdate: "CASCADE",
            onDelete: "SET NULL",
          },
          { transaction: t }
        );
        await queryInterface.addIndex(
          "license_document_reports",
          ["assignment_id"],
          { name: "idx_license_doc_reports_assignment", transaction: t }
        );
      }
      await t.commit();
    } catch (err) {
      await t.rollback();
      throw err;
    }
  },

  async down(queryInterface) {
    const tableDesc = await queryInterface.describeTable("license_document_reports");
    if (tableDesc.assignment_id) {
      await queryInterface.removeColumn("license_document_reports", "assignment_id");
    }
  },
};
