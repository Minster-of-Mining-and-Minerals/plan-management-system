"use strict";

const { Model } = require("sequelize");

module.exports = (sequelize, DataTypes) => {
  class ProductionItemMineral extends Model {}

  ProductionItemMineral.init(
    {
      production_item_id: { type: DataTypes.UUID, primaryKey: true },
      mineral_id: { type: DataTypes.UUID, primaryKey: true },
    },
    {
      sequelize,
      modelName: "ProductionItemMineral",
      tableName: "production_item_minerals",
      timestamps: true,
      createdAt: "created_at",
      updatedAt: false,
    }
  );

  return ProductionItemMineral;
};
