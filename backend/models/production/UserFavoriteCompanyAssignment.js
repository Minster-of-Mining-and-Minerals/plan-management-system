"use strict";

const { Model } = require("sequelize");

module.exports = (sequelize, DataTypes) => {
  class UserFavoriteCompanyAssignment extends Model {
    static associate(models) {
      UserFavoriteCompanyAssignment.belongsTo(models.User, {
        foreignKey: "user_id",
        as: "user",
      });
      UserFavoriteCompanyAssignment.belongsTo(models.CompanyProductionAssignment, {
        foreignKey: "assignment_id",
        as: "assignment",
      });
    }
  }

  UserFavoriteCompanyAssignment.init(
    {
      favorite_id: {
        type: DataTypes.UUID,
        defaultValue: DataTypes.UUIDV4,
        primaryKey: true,
      },
      user_id: {
        type: DataTypes.UUID,
        allowNull: false,
      },
      assignment_id: {
        type: DataTypes.UUID,
        allowNull: false,
      },
    },
    {
      sequelize,
      modelName: "UserFavoriteCompanyAssignment",
      tableName: "user_favorite_company_assignments",
      timestamps: true,
      updatedAt: false,
      createdAt: "created_at",
      underscored: true,
    }
  );

  return UserFavoriteCompanyAssignment;
};
