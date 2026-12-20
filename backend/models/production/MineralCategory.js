"use strict";

const { Model } = require("sequelize");

module.exports = (sequelize, DataTypes) => {
  class MineralCategory extends Model {
    static associate(models) {
      MineralCategory.hasMany(models.Mineral, {
        foreignKey: "mineral_category_id",
        as: "minerals",
      });
    }
  }

  MineralCategory.init(
    {
      mineral_category_id: {
        type: DataTypes.UUID,
        defaultValue: DataTypes.UUIDV4,
        primaryKey: true,
      },
      name: { type: DataTypes.STRING(120), allowNull: false, unique: true },
      code: { type: DataTypes.STRING(60), allowNull: false, unique: true },
      description: { type: DataTypes.TEXT, allowNull: true },
      is_active: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true },
      created_by: { type: DataTypes.UUID, allowNull: true },
    },
    {
      sequelize,
      modelName: "MineralCategory",
      tableName: "mineral_categories",
      underscored: true,
      timestamps: true,
      paranoid: true,
    }
  );

  return MineralCategory;
};
