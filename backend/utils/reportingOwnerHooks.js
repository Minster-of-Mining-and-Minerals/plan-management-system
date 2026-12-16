"use strict";

/**
 * Owner scoping for the national reporting framework.
 * See utils/reportingScope.js. Registered from models/index.js.
 *
 * Inside a scope, finds / counts on the scoped models only see rows of the
 * scope owner (federal = owner_region_id IS NULL), and creates stamp the owner.
 * Pass { skipOwnerScope: true } in query options to bypass (global unique checks).
 */

const { Op } = require("sequelize");
const { getReportingScope } = require("./reportingScope");

const SCOPED = [
  "NationalReportingPlan",
  "NationalReportingRequirement",
  "NationalReportingAssignment",
  "NationalPublishedRecord",
  "NationalReportingPeriodConfig",
  "NationalReportingCustomUnit",
];
const CATEGORY = "NationalReportingCustomCategory";

function ownerCondition(ownerIds) {
  const ids = ownerIds.filter(Boolean);
  const includesNull = ownerIds.some((x) => x === null || x === undefined);
  if (includesNull && ids.length) {
    return { [Op.or]: [{ owner_region_id: null }, { owner_region_id: { [Op.in]: ids } }] };
  }
  if (includesNull) return { owner_region_id: null };
  return { owner_region_id: { [Op.in]: ids } };
}

function addWhere(options, cond) {
  if (!options.where) {
    options.where = cond;
  } else {
    options.where = { [Op.and]: [options.where, cond] };
  }
}

function scopeFinder(ownerIdsFn) {
  return (options) => {
    if (options && options.skipOwnerScope) return;
    const scope = getReportingScope();
    if (!scope) return;
    addWhere(options, ownerCondition(ownerIdsFn(scope)));
  };
}

module.exports = function registerReportingOwnerScope(db) {
  const ownOnly = (scope) => [scope.ownerId ?? null];
  const categoryOwners = (scope) =>
    scope.categoryOwnerIds && scope.categoryOwnerIds.length ? scope.categoryOwnerIds : [scope.ownerId ?? null];

  for (const name of SCOPED) {
    const model = db[name];
    if (!model || !model.rawAttributes.owner_region_id) continue;
    model.addHook("beforeFind", "reportingOwnerScopeFind", scopeFinder(ownOnly));
    model.addHook("beforeCount", "reportingOwnerScopeCount", scopeFinder(ownOnly));
  }

  const cat = db[CATEGORY];
  if (cat && cat.rawAttributes.owner_region_id) {
    cat.addHook("beforeFind", "reportingOwnerScopeFind", scopeFinder(categoryOwners));
    cat.addHook("beforeCount", "reportingOwnerScopeCount", scopeFinder(categoryOwners));
  }

  // Stamp the owner on create (plans, KPIs, categories, period configs, custom units: from the scope)
  for (const name of [
    "NationalReportingPlan",
    "NationalReportingRequirement",
    CATEGORY,
    "NationalReportingPeriodConfig",
    "NationalReportingCustomUnit",
  ]) {
    const model = db[name];
    if (!model || !model.rawAttributes.owner_region_id) continue;
    const stamp = (instance) => {
      const scope = getReportingScope();
      if (scope && scope.ownerId && !instance.owner_region_id) {
        instance.owner_region_id = scope.ownerId;
      }
    };
    model.addHook("beforeCreate", "reportingOwnerStamp", stamp);
    model.addHook("beforeBulkCreate", "reportingOwnerStampBulk", (instances) => instances.forEach(stamp));
  }

  // Assignments and published records inherit the owner of their KPI
  for (const name of ["NationalReportingAssignment", "NationalPublishedRecord"]) {
    const model = db[name];
    if (!model || !model.rawAttributes.owner_region_id) continue;
    const inherit = async (instance, options) => {
      if (instance.owner_region_id !== undefined && instance.owner_region_id !== null) return;
      if (!instance.requirement_id) return;
      const req = await db.NationalReportingRequirement.findByPk(instance.requirement_id, {
        attributes: ["requirement_id", "owner_region_id"],
        skipOwnerScope: true,
        paranoid: false,
        transaction: options && options.transaction,
      });
      instance.owner_region_id = req ? req.owner_region_id : null;
    };
    model.addHook("beforeCreate", "reportingOwnerInherit", inherit);
    model.addHook("beforeBulkCreate", "reportingOwnerInheritBulk", async (instances, options) => {
      for (const i of instances) await inherit(i, options);
    });
  }
};
