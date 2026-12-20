"use strict";

const express = require("express");
const nationalReportingController = require("../../controllers/nationalReporting/nationalReportingController");
const authMiddleware = require("../../middlewares/authMiddleware");
const { reportingScopeMiddleware } = require("../../utils/reportingScope");

/**
 * Builds the national reporting framework router.
 * Federal: mounted at /api/national-reporting (owner = federal).
 * Cascaded: mounted at /api/regional/sub-reporting/:ownerRegionId with
 * unit-level permission checks (see regionalSubReportingRoutes.js).
 *
 * @param {object} opts
 * @param {Function} opts.checkPermission     (resource, action) => middleware
 * @param {Function} opts.checkAnyPermission  (checks[]) => middleware
 * @param {Function[]} [opts.before]          middlewares run after authentication (scope, access)
 * @param {Function} [opts.unitParam]         (mode: "read"|"write") => middleware validating :regionId
 */
function buildNationalReportingRouter({
  checkPermission,
  checkAnyPermission,
  before = [],
  unitParam = () => (req, res, next) => next(),
}) {
  const router = express.Router({ mergeParams: true });
  router.use(authMiddleware.authenticateToken);
  before.forEach((mw) => router.use(mw));

  // National Plans Management (Parent Draft Containers)
  router.get("/plans", checkPermission("national_reporting", "read_requirement"), nationalReportingController.listPlans);
  router.post("/plans", checkPermission("national_reporting", "create_requirement"), nationalReportingController.createPlan);
  router.get("/plans/:planId", checkPermission("national_reporting", "read_requirement"), nationalReportingController.getPlanDetail);
  router.put("/plans/:planId", checkPermission("national_reporting", "update_requirement"), nationalReportingController.updatePlan);
  router.delete("/plans/:planId", checkPermission("national_reporting", "delete_requirement"), nationalReportingController.deletePlan);
  router.post("/plans/:planId/duplicate", checkPermission("national_reporting", "create_requirement"), nationalReportingController.duplicatePlan);
  router.post("/plans/:planId/initiate", checkAnyPermission([{ resource: "national_reporting", action: "initiate" }, { resource: "national_reporting", action: "manage" }, { resource: "national_reporting", action: "create_requirement" }]), nationalReportingController.initiatePlan);
  router.post("/plans/:planId/close", checkAnyPermission([{ resource: "national_reporting", action: "close" }, { resource: "national_reporting", action: "manage" }]), nationalReportingController.closePlan);
  router.post("/plans/:planId/extend", checkAnyPermission([{ resource: "national_reporting", action: "close" }, { resource: "national_reporting", action: "initiate" }, { resource: "national_reporting", action: "manage" }]), nationalReportingController.extendPlan);

  // Units Catalog & Custom Measurements
  router.get("/units-catalog", nationalReportingController.getUnitsCatalog);
  router.post(
    "/units-catalog/unit",
    checkPermission("national_reporting", "create_requirement"),
    nationalReportingController.createCustomUnit
  );
  router.post(
    "/units-catalog/category",
    checkPermission("national_reporting", "create_requirement"),
    nationalReportingController.createMeasurementCategory
  );

  // Reporting Categories (Built-in + Custom)
  router.get("/categories", nationalReportingController.listCategories);
  router.post(
    "/categories",
    checkPermission("national_reporting", "create_requirement"),
    nationalReportingController.createCategory
  );
  router.delete(
    "/categories/:id",
    checkPermission("national_reporting", "create_requirement"),
    nationalReportingController.deleteCategory
  );

  // Period Configuration & Custom Division Naming
  router.get("/period-configs", nationalReportingController.getPeriodConfigs);
  router.put(
    "/period-configs",
    checkPermission("national_reporting", "create_requirement"),
    nationalReportingController.updatePeriodConfigs
  );

  // National Dashboard Summary
  router.get(
    "/dashboard-summary",
    checkPermission("national_reporting", "read_dashboard"),
    nationalReportingController.getNationalDashboardSummary
  );

  // Published Records
  router.get(
    "/published-records",
    checkPermission("national_reporting", "read_published"),
    nationalReportingController.listPublishedRecords
  );

  router.get(
    "/published-records/:id",
    checkPermission("national_reporting", "read_published"),
    nationalReportingController.getPublishedRecordById
  );

  router.post(
    "/published-records/:id/clarification",
    checkPermission("national_reporting", "request_clarification"),
    nationalReportingController.requestClarification
  );

  // Submissions & Published Records Versions
  router.get(
    "/submissions/versions",
    checkAnyPermission([
      { resource: "national_reporting", action: "read_published" },
      { resource: "regional_national_reporting", action: "read_history" },
      { resource: "regional_national_reporting", action: "read_assigned" },
    ]),
    nationalReportingController.getSubmissionVersions
  );

  router.get(
    "/published-records/:recordId/versions",
    checkAnyPermission([
      { resource: "national_reporting", action: "read_published" },
      { resource: "regional_national_reporting", action: "read_history" },
      { resource: "regional_national_reporting", action: "read_assigned" },
    ]),
    nationalReportingController.getSubmissionVersions
  );

  // Assignments
  router.get(
    "/assignments",
    checkPermission("national_reporting", "read_assignment"),
    nationalReportingController.listAssignments
  );

  router.put(
    "/assignments/:assignmentId",
    checkPermission("national_reporting", "assign_region"),
    nationalReportingController.updateAssignment
  );

  router.delete(
    "/assignments/:assignmentId",
    checkPermission("national_reporting", "assign_region"),
    nationalReportingController.deleteAssignment
  );

  router.post(
    "/assignments/:assignmentId/lock-override",
    checkPermission("national_reporting", "assign_region"),
    nationalReportingController.togglePeriodLockOverride
  );

  // Cascaded roll-up for a unit's assigned KPI (results of the units below it), read only
  router.get(
    "/rollup/:regionId/:requirementId",
    unitParam("read"),
    checkPermission("national_reporting", "read_assignment"),
    nationalReportingController.getRollup
  );

  // Per-Region Reporting Method & Form Controls
  router.get(
    "/regions/:regionId/config",
    unitParam("read"),
    checkPermission("national_reporting", "read_assignment"),
    nationalReportingController.getRegionReportingConfig
  );

  router.put(
    "/regions/:regionId/config",
    unitParam("write"),
    checkPermission("national_reporting", "assign_region"),
    nationalReportingController.updateRegionReportingConfig
  );

  // Requirement CRUD & Regional Assignments
  router.get(
    "/",
    checkPermission("national_reporting", "read_requirement"),
    nationalReportingController.listRequirements
  );

  router.post(
    "/",
    checkPermission("national_reporting", "create_requirement"),
    nationalReportingController.createRequirement
  );

  router.get(
    "/:id",
    checkPermission("national_reporting", "read_requirement"),
    nationalReportingController.getRequirementById
  );

  router.put(
    "/:id",
    checkPermission("national_reporting", "update_requirement"),
    nationalReportingController.updateRequirement
  );

  router.delete(
    "/:id",
    checkPermission("national_reporting", "delete_requirement"),
    nationalReportingController.deleteRequirement
  );

  router.post(
    "/:id/assign",
    checkPermission("national_reporting", "assign_region"),
    nationalReportingController.assignRequirementToRegions
  );

  return router;
}

// Federal framework: everything here is owned by federal (owner_region_id IS NULL)
const federalRouter = buildNationalReportingRouter({
  checkPermission: authMiddleware.checkPermission,
  checkAnyPermission: authMiddleware.checkAnyPermission,
  before: [reportingScopeMiddleware(() => ({ ownerId: null, categoryOwnerIds: [null] }))],
});

module.exports = federalRouter;
module.exports.buildNationalReportingRouter = buildNationalReportingRouter;
