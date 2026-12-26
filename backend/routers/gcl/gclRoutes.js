"use strict";

const express = require("express");
const router = express.Router();
const gclController = require("../../controllers/gcl/gclController");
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

module.exports = router;
