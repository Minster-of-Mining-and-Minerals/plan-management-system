"use strict";

const nationalReportingService = require("../../services/nationalReportingService");
const regionalNationalReportingService = require("../../services/regionalNationalReportingService");
const { getSupportedUnitsCatalog } = require("../../utils/nationalUnitCompatibilityUtils");
const { recordSystemAuditLog, AUDIT_MODULES, getClientIp } = require("../../services/auditLogService");

async function createRequirement(req, res) {
  try {
    const requirement = await nationalReportingService.createRequirement(
      req.body,
      req.user?.user_id
    );
    return res.status(201).json({
      success: true,
      message: "National reporting requirement created successfully.",
      data: requirement,
    });
  } catch (error) {
    console.error("Error creating national requirement:", error);
    return res.status(error.status || 500).json({
      success: false,
      message: error.message || "Failed to create requirement.",
    });
  }
}

async function updateRequirement(req, res) {
  try {
    const { id } = req.params;
    const requirement = await nationalReportingService.updateRequirement(
      id,
      req.body,
      req.user?.user_id
    );
    return res.status(200).json({
      success: true,
      message: "National reporting requirement updated successfully.",
      data: requirement,
    });
  } catch (error) {
    console.error("Error updating national requirement:", error);
    return res.status(error.status || 500).json({
      success: false,
      message: error.message || "Failed to update requirement.",
    });
  }
}

async function deleteRequirement(req, res) {
  try {
    const { id } = req.params;
    const result = await nationalReportingService.deleteRequirement(id);
    return res.status(200).json({
      success: true,
      message: result.message || "National reporting requirement deleted.",
      data: result,
    });
  } catch (error) {
    console.error("Error deleting national requirement:", error);
    return res.status(error.status || 500).json({
      success: false,
      message: error.message || "Failed to delete requirement.",
    });
  }
}

async function listRequirements(req, res) {
  try {
    const requirements = await nationalReportingService.listRequirements(req.query);
    return res.status(200).json({
      success: true,
      data: requirements,
    });
  } catch (error) {
    console.error("Error listing national requirements:", error);
    return res.status(error.status || 500).json({
      success: false,
      message: error.message || "Failed to list requirements.",
    });
  }
}

async function getRequirementById(req, res) {
  try {
    const { id } = req.params;
    const requirement = await nationalReportingService.getRequirementById(id);
    return res.status(200).json({
      success: true,
      data: requirement,
    });
  } catch (error) {
    console.error("Error fetching national requirement:", error);
    return res.status(error.status || 500).json({
      success: false,
      message: error.message || "Failed to fetch requirement.",
    });
  }
}

async function assignRequirementToRegions(req, res) {
  try {
    const { id } = req.params;
    const regionIds = Array.isArray(req.body?.regionIds) ? req.body.regionIds : [];
    const assignments = await nationalReportingService.assignRequirementToRegions(
      id,
      req.body,
      req.user?.user_id
    );
    return res.status(200).json({
      success: true,
      message:
        regionIds.length === 0
          ? "All regional assignments removed successfully."
          : "Regional assignments updated successfully.",
      data: assignments,
    });
  } catch (error) {
    console.error("Error assigning requirement to regions:", error);
    return res.status(error.status || 500).json({
      success: false,
      message: error.message || "Failed to assign requirement to regions.",
    });
  }
}

async function updateAssignment(req, res) {
  try {
    const { assignmentId } = req.params;
    const assignment = await nationalReportingService.updateAssignment(assignmentId, req.body);
    return res.status(200).json({
      success: true,
      message: "Assignment updated successfully.",
      data: assignment,
    });
  } catch (error) {
    console.error("Error updating assignment:", error);
    return res.status(error.status || 500).json({
      success: false,
      message: error.message || "Failed to update assignment.",
    });
  }
}

async function deleteAssignment(req, res) {
  try {
    const { assignmentId } = req.params;
    const result = await nationalReportingService.deleteAssignment(assignmentId);
    return res.status(200).json({
      success: true,
      message: result.message || "Assignment removed successfully.",
      data: result,
    });
  } catch (error) {
    console.error("Error removing assignment:", error);
    return res.status(error.status || 500).json({
      success: false,
      message: error.message || "Failed to remove assignment.",
    });
  }
}

