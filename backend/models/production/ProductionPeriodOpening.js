"use strict";

const { Model } = require("sequelize");

/** A past reporting period opened on demand for back reporting until `open_until`. */
module.exports = (sequelize, DataTypes) => {
  class ProductionPeriodOpening extends Model {
    static associate(models) {
      ProductionPeriodOpening.belongsTo(models.CompanyProductionAssignment, {
        foreignKey: "assignment_id",
        as: "assignment",
      });
      ProductionPeriodOpening.belongsTo(models.User, { foreignKey: "opened_by", as: "openedByUser" });
      ProductionPeriodOpening.belongsTo(models.User, { foreignKey: "revoked_by", as: "revokedByUser" });
    }
  }

  ProductionPeriodOpening.init(
    {
      opening_id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
      assignment_id: { type: DataTypes.UUID, allowNull: false },
      period_start_date: { type: DataTypes.DATEONLY, allowNull: false },
      period_end_date: { type: DataTypes.DATEONLY, allowNull: false },
      period_label: { type: DataTypes.STRING(150), allowNull: true },
      open_until: { type: DataTypes.DATEONLY, allowNull: false },
      reason: { type: DataTypes.TEXT, allowNull: false },
      opened_by: { type: DataTypes.UUID, allowNull: true },
      revoked_at: { type: DataTypes.DATE, allowNull: true },
      revoked_by: { type: DataTypes.UUID, allowNull: true },
    },
    {
      sequelize,
      modelName: "ProductionPeriodOpening",
      tableName: "production_period_openings",
      timestamps: true,
      createdAt: "created_at",
      updatedAt: "updated_at",
    }
  );

  return ProductionPeriodOpening;
};
