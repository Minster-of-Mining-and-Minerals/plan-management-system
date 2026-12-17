"use strict";
const { Model } = require("sequelize");

module.exports = (sequelize, DataTypes) => {
    class PlanVersion extends Model {
        static associate(models) {
            // Belongs to GovernmentStructure
            PlanVersion.belongsTo(models.GovernmentStructure, {
                foreignKey: "government_structure_id",
                as: "governmentStructure",
            });

            // Self reference (carry forward)
            PlanVersion.belongsTo(models.PlanVersion, {
                foreignKey: "based_on_version_id",
                as: "baseVersion",
            });

            PlanVersion.belongsTo(models.PlanVersion, {
                foreignKey: "parent_plan_version_id",
                as: "parentPlanVersion",
            });

            PlanVersion.hasMany(models.PlanVersion, {
                foreignKey: "parent_plan_version_id",
                as: "annualVersions",
            });

            PlanVersion.hasMany(models.PlanVersion, {
                foreignKey: "parent_plan_version_id",
                as: "executionPeriodVersions",
            });

            PlanVersion.belongsTo(models.PlanRule, {
                foreignKey: "plan_rule_id",
                as: "planRule",
            });

            PlanVersion.belongsTo(models.PlanningConfiguration, {
                foreignKey: "planning_configuration_id",
                as: "planningConfiguration",
            });

            // Has many PlanNodes
            PlanVersion.hasMany(models.PlanNode, {
                foreignKey: "plan_version_id",
                as: "planNodes",
                onDelete: "CASCADE",
            });
        }
    }

    PlanVersion.init(
        {
            plan_version_id: {
                type: DataTypes.UUID,
                defaultValue: DataTypes.UUIDV4,
                primaryKey: true,
            },

            year: {
                type: DataTypes.INTEGER,
                allowNull: false,
            },

            version_number: {
                type: DataTypes.INTEGER,
                allowNull: false,
                defaultValue: 1,
            },

            status: {
                type: DataTypes.ENUM("draft", "active", "completed", "finalized", "locked"),
                defaultValue: "draft",
            },

            government_structure_id: {
                type: DataTypes.UUID,
                allowNull: false,
            },

            based_on_version_id: {
                type: DataTypes.UUID,
                allowNull: true,
            },

            plan_rule_id: {
                type: DataTypes.UUID,
                allowNull: true,
            },

            planning_configuration_id: {
                type: DataTypes.UUID,
                allowNull: true,
            },

            version_kind: {
                type: DataTypes.ENUM("master", "annual", "execution_period"),
                allowNull: false,
                defaultValue: "master",
            },

            period_label: {
                type: DataTypes.STRING(100),
                allowNull: true,
            },

            parent_plan_version_id: {
                type: DataTypes.UUID,
                allowNull: true,
            },

            planning_year: {
                type: DataTypes.INTEGER,
                allowNull: true,
            },

            sequence_index: {
                type: DataTypes.INTEGER,
                allowNull: true,
            },

            is_locked: {
                type: DataTypes.BOOLEAN,
                allowNull: false,
                defaultValue: false,
            },

            finalized_at: {
                type: DataTypes.DATE,
                allowNull: true,
            },
            reporting_window_override_until: {
                type: DataTypes.DATE,
                allowNull: true,
            },
            reporting_window_override_reason: {
                type: DataTypes.TEXT,
                allowNull: true,
            },

            draft_name: {
                type: DataTypes.STRING(255),
                allowNull: false,
            },

            start_year: {
                type: DataTypes.INTEGER,
                allowNull: false,
            },

            end_year: {
                type: DataTypes.INTEGER,
                allowNull: false,
            },

            planning_duration_years: {
                type: DataTypes.INTEGER,
                allowNull: false,
            },

            planning_start_date: {
                type: DataTypes.DATEONLY,
                allowNull: false,
            },

            planning_end_date: {
                type: DataTypes.DATEONLY,
                allowNull: false,
            },

            calendar_system: {
                type: DataTypes.STRING(10),
                allowNull: false,
                defaultValue: "GC",
            },

            start_month: {
                type: DataTypes.INTEGER,
                allowNull: false,
            },

            end_month: {
                type: DataTypes.INTEGER,
                allowNull: false,
            },

            annual_targets_finalized_at: {
                type: DataTypes.DATE,
                allowNull: true,
            },

            period_subdivision_mode: {
                type: DataTypes.ENUM("quarterly", "semi_annual", "monthly", "custom"),
                allowNull: true,
            },

            period_targets_finalized_at: {
                type: DataTypes.DATE,
                allowNull: true,
            },

            process_started_at: {
                type: DataTypes.DATE,
                allowNull: true,
            },

            review_status: {
                type: DataTypes.ENUM("under_review", "corrections_unlocked", "review_completed"),
                allowNull: true,
            },

            published_for_review_at: {
                type: DataTypes.DATE,
                allowNull: true,
            },

            review_unlocked_at: {
                type: DataTypes.DATE,
                allowNull: true,
            },

            review_completed_at: {
                type: DataTypes.DATE,
                allowNull: true,
            },

            review_snapshot_of_version_id: {
                type: DataTypes.UUID,
                allowNull: true,
            },

            review_snapshot_root_id: {
                type: DataTypes.UUID,
                allowNull: true,
            },

            active_review_snapshot_id: {
                type: DataTypes.UUID,
                allowNull: true,
            },

            review_version_number: {
                type: DataTypes.INTEGER,
                allowNull: true,
            },

            execution_snapshot_of_version_id: {
                type: DataTypes.UUID,
                allowNull: true,
            },

            execution_snapshot_root_id: {
                type: DataTypes.UUID,
                allowNull: true,
            },

            active_execution_snapshot_id: {
                type: DataTypes.UUID,
                allowNull: true,
            },

            execution_version_number: {
                type: DataTypes.INTEGER,
                allowNull: true,
            },

            execution_status: {
                type: DataTypes.ENUM("locked", "open", "completed"),
                allowNull: true,
            },
        },
        {
            sequelize,
            modelName: "PlanVersion",
            tableName: "plan_versions",
            timestamps: true,
            createdAt: "created_at",
            updatedAt: "updated_at",

            indexes: [],
        }
    );

    return PlanVersion;
};