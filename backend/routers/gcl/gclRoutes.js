"use strict";

const express = require("express");
const router = express.Router();
const gclController = require("../../controllers/gcl/gclController");
const gclReportingPlanController = require("../../controllers/gcl/gclReportingPlanController");
const { authenticateToken, checkAnyPermission } = require("../../middlewares/authMiddleware");

router.use(authenticateToken);

const opsReadAccess = checkAnyPermission([
  { resource: "gcl_operations", action: "read" },
  { resource: "gcl_operations", action: "manage" },
  { resource: "gcl_dashboard", action: "view" },
]);

const producerReadAccess = checkAnyPermission([
  { resource: "gcl_producers", action: "read" },
  { resource: "gcl_producers", action: "manage" },
  { resource: "gcl_dashboard", action: "view" },
]);

const producerManageAccess = checkAnyPermission([
  { resource: "gcl_producers", action: "create" },
  { resource: "gcl_producers", action: "update" },
  { resource: "gcl_producers", action: "manage" },
]);

const structureReadAccess = checkAnyPermission([
  { resource: "gcl_structures", action: "read" },
  { resource: "gcl_structures", action: "manage" },
  { resource: "gcl_producers", action: "manage" },
]);

const structureManageAccess = checkAnyPermission([
  { resource: "gcl_structures", action: "create" },
  { resource: "gcl_structures", action: "update" },
  { resource: "gcl_structures", action: "delete" },
  { resource: "gcl_structures", action: "manage" },
  { resource: "gcl_producers", action: "manage" },
]);

const brandingReadAccess = checkAnyPermission([
  { resource: "gcl_branding", action: "read" },
  { resource: "gcl_branding", action: "manage" },
  { resource: "gcl_dashboard", action: "view" },
  { resource: "gcl_producers", action: "manage" },
]);

const brandingManageAccess = checkAnyPermission([
  { resource: "gcl_branding", action: "update" },
  { resource: "gcl_branding", action: "manage" },
  { resource: "gcl_producers", action: "manage" },
]);

const siteReadAccess = checkAnyPermission([
  { resource: "gcl_sites", action: "read" },
  { resource: "gcl_sites", action: "manage" },
  { resource: "gcl_operations", action: "read" },
  { resource: "gcl_dashboard", action: "view" },
]);

const siteManageAccess = checkAnyPermission([
  { resource: "gcl_sites", action: "create" },
  { resource: "gcl_sites", action: "update" },
  { resource: "gcl_sites", action: "manage" },
  { resource: "gcl_operations", action: "manage" },
]);

const reportReadAccess = checkAnyPermission([
  { resource: "gcl_daily_reports", action: "read" },
  { resource: "gcl_daily_reports", action: "manage" },
  { resource: "gcl_operations", action: "read" },
]);

const reportWriteAccess = checkAnyPermission([
  { resource: "gcl_daily_reports", action: "create" },
  { resource: "gcl_daily_reports", action: "update" },
  { resource: "gcl_daily_reports", action: "submit" },
  { resource: "gcl_daily_reports", action: "manage" },
]);

const reportApproveAccess = checkAnyPermission([
  { resource: "gcl_daily_reports", action: "approve" },
  { resource: "gcl_daily_reports", action: "manage" },
  { resource: "gcl_operations", action: "manage" },
]);

const planReadAccess = checkAnyPermission([
  { resource: "gcl_reporting_plans", action: "read" },
  { resource: "gcl_reporting_plans", action: "manage" },
  { resource: "gcl_operations", action: "read" },
  { resource: "gcl_dashboard", action: "view" },
]);

const planManageAccess = checkAnyPermission([
  { resource: "gcl_reporting_plans", action: "create" },
  { resource: "gcl_reporting_plans", action: "update" },
  { resource: "gcl_reporting_plans", action: "initiate" },
  { resource: "gcl_reporting_plans", action: "close" },
  { resource: "gcl_reporting_plans", action: "manage" },
  { resource: "gcl_operations", action: "manage" },
]);

const itemReadAccess = checkAnyPermission([
  { resource: "gcl_production_items", action: "read" },
  { resource: "gcl_production_items", action: "manage" },
  { resource: "gcl_operations", action: "read" },
  { resource: "gcl_dashboard", action: "view" },
]);

