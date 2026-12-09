"use strict";

const shortTermPlanService = require("../../services/shortTermPlanService");
const shortTermReportApproval = require("../../services/shortTermReportApprovalService");

const getIo = (req) => req.app.get("io") ?? req.app.get("socketio") ?? null;

async function listPlans(req, res) {
  try {
    const data = await shortTermPlanService.listPlans(req.query, req.user);
    return res.status(200).json({ success: true, data });
  } catch (err) {
    return res.status(err.status || 500).json({ success: false, message: err.message });
  }
}

async function createPlan(req, res) {
  try {
    const data = await shortTermPlanService.createPlan(req.body, req.user?.user_id, req.user);
    return res.status(201).json({ success: true, data });
  } catch (err) {
    return res.status(err.status || 500).json({ success: false, message: err.message });
  }
}

async function getPlanDetail(req, res) {
  try {
    const data = await shortTermPlanService.getPlanDetail(req.params.planId, req.query, req.user);
    return res.status(200).json({ success: true, data });
  } catch (err) {
    return res.status(err.status || 500).json({ success: false, message: err.message });
  }
}

async function addKpi(req, res) {
  try {
    const data = await shortTermPlanService.addKpi(req.params.planId, req.body, req.user?.user_id, req.user);
    return res.status(201).json({ success: true, data });
  } catch (err) {
    return res.status(err.status || 500).json({ success: false, message: err.message });
  }
}

async function assignKpi(req, res) {
  try {
    const data = await shortTermPlanService.assignKpi(req.params.kpiId, req.body, req.user?.user_id, req.user);
    return res.status(201).json({ success: true, data });
  } catch (err) {
    return res.status(err.status || 500).json({ success: false, message: err.message });
  }
}

async function submitPeriodReport(req, res) {
  try {
    const data = await shortTermPlanService.submitPeriodReport(req.params.assignmentId, req.body, req.user, {
      io: getIo(req),
    });
    return res.status(201).json({ success: true, data });
  } catch (err) {
    return res.status(err.status || 500).json({ success: false, message: err.message });
  }
}

/* ---------- Approval gate ---------- */

async function listApprovals(req, res) {
  try {
    const data = await shortTermReportApproval.listApprovals(req.user, req, req.query);
    return res.status(200).json({ success: true, data });
  } catch (err) {
    return res.status(err.status || 500).json({ success: false, message: err.message });
  }
}

async function approveReport(req, res) {
  try {
    const data = await shortTermReportApproval.reviewReport(
      req.params.reportId,
      shortTermReportApproval.REVIEW_STATUS.APPROVED,
      { user: req.user, req, comment: req.body?.comment, io: getIo(req) }
    );
    return res.status(200).json({ success: true, data });
  } catch (err) {
    return res.status(err.status || 500).json({ success: false, message: err.message });
  }
}

async function validateReport(req, res) {
  try {
    const data = await shortTermReportApproval.validateReport(
      req.params.reportId,
      { user: req.user, req, comment: req.body?.comment, io: getIo(req) }
    );
    return res.status(200).json({ success: true, data });
  } catch (err) {
    return res.status(err.status || 500).json({ success: false, message: err.message });
  }
}

async function rejectReport(req, res) {
  try {
    const data = await shortTermReportApproval.reviewReport(
      req.params.reportId,
      shortTermReportApproval.REVIEW_STATUS.REJECTED,
      { user: req.user, req, comment: req.body?.comment, io: getIo(req) }
    );
    return res.status(200).json({ success: true, data });
  } catch (err) {
    return res.status(err.status || 500).json({ success: false, message: err.message });
  }
}

async function getReportHistory(req, res) {
  try {
    const data = await shortTermReportApproval.getReportHistory(req.params.reportId);
    return res.status(200).json({ success: true, data });
  } catch (err) {
    return res.status(err.status || 500).json({ success: false, message: err.message });
  }
}

async function updateKpi(req, res) {
  try {
    const data = await shortTermPlanService.updateKpi(req.params.kpiId, req.body, req.user);
    return res.status(200).json({ success: true, data });
  } catch (err) {
    return res.status(err.status || 500).json({ success: false, message: err.message });
  }
}

async function deleteKpi(req, res) {
  try {
    const data = await shortTermPlanService.deleteKpi(req.params.kpiId, req.user);
    return res.status(200).json(data);
  } catch (err) {
    return res.status(err.status || 500).json({ success: false, message: err.message });
  }
}

async function updateAssignment(req, res) {
  try {
    const data = await shortTermPlanService.updateAssignment(req.params.assignmentId, req.body, req.user);
    return res.status(200).json({ success: true, data });
  } catch (err) {
    return res.status(err.status || 500).json({ success: false, message: err.message });
  }
}

async function getDashboardAnalytics(req, res) {
  try {
    const data = await shortTermPlanService.getDashboardAnalytics(req.query, req.user);
    return res.status(200).json({ success: true, data });
  } catch (err) {
    return res.status(err.status || 500).json({ success: false, message: err.message });
  }
}

async function getKpiDetail(req, res) {
  try {
    const data = await shortTermPlanService.getKpiDetail(req.params.kpiId, req.user);
    return res.status(200).json({ success: true, data });
  } catch (err) {
    return res.status(err.status || 500).json({ success: false, message: err.message });
  }
}

async function listConfigurations(req, res) {
  try {
    const data = await shortTermPlanService.listConfigurations(req.query, req.user);
    return res.status(200).json({ success: true, data });
  } catch (err) {
    return res.status(err.status || 500).json({ success: false, message: err.message });
  }
}

async function createConfiguration(req, res) {
  try {
    const data = await shortTermPlanService.createConfiguration(req.body, req.user?.user_id, req.user);
    return res.status(201).json({ success: true, data });
  } catch (err) {
    return res.status(err.status || 500).json({ success: false, message: err.message });
  }
}

async function updateConfiguration(req, res) {
  try {
    const data = await shortTermPlanService.updateConfiguration(req.params.configurationId, req.body, req.user);
    return res.status(200).json({ success: true, data });
  } catch (err) {
    return res.status(err.status || 500).json({ success: false, message: err.message });
  }
}

async function updatePlan(req, res) {
  try {
    const data = await shortTermPlanService.updatePlan(req.params.planId, req.body, req.user?.user_id, req.user);
    return res.status(200).json({ success: true, data });
  } catch (err) {
    return res.status(err.status || 500).json({ success: false, message: err.message });
  }
}

async function deletePlan(req, res) {
  try {
    const data = await shortTermPlanService.deletePlan(req.params.planId, req.user?.user_id, req.user);
    return res.status(200).json(data);
  } catch (err) {
    return res.status(err.status || 500).json({ success: false, message: err.message });
  }
}

async function duplicatePlan(req, res) {
  try {
    const data = await shortTermPlanService.duplicatePlan(req.params.planId, req.body, req.user?.user_id, req.user);
    return res.status(201).json({ success: true, data });
  } catch (err) {
    return res.status(err.status || 500).json({ success: false, message: err.message });
  }
}

module.exports = {
  listPlans,
  createPlan,
  updatePlan,
  deletePlan,
  duplicatePlan,
  getPlanDetail,
  getKpiDetail,
  addKpi,
  updateKpi,
  deleteKpi,
  assignKpi,
  updateAssignment,
  submitPeriodReport,
  listApprovals,
  approveReport,
  validateReport,
  rejectReport,
  getReportHistory,
  getDashboardAnalytics,
  listConfigurations,
  createConfiguration,
  updateConfiguration,
};
