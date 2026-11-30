"use strict";

module.exports = {
  up: async (queryInterface, Sequelize) => {
    // 1. Add reporting phase window columns to production_reporting_frequencies
    await queryInterface.addColumn("production_reporting_frequencies", "reporting_phase_open_days_before", {
      type: Sequelize.INTEGER,
      allowNull: false,
      defaultValue: 0,
      comment: "Number of days before period end date when reporting phase opens"
    });

    await queryInterface.addColumn("production_reporting_frequencies", "reporting_phase_close_days_after", {
      type: Sequelize.INTEGER,
      allowNull: false,
      defaultValue: 1,
      comment: "Number of days after period end date before reporting closes (grace period)"
    });

    await queryInterface.addColumn("production_reporting_frequencies", "allow_grace_period", {
      type: Sequelize.BOOLEAN,
      allowNull: false,
      defaultValue: true,
      comment: "Whether grace period submission is allowed past period end date"
    });

    await queryInterface.addColumn("production_reporting_frequencies", "phase_description", {
      type: Sequelize.TEXT,
      allowNull: true,
      comment: "Optional guidelines or notes regarding this frequency reporting window"
    });

    // 2. Add custom reporting window columns to company_production_assignments
    await queryInterface.addColumn("company_production_assignments", "is_custom_reporting_window", {
      type: Sequelize.BOOLEAN,
      allowNull: false,
      defaultValue: false,
      comment: "Whether this assignment overrides the global frequency reporting window"
    });

    await queryInterface.addColumn("company_production_assignments", "reporting_phase_open_days_before", {
      type: Sequelize.INTEGER,
      allowNull: true,
      comment: "Custom days before period end date when reporting opens"
    });

    await queryInterface.addColumn("company_production_assignments", "reporting_phase_close_days_after", {
      type: Sequelize.INTEGER,
      allowNull: true,
      comment: "Custom days after period end date before reporting closes (grace period)"
    });

    await queryInterface.addColumn("company_production_assignments", "allow_grace_period", {
      type: Sequelize.BOOLEAN,
      allowNull: false,
      defaultValue: true,
      comment: "Whether grace period is allowed for this custom assignment"
    });

    await queryInterface.addColumn("company_production_assignments", "custom_window_notes", {
      type: Sequelize.TEXT,
      allowNull: true,
      comment: "Notes or justification for custom reporting window"
    });

    // 3. Seed baseline defaults into production_reporting_frequencies
    // daily: open 0 days before, close 1 day after
    // weekly: open 2 days before, close 3 days after
    // monthly: open 5 days before, close 5 days after
    // quarterly: open 15 days before, close 15 days after
    // semi_annual: open 20 days before, close 20 days after
    // annual: open 30 days before, close 30 days after
    const frequencyDefaults = [
      { code: "daily", open: 0, close: 1 },
      { code: "weekly", open: 2, close: 3 },
      { code: "monthly", open: 5, close: 5 },
      { code: "quarterly", open: 15, close: 15 },
      { code: "semi_annual", open: 20, close: 20 },
      { code: "annual", open: 30, close: 30 }
    ];

    for (const item of frequencyDefaults) {
      await queryInterface.bulkUpdate(
        "production_reporting_frequencies",
        {
          reporting_phase_open_days_before: item.open,
          reporting_phase_close_days_after: item.close,
          allow_grace_period: true
        },
        { code: item.code }
      );
    }
  },

  down: async (queryInterface) => {
    await queryInterface.removeColumn("company_production_assignments", "custom_window_notes");
    await queryInterface.removeColumn("company_production_assignments", "allow_grace_period");
    await queryInterface.removeColumn("company_production_assignments", "reporting_phase_close_days_after");
    await queryInterface.removeColumn("company_production_assignments", "reporting_phase_open_days_before");
    await queryInterface.removeColumn("company_production_assignments", "is_custom_reporting_window");

    await queryInterface.removeColumn("production_reporting_frequencies", "phase_description");
    await queryInterface.removeColumn("production_reporting_frequencies", "allow_grace_period");
    await queryInterface.removeColumn("production_reporting_frequencies", "reporting_phase_close_days_after");
    await queryInterface.removeColumn("production_reporting_frequencies", "reporting_phase_open_days_before");
  }
};
