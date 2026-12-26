"use strict";

const express = require("express");
const router = express.Router();
const companyLicenseController = require("../../controllers/structure/companyLicenseController");
const licenseDocumentReportController = require("../../controllers/production/licenseDocumentReportController");
const { authenticateToken, checkAnyPermission } = require("../../middlewares/authMiddleware");

const licenseReadAccess = checkAnyPermission([
  { resource: "company_licenses", action: "read" },
  { resource: "company_licenses", action: "manage" },
  { resource: "companies", action: "read" },
  { resource: "companies", action: "manage" },
  { resource: "company_production", action: "read" },
  { resource: "company_production", action: "report" },
  { resource: "company_production", action: "manage" },
]);

const docReportWriteAccess = checkAnyPermission([
  { resource: "company_production", action: "report" },
  { resource: "company_production", action: "manage" },
  { resource: "company_licenses", action: "update" },
  { resource: "company_licenses", action: "manage" },
  { resource: "companies", action: "manage" },
]);

const licenseManageAccess = checkAnyPermission([
  { resource: "company_licenses", action: "create" },
  { resource: "company_licenses", action: "update" },
  { resource: "company_licenses", action: "manage" },
  { resource: "companies", action: "manage" },
]);

const licenseDeleteAccess = checkAnyPermission([
  { resource: "company_licenses", action: "delete" },
]);

router.use(authenticateToken);

// Document-only license reporting (must precede /:id)
router.get("/document-reports/all", licenseReadAccess, licenseDocumentReportController.listAllDocumentReports);
router.get("/document-reports/all/export", licenseReadAccess, licenseDocumentReportController.exportAllDocumentReports);
router.put("/document-reports/:reportId", docReportWriteAccess, licenseDocumentReportController.updateLicenseDocumentReport);
router.post("/document-reports/:reportId/review", licenseManageAccess, licenseDocumentReportController.reviewLicenseDocumentReport);

router.get("/", licenseReadAccess, companyLicenseController.listLicenses);
router.get("/:id/document-reports", licenseReadAccess, licenseDocumentReportController.listLicenseDocumentReports);
router.post("/:id/document-reports", docReportWriteAccess, licenseDocumentReportController.createLicenseDocumentReport);
router.get("/:id", licenseReadAccess, companyLicenseController.getLicenseById);
router.post("/", licenseManageAccess, companyLicenseController.createLicense);
router.put("/:id", licenseManageAccess, companyLicenseController.updateLicense);
router.delete("/:id", licenseDeleteAccess, companyLicenseController.deleteLicense);

module.exports = router;
