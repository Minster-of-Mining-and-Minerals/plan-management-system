"use strict";

const { Model } = require("sequelize");

module.exports = (sequelize, DataTypes) => {
  class UserCompany extends Model {
    static associate(models) {
      UserCompany.belongsTo(models.User, {
        foreignKey: "user_id",
        as: "user",
      });
      UserCompany.belongsTo(models.Company, {
        foreignKey: "company_id",
        as: "company",
      });
      UserCompany.belongsTo(models.CompanyStructure, {
        foreignKey: "company_structure_id",
        as: "companyStructure",
      });
    }
  }

  UserCompany.init(
    {
      user_company_id: {
        type: DataTypes.UUID,
        defaultValue: DataTypes.UUIDV4,
        primaryKey: true,
      },
      user_id: {
        type: DataTypes.UUID,
        allowNull: false,
      },
      company_id: {
        type: DataTypes.UUID,
        allowNull: false,
      },
      company_structure_id: {
        type: DataTypes.UUID,
        allowNull: true,
      },
      is_primary: {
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
      modelName: "UserCompany",
      tableName: "user_companies",
      timestamps: true,
      createdAt: "created_at",
      updatedAt: "updated_at",
    }
  );

  return UserCompany;
};
