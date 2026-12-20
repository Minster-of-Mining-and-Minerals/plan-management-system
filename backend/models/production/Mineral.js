"use strict";

const { Model } = require("sequelize");

/** Configured mineral list that licenses choose from (multi-select). */
module.exports = (sequelize, DataTypes) => {
  class Mineral extends Model {
    static associate(models) {
      Mineral.belongsTo(models.UnitCategory, {
        foreignKey: "unit_category_id",
        as: "unitCategory",
      });
      Mineral.belongsTo(models.GoldMeasurementUnit, {
        foreignKey: "base_unit_id",
        as: "baseUnit",
      });
      Mineral.belongsTo(models.GoldMeasurementUnit, {
        foreignKey: "default_reporting_unit_id",
        as: "defaultReportingUnit",
      });
      Mineral.hasMany(models.MineralUnit, {
        foreignKey: "mineral_id",
        as: "supportedUnits",
        onDelete: "CASCADE",
      });
      Mineral.belongsTo(models.MineralCategory, {
        foreignKey: "mineral_category_id",
        as: "mineralCategory",
      });
      Mineral.belongsToMany(models.LicenseType, {
        through: models.MineralLicenseType,
        foreignKey: "mineral_id",
        otherKey: "license_type_id",
        as: "licenseTypes",
      });
      Mineral.belongsToMany(models.CompanyLicense, {
        through: models.LicenseMineral,
        foreignKey: "mineral_id",
        otherKey: "license_id",
        as: "licenses",
      });
      Mineral.belongsToMany(models.ProductionItem, {
        through: models.ProductionItemMineral,
        foreignKey: "mineral_id",
        otherKey: "production_item_id",
        as: "productionItems",
      });
    }
  }

  Mineral.init(
    {
      mineral_id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
      name: { type: DataTypes.STRING(150), allowNull: false },
      code: { type: DataTypes.STRING(60), allowNull: false },
      mineral_category_id: { type: DataTypes.UUID, allowNull: true },
      category: { type: DataTypes.STRING(100), allowNull: true },
      unit_category_id: { type: DataTypes.UUID, allowNull: true },
      base_unit_id: { type: DataTypes.UUID, allowNull: true },
      default_reporting_unit_id: { type: DataTypes.UUID, allowNull: true },
      legacy_production_item_id: { type: DataTypes.UUID, allowNull: true },
      description: { type: DataTypes.TEXT, allowNull: true },
      is_active: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true },
      created_by: { type: DataTypes.UUID, allowNull: true },
    },
    {
      sequelize,
      modelName: "Mineral",
      tableName: "minerals",
      timestamps: true,
      createdAt: "created_at",
      updatedAt: "updated_at",
    }
  );

  return Mineral;
};
