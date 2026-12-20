"use strict";

const regionalNationalReportingService = require("../../services/regionalNationalReportingService");
const { AUDIT_MODULES, safeRecordAudit } = require("../../services/auditLogService");
const { isRegionalActor, isSuperAdminActor, isFederalActor, canReadDescendantRegion } = require("../../utils/structureScopeUtils");

function resolveAndVerifyRegionId(req, { readOnly = true } = {}) {
  const paramRegionId = req.params.regionId || req.params.id;
  const userRegionId = req.user?.region_id;

  // 1. Super administrators, federal actors, or administrative users accessing a specific region
  if (isSuperAdminActor(req) || isFederalActor(req) || (!userRegionId && paramRegionId)) {
    return paramRegionId || userRegionId;
  }

  // 2. Regional actors are scoped to their assigned regional domain
  if (isRegionalActor(req) || userRegionId) {
    if (paramRegionId && userRegionId && paramRegionId !== userRegionId) {
      if (isSuperAdminActor(req) || isFederalActor(req)) {
        return paramRegionId;
      }
      // Read-only drill-down into zones / woredas below the user's unit
      if (readOnly && canReadDescendantRegion(req, paramRegionId)) {
        return paramRegionId;
      }
      const err = new Error("Cross-region access denied. You may only access your own regional domain.");
      err.status = 403;
      throw err;
    }
    return userRegionId || paramRegionId;
  }

  if (paramRegionId) {
    return paramRegionId;
  }

  const err = new Error("Only regional administrators or authorized personnel can perform regional reporting actions.");
  err.status = 403;
  throw err;
}

async function listAssignedRequirements(req, res) {
  try {
    const regionId = resolveAndVerifyRegionId(req);
    const requirements = await regionalNationalReportingService.listAssignedRequirementsForRegion(
      regionId,
      req.query
    );
    return res.status(200).json({
      success: true,
      data: requirements,
    });
  } catch (error) {
    console.error("Error listing regional national requirements:", error);
    return res.status(error.status || 500).json({
      success: false,
      message: error.message || "Failed to list assigned requirements.",
    });
  }
}

async function createPotentialMapping(req, res) {
  try {
    const regionId = resolveAndVerifyRegionId(req, { readOnly: false });
    const { assignmentId } = req.params;
    const mapping = await regionalNationalReportingService.createPotentialMapping(
      regionId,
      assignmentId,
      req.body,
      req.user?.user_id
    );
    return res.status(200).json({
      success: true,
      message: "Potential requirement mapping saved successfully.",
      data: mapping,
    });
  } catch (error) {
    console.error("Error creating potential mapping:", error);
    return res.status(error.status || 500).json({
      success: false,
      message: error.message || "Failed to save mapping.",
    });
  }
}

async function confirmMapping(req, res) {
  try {
    const regionId = resolveAndVerifyRegionId(req, { readOnly: false });
    const { mappingId } = req.params;
    const mapping = await regionalNationalReportingService.confirmMappingForPeriod(
      regionId,
      mappingId,
      req.body,
      req.user?.user_id
    );
    return res.status(200).json({
      success: true,
      message: "Requirement mapping confirmed for reporting period.",
      data: mapping,
    });
  } catch (error) {
    console.error("Error confirming requirement mapping:", error);
    return res.status(error.status || 500).json({
      success: false,
      message: error.message || "Failed to confirm mapping.",
    });
  }
}

async function deleteMapping(req, res) {
  try {
    const regionId = resolveAndVerifyRegionId(req, { readOnly: false });
    const { mappingId } = req.params;
    const result = await regionalNationalReportingService.deleteMapping(regionId, mappingId);
    return res.status(200).json({
      success: true,
      message: result.message || "Mapping deleted.",
      data: result,
    });
  } catch (error) {
    console.error("Error deleting mapping:", error);
    return res.status(error.status || 500).json({
      success: false,
      message: error.message || "Failed to delete mapping.",
    });
  }
}

