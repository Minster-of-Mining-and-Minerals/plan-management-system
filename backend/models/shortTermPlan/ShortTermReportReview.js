"use strict";
const { Model } = require("sequelize");

/**
 * Review history for short-term period reports.
 * action: submitted | auto_approved | approved | rejected
 */
module.exports = (sequelize, DataTypes) => {
  class ShortTermReportReview extends Model {
    static associate(models) {
      ShortTermReportReview.belongsTo(models.ShortTermPeriodReport, {
        foreignKey: "report_id",
        as: "report",
        onDelete: "CASCADE",
      });
      ShortTermReportReview.belongsTo(models.User, {
        foreignKey: "actor_id",
        as: "actor",
      });
      ShortTermReportReview.belongsTo(models.InternalStructure, {
        foreignKey: "approver_structure_id",
        as: "approverDepartment",
      });
    }
  }

  ShortTermReportReview.init(
    {
      review_id: {
        type: DataTypes.UUID,
        defaultValue: DataTypes.UUIDV4,
        primaryKey: true,
      },
      report_id: { type: DataTypes.UUID, allowNull: false },
      action: { type: DataTypes.STRING(30), allowNull: false },
      actor_id: { type: DataTypes.UUID, allowNull: true },
      approver_structure_id: { type: DataTypes.UUID, allowNull: true },
      comment: { type: DataTypes.TEXT, allowNull: true },
      created_at: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW },
    },
    {
      sequelize,
      modelName: "ShortTermReportReview",
      tableName: "short_term_report_reviews",
      timestamps: false,
    }
  );

  return ShortTermReportReview;
};
