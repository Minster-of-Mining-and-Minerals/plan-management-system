"use strict";

const express = require("express");
const router = express.Router();

const companyProductionController = require("../../controllers/production/companyProductionController");
const { authenticateToken, checkAnyPermission } = require("../../middlewares/authMiddleware");

// Permissions
const assignmentReadAccess = checkAnyPermission([
  { resource: "company_production", action: "read" },
  { resource: "company_production", action: "manage" },
  { resource: "company_production", action: "assign" },
]);

const assignmentManageAccess = checkAnyPermission([
  { resource: "company_production", action: "assign" },
  { resource: "company_production", action: "manage" },
]);

const assignmentDeleteAccess = checkAnyPermission([
  { resource: "company_production_assignments", action: "delete" },
]);

const targetManageAccess = checkAnyPermission([
  { resource: "company_production_targets", action: "create" },
  { resource: "company_production_targets", action: "update" },
  { resource: "company_production_targets", action: "manage" },
]);

const targetProposalAccess = checkAnyPermission([
  { resource: "company_production_targets", action: "create" },
  { resource: "company_production_targets", action: "update" },
  { resource: "company_production_targets", action: "manage" },
  { resource: "company_production_targets", action: "read" },
  { resource: "company_production", action: "manage" },
  { resource: "company_production", action: "read" },
  { resource: "company_production_reports", action: "create" },
  { resource: "company_dashboard", action: "view" },
]);

const targetReadAccess = checkAnyPermission([
  { resource: "company_production_targets", action: "read" },
  { resource: "company_production_targets", action: "manage" },
  { resource: "company_production", action: "read" },
]);

const targetReviewAccess = checkAnyPermission([
  { resource: "company_production_targets", action: "approve" },
  { resource: "company_production_targets", action: "manage" },
]);

const responsibilityAccess = checkAnyPermission([
  { resource: "company_production_responsibilities", action: "manage" },
  { resource: "company_production_responsibilities", action: "create" },
  { resource: "company_production_responsibilities", action: "update" },
  { resource: "company_production_responsibilities", action: "read" },
  { resource: "company_production", action: "manage" },
  { resource: "company_production", action: "read" },
]);

const reportSubmitAccess = checkAnyPermission([
  { resource: "company_production_reports", action: "create" },
  { resource: "company_production_reports", action: "update" },
  { resource: "company_production_reports", action: "manage" },
]);

const reportReadAccess = checkAnyPermission([
  { resource: "company_production_reports", action: "read" },
  { resource: "company_production_reports", action: "manage" },
  { resource: "company_production", action: "read" },
]);

const reportReviewAccess = checkAnyPermission([
  { resource: "company_production_reports", action: "approve" },
  { resource: "company_production_reports", action: "manage" },
]);

const dashboardReadAccess = checkAnyPermission([
  { resource: "production_dashboard", action: "read" },
  { resource: "company_production", action: "read" },
]);

// All routes require authentication
router.use(authenticateToken);

// -------------------------------------------------------------
// 1. Dashboards & Analytics
// -------------------------------------------------------------
router.get("/dashboard/federal", dashboardReadAccess, companyProductionController.getFederalDashboardHandler);
router.get(
  ["/dashboard/company", "/dashboard/company/:companyId"],
  dashboardReadAccess,
  companyProductionController.getCompanyDashboardHandler
);
router.get("/performance", dashboardReadAccess, companyProductionController.getPerformanceHandler);

// -------------------------------------------------------------
// 1b. Annual Company Reporting Plans
const planInitiateAccess = checkAnyPermission([
  { resource: "company_reporting_plans", action: "initiate" },
  { resource: "company_production", action: "manage" },
]);
const planCloseAccess = checkAnyPermission([
  { resource: "company_reporting_plans", action: "close" },
  { resource: "company_production", action: "manage" },
]);
const planExtendAccess = checkAnyPermission([
  { resource: "company_reporting_plans", action: "close" },
  { resource: "company_reporting_plans", action: "initiate" },
  { resource: "company_production", action: "manage" },
]);
router.get("/plans", assignmentReadAccess, companyProductionController.listCompanyPlansHandler);
router.post("/plans", assignmentManageAccess, companyProductionController.createCompanyPlanHandler);
router.put("/plans/:id", assignmentManageAccess, companyProductionController.updateCompanyPlanHandler);
router.delete("/plans/:id", assignmentManageAccess, companyProductionController.deleteCompanyPlanHandler);
router.post("/plans/:id/duplicate", assignmentManageAccess, companyProductionController.duplicateCompanyPlanHandler);
router.post("/plans/:id/initiate", planInitiateAccess, companyProductionController.initiateCompanyPlanHandler);
router.post("/plans/:id/close", planCloseAccess, companyProductionController.closeCompanyPlanHandler);
router.post("/plans/:id/extend", planExtendAccess, companyProductionController.extendCompanyPlanHandler);