const itemManageAccess = checkAnyPermission([
  { resource: "gcl_production_items", action: "create" },
  { resource: "gcl_production_items", action: "update" },
  { resource: "gcl_production_items", action: "manage" },
  { resource: "gcl_operations", action: "manage" },
]);

const assignmentReadAccess = checkAnyPermission([
  { resource: "gcl_assignments", action: "read" },
  { resource: "gcl_assignments", action: "manage" },
  { resource: "gcl_daily_reports", action: "read" },
  { resource: "gcl_operations", action: "read" },
  { resource: "gcl_dashboard", action: "view" },
]);

const assignmentManageAccess = checkAnyPermission([
  { resource: "gcl_assignments", action: "create" },
  { resource: "gcl_assignments", action: "update" },
  { resource: "gcl_assignments", action: "manage" },
  { resource: "gcl_operations", action: "manage" },
]);

const windowManageAccess = checkAnyPermission([
  { resource: "gcl_windows", action: "manage" },
  { resource: "gcl_assignments", action: "manage" },
  { resource: "gcl_operations", action: "manage" },
]);

// Operations Dashboard
router.get("/dashboard", opsReadAccess, gclController.getDashboardHandler);
router.get("/producers/:id/dashboard", opsReadAccess, gclController.getDashboardHandler);

// Producers CRUD
router.get("/producers", producerReadAccess, gclController.listProducersHandler);
router.post("/producers", producerManageAccess, gclController.createProducerHandler);
router.get("/producers/:id", producerReadAccess, gclController.getProducerByIdHandler);
router.put("/producers/:id", producerManageAccess, gclController.updateProducerHandler);
router.delete("/producers/:id", producerManageAccess, gclController.deleteProducerHandler);

// Producer Departments
router.get("/producers/:id/structures", structureReadAccess, gclController.listStructuresHandler);
router.post("/producers/:id/structures", structureManageAccess, gclController.createStructureHandler);
router.put("/producers/:id/structures/:structureId", structureManageAccess, gclController.updateStructureHandler);
router.delete("/producers/:id/structures/:structureId", structureManageAccess, gclController.deleteStructureHandler);

// Producer Settings / Branding
router.get("/producers/:id/branding", brandingReadAccess, gclController.getBrandingHandler);
router.put("/producers/:id/branding", brandingManageAccess, gclController.upsertBrandingHandler);

// Producer Facilities
router.get("/facilities", siteReadAccess, gclController.listFacilitiesHandler);
router.get("/producers/:id/facilities", siteReadAccess, gclController.listFacilitiesHandler);
router.post("/producers/:id/facilities", producerManageAccess, gclController.createProducerFacilityHandler);
router.put("/producers/:id/facilities/:facilityId", producerManageAccess, gclController.updateProducerFacilityHandler);
router.delete("/producers/:id/facilities/:facilityId", producerManageAccess, gclController.deleteProducerFacilityHandler);

// Sites & Facilities (legacy compatibility)
router.get("/sites", siteReadAccess, gclController.listSitesHandler);
router.post("/sites", siteManageAccess, gclController.createSiteHandler);
router.post("/sites/:siteId/facilities", siteManageAccess, gclController.createFacilityHandler);

// Daily Reports & Review
router.get("/daily-reports", reportReadAccess, gclController.listDailyReportsHandler);
router.post("/daily-reports", reportWriteAccess, gclController.createDailyReportHandler);
router.put("/daily-reports/:reportId", reportWriteAccess, gclController.updateDailyReportHandler);
router.post("/daily-reports/:reportId/submit", reportWriteAccess, gclController.submitDailyReportHandler);
router.post("/daily-reports/:reportId/review", reportApproveAccess, gclController.reviewDailyReportHandler);

// GCL Reporting Plans
router.get("/reporting-plans", planReadAccess, gclReportingPlanController.listReportingPlans);
router.post("/reporting-plans", planManageAccess, gclReportingPlanController.createReportingPlan);
router.put("/reporting-plans/:planId", planManageAccess, gclReportingPlanController.updateReportingPlan);
router.delete("/reporting-plans/:planId", planManageAccess, gclReportingPlanController.deleteReportingPlan);
router.post("/reporting-plans/:planId/initiate", planManageAccess, gclReportingPlanController.initiateReportingPlan);
router.post("/reporting-plans/:planId/close", planManageAccess, gclReportingPlanController.closeReportingPlan);
router.post("/reporting-plans/:planId/extend", planManageAccess, gclReportingPlanController.extendReportingPlan);
router.post("/reporting-plans/:planId/duplicate", planManageAccess, gclReportingPlanController.duplicateReportingPlan);

