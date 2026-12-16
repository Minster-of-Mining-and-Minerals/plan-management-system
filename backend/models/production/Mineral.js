"use strict";

const { Model } = require("sequelize");

/** Configured mineral list that licenses choose from (multi-select). */
module.exports = (sequelize, DataTypes) => {
  class Mineral extends Model {
    static associate(models) {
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
      category: { type: DataTypes.STRING(100), allowNull: true },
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
