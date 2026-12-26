"use strict";

const { Model } = require("sequelize");

module.exports = (sequelize, DataTypes) => {
    class PermissionGroup extends Model {
        static associate(models) {
            // Many-to-many with Permissions
            PermissionGroup.belongsToMany(models.Permission, {
                through: models.PermissionGroupPermission,
                foreignKey: "permission_group_id",
                otherKey: "permission_id",
                as: "permissions",
            });

            // Many-to-many with Users
            PermissionGroup.belongsToMany(models.User, {
                through: models.UserPermissionGroup,
                foreignKey: "permission_group_id",
                otherKey: "user_id",
                as: "users",
            });

            // Many-to-many with GovernmentStructure
            PermissionGroup.belongsToMany(models.GovernmentStructure, {
                through: models.GovernmentStructurePermissionGroup,
                foreignKey: "permission_group_id",
                otherKey: "government_structure_id",
                as: "structures",
            });

            // Special groups: department members (exact match, no inheritance)
            PermissionGroup.belongsToMany(models.InternalStructure, {
                through: models.InternalStructurePermissionGroup,
                foreignKey: "permission_group_id",
                otherKey: "internal_structure_id",
                as: "internalStructures",
            });

            // Region association for regional permission groups
            PermissionGroup.belongsTo(models.Region, {
                foreignKey: "region_id",
                as: "region",
            });

            // Company association for company permission groups
            PermissionGroup.belongsTo(models.Company, {
                foreignKey: "company_id",
                as: "company",
            });

            // Purchasing Center association for purchasing center permission groups
            PermissionGroup.belongsTo(models.PurchasingCenter, {
                foreignKey: "purchasing_center_id",
                as: "purchasingCenter",
            });

            // GCL Producer association for GCL producer permission groups
            PermissionGroup.belongsTo(models.GclProducer, {
                foreignKey: "gcl_producer_id",
                as: "gclProducer",
            });
        }
    }

    PermissionGroup.init(
        {
            permission_group_id: {
                type: DataTypes.UUID,
                defaultValue: DataTypes.UUIDV4,
                primaryKey: true,
            },

            name: {
                type: DataTypes.STRING(150),
                allowNull: false,
            },

            description: {
                type: DataTypes.TEXT,
                allowNull: true,
            },

            region_id: {
                type: DataTypes.UUID,
                allowNull: true,
            },

            company_id: {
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

            is_active: {
                type: DataTypes.BOOLEAN,
                defaultValue: true,
            },

            group_kind: {
                type: DataTypes.STRING(20),
                allowNull: false,
                defaultValue: "standard",
            },

            // Built-in groups (e.g. "company_managers") that only Super Admin may change.
            system_key: {
                type: DataTypes.STRING(50),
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
            modelName: "PermissionGroup",
            tableName: "permission_groups",
            timestamps: false,
            underscored: true,
        }
    );

    return PermissionGroup;
};