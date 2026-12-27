"use strict";

const { Model } = require("sequelize");

module.exports = (sequelize, DataTypes) => {
  class GclReportingPlan extends Model {
    static associate(models) {
      GclReportingPlan.hasMany(models.GclProductionAssignment, {
        foreignKey: "plan_id",
        as: "assignments",
      });
      GclReportingPlan.belongsTo(models.User, {
        foreignKey: "created_by",
        as: "creator",
      });
      GclReportingPlan.belongsTo(models.User, {
        foreignKey: "updated_by",
        as: "updater",
      });
    }
  }

  GclReportingPlan.init(
    {
      plan_id: {
        type: DataTypes.UUID,
        defaultValue: DataTypes.UUIDV4,
        primaryKey: true,
      },
      title: { type: DataTypes.STRING(255), allowNull: false },
      description: { type: DataTypes.TEXT, allowNull: true },
      duration_years: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 1 },
      calendar_system: { type: DataTypes.STRING(10), allowNull: false, defaultValue: "GC" },
      start_date: { type: DataTypes.DATEONLY, allowNull: false },
      end_date: { type: DataTypes.DATEONLY, allowNull: false },
      extended_until: { type: DataTypes.DATEONLY, allowNull: true },
      initiated_at: { type: DataTypes.DATE, allowNull: true },
      initiated_by: { type: DataTypes.UUID, allowNull: true },
      closed_at: { type: DataTypes.DATE, allowNull: true },
      closed_by: { type: DataTypes.UUID, allowNull: true },
      status: { type: DataTypes.STRING(50), allowNull: false, defaultValue: "draft" },
      is_active: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true },
      created_by: { type: DataTypes.UUID, allowNull: true },
      updated_by: { type: DataTypes.UUID, allowNull: true },
    },
    {
      sequelize,
      modelName: "GclReportingPlan",
      tableName: "gcl_reporting_plans",
      timestamps: true,
      createdAt: "created_at",
      updatedAt: "updated_at",
      deletedAt: "deleted_at",
      paranoid: true,
    }
  );

  return GclReportingPlan;
};
