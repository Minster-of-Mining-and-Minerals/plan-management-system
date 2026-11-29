"use strict";

module.exports = {
  async up(queryInterface, Sequelize) {
    // 1. Any KPI with 'በመቶኛ' in unit -> evaluation_mode = 'percentage'
    await queryInterface.sequelize.query(`
      UPDATE short_term_kpis
      SET evaluation_mode = 'percentage'
      WHERE unit LIKE '%በመቶኛ%';
    `);

    // 2. Any KPI without 'በመቶኛ' (including 'በቁጥር', 'ቁጥር', and other descriptive text) -> evaluation_mode = 'number'
    await queryInterface.sequelize.query(`
      UPDATE short_term_kpis
      SET evaluation_mode = 'number'
      WHERE unit NOT LIKE '%በመቶኛ%' OR unit IS NULL;
    `);
  },

  async down(queryInterface, Sequelize) {
    // No revert needed
  },
};
