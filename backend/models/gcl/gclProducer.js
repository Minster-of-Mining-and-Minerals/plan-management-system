"use strict";

const { Model } = require("sequelize");

module.exports = (sequelize, DataTypes) => {
  class GclProducer extends Model {
    static associate(models) {
      GclProducer.hasMany(models.GclStructure, {
        foreignKey: "gcl_producer_id",
        as: "structures",
        onDelete: "CASCADE",
      });
      GclProducer.hasMany(models.User, {
        foreignKey: "gcl_producer_id",
        as: "users",
      });
      GclProducer.hasOne(models.GclProducerBrandingSetting, {
        foreignKey: "gcl_producer_id",
        as: "branding",
        onDelete: "CASCADE",
      });
      GclProducer.hasMany(models.Role, {
        foreignKey: "gcl_producer_id",
        as: "roles",
        onDelete: "CASCADE",
      });
      GclProducer.hasMany(models.PermissionGroup, {
        foreignKey: "gcl_producer_id",
        as: "permissionGroups",
        onDelete: "CASCADE",
      });
      GclProducer.belongsTo(models.Region, {
        foreignKey: "region_id",
        as: "region",
      });
      GclProducer.hasMany(models.GclFacility, {
        foreignKey: "gcl_producer_id",
        as: "facilities",
        onDelete: "CASCADE",
      });
      GclProducer.hasMany(models.GclSite, {
        foreignKey: "gcl_producer_id",
        as: "sites",
      });
      GclProducer.hasMany(models.GclDailyReport, {
        foreignKey: "gcl_producer_id",
        as: "dailyReports",
      });
      GclProducer.hasMany(models.GclProductionAssignment, {
        foreignKey: "gcl_producer_id",
        as: "assignments",
      });
    }
  }

  GclProducer.init(
    {
      producer_id: {
        type: DataTypes.UUID,
        defaultValue: DataTypes.UUIDV4,
        primaryKey: true,
      },
      name: {
        type: DataTypes.STRING(255),
        allowNull: false,
        unique: true,
      },
      code: {
        type: DataTypes.STRING(50),
        allowNull: false,
        unique: true,
      },
      email: {
        type: DataTypes.STRING(255),
        allowNull: true,
      },
      phone_number: {
        type: DataTypes.STRING(50),
        allowNull: true,
      },
      address: {
        type: DataTypes.TEXT,
        allowNull: true,
      },
      region_id: {
        type: DataTypes.UUID,
        allowNull: true,
      },
      location_details: {
        type: DataTypes.TEXT,
        allowNull: true,
      },
      description: {
        type: DataTypes.TEXT,
        allowNull: true,
      },
      logo_path: {
        type: DataTypes.STRING(500),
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
      modelName: "GclProducer",
      tableName: "gcl_producers",
      timestamps: true,
      createdAt: "created_at",
      updatedAt: "updated_at",
      deletedAt: "deleted_at",
      paranoid: true,
    }
  );

  return GclProducer;
};
