"use strict";

const { Model } = require("sequelize");

module.exports = (sequelize, DataTypes) => {
  class GclSite extends Model {
    static associate(models) {
      GclSite.belongsTo(models.GclProducer, {
        foreignKey: "gcl_producer_id",
        as: "gclProducer",
      });
      GclSite.hasMany(models.GclFacility, {
        foreignKey: "site_id",
        as: "facilities",
        onDelete: "CASCADE",
      });
      GclSite.hasMany(models.GclDailyReport, {
        foreignKey: "site_id",
        as: "dailyReports",
      });
    }
  }

  GclSite.init(
    {
      site_id: {
        type: DataTypes.UUID,
        defaultValue: DataTypes.UUIDV4,
        primaryKey: true,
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
      region: {
        type: DataTypes.STRING(100),
        allowNull: true,
        defaultValue: "Somali",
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
      modelName: "GclSite",
      tableName: "gcl_sites",
      timestamps: true,
      createdAt: "created_at",
      updatedAt: "updated_at",
      deletedAt: "deleted_at",
      paranoid: true,
    }
  );

  return GclSite;
};
