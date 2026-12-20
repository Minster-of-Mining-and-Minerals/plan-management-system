"use strict";

module.exports = {
  async up(queryInterface) {
    await queryInterface.sequelize.query(
      `DROP INDEX IF EXISTS uq_comp_prod_rep_date;`
    );
    await queryInterface.sequelize.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS uq_comp_prod_rep_date
       ON company_production_reports (company_id, production_item_id, report_date, version_number)
       WHERE deleted_at IS NULL;`
    );
  },

  async down(queryInterface) {
    await queryInterface.sequelize.query(
      `DROP INDEX IF EXISTS uq_comp_prod_rep_date;`
    );
    await queryInterface.sequelize.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS uq_comp_prod_rep_date
       ON company_production_reports (company_id, production_item_id, report_date)
       WHERE deleted_at IS NULL;`
    );
  },
};