// GCL Production Items Catalog
router.get("/production-items", itemReadAccess, gclReportingPlanController.listProductionItems);
router.post("/production-items", itemManageAccess, gclReportingPlanController.createProductionItem);
router.put("/production-items/:itemId", itemManageAccess, gclReportingPlanController.updateProductionItem);
router.delete("/production-items/:itemId", itemManageAccess, gclReportingPlanController.deleteProductionItem);

// GCL Production Assignments & Windows/Lock
router.get("/assignments", assignmentReadAccess, gclReportingPlanController.listAssignments);
router.post("/assignments", assignmentManageAccess, gclReportingPlanController.createAssignment);
router.put("/assignments/:assignmentId", assignmentManageAccess, gclReportingPlanController.updateAssignment);
router.delete("/assignments/:assignmentId", assignmentManageAccess, gclReportingPlanController.deleteAssignment);
router.get("/assignments/:assignmentId/windows", assignmentReadAccess, gclReportingPlanController.getAssignmentWindows);
router.post("/assignments/:assignmentId/windows/open", windowManageAccess, gclReportingPlanController.openAssignmentWindow);
router.post("/assignments/:assignmentId/windows/lock", windowManageAccess, gclReportingPlanController.lockAssignmentWindow);

// Frequency-driven Assignment Reporting & Review
router.get("/assignment-reports", reportReadAccess, gclReportingPlanController.listAssignmentReports);
router.post("/assignments/:assignmentId/report", reportWriteAccess, gclReportingPlanController.submitAssignmentReport);
router.post("/assignment-reports/:reportId/unlock", reportApproveAccess, gclReportingPlanController.unlockAssignmentReport);
router.post("/assignment-reports/:reportId/review", reportApproveAccess, gclReportingPlanController.reviewAssignmentReport);

// GCL Categories Configuration
const categoryReadAccess = checkAnyPermission([
  { resource: "gcl_categories", action: "read" },
  { resource: "gcl_categories", action: "manage" },
  { resource: "gcl_production_items", action: "read" },
  { resource: "gcl_operations", action: "read" },
]);
const categoryManageAccess = checkAnyPermission([
  { resource: "gcl_categories", action: "create" },
  { resource: "gcl_categories", action: "update" },
  { resource: "gcl_categories", action: "delete" },
  { resource: "gcl_categories", action: "manage" },
  { resource: "gcl_operations", action: "manage" },
]);
router.get("/categories", categoryReadAccess, gclReportingPlanController.listCategories);
router.post("/categories", categoryManageAccess, gclReportingPlanController.createCategory);
router.put("/categories/:categoryId", categoryManageAccess, gclReportingPlanController.updateCategory);
router.delete("/categories/:categoryId", categoryManageAccess, gclReportingPlanController.deleteCategory);

// GCL Reporting Frequencies Configuration
const freqReadAccess = checkAnyPermission([
  { resource: "gcl_frequencies", action: "read" },
  { resource: "gcl_frequencies", action: "manage" },
  { resource: "gcl_assignments", action: "read" },
  { resource: "gcl_operations", action: "read" },
]);
const freqManageAccess = checkAnyPermission([
  { resource: "gcl_frequencies", action: "create" },
  { resource: "gcl_frequencies", action: "update" },
  { resource: "gcl_frequencies", action: "delete" },
  { resource: "gcl_frequencies", action: "manage" },
  { resource: "gcl_operations", action: "manage" },
]);
router.get("/frequencies", freqReadAccess, gclReportingPlanController.listFrequencies);
router.post("/frequencies", freqManageAccess, gclReportingPlanController.createFrequency);
router.put("/frequencies/:frequencyId", freqManageAccess, gclReportingPlanController.updateFrequency);
router.delete("/frequencies/:frequencyId", freqManageAccess, gclReportingPlanController.deleteFrequency);

module.exports = router;
