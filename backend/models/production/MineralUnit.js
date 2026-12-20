"use strict";

const { Model } = require("sequelize");

module.exports = (sequelize, DataTypes) => {
  class MineralUnit extends Model {
    static associate(models) {
      MineralUnit.belongsTo(models.Mineral, {
        foreignKey: "mineral_id",
        as: "mineral",
        onDelete: "CASCADE",
      });
      MineralUnit.belongsTo(models.GoldMeasurementUnit, {
        foreignKey: "unit_id",
        as: "unit",
      });
    }
  }

  MineralUnit.init(
    {
      mineral_unit_id: {
        type: DataTypes.UUID,
        defaultValue: DataTypes.UUIDV4,
        primaryKey: true,
      },
      mineral_id: {
        type: DataTypes.UUID,
        allowNull: false,
      },
      unit_id: {
        type: DataTypes.UUID,
        allowNull: false,
      },
      conversion_factor_to_base: {
        type: DataTypes.DECIMAL(18, 6),
        allowNull: false,
        defaultValue: 1,
      },
      is_default_reporting_unit: {
        type: DataTypes.BOOLEAN,
        allowNull: false,
        defaultValue: false,
      },
      is_active: {
        type: DataTypes.BOOLEAN,
        allowNull: false,
        defaultValue: true,
      },
    },
    {
      sequelize,
      modelName: "MineralUnit",
      tableName: "mineral_units",
      timestamps: true,
      createdAt: "created_at",
      updatedAt: "updated_at",
    }
  );

  return MineralUnit;
};