async function listAssignments(req, res) {
  try {
    const assignments = await nationalReportingService.listAssignments(req.query);
    return res.status(200).json({
      success: true,
      data: assignments,
    });
  } catch (error) {
    console.error("Error listing assignments:", error);
    return res.status(error.status || 500).json({
      success: false,
      message: error.message || "Failed to list assignments.",
    });
  }
}

async function listPublishedRecords(req, res) {
  try {
    const records = await nationalReportingService.listPublishedRecords(req.query);
    return res.status(200).json({
      success: true,
      data: records,
    });
  } catch (error) {
    console.error("Error listing published records:", error);
    return res.status(error.status || 500).json({
      success: false,
      message: error.message || "Failed to list published records.",
    });
  }
}

async function getPublishedRecordById(req, res) {
  try {
    const { id } = req.params;
    const record = await nationalReportingService.getPublishedRecordById(id);
    return res.status(200).json({
      success: true,
      data: record,
    });
  } catch (error) {
    console.error("Error fetching published record:", error);
    return res.status(error.status || 500).json({
      success: false,
      message: error.message || "Failed to fetch published record.",
    });
  }
}

async function requestClarification(req, res) {
  try {
    const { id } = req.params;
    const { notes } = req.body;
    const record = await nationalReportingService.requestClarification(
      id,
      notes,
      req.user?.user_id
    );
    return res.status(200).json({
      success: true,
      message: "Clarification requested from region successfully.",
      data: record,
    });
  } catch (error) {
    console.error("Error requesting clarification:", error);
    return res.status(error.status || 500).json({
      success: false,
      message: error.message || "Failed to request clarification.",
    });
  }
}

async function getNationalDashboardSummary(req, res) {
  try {
    const summary = await nationalReportingService.getNationalDashboardSummary(req.query);
    return res.status(200).json({
      success: true,
      data: summary,
    });
  } catch (error) {
    console.error("Error getting national dashboard summary:", error);
    return res.status(error.status || 500).json({
      success: false,
      message: error.message || "Failed to compute national dashboard summary.",
    });
  }
}

async function getUnitsCatalog(req, res) {
  try {
    const catalog = await nationalReportingService.getUnitsCatalogWithCustom();
    return res.status(200).json({
      success: true,
      data: catalog,
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: error.message || "Failed to get units catalog.",
    });
  }
}

async function listCategories(req, res) {
  try {
    const categories = await nationalReportingService.listCategories();
    return res.status(200).json({
      success: true,
      data: categories,
    });
  } catch (error) {
    console.error("Error listing categories:", error);
    return res.status(500).json({
      success: false,
      message: error.message || "Failed to list reporting categories.",
    });
  }
}

async function createCategory(req, res) {
  try {
    const category = await nationalReportingService.createCategory(req.body, req.user?.user_id);
    return res.status(201).json({
      success: true,
      message: "Category created successfully",
      data: category,
    });
  } catch (error) {
    console.error("Error creating reporting category:", error);
    return res.status(error.status || 500).json({
      success: false,
      message: error.message || "Failed to create category.",
    });
  }
}

async function deleteCategory(req, res) {
  try {
    const { id } = req.params;
    const result = await nationalReportingService.deleteCategory(id);
    return res.status(200).json(result);
  } catch (error) {
    console.error("Error deleting reporting category:", error);
    return res.status(error.status || 500).json({
      success: false,
      message: error.message || "Failed to delete category.",
    });
  }
}

async function createCustomUnit(req, res) {
  try {
    const unit = await nationalReportingService.createCustomUnit(req.body, req.user?.user_id);
    return res.status(201).json({
      success: true,
      message: "Custom measurement unit registered successfully",
      data: unit,
    });
  } catch (error) {
    console.error("Error creating custom unit:", error);
    return res.status(error.status || 500).json({
      success: false,
      message: error.message || "Failed to create custom unit.",
    });
  }
}

async function createMeasurementCategory(req, res) {
  try {
    const result = await nationalReportingService.createMeasurementCategory(req.body, req.user?.user_id);
    return res.status(201).json({
      success: true,
      message: "Measurement category and base unit registered successfully",
      data: result,
    });
  } catch (error) {
    console.error("Error creating measurement category:", error);
    return res.status(error.status || 500).json({
      success: false,
      message: error.message || "Failed to create measurement category.",
    });
  }
}

async function getRegionReportingConfig(req, res) {
  try {
    const { regionId } = req.params;
    const config = await regionalNationalReportingService.getRegionReportingConfig(regionId);
    return res.status(200).json({
      success: true,
      data: config,
    });
  } catch (error) {
    console.error("Error getting regional reporting config:", error);
    return res.status(error.status || 500).json({
      success: false,
      message: error.message || "Failed to get regional reporting configuration.",
    });
  }
}

