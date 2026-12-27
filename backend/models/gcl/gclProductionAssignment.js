"use strict";

const { Model } = require("sequelize");

module.exports = (sequelize, DataTypes) => {
  class GclProductionAssignment extends Model {
    static associate(models) {
      GclProductionAssignment.belongsTo(models.GclReportingPlan, {
        foreignKey: "plan_id",
        as: "plan",
      });
      GclProductionAssignment.belongsTo(models.GclProducer, {
        foreignKey: "gcl_producer_id",
        as: "gclProducer",
      });
      GclProductionAssignment.belongsTo(models.GclFacility, {
        foreignKey: "facility_id",
        as: "facility",
      });
      GclProductionAssignment.belongsTo(models.GclProductionItem, {
        foreignKey: "production_item_id",
        as: "productionItem",
      });
      GclProductionAssignment.belongsTo(models.ProductionReportingFrequency, {
        foreignKey: "reporting_frequency_id",
        as: "reportingFrequency",
      });
      GclProductionAssignment.belongsTo(models.GoldMeasurementUnit, {
        foreignKey: "default_unit_id",
        as: "defaultUnit",
      });
      GclProductionAssignment.hasMany(models.GclPeriodOpening, {
        foreignKey: "assignment_id",
        as: "periodOpenings",
        onDelete: "CASCADE",
      });
      GclProductionAssignment.hasMany(models.GclDailyReport, {
        foreignKey: "assignment_id",
        as: "reports",
      });
    }
  }

  GclProductionAssignment.init(
    {
      assignment_id: {
        type: DataTypes.UUID,
        defaultValue: DataTypes.UUIDV4,
        primaryKey: true,
      },
      plan_id: { type: DataTypes.UUID, allowNull: false },
      gcl_producer_id: { type: DataTypes.UUID, allowNull: false },
      facility_id: { type: DataTypes.UUID, allowNull: true },
      production_item_id: { type: DataTypes.UUID, allowNull: false },
      reporting_frequency_id: { type: DataTypes.UUID, allowNull: false },
      default_unit_id: { type: DataTypes.UUID, allowNull: true },
      requires_target: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
      operational_day_start_hour: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 8 },
      operational_timezone: { type: DataTypes.STRING(80), allowNull: false, defaultValue: "Africa/Addis_Ababa" },
      notes: { type: DataTypes.TEXT, allowNull: true },
      is_active: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true },
      created_by: { type: DataTypes.UUID, allowNull: true },
    },
    {
      sequelize,
      modelName: "GclProductionAssignment",
      tableName: "gcl_production_assignments",
      timestamps: true,
      createdAt: "created_at",
      updatedAt: "updated_at",
      deletedAt: "deleted_at",
      paranoid: true,
    }
  );

  return GclProductionAssignment;
};
