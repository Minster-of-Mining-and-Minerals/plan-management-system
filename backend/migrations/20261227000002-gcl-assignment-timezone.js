"use strict";

module.exports = {
  async up(queryInterface) {
    await queryInterface.sequelize.query(`
      ALTER TABLE public.gcl_production_assignments
        ADD COLUMN IF NOT EXISTS operational_timezone VARCHAR(80) NOT NULL DEFAULT 'Africa/Addis_Ababa';
    `);
  },

  async down(queryInterface) {
    await queryInterface.sequelize.query(`
      ALTER TABLE public.gcl_production_assignments
        DROP COLUMN IF EXISTS operational_timezone;
    `);
  },
};
