"use strict";

module.exports = {
  async up(queryInterface, Sequelize) {
    // 1. Create national_reporting_plans table
    await queryInterface.createTable("national_reporting_plans", {
      plan_id: {
        type: Sequelize.UUID,
        defaultValue: Sequelize.literal("gen_random_uuid()"),
        primaryKey: true,
      },
      title: {
        type: Sequelize.STRING(255),
        allowNull: false,
      },
      description: {
        type: Sequelize.TEXT,
        allowNull: true,
      },
      duration_years: {
        type: Sequelize.INTEGER,
        allowNull: false,
        defaultValue: 1,
      },
      calendar_system: {
        type: Sequelize.STRING(10),
        allowNull: false,
        defaultValue: "EC",
      },
      start_date: {
        type: Sequelize.DATEONLY,
        allowNull: false,
      },
      end_date: {
        type: Sequelize.DATEONLY,
        allowNull: false,
      },
      status: {
        type: Sequelize.STRING(50),
        allowNull: false,
        defaultValue: "draft",
      },
      is_active: {
        type: Sequelize.BOOLEAN,
        allowNull: false,
        defaultValue: true,
      },
      created_by: {
        type: Sequelize.UUID,
        allowNull: true,
        references: { model: "users", key: "user_id" },
        onDelete: "SET NULL",
      },
      updated_by: {
        type: Sequelize.UUID,
        allowNull: true,
        references: { model: "users", key: "user_id" },
        onDelete: "SET NULL",
      },
      created_at: {
        type: Sequelize.DATE,
        allowNull: false,
        defaultValue: Sequelize.literal("NOW()"),
      },
      updated_at: {
        type: Sequelize.DATE,
        allowNull: false,
        defaultValue: Sequelize.literal("NOW()"),
      },
      deleted_at: {
        type: Sequelize.DATE,
        allowNull: true,
      },
    });

    // 2. Add plan_id to national_reporting_requirements
    await queryInterface.addColumn("national_reporting_requirements", "plan_id", {
      type: Sequelize.UUID,
      allowNull: true,
      references: { model: "national_reporting_plans", key: "plan_id" },
      onDelete: "CASCADE",
    });

    await queryInterface.addIndex("national_reporting_requirements", ["plan_id"], {
      name: "idx_nr_requirements_plan_id",
    });

    // 3. Seed Master Plan for already assigned 2019 EC Regional Plan
    const masterPlanId = "b1000000-0000-4000-8000-000000000001";
    await queryInterface.bulkInsert("national_reporting_plans", [
      {
        plan_id: masterPlanId,
        title: "2019 BUDGET  YEAR SUMMARY REGIONAL PLAN",
        description: "2019 Budget Year National Reporting Master Plan for Regional KPI Oversight (Hamle 01 - Sene 30 EC)",
        duration_years: 1,
        calendar_system: "EC",
        start_date: "2026-07-08",
        end_date: "2027-07-07",
        status: "active",
        is_active: true,
        created_at: new Date(),
        updated_at: new Date(),
      },
    ]);

    // 4. Backfill all existing national reporting requirements under this master plan
    await queryInterface.sequelize.query(`
      UPDATE national_reporting_requirements
      SET plan_id = '${masterPlanId}'
      WHERE plan_id IS NULL;
    `);
  },

  async down(queryInterface, Sequelize) {
    await queryInterface.removeIndex("national_reporting_requirements", "idx_nr_requirements_plan_id");
    await queryInterface.removeColumn("national_reporting_requirements", "plan_id");
    await queryInterface.dropTable("national_reporting_plans");
  },
};