async function updateRegionReportingConfig(req, res) {
  try {
    const { regionId } = req.params;
    const config = await regionalNationalReportingService.updateRegionReportingConfig(
      regionId,
      req.body,
      req.user?.user_id
    );
    return res.status(200).json({
      success: true,
      message: "Region reporting configuration updated successfully.",
      data: config,
    });
  } catch (error) {
    console.error("Error updating regional reporting config:", error);
    return res.status(error.status || 500).json({
      success: false,
      message: error.message || "Failed to update regional reporting configuration.",
    });
  }
}

async function getSubmissionVersions(req, res) {
  try {
    const regionId = req.query.region_id || (req.user?.region_id ? req.user.region_id : undefined);
    const versions = await regionalNationalReportingService.getSubmissionVersions({
      ...req.query,
      region_id: regionId,
      record_id: req.params.recordId || req.query.record_id,
    });
    return res.status(200).json({
      success: true,
      data: versions,
    });
  } catch (error) {
    console.error("Error retrieving federal submission versions:", error);
    return res.status(error.status || 500).json({
      success: false,
      message: error.message || "Failed to retrieve submission versions.",
    });
  }
}

async function togglePeriodLockOverride(req, res) {
  try {
    const { assignmentId } = req.params;
    const { periodLabel, isUnlocked, reason, unlockedUntil } = req.body;
    if (!periodLabel) {
      return res.status(400).json({
        success: false,
        message: "periodLabel is required to toggle period lock override.",
      });
    }
    const updatedAssignment = await nationalReportingService.toggleAssignmentPeriodLock(
      assignmentId,
      { periodLabel, isUnlocked, reason, unlockedUntil },
      req.user?.user_id
    );
    // Administration log: every reporting-window open / lock is recorded
    try {
      const opened = Boolean(updatedAssignment?.override?.is_unlocked);
      await recordSystemAuditLog({
        module: AUDIT_MODULES.NATIONAL_REPORTING,
        action: opened ? "open_period_window" : "lock_period_window",
        entityId: assignmentId,
        entityLabel: `KPI assignment ${assignmentId}`,
        summary: `${opened ? "Opened" : "Locked"} KPI reporting window ${periodLabel}${
          opened && updatedAssignment?.override?.unlocked_until ? ` until ${updatedAssignment.override.unlocked_until}` : ""
        }`,
        newValues: { period_label: periodLabel, ...updatedAssignment?.override },
        changedBy: req.user?.user_id,
        ipAddress: getClientIp(req),
      });
    } catch (logErr) {
      console.warn("Could not record KPI window audit log:", logErr.message);
    }
    return res.status(200).json({
      success: true,
      message: `Period ${periodLabel} lock override updated successfully.`,
      data: updatedAssignment,
    });
  } catch (error) {
    console.error("Error toggling period lock override:", error);
    return res.status(error.status || 500).json({
      success: false,
      message: error.message || "Failed to toggle period lock override.",
    });
  }
}

async function getPeriodConfigs(req, res) {
  try {
    const configs = await nationalReportingService.getPeriodConfigs();
    return res.status(200).json({
      success: true,
      data: configs,
    });
  } catch (error) {
    console.error("Error retrieving national reporting period configs:", error);
    return res.status(error.status || 500).json({
      success: false,
      message: error.message || "Failed to retrieve period configs.",
    });
  }
}

async function updatePeriodConfigs(req, res) {
  try {
    const {
      frequency,
      divisions,
      reporting_phase_open_days_before,
      reporting_phase_close_days_after,
      allow_grace_period,
      phase_description,
    } = req.body;
    const updated = await nationalReportingService.updatePeriodConfig(
      {
        frequency,
        divisions,
        reporting_phase_open_days_before,
        reporting_phase_close_days_after,
        allow_grace_period,
        phase_description,
      },
      req.user?.user_id
    );
    return res.status(200).json({
      success: true,
      message: `Period configuration for ${frequency} updated successfully.`,
      data: updated,
    });
  } catch (error) {
    console.error("Error updating national reporting period configs:", error);
    return res.status(error.status || 500).json({
      success: false,
      message: error.message || "Failed to update period configs.",
    });
  }
}

