"use strict";

/**
 * Adds approved-snapshot columns to `short_term_period_reports` so that when
 * a previously approved report is updated (e.g., after reopening a past period),
 * its last approved values continue aggregating until the update is re-approved.
 */
module.exports = {
  async up(queryInterface) {
    await queryInterface.sequelize.transaction(async (transaction) => {
      await queryInterface.sequelize.query(
        `
        ALTER TABLE short_term_period_reports
        ADD COLUMN IF NOT EXISTS has_approved_snapshot BOOLEAN NOT NULL DEFAULT false,
        ADD COLUMN IF NOT EXISTS approved_submission_type VARCHAR(30),
        ADD COLUMN IF NOT EXISTS approved_reported_actual DOUBLE PRECISION,
        ADD COLUMN IF NOT EXISTS approved_achievement_percent DOUBLE PRECISION;
        `,
        { transaction }
      );

      await queryInterface.sequelize.query(
        `
        UPDATE short_term_period_reports
        SET has_approved_snapshot = true,
            approved_submission_type = submission_type,
            approved_reported_actual = reported_actual,
            approved_achievement_percent = achievement_percent
        WHERE review_status = 'approved'
          AND has_approved_snapshot = false;
        `,
        { transaction }
      );
    });
  },

  async down() {
    // Non-destructive rollback intentionally omitted
  },
};
