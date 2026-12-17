"use strict";

/**
 * Configurable reporting mode per LicenseType:
 * - Adds reporting_mode ('production' | 'document_only') to license_types.
 * - Sets EXPLORATION to 'document_only' while MINING and PROCESSING stay 'production'.
 * - Creates license_document_reports table for document-only license reporting.
 */

const { QueryTypes } = require("sequelize");

module.exports = {
  async up(queryInterface, Sequelize) {
    const t = await queryInterface.sequelize.transaction();
    try {
      const cols = await queryInterface.sequelize.query(
        `SELECT column_name FROM information_schema.columns
          WHERE table_schema = current_schema() AND table_name = 'license_types'`,
        { type: QueryTypes.SELECT, transaction: t }
      );
      if (!cols.some((c) => c.column_name === "reporting_mode")) {
        await queryInterface.addColumn(
          "license_types",
          "reporting_mode",
          {
            type: Sequelize.STRING(30),
            allowNull: false,
            defaultValue: "production",
          },
          { transaction: t }
        );
      }

      await queryInterface.sequelize.query(
        `UPDATE license_types SET reporting_mode = 'document_only' WHERE LOWER(code) LIKE '%explor%'`,
        { transaction: t }
      );

      await queryInterface.createTable(
        "license_document_reports",
        {
          report_id: {
            type: Sequelize.UUID,
            defaultValue: Sequelize.UUIDV4,
            primaryKey: true,
          },
          company_id: {
            type: Sequelize.UUID,
            allowNull: false,
            references: { model: "companies", key: "company_id" },
            onUpdate: "CASCADE",
            onDelete: "CASCADE",
          },
          license_id: {
            type: Sequelize.UUID,
            allowNull: false,
            references: { model: "company_licenses", key: "license_id" },
            onUpdate: "CASCADE",
            onDelete: "CASCADE",
          },
          submitted_by: {
            type: Sequelize.UUID,
            allowNull: true,
            references: { model: "users", key: "user_id" },
            onUpdate: "CASCADE",
            onDelete: "SET NULL",
          },
          reporting_year: {
            type: Sequelize.INTEGER,
            allowNull: true,
          },
          reporting_period_label: {
            type: Sequelize.STRING(120),
            allowNull: true,
          },
          report_date: {
            type: Sequelize.DATEONLY,
            allowNull: false,
          },
          title: {
            type: Sequelize.STRING(255),
            allowNull: false,
          },
          notes: {
            type: Sequelize.TEXT,
            allowNull: true,
          },
          attachments: {
            type: Sequelize.JSONB,
            allowNull: false,
            defaultValue: [],
          },
          status: {
            type: Sequelize.STRING(30),
            allowNull: false,
            defaultValue: "submitted",
          },
          reviewed_by: {
            type: Sequelize.UUID,
            allowNull: true,
            references: { model: "users", key: "user_id" },
            onUpdate: "CASCADE",
            onDelete: "SET NULL",
          },
          reviewed_at: {
            type: Sequelize.DATE,
            allowNull: true,
          },
          review_comment: {
            type: Sequelize.TEXT,
            allowNull: true,
          },
          created_at: {
            type: Sequelize.DATE,
            allowNull: false,
            defaultValue: Sequelize.literal("CURRENT_TIMESTAMP"),
          },
          updated_at: {
            type: Sequelize.DATE,
            allowNull: false,
            defaultValue: Sequelize.literal("CURRENT_TIMESTAMP"),
          },
        },
        { transaction: t }
      );

      await queryInterface.sequelize.query(
        `CREATE INDEX IF NOT EXISTS idx_license_doc_reports_company ON license_document_reports (company_id);
         CREATE INDEX IF NOT EXISTS idx_license_doc_reports_license ON license_document_reports (license_id);`,
        { transaction: t }
      );

      await t.commit();
    } catch (err) {
      await t.rollback();
      throw err;
    }
  },

  async down(queryInterface) {
    const t = await queryInterface.sequelize.transaction();
    try {
      await queryInterface.dropTable("license_document_reports", { transaction: t });
      await queryInterface.removeColumn("license_types", "reporting_mode", { transaction: t });
      await t.commit();
    } catch (err) {
      await t.rollback();
      throw err;
    }
  },
};