async function publishValidatedReport(req, res) {
  try {
    const regionId = resolveAndVerifyRegionId(req, { readOnly: false });
    const { mappingId } = req.params;
    const result = await regionalNationalReportingService.publishValidatedReport(
      regionId,
      mappingId,
      req.body,
      req.user?.user_id
    );
    await safeRecordAudit(req, {
      module: AUDIT_MODULES.REGIONAL_REPORTING,
      action: "create",
      entityId: result?.published_record_id || mappingId || null,
      entityLabel: result?.publication_reference || mappingId,
      summary: `Published validated regional report (${result?.publication_reference || mappingId})`,
    });
    return res.status(200).json({
      success: true,
      message: result.receipt?.message || "Report published successfully.",
      data: result,
    });
  } catch (error) {
    console.error("Error publishing validated regional report:", error);
    return res.status(error.status || 500).json({
      success: false,
      message: error.message || "Failed to publish report.",
    });
  }
}

async function listPublicationHistory(req, res) {
  try {
    const regionId = resolveAndVerifyRegionId(req);
    const history = await regionalNationalReportingService.listPublicationHistoryForRegion(
      regionId,
      req.query
    );
    return res.status(200).json({
      success: true,
      data: history,
    });
  } catch (error) {
    console.error("Error listing publication history:", error);
    return res.status(error.status || 500).json({
      success: false,
      message: error.message || "Failed to list publication history.",
    });
  }
}

async function getRegionReportingConfig(req, res) {
  try {
    const regionId = resolveAndVerifyRegionId(req);
    const config = await regionalNationalReportingService.getRegionReportingConfig(regionId);
    return res.status(200).json({
      success: true,
      data: config,
    });
  } catch (error) {
    console.error("Error fetching regional reporting configuration:", error);
    return res.status(error.status || 500).json({
      success: false,
      message: error.message || "Failed to fetch reporting configuration.",
    });
  }
}

async function updateRegionReportingConfig(req, res) {
  try {
    const regionId = resolveAndVerifyRegionId(req, { readOnly: false });
    const allowedConfigFields = [
      "national_reporting_method",
      "form_reporting_active",
      "form_reporting_start_date",
      "form_reporting_end_date",
      "form_reporting_notes",
    ];
    let configPayload = req.body;
    if (!isSuperAdminActor(req) && !isFederalActor(req)) {
      configPayload = {};
      for (const f of allowedConfigFields) {
        if (Object.prototype.hasOwnProperty.call(req.body || {}, f)) {
          configPayload[f] = req.body[f];
        }
      }
    }
    const config = await regionalNationalReportingService.updateRegionReportingConfig(
      regionId,
      configPayload,
      req.user?.user_id
    );
    await safeRecordAudit(req, {
      module: AUDIT_MODULES.REGIONAL_REPORTING,
      action: "update",
      entityId: regionId,
      entityLabel: "Reporting Configuration",
      summary: "Updated regional reporting configuration",
      newValues: req.body,
    });
    return res.status(200).json({
      success: true,
      message: "Regional reporting configuration updated successfully.",
      data: config,
    });
  } catch (error) {
    console.error("Error updating regional reporting configuration:", error);
    return res.status(error.status || 500).json({
      success: false,
      message: error.message || "Failed to update reporting configuration.",
    });
  }
}

async function submitDirectFormReport(req, res) {
  try {
    const regionId = resolveAndVerifyRegionId(req, { readOnly: false });
    const isFederalOrSuperAdmin = isSuperAdminActor(req) || isFederalActor(req);
    const result = await regionalNationalReportingService.submitDirectFormReport(
      regionId,
      req.body,
      req.user?.user_id,
      { isFederalOverride: isFederalOrSuperAdmin }
    );
    await safeRecordAudit(req, {
      module: AUDIT_MODULES.REGIONAL_REPORTING,
      action: "create",
      entityId: result?.published_record_id || req.body?.assignmentId || null,
      entityLabel: req.body?.reportingPeriodLabel || "KPI Report",
      summary: `Submitted KPI report for ${req.body?.reportingPeriodLabel || "period"} (${req.body?.reportingYear || ""})`.trim(),
      newValues: {
        reportingYear: req.body?.reportingYear,
        reportingPeriodLabel: req.body?.reportingPeriodLabel,
        reportedActual: req.body?.reportedActual,
      },
    });
    return res.status(201).json({
      success: true,
      message: result.receipt?.message || "Direct KPI form report published successfully.",
      data: result,
    });
  } catch (error) {
    console.error("Error submitting direct form report:", error);
    return res.status(error.status || 500).json({
      success: false,
      message: error.message || "Failed to submit direct form report.",
    });
  }
}

