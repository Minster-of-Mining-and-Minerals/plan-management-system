"use strict";

const { Model } = require("sequelize");

module.exports = (sequelize, DataTypes) => {
  class GclDailyReport extends Model {
    static associate(models) {
      GclDailyReport.belongsTo(models.GclProducer, {
        foreignKey: "gcl_producer_id",
        as: "gclProducer",
      });
      GclDailyReport.belongsTo(models.GclSite, {
        foreignKey: "site_id",
        as: "site",
      });
      GclDailyReport.belongsTo(models.GclFacility, {
        foreignKey: "facility_id",
        as: "facility",
      });
      GclDailyReport.belongsTo(models.User, {
        foreignKey: "submitted_by",
        as: "submitter",
      });
      GclDailyReport.belongsTo(models.User, {
        foreignKey: "reviewed_by",
        as: "reviewer",
      });
      GclDailyReport.belongsTo(models.User, {
        foreignKey: "created_by",
        as: "creator",
      });
      GclDailyReport.belongsTo(models.GclReportingPlan, {
        foreignKey: "plan_id",
        as: "plan",
      });
      GclDailyReport.belongsTo(models.GclProductionAssignment, {
        foreignKey: "assignment_id",
        as: "assignment",
      });
      GclDailyReport.belongsTo(models.ProductionReportingFrequency, {
        foreignKey: "reporting_frequency_id",
        as: "reportingFrequency",
      });
      GclDailyReport.hasMany(models.GclReportObservation, {
        foreignKey: "report_id",
        as: "observations",
        onDelete: "CASCADE",
      });
    }
  }

  GclDailyReport.init(
    {
      report_id: {
        type: DataTypes.UUID,
        defaultValue: DataTypes.UUIDV4,
        primaryKey: true,
      },
      gcl_producer_id: { type: DataTypes.UUID, allowNull: true },
      site_id: { type: DataTypes.UUID, allowNull: true },
      facility_id: { type: DataTypes.UUID, allowNull: true },
      report_date: { type: DataTypes.DATEONLY, allowNull: false },
      operational_window_start: { type: DataTypes.DATE, allowNull: true },
      operational_window_end: { type: DataTypes.DATE, allowNull: true },
      entry_location: { type: DataTypes.STRING(50), allowNull: true, defaultValue: "addis_ababa" },
      source_sender: { type: DataTypes.STRING(255), allowNull: true },
      source_subject: { type: DataTypes.STRING(500), allowNull: true },
      source_received_at: { type: DataTypes.DATE, allowNull: true },
      source_file_name: { type: DataTypes.STRING(255), allowNull: true },
      source_file_path: { type: DataTypes.STRING(500), allowNull: true },
      attachments_json: { type: DataTypes.JSONB, allowNull: false, defaultValue: [] },
      wellhead_gas_m3: { type: DataTypes.DECIMAL(18, 4), allowNull: true },
      gas_lng_plant_m3: { type: DataTypes.DECIMAL(18, 4), allowNull: true },
      gas_crypto_mining_m3: { type: DataTypes.DECIMAL(18, 4), allowNull: true },
      gas_camp_m3: { type: DataTypes.DECIMAL(18, 4), allowNull: true },
      gas_other_m3: { type: DataTypes.DECIMAL(18, 4), allowNull: true },
      lng_produced_ton: { type: DataTypes.DECIMAL(18, 4), allowNull: true },
      lng_weighing_ton: { type: DataTypes.DECIMAL(18, 4), allowNull: true },
      lng_camp_generator_ton: { type: DataTypes.DECIMAL(18, 4), allowNull: true },
      lng_camp_kitchen_ton: { type: DataTypes.DECIMAL(18, 4), allowNull: true },
      lng_delivered_tank_ton: { type: DataTypes.DECIMAL(18, 4), allowNull: true },
      lng_delivered_truck_engine_ton: { type: DataTypes.DECIMAL(18, 4), allowNull: true },
      lng_inventory_closing_ton: { type: DataTypes.DECIMAL(18, 4), allowNull: true },
      tank_platform_count: { type: DataTypes.INTEGER, allowNull: true },
      tanker_filling_ton: { type: DataTypes.DECIMAL(18, 4), allowNull: true },
      tank_truck_count: { type: DataTypes.INTEGER, allowNull: true },
      heavy_hydrocarbon_bbl: { type: DataTypes.DECIMAL(18, 4), allowNull: true },
      condensate_produced_ton: { type: DataTypes.DECIMAL(18, 4), allowNull: true },
      condensate_weighing_ton: { type: DataTypes.DECIMAL(18, 4), allowNull: true },
      condensate_delivered_ton: { type: DataTypes.DECIMAL(18, 4), allowNull: true },
      condensate_inventory_closing_ton: { type: DataTypes.DECIMAL(18, 4), allowNull: true },
      plant_status: { type: DataTypes.STRING(40), allowNull: true, defaultValue: "operating" },
      operating_hours: { type: DataTypes.DECIMAL(6, 2), allowNull: true },
      downtime_hours: { type: DataTypes.DECIMAL(6, 2), allowNull: true },
      availability_pct: { type: DataTypes.DECIMAL(6, 2), allowNull: true },
      highlights_remarks: { type: DataTypes.TEXT, allowNull: true },
      observations_json: { type: DataTypes.JSONB, allowNull: false, defaultValue: {} },
      status: { type: DataTypes.STRING(30), allowNull: false, defaultValue: "draft" },
      submitted_by: { type: DataTypes.UUID, allowNull: true },
      submitted_at: { type: DataTypes.DATE, allowNull: true },
      reviewed_by: { type: DataTypes.UUID, allowNull: true },
      reviewed_at: { type: DataTypes.DATE, allowNull: true },
      review_comments: { type: DataTypes.TEXT, allowNull: true },
      revision_number: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 1 },
      created_by: { type: DataTypes.UUID, allowNull: true },
      plan_id: { type: DataTypes.UUID, allowNull: true },
      assignment_id: { type: DataTypes.UUID, allowNull: true },
      reporting_frequency_id: { type: DataTypes.UUID, allowNull: true },
      period_key: { type: DataTypes.STRING(40), allowNull: true },
      period_start_date: { type: DataTypes.DATEONLY, allowNull: true },
      period_end_date: { type: DataTypes.DATEONLY, allowNull: true },
      locked_at: { type: DataTypes.DATE, allowNull: true },
    },
    {
      sequelize,
      modelName: "GclDailyReport",
      tableName: "gcl_daily_reports",
      timestamps: true,
      createdAt: "created_at",
      updatedAt: "updated_at",
      deletedAt: "deleted_at",
      paranoid: true,
    }
  );

  return GclDailyReport;
};
