"use strict";

/**
 * Clears the stale baseline `reporting_phase_override` stamped by
 * `reconfigure-national-assignments-ec.js` so standard assignments inherit from
 * the global `national_reporting_period_configs` matrix (e.g. 10-day grace window).
 */
module.exports = {
  async up(queryInterface) {
    await queryInterface.sequelize.query(`
      UPDATE national_reporting_assignments
      SET reporting_phase_override = NULL,
          updated_at = NOW()
      WHERE reporting_phase_override->>'phase_description' =
        'Ethiopian Calendar (-5 days before month end to +5 days into next month)'
    `);
  },

  async down() {
    // No-op: do not re-stamp stale 5-day overrides over global period config.
  },
};
