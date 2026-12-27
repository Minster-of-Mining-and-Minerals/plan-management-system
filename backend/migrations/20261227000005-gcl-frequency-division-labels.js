"use strict";

module.exports = {
  async up(queryInterface) {
    await queryInterface.sequelize.query(`
      ALTER TABLE public.production_reporting_frequencies
        ADD COLUMN IF NOT EXISTS division_labels_json JSONB NOT NULL DEFAULT '[]'::jsonb;
    `);
  },

  async down(queryInterface) {
    await queryInterface.sequelize.query(`
      ALTER TABLE public.production_reporting_frequencies
        DROP COLUMN IF EXISTS division_labels_json;
    `);
  },
};
