"use strict";

module.exports = {
  async up(queryInterface, Sequelize) {
    const targetPlanId = "476e2690-d7c0-4bcf-84bc-9b9fb72ed8da";
    const defaultConfId = "c1000000-0000-4000-8000-000000000001";

    // 1. Sync seeded short-term plan to exact 90-day inclusive range:
    // Hidar 1, 2019 EC (2026-11-10) to Tir 30, 2019 EC (2027-02-07) = 90 days (3 Ethiopian months: Hidar, Tahsas, Tir)
    await queryInterface.bulkUpdate(
      "short_term_plans",
      {
        start_date: "2026-11-10",
        end_date: "2027-02-07",
        duration_days: 90,
        duration_months: 3,
        updated_at: new Date(),
      },
      {
        short_term_plan_id: targetPlanId,
      }
    );

    // 2. Sync default configuration to 90 days
    await queryInterface.bulkUpdate(
      "short_term_plan_configurations",
      {
        title: "የ90 ቀን (3 ወር) ዕቅድ መደበኛ ውቅር (90-Day / 3-Month Standard Action Plan Configuration)",
        duration_days: 90,
        updated_at: new Date(),
      },
      {
        configuration_id: defaultConfId,
      }
    );
  },

  async down(queryInterface, Sequelize) {
    // Revert if needed
  },
};
