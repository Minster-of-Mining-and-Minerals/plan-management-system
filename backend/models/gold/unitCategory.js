"use strict";

const { Model } = require("sequelize");

module.exports = (sequelize, DataTypes) => {
  class UnitCategory extends Model {
    static associate(models) {
      UnitCategory.hasMany(models.GoldMeasurementUnit, {
        foreignKey: "unit_category_id",
        as: "units",
      });
      UnitCategory.hasMany(models.Mineral, {
        foreignKey: "unit_category_id",
        as: "minerals",
      });
    }
  }

  UnitCategory.init(
    {
      unit_category_id: {
        type: DataTypes.UUID,
        defaultValue: DataTypes.UUIDV4,
        primaryKey: true,
      },
      name: {
        type: DataTypes.STRING(100),
        allowNull: false,
        unique: true,
      },
      code: {
        type: DataTypes.STRING(50),
        allowNull: false,
        unique: true,
      },
      description: {
        type: DataTypes.TEXT,
        allowNull: true,
      },
      is_system_default: {
        type: DataTypes.BOOLEAN,
        allowNull: false,
        defaultValue: false,
      },
      assigned_operations: {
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
      modelName: "UnitCategory",
      tableName: "unit_categories",
      timestamps: true,
      createdAt: "created_at",
      updatedAt: "updated_at",
    }
  );

  return UnitCategory;
};
