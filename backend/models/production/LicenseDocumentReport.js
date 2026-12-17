"use strict";

const { Model } = require("sequelize");

module.exports = (sequelize, DataTypes) => {
  class LicenseDocumentReport extends Model {
    static associate(models) {
      LicenseDocumentReport.belongsTo(models.Company, {
        foreignKey: "company_id",
        as: "company",
      });
      LicenseDocumentReport.belongsTo(models.CompanyLicense, {
        foreignKey: "license_id",
        as: "license",
      });
      LicenseDocumentReport.belongsTo(models.CompanyProductionAssignment, {
        foreignKey: "assignment_id",
        as: "assignment",
      });
      LicenseDocumentReport.belongsTo(models.User, {
        foreignKey: "submitted_by",
        as: "submitter",
      });
      LicenseDocumentReport.belongsTo(models.User, {
        foreignKey: "reviewed_by",
        as: "reviewer",
      });
    }
  }

  LicenseDocumentReport.init(
    {
      report_id: {
        type: DataTypes.UUID,
        defaultValue: DataTypes.UUIDV4,
        primaryKey: true,
      },
      company_id: {
        type: DataTypes.UUID,
        allowNull: false,
      },
      license_id: {
        type: DataTypes.UUID,
        allowNull: false,
      },
      assignment_id: {
        type: DataTypes.UUID,
        allowNull: true,
      },
      submitted_by: {
        type: DataTypes.UUID,
        allowNull: true,
      },
      reporting_year: {
        type: DataTypes.INTEGER,
        allowNull: true,
      },
      reporting_period_label: {
        type: DataTypes.STRING(120),
        allowNull: true,
      },
      report_date: {
        type: DataTypes.DATEONLY,
        allowNull: false,
      },
      title: {
        type: DataTypes.STRING(255),
        allowNull: false,
      },
      notes: {
        type: DataTypes.TEXT,
        allowNull: true,
      },
      attachments: {
        type: DataTypes.JSONB,
        allowNull: false,
        defaultValue: [],
      },
      status: {
        type: DataTypes.STRING(30),
        allowNull: false,
        defaultValue: "submitted",
      },
      reviewed_by: {
        type: DataTypes.UUID,
        allowNull: true,
      },
      reviewed_at: {
        type: DataTypes.DATE,
        allowNull: true,
      },
      review_comment: {
        type: DataTypes.TEXT,
        allowNull: true,
      },
    },
    {
      sequelize,
      modelName: "LicenseDocumentReport",
      tableName: "license_document_reports",
      underscored: true,
      timestamps: true,
      createdAt: "created_at",
      updatedAt: "updated_at",
    }
  );

  return LicenseDocumentReport;
};
