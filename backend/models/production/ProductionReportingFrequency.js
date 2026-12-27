"use strict";

const { Model } = require("sequelize");

module.exports = (sequelize, DataTypes) => {
  class ProductionReportingFrequency extends Model {
    static associate(models) {
      ProductionReportingFrequency.hasMany(models.CompanyProductionAssignment, {
        foreignKey: "reporting_frequency_id",
        as: "companyAssignments",
      });
    }
  }

  ProductionReportingFrequency.init(
    {
      frequency_id: {
        type: DataTypes.UUID,
        defaultValue: DataTypes.UUIDV4,
        primaryKey: true,
      },
      code: {
        type: DataTypes.STRING(50),
        allowNull: false,
        unique: true,
      },
      name: {
        type: DataTypes.STRING(100),
        allowNull: false,
      },
      interval_days: {
        type: DataTypes.INTEGER,
        allowNull: true,
      },
      description: {
        type: DataTypes.TEXT,
        allowNull: true,
      },
      calendar_basis: {
        type: DataTypes.STRING(50),
        allowNull: false,
        defaultValue: "gregorian",
      },
      reporting_phase_open_days_before: {
        type: DataTypes.INTEGER,
        allowNull: false,
        defaultValue: 0,
      },
      reporting_phase_close_days_after: {
        type: DataTypes.INTEGER,
        allowNull: false,
        defaultValue: 1,
      },
      allow_grace_period: {
        type: DataTypes.BOOLEAN,
        allowNull: false,
        defaultValue: true,
      },
      phase_description: {
        type: DataTypes.TEXT,
        allowNull: true,
      },
      division_labels_json: {
        type: DataTypes.JSONB,
        allowNull: false,
        defaultValue: [],
      },
      is_active: {
        type: DataTypes.BOOLEAN,
        allowNull: false,
        defaultValue: true,
      },
    },
    {
      sequelize,
      modelName: "ProductionReportingFrequency",
      tableName: "production_reporting_frequencies",
      timestamps: true,
      createdAt: "created_at",
      updatedAt: "updated_at",
    }
  );

  return ProductionReportingFrequency;
};
