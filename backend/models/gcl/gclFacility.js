"use strict";

const { Model } = require("sequelize");

module.exports = (sequelize, DataTypes) => {
  class GclFacility extends Model {
    static associate(models) {
      GclFacility.belongsTo(models.GclSite, {
        foreignKey: "site_id",
        as: "site",
      });
      GclFacility.belongsTo(models.GclProducer, {
        foreignKey: "gcl_producer_id",
        as: "gclProducer",
      });
      GclFacility.hasMany(models.GclDailyReport, {
        foreignKey: "facility_id",
        as: "dailyReports",
      });
    }
  }

  GclFacility.init(
    {
      facility_id: {
        type: DataTypes.UUID,
        defaultValue: DataTypes.UUIDV4,
        primaryKey: true,
      },
      site_id: {
        type: DataTypes.UUID,
        allowNull: false,
      },
      gcl_producer_id: {
        type: DataTypes.UUID,
        allowNull: true,
      },
      name: {
        type: DataTypes.STRING(150),
        allowNull: false,
      },
      code: {
        type: DataTypes.STRING(50),
        allowNull: false,
        unique: true,
      },
      facility_type: {
        type: DataTypes.STRING(80),
        allowNull: false,
        defaultValue: "lng_plant",
      },
      description: {
        type: DataTypes.TEXT,
        allowNull: true,
      },
      is_active: {
        type: DataTypes.BOOLEAN,
        allowNull: false,
        defaultValue: true,
      },
    },
    {
      sequelize,
      modelName: "GclFacility",
      tableName: "gcl_facilities",
      timestamps: true,
      createdAt: "created_at",
      updatedAt: "updated_at",
      deletedAt: "deleted_at",
      paranoid: true,
    }
  );

  return GclFacility;
};
