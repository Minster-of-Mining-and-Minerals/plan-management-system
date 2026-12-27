// models/user.js
"use strict";
const { Model } = require("sequelize");

module.exports = (sequelize, DataTypes) => {
  class User extends Model {
    static associate(models) {

      User.belongsToMany(models.Role, {
        through: models.UserRoles,
        foreignKey: "user_id",
        otherKey: "role_id",
        as: "roles",
      });

      User.belongsToMany(models.PermissionGroup, {
        through: models.UserPermissionGroup,
        foreignKey: "user_id",
        otherKey: "permission_group_id",
        as: "permissionGroups",
      });

      User.belongsTo(models.GovernmentStructure, {
        foreignKey: "government_structure_id",
        as: "governmentStructure",
      });

      User.belongsTo(models.InternalStructure, {
        foreignKey: "internal_structure_id",
        as: "internalStructure",
      });

      User.belongsTo(models.Region, {
        foreignKey: "region_id",
        as: "region",
      });

      User.belongsTo(models.RegionalStructure, {
        foreignKey: "regional_structure_id",
        as: "regionalStructure",
      });

      User.belongsTo(models.Company, {
        foreignKey: "company_id",
        as: "company",
      });

      User.belongsTo(models.CompanyStructure, {
        foreignKey: "company_structure_id",
        as: "companyStructure",
      });

      User.belongsTo(models.PurchasingCenter, {
        foreignKey: "purchasing_center_id",
        as: "purchasingCenter",
      });

      User.belongsTo(models.GclProducer, {
        foreignKey: "gcl_producer_id",
        as: "gclProducer",
      });

      User.belongsTo(models.GclStructure, {
        foreignKey: "gcl_structure_id",
        as: "gclStructure",
      });

      User.hasMany(models.UserCompany, {
        foreignKey: "user_id",
        as: "companyMemberships",
      });
    }
  }

  User.init(
    {
      user_id: {
        type: DataTypes.UUID,
        defaultValue: DataTypes.UUIDV4,
        primaryKey: true,
      },
      full_name: {
        type: DataTypes.STRING(100),
        allowNull: false,
      },
      email: {
        type: DataTypes.STRING(255),
        allowNull: false,
        unique: true,
        validate: { isEmail: true },
      },
      password: {
        type: DataTypes.STRING(255),
        allowNull: false,
      },
      phone_number: {
        type: DataTypes.STRING(50),
        allowNull: true,
        unique: true,
      },
      profile_image: {
        type: DataTypes.STRING(255),
        allowNull: true,
      },
      is_first_logged_in: {
        type: DataTypes.BOOLEAN,
        defaultValue: true,
      },
      last_login_at: {
        type: DataTypes.DATE,
        allowNull: true,
      },
      password_changed_at: {
        type: DataTypes.DATE,
        allowNull: true,
      },
      is_active: {
        type: DataTypes.BOOLEAN,
        defaultValue: true,
      },
      government_structure_id: {
        type: DataTypes.UUID,
        allowNull: true,
      },
      internal_structure_id: {
        type: DataTypes.UUID,
        allowNull: true,
      },
      region_id: {
        type: DataTypes.UUID,
        allowNull: true,
      },
      regional_structure_id: {
        type: DataTypes.UUID,
        allowNull: true,
      },
      company_id: {
        type: DataTypes.UUID,
        allowNull: true,
      },
      company_structure_id: {
        type: DataTypes.UUID,
        allowNull: true,
      },
      purchasing_center_id: {
        type: DataTypes.UUID,
        allowNull: true,
      },
      gcl_producer_id: {
        type: DataTypes.UUID,
        allowNull: true,
      },
      gcl_structure_id: {
        type: DataTypes.UUID,
        allowNull: true,
      },
      otp: {
        type: DataTypes.STRING,
        allowNull: true,
      },
      otp_expiry: {
        type: DataTypes.DATE,
        allowNull: true,
      },
      created_at: {
        type: DataTypes.DATE,
        defaultValue: DataTypes.NOW,
      },
      updated_at: {
        type: DataTypes.DATE,
        defaultValue: DataTypes.NOW,
      },
    },
    {
      sequelize,
      modelName: "User",
      tableName: "users",
      timestamps: true,
      createdAt: "created_at",
      updatedAt: "updated_at",
      deletedAt: "deleted_at",
      underscored: true,
      defaultScope: {
        attributes: { exclude: ["password", "otp", "otp_expiry"] },
      },
      scopes: {
        withCredentials: {
          attributes: { include: ["password", "otp", "otp_expiry"] },
        },
      },
    }
  );

  return User;
};
