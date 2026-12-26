"use strict";

const { Model } = require("sequelize");

module.exports = (sequelize, DataTypes) => {
  class GclStructure extends Model {
    static associate(models) {
      GclStructure.belongsTo(models.GclProducer, {
        foreignKey: "gcl_producer_id",
        as: "gclProducer",
      });
      GclStructure.belongsTo(models.GclStructure, {
        foreignKey: "parent_id",
        as: "parent",
      });
      GclStructure.hasMany(models.GclStructure, {
        foreignKey: "parent_id",
        as: "children",
      });
      GclStructure.hasMany(models.User, {
        foreignKey: "gcl_structure_id",
        as: "users",
      });
    }
  }

  GclStructure.init(
    {
      gcl_structure_id: {
        type: DataTypes.UUID,
        defaultValue: DataTypes.UUIDV4,
        primaryKey: true,
      },
      gcl_producer_id: {
        type: DataTypes.UUID,
        allowNull: false,
      },
      parent_id: {
        type: DataTypes.UUID,
        allowNull: true,
      },
      name: {
        type: DataTypes.STRING(255),
        allowNull: false,
      },
      code: {
        type: DataTypes.STRING(50),
        allowNull: true,
      },
      level: {
        type: DataTypes.INTEGER,
        allowNull: false,
        defaultValue: 1,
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
      modelName: "GclStructure",
      tableName: "gcl_structures",
      timestamps: true,
      createdAt: "created_at",
      updatedAt: "updated_at",
      deletedAt: "deleted_at",
      paranoid: true,
    }
  );

  return GclStructure;
};
