"use strict";

module.exports = {
  async up(queryInterface, Sequelize) {
    const reportsTable = await queryInterface.describeTable("company_production_reports");
    if (!reportsTable.is_locked) {
      await queryInterface.addColumn("company_production_reports", "is_locked", {
        type: Sequelize.BOOLEAN,
        allowNull: false,
        defaultValue: true,
      });
    }
    if (!reportsTable.unlocked_by) {
      await queryInterface.addColumn("company_production_reports", "unlocked_by", {
        type: Sequelize.UUID,
        allowNull: true,
      });
    }
    if (!reportsTable.unlocked_at) {
      await queryInterface.addColumn("company_production_reports", "unlocked_at", {
        type: Sequelize.DATE,
        allowNull: true,
      });
    }
    if (!reportsTable.unlock_reason) {
      await queryInterface.addColumn("company_production_reports", "unlock_reason", {
        type: Sequelize.TEXT,
        allowNull: true,
      });
    }

    const companiesTable = await queryInterface.describeTable("companies");
    if (!companiesTable.allow_zero_production_target) {
      await queryInterface.addColumn("companies", "allow_zero_production_target", {
        type: Sequelize.BOOLEAN,
        allowNull: false,
        defaultValue: false,
      });
    }

    const targetsTable = await queryInterface.describeTable("company_production_targets");
    if (!targetsTable.zero_target_justification) {
      await queryInterface.addColumn("company_production_targets", "zero_target_justification", {
        type: Sequelize.TEXT,
        allowNull: true,
      });
    }
    if (!targetsTable.zero_target_attachments) {
      await queryInterface.addColumn("company_production_targets", "zero_target_attachments", {
        type: Sequelize.JSONB,
        allowNull: true,
        defaultValue: [],
      });
    }
  },

  async down(queryInterface) {
    const reportsTable = await queryInterface.describeTable("company_production_reports");
    if (reportsTable.unlock_reason) {
      await queryInterface.removeColumn("company_production_reports", "unlock_reason");
    }
    if (reportsTable.unlocked_at) {
      await queryInterface.removeColumn("company_production_reports", "unlocked_at");
    }
    if (reportsTable.unlocked_by) {
      await queryInterface.removeColumn("company_production_reports", "unlocked_by");
    }
    if (reportsTable.is_locked) {
      await queryInterface.removeColumn("company_production_reports", "is_locked");
    }

    const companiesTable = await queryInterface.describeTable("companies");
    if (companiesTable.allow_zero_production_target) {
      await queryInterface.removeColumn("companies", "allow_zero_production_target");
    }

    const targetsTable = await queryInterface.describeTable("company_production_targets");
    if (targetsTable.zero_target_attachments) {
      await queryInterface.removeColumn("company_production_targets", "zero_target_attachments");
    }
    if (targetsTable.zero_target_justification) {
      await queryInterface.removeColumn("company_production_targets", "zero_target_justification");
    }
  },
};
