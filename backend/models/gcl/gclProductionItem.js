"use strict";

const { Model } = require("sequelize");

module.exports = (sequelize, DataTypes) => {
  class GclProductionItem extends Model {
    static associate(models) {
      GclProductionItem.belongsTo(models.GoldMeasurementUnit, {
        foreignKey: "primary_unit_id",
        as: "primaryUnit",
      });
      GclProductionItem.hasMany(models.GclProductionAssignment, {
        foreignKey: "production_item_id",
        as: "assignments",
      });
    }
  }

  GclProductionItem.init(
    {
      item_id: {
        type: DataTypes.UUID,
        defaultValue: DataTypes.UUIDV4,
        primaryKey: true,
      },
      code: { type: DataTypes.STRING(80), allowNull: false, unique: true },
      name: { type: DataTypes.STRING(255), allowNull: false },
      category: { type: DataTypes.STRING(80), allowNull: false, defaultValue: "gas_production" },
      primary_unit_id: { type: DataTypes.UUID, allowNull: true },
      aggregation_type: { type: DataTypes.STRING(40), allowNull: false, defaultValue: "sum" },
      allow_negative: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
      allow_status_values: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
      conversion_rules_json: { type: DataTypes.JSONB, allowNull: false, defaultValue: [] },
      sort_order: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
      description: { type: DataTypes.TEXT, allowNull: true },
      is_active: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true },
    },
    {
      sequelize,
      modelName: "GclProductionItem",
      tableName: "gcl_production_items",
      timestamps: true,
      createdAt: "created_at",
      updatedAt: "updated_at",
      deletedAt: "deleted_at",
      paranoid: true,
    }
  );

  return GclProductionItem;
};
