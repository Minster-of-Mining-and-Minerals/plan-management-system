"use strict";

const { Model } = require("sequelize");

module.exports = (sequelize, DataTypes) => {
  class GclReportObservation extends Model {
    static associate(models) {
      GclReportObservation.belongsTo(models.GclDailyReport, {
        foreignKey: "report_id",
        as: "report",
      });
      GclReportObservation.belongsTo(models.GclProductionAssignment, {
        foreignKey: "assignment_id",
        as: "assignment",
      });
      GclReportObservation.belongsTo(models.GclProductionItem, {
        foreignKey: "production_item_id",
        as: "productionItem",
      });
      GclReportObservation.belongsTo(models.GoldMeasurementUnit, {
        foreignKey: "source_unit_id",
        as: "sourceUnit",
      });
    }
  }

  GclReportObservation.init(
    {
      observation_id: {
        type: DataTypes.UUID,
        defaultValue: DataTypes.UUIDV4,
        primaryKey: true,
      },
      report_id: { type: DataTypes.UUID, allowNull: false },
      assignment_id: { type: DataTypes.UUID, allowNull: true },
      production_item_id: { type: DataTypes.UUID, allowNull: false },
      value_numeric: { type: DataTypes.DECIMAL(18, 4), allowNull: true },
      data_state: { type: DataTypes.STRING(30), allowNull: false, defaultValue: "numeric" },
      source_unit_id: { type: DataTypes.UUID, allowNull: true },
      converted_values_json: { type: DataTypes.JSONB, allowNull: false, defaultValue: {} },
      entry_method: { type: DataTypes.STRING(30), allowNull: false, defaultValue: "direct" },
      opening_reading: { type: DataTypes.DECIMAL(18, 4), allowNull: true },
      closing_reading: { type: DataTypes.DECIMAL(18, 4), allowNull: true },
      exception_flag: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
      exception_note: { type: DataTypes.TEXT, allowNull: true },
    },
    {
      sequelize,
      modelName: "GclReportObservation",
      tableName: "gcl_report_observations",
      timestamps: true,
      createdAt: "created_at",
      updatedAt: "updated_at",
    }
  );

  return GclReportObservation;
};