async function getSubmissionVersions(req, res) {
  try {
    const regionId = resolveAndVerifyRegionId(req);
    const versions = await regionalNationalReportingService.getSubmissionVersions({
      ...req.query,
      record_id: req.params.recordId || req.query.record_id,
      region_id: regionId,
    });
    return res.status(200).json({
      success: true,
      data: versions,
    });
  } catch (error) {
    console.error("Error retrieving regional submission versions:", error);
    return res.status(error.status || 500).json({
      success: false,
      message: error.message || "Failed to retrieve submission version history.",
    });
  }
}

async function getRegionalDashboardSummary(req, res) {
  try {
    const regionId = resolveAndVerifyRegionId(req);
    const summary = await regionalNationalReportingService.getRegionalDashboardSummary(
      regionId,
      req.query
    );
    return res.status(200).json({
      success: true,
      data: summary,
    });
  } catch (error) {
    console.error("Error retrieving regional national dashboard summary:", error);
    return res.status(error.status || 500).json({
      success: false,
      message: error.message || "Failed to retrieve regional national dashboard summary.",
    });
  }
}

async function delegateRegionalAssignment(req, res) {
  try {
    const regionId = resolveAndVerifyRegionId(req, { readOnly: false });
    const { assignmentId } = req.params;
    const assignment = await regionalNationalReportingService.delegateRegionalAssignment(
      regionId,
      assignmentId,
      req.body,
      req.user?.user_id
    );
    return res.status(200).json({
      success: true,
      message: "National indicator delegated internally successfully.",
      data: assignment,
    });
  } catch (error) {
    console.error("Error delegating regional assignment:", error);
    return res.status(error.status || 500).json({
      success: false,
      message: error.message || "Failed to delegate regional assignment.",
    });
  }
}

async function listNationalPlans(req, res) {
  try {
    const regionId = resolveAndVerifyRegionId(req);
    const plans = await regionalNationalReportingService.listActiveNationalPlansForRegion(regionId);
    return res.status(200).json({ success: true, data: plans });
  } catch (error) {
    console.error("Error listing regional national plans:", error);
    return res.status(error.status || 500).json({ success: false, message: error.message });
  }
}

async function getRollup(req, res) {
  try {
    const regionId = resolveAndVerifyRegionId(req);
    const data = await require("../../services/reportingRollupService").getRollup(regionId, req.params.requirementId);
    return res.status(200).json({ success: true, data });
  } catch (error) {
    console.error("Error loading roll-up:", error);
    return res.status(error.status || 500).json({ success: false, message: error.message || "Failed to load roll-up." });
  }
}

async function exportRegionalNationalReporting(req, res) {
  try {
    const regionId = resolveAndVerifyRegionId(req);
    const { plan_id } = req.query;
    const { buffer, filename } =
      await regionalNationalReportingService.exportRegionalNationalReportingWorkbook(regionId, {
        plan_id,
      });
    res.setHeader(
      "Content-Type",
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
    );
    res.setHeader("Content-Disposition", `attachment; filename="${filename}"`);
    return res.status(200).send(buffer);
  } catch (error) {
    console.error("Error exporting regional national reporting:", error);
    return res.status(error.status || 500).json({
      success: false,
      message: error.message || "Failed to export national reporting.",
    });
  }
}

module.exports = {
  getRollup,
  exportRegionalNationalReporting,
  listNationalPlans,
  listAssignedRequirements,
  getRegionalDashboardSummary,
  createPotentialMapping,
  confirmMapping,
  deleteMapping,
  publishValidatedReport,
  listPublicationHistory,
  getRegionReportingConfig,
  updateRegionReportingConfig,
  submitDirectFormReport,
  getSubmissionVersions,
  delegateRegionalAssignment,
};

