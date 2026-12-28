"use strict";

const express = require("express");
const router = express.Router();
const shortTermPlanController = require("../../controllers/shortTermPlan/shortTermPlanController");
const { authenticateToken, checkPermission, checkAnyPermission } = require("../../middlewares/authMiddleware");

const READ_PERMS = [
  { resource: "short_term_plan", action: "view_all" },
  { resource: "short_term_plan", action: "view_own" },
  { resource: "short_term_plan", action: "view_dashboard" },
  { resource: "short_term_plan", action: "create" },
  { resource: "short_term_plan", action: "edit" },
  { resource: "short_term_plan", action: "assign" },
  { resource: "short_term_plan", action: "report" },
  { resource: "short_term_plan", action: "approve" },
  { resource: "short_term_plan", action: "validate" },
  { resource: "short_term_plan", action: "manage" },
];

const APPROVE_PERMS = [
  { resource: "short_term_plan", action: "approve" },
  { resource: "short_term_plan", action: "manage" },
];

const VALIDATE_PERMS = [
  { resource: "short_term_plan", action: "validate" },
  { resource: "short_term_plan", action: "manage" },
];

const REVIEW_QUEUE_PERMS = [
  { resource: "short_term_plan", action: "approve" },
  { resource: "short_term_plan", action: "validate" },
  { resource: "short_term_plan", action: "manage" },
];

router.use(authenticateToken);

router.get("/", checkAnyPermission(READ_PERMS), shortTermPlanController.listPlans);
router.get("/configurations", checkAnyPermission(READ_PERMS), shortTermPlanController.listConfigurations);
router.post("/configurations", checkPermission("short_term_plan", "create"), shortTermPlanController.createConfiguration);
router.put("/configurations/:configurationId", checkPermission("short_term_plan", "edit"), shortTermPlanController.updateConfiguration);
router.get("/analytics", checkAnyPermission(READ_PERMS), shortTermPlanController.getDashboardAnalytics);
router.get("/kpis/:kpiId", checkAnyPermission(READ_PERMS), shortTermPlanController.getKpiDetail);
router.post("/", checkPermission("short_term_plan", "create"), shortTermPlanController.createPlan);
// Approval & validation gate (must be declared before "/:planId")
router.get("/approvals", checkAnyPermission(REVIEW_QUEUE_PERMS), shortTermPlanController.listApprovals);
router.post("/reports/:reportId/approve", checkAnyPermission(APPROVE_PERMS), shortTermPlanController.approveReport);
router.post("/reports/:reportId/validate", checkAnyPermission(VALIDATE_PERMS), shortTermPlanController.validateReport);
router.post("/reports/:reportId/reject", checkAnyPermission(REVIEW_QUEUE_PERMS), shortTermPlanController.rejectReport);
router.get("/reports/:reportId/history", checkAnyPermission(READ_PERMS), shortTermPlanController.getReportHistory);

router.get("/:planId", checkAnyPermission(READ_PERMS), shortTermPlanController.getPlanDetail);
router.put("/:planId", checkPermission("short_term_plan", "edit"), shortTermPlanController.updatePlan);
router.delete("/:planId", checkPermission("short_term_plan", "delete"), shortTermPlanController.deletePlan);
router.post("/:planId/duplicate", checkPermission("short_term_plan", "create"), shortTermPlanController.duplicatePlan);
router.post("/:planId/kpis", checkPermission("short_term_plan", "create"), shortTermPlanController.addKpi);
router.put("/kpis/:kpiId", checkPermission("short_term_plan", "edit"), shortTermPlanController.updateKpi);
router.delete("/kpis/:kpiId", checkPermission("short_term_plan", "delete"), shortTermPlanController.deleteKpi);
router.post("/kpis/:kpiId/assign", checkPermission("short_term_plan", "assign"), shortTermPlanController.assignKpi);
router.put("/assignments/:assignmentId", checkPermission("short_term_plan", "assign"), shortTermPlanController.updateAssignment);
router.post(
  "/assignments/:assignmentId/reports",
  checkAnyPermission([
    { resource: "short_term_plan", action: "report" },
    { resource: "short_term_plan", action: "manage" },
  ]),
  shortTermPlanController.submitPeriodReport
);

module.exports = router;
