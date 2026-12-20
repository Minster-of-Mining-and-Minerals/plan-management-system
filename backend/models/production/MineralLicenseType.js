"use strict";

const { Model } = require("sequelize");

module.exports = (sequelize, DataTypes) => {
  class MineralLicenseType extends Model {
    static associate(models) {
      MineralLicenseType.belongsTo(models.Mineral, {
        foreignKey: "mineral_id",
        as: "mineral",
        onDelete: "CASCADE",
      });
      MineralLicenseType.belongsTo(models.LicenseType, {
        foreignKey: "license_type_id",
        as: "licenseType",
        onDelete: "CASCADE",
      });
    }
  }

  MineralLicenseType.init(
    {
      mineral_license_type_id: {
        type: DataTypes.UUID,
        defaultValue: DataTypes.UUIDV4,
        primaryKey: true,
      },
      mineral_id: { type: DataTypes.UUID, allowNull: false },
      license_type_id: { type: DataTypes.UUID, allowNull: false },
    },
    {
      sequelize,
      modelName: "MineralLicenseType",
      tableName: "mineral_license_types",
      underscored: true,
      timestamps: true,
    }
  );

  return MineralLicenseType;
};
