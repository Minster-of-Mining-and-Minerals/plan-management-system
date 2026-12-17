"use strict";

const express = require("express");
const router = express.Router();
const regionalNationalReportingController = require("../../controllers/nationalReporting/regionalNationalReportingController");
const { authenticateToken, checkPermission, checkAnyPermission } = require("../../middlewares/authMiddleware");

router.use(authenticateToken);

// Active National Plans for Regional Selection
router.get("/plans", regionalNationalReportingController.listNationalPlans);

// List assigned requirements with mapping status for region
router.get(
  "/:regionId/requirements",
  checkPermission("regional_national_reporting", "read_assigned"),
  regionalNationalReportingController.listAssignedRequirements
);

// Regional National Reporting Dashboard Summary
router.get(
  "/:regionId/dashboard",
  checkPermission("regional_national_reporting", "read_assigned"),
  regionalNationalReportingController.getRegionalDashboardSummary
);

// Stage A: Create / Update Potential Mapping
router.post(
  "/:regionId/assignments/:assignmentId/potential-mapping",
  checkPermission("regional_national_reporting", "create_mapping"),
  regionalNationalReportingController.createPotentialMapping
);

// Stage B: Confirm Mapping for Active Reporting Period
router.post(
  "/:regionId/mappings/:mappingId/confirm",
  checkPermission("regional_national_reporting", "confirm_mapping"),
  regionalNationalReportingController.confirmMapping
);

// Delete / Archive Mapping
router.delete(
  "/:regionId/mappings/:mappingId",
  checkPermission("regional_national_reporting", "delete_mapping"),
  regionalNationalReportingController.deleteMapping
);

// Publication Gateway: Publish Validated Regional Report
router.post(
  "/:regionId/mappings/:mappingId/publish",
  checkPermission("regional_national_reporting", "publish_validated"),
  regionalNationalReportingController.publishValidatedReport
);

// Regional National Reporting Configuration & Method Status
router.get(
  "/:regionId/config",
  checkPermission("regional_national_reporting", "read_assigned"),
  regionalNationalReportingController.getRegionReportingConfig
);

// Option B: Direct Form Submission for KPI Target & Achievement
router.post(
  "/:regionId/direct-form-submissions",
  checkPermission("regional_national_reporting", "publish_validated"),
  regionalNationalReportingController.submitDirectFormReport
);

// Publication History & Receipts
router.get(
  "/:regionId/publications",
  checkPermission("regional_national_reporting", "read_history"),
  regionalNationalReportingController.listPublicationHistory
);

// Submission Version History
router.get(
  "/:regionId/submissions/versions",
  checkPermission("regional_national_reporting", "read_history"),
  regionalNationalReportingController.getSubmissionVersions
);

router.get(
  "/:regionId/records/:recordId/versions",
  checkPermission("regional_national_reporting", "read_history"),
  regionalNationalReportingController.getSubmissionVersions
);

// Internal Regional Delegation (Assign to internal department / person)
router.post(
  "/:regionId/assignments/:assignmentId/delegate",
  checkPermission("regional_national_reporting", "create_mapping"),
  regionalNationalReportingController.delegateRegionalAssignment
);

// Export assigned KPIs & period reports as Excel (.xlsx)
router.get(
  "/:regionId/export",
  checkAnyPermission([
    ["regional_national_reporting", "export"],
    ["regional_national_reporting", "manage"],
  ]),
  regionalNationalReportingController.exportRegionalNationalReporting
);

// Cascaded roll-up: results of the units below for KPIs linked to this assigned KPI (read only)
router.get(
  "/:regionId/rollup/:requirementId",
  checkAnyPermission([
    ["regional_national_reporting", "read_assigned"],
    ["regional_national_reporting", "read_history"],
    ["regional_sub_reporting", "read"],
  ]),
  regionalNationalReportingController.getRollup
);

module.exports = router;