async function listPlans(req, res) {
  try {
    const plans = await nationalReportingService.listPlans(req.query);
    return res.status(200).json({ success: true, data: plans });
  } catch (error) {
    console.error("Error listing national plans:", error);
    return res.status(error.status || 500).json({ success: false, message: error.message });
  }
}

async function getPlanDetail(req, res) {
  try {
    const plan = await nationalReportingService.getPlanDetail(req.params.planId);
    return res.status(200).json({ success: true, data: plan });
  } catch (error) {
    console.error("Error getting national plan detail:", error);
    return res.status(error.status || 500).json({ success: false, message: error.message });
  }
}

async function createPlan(req, res) {
  try {
    const plan = await nationalReportingService.createPlan(req.body, req.user?.user_id);
    return res.status(201).json({ success: true, message: "National plan created successfully", data: plan });
  } catch (error) {
    console.error("Error creating national plan:", error);
    return res.status(error.status || 400).json({ success: false, message: error.message });
  }
}

async function updatePlan(req, res) {
  try {
    const plan = await nationalReportingService.updatePlan(req.params.planId, req.body, req.user?.user_id);
    return res.status(200).json({ success: true, message: "National plan updated successfully", data: plan });
  } catch (error) {
    console.error("Error updating national plan:", error);
    return res.status(error.status || 400).json({ success: false, message: error.message });
  }
}

async function deletePlan(req, res) {
  try {
    const result = await nationalReportingService.deletePlan(req.params.planId, req.user?.user_id);
    return res.status(200).json({ success: true, ...result });
  } catch (error) {
    console.error("Error deleting national plan:", error);
    return res.status(error.status || 400).json({ success: false, message: error.message });
  }
}

async function initiatePlan(req, res) {
  try {
    const plan = await nationalReportingService.initiatePlan(req.params.planId, req.user?.user_id);
    return res.status(200).json({ success: true, message: "Plan initiated successfully into reporting phase", data: plan });
  } catch (error) {
    console.error("Error initiating national plan:", error);
    return res.status(error.status || 400).json({ success: false, message: error.message, unassigned_count: error.unassigned_count });
  }
}

async function closePlan(req, res) {
  try {
    const plan = await nationalReportingService.closePlan(req.params.planId, req.user?.user_id);
    return res.status(200).json({ success: true, message: "Plan closed successfully", data: plan });
  } catch (error) {
    console.error("Error closing national plan:", error);
    return res.status(error.status || 400).json({ success: false, message: error.message });
  }
}

async function extendPlan(req, res) {
  try {
    const plan = await nationalReportingService.extendPlan(req.params.planId, req.body || {}, req.user?.user_id);
    return res.status(200).json({ success: true, message: "Plan extended successfully", data: plan });
  } catch (error) {
    console.error("Error extending national plan:", error);
    return res.status(error.status || 400).json({ success: false, message: error.message });
  }
}

async function duplicatePlan(req, res) {
  try {
    const plan = await nationalReportingService.duplicatePlan(req.params.planId, req.body, req.user?.user_id);
    return res.status(201).json({ success: true, message: "National plan duplicated successfully", data: plan });
  } catch (error) {
    console.error("Error duplicating national plan:", error);
    return res.status(error.status || 400).json({ success: false, message: error.message });
  }
}

async function getRollup(req, res) {
  try {
    const regionId = req.params.regionId;
    const data = await require("../../services/reportingRollupService").getRollup(regionId, req.params.requirementId);
    return res.status(200).json({ success: true, data });
  } catch (error) {
    console.error("Error loading roll-up:", error);
    return res.status(error.status || 500).json({ success: false, message: error.message || "Failed to load roll-up." });
  }
}

module.exports = {
  getRollup,
  listPlans,
  getPlanDetail,
  createPlan,
  updatePlan,
  deletePlan,
  initiatePlan,
  closePlan,
  extendPlan,
  duplicatePlan,
  createRequirement,
  updateRequirement,
  deleteRequirement,
  listRequirements,
  getRequirementById,
  assignRequirementToRegions,
  updateAssignment,
  deleteAssignment,
  listAssignments,
  listPublishedRecords,
  getPublishedRecordById,
  requestClarification,
  getNationalDashboardSummary,
  getUnitsCatalog,
  listCategories,
  createCategory,
  deleteCategory,
  createCustomUnit,
  createMeasurementCategory,
  getRegionReportingConfig,
  updateRegionReportingConfig,
  getSubmissionVersions,
  togglePeriodLockOverride,
  getPeriodConfigs,
  updatePeriodConfigs,
};