// 2. Company Assignments & Target Hierarchies
// -------------------------------------------------------------
router.get("/assignments/favorites", assignmentReadAccess, companyProductionController.getFavoriteAssignmentsHandler);
router.post("/assignments/:id/favorite", assignmentReadAccess, companyProductionController.toggleFavoriteAssignmentHandler);
router.get("/assignments", assignmentReadAccess, companyProductionController.listAssignmentsHandler);
router.post("/assignments", assignmentManageAccess, companyProductionController.createAssignmentHandler);
router.get("/assignments/:id", assignmentReadAccess, companyProductionController.getAssignmentByIdHandler);
router.get("/assignments/:id/detail", assignmentReadAccess, companyProductionController.getProductionDetailHandler);
router.get("/assignments/:id/reporting-hierarchy", targetProposalAccess, companyProductionController.getReportingHierarchyHandler);
router.get("/assignments/:id/daily-matrix", targetProposalAccess, companyProductionController.getDailyReportingMatrixHandler);
router.put("/assignments/:id", assignmentManageAccess, companyProductionController.updateAssignmentHandler);
router.delete("/assignments/:id", assignmentDeleteAccess, companyProductionController.deleteAssignmentHandler);
router.post("/assignments/:id/duplicate-next-year", assignmentManageAccess, companyProductionController.duplicateAssignmentNextYearHandler);

// Back reporting on demand: open a closed past period until a given date
const periodOpeningService = require("../../services/production/periodOpeningService");
const scopeOf = (req) => (req.user && req.user.company_id ? req.user.company_id : null);
const sendResult = (fn, status = 200) => async (req, res, next) => {
  try {
    const data = await fn(req);
    return res.status(status).json({ success: true, data });
  } catch (error) {
    if (error.status) return res.status(error.status).json({ success: false, message: error.message });
    next(error);
  }
};
router.get(
  "/assignments/:id/period-openings",
  assignmentReadAccess,
  sendResult((req) => periodOpeningService.listOpenings(req.params.id, scopeOf(req)))
);
router.post(
  "/assignments/:id/period-openings",
  assignmentManageAccess,
  sendResult((req) => periodOpeningService.openPeriod(req.params.id, req.body, req.user, scopeOf(req)), 201)
);
router.delete(
  "/assignments/:id/period-openings/:openingId",
  assignmentManageAccess,
  sendResult((req) => periodOpeningService.closeOpening(req.params.id, req.params.openingId, req.user, scopeOf(req)))
);

router.post("/assignments/:id/targets", targetManageAccess, companyProductionController.saveTargetHierarchyHandler);
router.get("/assignments/:id/targets", targetReadAccess, companyProductionController.getTargetsByAssignmentHandler);

// Target Proposal, Submission & Federal Review Lifecycle
router.post("/assignments/:id/propose-targets", targetProposalAccess, companyProductionController.saveTargetProposalHandler);
router.post("/assignments/:id/submit-targets", targetProposalAccess, companyProductionController.submitTargetProposalHandler);
router.post("/assignments/:id/review-targets", targetReviewAccess, companyProductionController.reviewTargetProposalHandler);
router.get("/assignments/:id/approval-history", targetReadAccess, companyProductionController.getApprovalHistoryHandler);

// Target Amendment Request & Review Workflow
router.post("/assignments/:id/amendments", targetProposalAccess, companyProductionController.submitTargetAmendmentHandler);
router.get("/assignments/:id/amendments", targetReadAccess, companyProductionController.listTargetAmendmentsHandler);
router.get("/assignments/:id/amendments/comparison", targetReadAccess, companyProductionController.getAmendmentComparisonHandler);
router.get("/amendments", assignmentReadAccess, companyProductionController.listAllAmendmentsHandler);
router.get("/amendments/:amendmentId/comparison", targetReadAccess, companyProductionController.getAmendmentComparisonHandler);
router.post("/amendments/:amendmentId/review", targetReviewAccess, companyProductionController.reviewTargetAmendmentHandler);
router.put("/amendments/:amendmentId/revise", targetProposalAccess, companyProductionController.reviseTargetAmendmentHandler);

// Reporting Responsibilities (Department, User, Role)
router.get("/assignments/:id/responsibilities", assignmentReadAccess, companyProductionController.listResponsibilitiesHandler);
router.post("/assignments/:id/responsibilities", responsibilityAccess, companyProductionController.manageResponsibilitiesHandler);

// -------------------------------------------------------------
// 3. Company Production Reports
// -------------------------------------------------------------
router.get("/reports/monthly-overview", reportReadAccess, companyProductionController.getMonthlyOverviewHandler);
router.get("/reports/matrix", reportReadAccess, companyProductionController.getReportsMatrixHandler);
router.get("/reports/matrix/export", reportReadAccess, companyProductionController.exportReportsMatrixHandler);
router.get("/reports/export", reportReadAccess, companyProductionController.exportReportsHandler);
router.get("/reports/list/export", reportReadAccess, companyProductionController.exportReportListHandler);
router.get("/reports", reportReadAccess, companyProductionController.listReportsHandler);
router.post("/reports", reportSubmitAccess, companyProductionController.submitReportHandler);
router.get("/reports/:id", reportReadAccess, companyProductionController.getReportByIdHandler);
router.put("/reports/:id", reportSubmitAccess, companyProductionController.updateReportHandler);
router.post("/reports/:id/unlock", reportReviewAccess, companyProductionController.unlockReportHandler);
router.post("/reports/:id/review", reportReviewAccess, companyProductionController.reviewReportHandler);

// Admin toggle for per-company zero annual production target
router.patch(
  "/companies/:companyId/zero-target-permission",
  targetReviewAccess,
  companyProductionController.setCompanyZeroTargetPermissionHandler
);

module.exports = router;
