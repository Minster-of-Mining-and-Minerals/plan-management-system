"use strict";

const { randomUUID } = require("crypto");

module.exports = {
  async up(queryInterface) {
    await queryInterface.sequelize.transaction(async (transaction) => {
      await queryInterface.sequelize.query(
        `
        CREATE TABLE IF NOT EXISTS company_reporting_plans (
          plan_id UUID PRIMARY KEY,
          title VARCHAR(255) NOT NULL,
          description TEXT,
          duration_years INTEGER NOT NULL DEFAULT 1,
          calendar_system VARCHAR(10) NOT NULL DEFAULT 'EC',
          start_date DATE NOT NULL,
          end_date DATE NOT NULL,
          status VARCHAR(50) NOT NULL DEFAULT 'active',
          is_active BOOLEAN NOT NULL DEFAULT true,
          created_by UUID,
          updated_by UUID,
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          deleted_at TIMESTAMPTZ
        );
        `,
        { transaction }
      );

      await queryInterface.sequelize.query(
        `
        ALTER TABLE company_production_assignments
        ADD COLUMN IF NOT EXISTS plan_id UUID REFERENCES company_reporting_plans(plan_id) ON UPDATE CASCADE ON DELETE SET NULL;
        `,
        { transaction }
      );

      await queryInterface.sequelize.query(
        `
        CREATE INDEX IF NOT EXISTS idx_company_prod_assignments_plan_id
        ON company_production_assignments(plan_id);
        `,
        { transaction }
      );

      const title = "2019 YEAR COMPANIES PRODUCTION REPORT";
      const [existing] = await queryInterface.sequelize.query(
        `SELECT plan_id FROM company_reporting_plans WHERE title = :title AND deleted_at IS NULL LIMIT 1`,
        { replacements: { title }, transaction }
      );

      let planId;
      if (existing.length > 0) {
        planId = existing[0].plan_id;
      } else {
        planId = randomUUID();
        await queryInterface.sequelize.query(
          `
          INSERT INTO company_reporting_plans (
            plan_id, title, description, duration_years, calendar_system,
            start_date, end_date, status, is_active, created_at, updated_at
          )
          VALUES (
            :planId, :title,
            'Annual company production reporting plan for Ethiopian Fiscal Year 2019 (EC: Hamle 1, 2018 - Sene 30, 2019)',
            1, 'EC', '2026-07-08', '2027-07-07', 'active', true, NOW(), NOW()
          )
          `,
          { replacements: { planId, title }, transaction }
        );
      }

      await queryInterface.sequelize.query(
        `
        UPDATE company_production_assignments
        SET plan_id = :planId
        WHERE plan_id IS NULL
        `,
        { replacements: { planId }, transaction }
      );
    });
  },

  async down(queryInterface) {
    await queryInterface.sequelize.transaction(async (transaction) => {
      await queryInterface.sequelize.query(
        `ALTER TABLE company_production_assignments DROP COLUMN IF EXISTS plan_id;`,
        { transaction }
      );
      await queryInterface.sequelize.query(
        `DROP TABLE IF EXISTS company_reporting_plans;`,
        { transaction }
      );
    });
  },
};
