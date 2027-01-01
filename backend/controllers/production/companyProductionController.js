"use strict";

const companyProductionService = require("../../services/production/companyProductionService");
const { AUDIT_MODULES, safeRecordAudit } = require("../../services/auditLogService");

/**
 * List company production assignments.
 */
async function listAssignmentsHandler(req, res, next) {
  try {
    const query = { ...req.query };
    // If authenticated user is scoped to a company, lock to their company
    if (req.user && req.user.company_id) {
      query.company_id = req.user.company_id;
    }

    const assignments = await companyProductionService.listAssignments(query);
    return res.status(200).json({
      success: true,
      data: assignments,
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Get an assignment by ID.
 */
async function getAssignmentByIdHandler(req, res, next) {
  try {
    const assignment = await companyProductionService.getAssignmentById(req.params.id);

    // Company scope isolation
    if (req.user && req.user.company_id && assignment.company_id !== req.user.company_id) {
      return res.status(403).json({
        success: false,
        message: "Forbidden: You cannot access assignments belonging to another company.",
      });
    }

    return res.status(200).json({
      success: true,
      data: assignment,
    });
  } catch (error) {
    next(error);
  }
}

const COMPANY_WINDOW_FIELDS = [
  "is_custom_reporting_window",
  "reporting_phase_open_days_before",
  "reporting_phase_close_days_after",
  "allow_grace_period",
  "custom_window_notes",
];

async function ensureCompanyOwnsAssignment(req, res, assignmentId, message = "This assignment belongs to another company.") {
  if (!req.user?.company_id) return true;
  const existing = await companyProductionService.getAssignmentById(assignmentId);
  if (!existing) {
    res.status(404).json({ success: false, message: "Assignment not found." });
    return false;
  }
  if (existing.company_id !== req.user.company_id) {
    res.status(403).json({ success: false, message });
    return false;
  }
  return true;
}

/**
 * Create a new company production assignment (Federal Admin only).
 */
async function createAssignmentHandler(req, res, next) {
  try {
    const payload = { ...req.body };
    if (req.user?.company_id) {
      if (payload.company_id && payload.company_id !== req.user.company_id) {
        return res.status(403).json({
          success: false,
          message: "Forbidden: You cannot create assignments for another company.",
        });
      }
      payload.company_id = req.user.company_id;
    }

    const assignment = await companyProductionService.createAssignment(
      payload,
      req.user ? req.user.user_id : null
    );
    return res.status(201).json({
      success: true,
      message: "Company production assignment created successfully.",
      data: assignment,
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Update an assignment (Federal Admin only).
 */
async function updateAssignmentHandler(req, res, next) {
  try {
    if (!(await ensureCompanyOwnsAssignment(req, res, req.params.id))) return;

    let payload = req.body;
    if (req.user?.company_id) {
      payload = {};
      for (const field of COMPANY_WINDOW_FIELDS) {
        if (Object.prototype.hasOwnProperty.call(req.body || {}, field)) {
          payload[field] = req.body[field];
        }
      }
    }

    const assignment = await companyProductionService.updateAssignment(
      req.params.id,
      payload
    );
    await safeRecordAudit(req, {
      module: AUDIT_MODULES.COMPANY_PRODUCTIONS,
      action: "update",
      entityId: req.params.id,
      entityLabel: assignment?.productionItem?.name || assignment?.mineral?.name || req.params.id,
      summary: "Updated company production assignment settings",
    });
    return res.status(200).json({
      success: true,
      message: "Company production assignment updated successfully.",
      data: assignment,
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Delete a company production assignment (Special permission, only when no reports attached).
 */
async function deleteAssignmentHandler(req, res, next) {
  try {
    if (req.user?.company_id) {
      return res.status(403).json({
        success: false,
        message: "Forbidden: Company accounts cannot delete production assignments.",
      });
    }

    const result = await companyProductionService.deleteAssignment(req.params.id);
    await safeRecordAudit(req, {
      module: AUDIT_MODULES.COMPANY_PRODUCTIONS,
      action: "delete",
      entityId: req.params.id,
      entityLabel: req.params.id,
      summary: "Deleted company production assignment (no reports attached)",
    });

    return res.status(200).json({
      success: true,
      message: "Company production assignment deleted successfully.",
      data: result,
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Save target hierarchy with revision versioning (Federal Admin only).
 */
async function saveTargetHierarchyHandler(req, res, next) {
  try {
    if (req.user?.company_id) {
      return res.status(403).json({
        success: false,
        message: "Forbidden: Company accounts cannot save approved targets directly.",
      });
    }

    const { targets, revision_reason } = req.body;
    const assignmentId = req.params.id;

    const savedTargets = await companyProductionService.saveTargetHierarchy({
      assignmentId,
      targets,
      revisionReason: revision_reason,
      userId: req.user ? req.user.user_id : null,
    });

    const rootTarget = Array.isArray(savedTargets)
      ? savedTargets.find((t) => t.target_period_type === "year") || savedTargets[0]
      : null;

    await safeRecordAudit(req, {
      module: AUDIT_MODULES.COMPANY_PRODUCTIONS,
      action: rootTarget && Number(rootTarget.version_number || 1) > 1 ? "target_hierarchy_updated" : "target_hierarchy_created",
      entityType: "company_production_assignment",
      entityId: assignmentId,
      description: `Ministry ${rootTarget && Number(rootTarget.version_number || 1) > 1 ? "updated" : "saved"} production target hierarchy (v${rootTarget?.version_number || 1})`,
      metadata: {
        version_number: rootTarget?.version_number || 1,
        root_target_quantity: rootTarget ? Number(rootTarget.target_quantity) : null,
        revision_reason: revision_reason || null,
        updated_by: req.user ? req.user.user_id : null,
      },
    });

    return res.status(200).json({
      success: true,
      message: "Production target hierarchy saved successfully.",
      data: savedTargets,
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Company proposes annual and distributed period targets (+ department tree allocation).
 */
async function saveTargetProposalHandler(req, res, next) {
  try {
    const companyScope = req.user && req.user.company_id ? req.user.company_id : null;
    const {
      annual_target,
      period_type,
      period_allocations,
      submission_notes,
      zero_target_justification,
      zero_target_attachments,
      auto_submit,
    } = req.body;
    const assignmentId = req.params.id;

    const result = await companyProductionService.saveTargetProposal({
      assignmentId,
      annualTarget: annual_target,
      periodType: period_type,
      periodAllocations: period_allocations,
      submissionNotes: submission_notes,
      zeroTargetJustification: zero_target_justification,
      zeroTargetAttachments: zero_target_attachments,
      userId: req.user ? req.user.user_id : null,
      autoSubmit: !!auto_submit,
      companyScope,
    });
    await safeRecordAudit(req, {
      module: AUDIT_MODULES.COMPANY_PRODUCTIONS,
      action: auto_submit ? "create" : "update",
      entityId: assignmentId,
      entityLabel: `Target Proposal (${period_type || "annual"})`,
      summary: auto_submit
        ? "Proposed and submitted production target for review"
        : "Saved production target proposal draft",
    });

    return res.status(200).json({
      success: true,
      message: auto_submit
        ? "Production target proposal submitted for Federal approval successfully."
        : "Production target proposal saved as draft successfully.",
      data: result,
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Submit target proposal for Federal review.
 */
async function submitTargetProposalHandler(req, res, next) {
  try {
    const companyScope = req.user && req.user.company_id ? req.user.company_id : null;
    const { version_number, submission_notes } = req.body;
    const assignmentId = req.params.id;

    const result = await companyProductionService.submitTargetProposal({
      assignmentId,
      versionNumber: version_number,
      submissionNotes: submission_notes,
      userId: req.user ? req.user.user_id : null,
      companyScope,
    });
    await safeRecordAudit(req, {
      module: AUDIT_MODULES.COMPANY_PRODUCTIONS,
      action: "update",
      entityId: assignmentId,
      entityLabel: `Target Proposal v${version_number || 1}`,
      summary: "Submitted production target proposal for review",
    });

    return res.status(200).json({
      success: true,
      message: "Production target proposal submitted for Federal review successfully.",
      data: result,
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Review target proposal (Federal / Private authority only: approve, request revision, reject).
 */
async function reviewTargetProposalHandler(req, res, next) {
  try {
    if (req.user && req.user.company_id) {
      return res.status(403).json({
        success: false,
        message: "Forbidden: Company accounts cannot review or approve target proposals.",
      });
    }

    const { decision, review_comments, version_number } = req.body;
    const assignmentId = req.params.id;

    const result = await companyProductionService.reviewTargetProposal({
      assignmentId,
      versionNumber: version_number,
      decision,
      reviewComments: review_comments,
      userId: req.user ? req.user.user_id : null,
    });

    return res.status(200).json({
      success: true,
      message: `Production target proposal marked as ${decision} successfully.`,
      data: result,
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Get approval history audit trail for an assignment's target proposals.
 */
async function getApprovalHistoryHandler(req, res, next) {
  try {
    if (!(await ensureCompanyOwnsAssignment(req, res, req.params.id))) return;
    const version = req.query.version ? parseInt(req.query.version, 10) : null;
    const history = await companyProductionService.getApprovalHistory(req.params.id, version);

    return res.status(200).json({
      success: true,
      data: history,
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Manage reporting responsibilities (department, user, role).
 */
async function manageResponsibilitiesHandler(req, res, next) {
  try {
    if (!(await ensureCompanyOwnsAssignment(req, res, req.params.id))) return;
    const { responsibilities } = req.body;
    const assignmentId = req.params.id;

    const updated = await companyProductionService.manageReportingResponsibilities({
      assignmentId,
      responsibilities,
      userId: req.user ? req.user.user_id : null,
    });
    await safeRecordAudit(req, {
      module: AUDIT_MODULES.COMPANY_PRODUCTIONS,
      action: "update",
      entityId: assignmentId,
      entityLabel: "Reporting Responsibilities",
      summary: "Updated production reporting responsibilities",
    });

    return res.status(200).json({
      success: true,
      message: "Production reporting responsibilities updated successfully.",
      data: updated,
    });
  } catch (error) {
    next(error);
  }
}

/**
 * List reporting responsibilities.
 */
async function listResponsibilitiesHandler(req, res, next) {
  try {
    if (!(await ensureCompanyOwnsAssignment(req, res, req.params.id))) return;
    const responsibilities = await companyProductionService.listReportingResponsibilities(req.params.id);
    return res.status(200).json({
      success: true,
      data: responsibilities,
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Comprehensive production detail view bundle.
 */
async function getProductionDetailHandler(req, res, next) {
  try {
    const companyScope = req.user && req.user.company_id ? req.user.company_id : null;
    const detail = await companyProductionService.getProductionDetail(req.params.id, companyScope);

    return res.status(200).json({
      success: true,
      data: detail,
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Get targets for an assignment.
 */
async function getTargetsByAssignmentHandler(req, res, next) {
  try {
    const assignment = await companyProductionService.getAssignmentById(req.params.id);

    if (req.user && req.user.company_id && assignment.company_id !== req.user.company_id) {
      return res.status(403).json({
        success: false,
        message: "Forbidden: You cannot access targets belonging to another company.",
      });
    }

    const version = req.query.version ? parseInt(req.query.version, 10) : null;
    const targets = await companyProductionService.getTargetsByAssignment(req.params.id, version);

    return res.status(200).json({
      success: true,
      data: targets,
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Submit daily or scheduled production report.
 */
async function submitReportHandler(req, res, next) {
  try {
    const companyScope = req.user && req.user.company_id ? req.user.company_id : null;
    const payload = { ...req.body };

    // If company user, enforce their company ID
    if (companyScope) {
      payload.company_id = companyScope;
    }

    const report = await companyProductionService.submitReport(
      payload,
      req.user ? req.user.user_id : null,
      companyScope
    );
    await safeRecordAudit(req, {
      module: AUDIT_MODULES.COMPANY_PRODUCTIONS,
      action: "create",
      entityId: report?.report_id || report?.id || null,
      entityLabel: report?.reporting_period || payload?.reporting_date || "Production Report",
      summary: "Submitted company production report",
    });

    return res.status(201).json({
      success: true,
      message: "Production report submitted successfully.",
      data: report,
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Get a report by ID.
 */
async function getReportByIdHandler(req, res, next) {
  try {
    const report = await companyProductionService.getReportById(req.params.id);

    if (req.user && req.user.company_id && report.company_id !== req.user.company_id) {
      return res.status(403).json({
        success: false,
        message: "Forbidden: You cannot view reports belonging to another company.",
      });
    }

    return res.status(200).json({
      success: true,
      data: report,
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Update / correct a report.
 */
async function updateReportHandler(req, res, next) {
  try {
    const companyScope = req.user && req.user.company_id ? req.user.company_id : null;
    const report = await companyProductionService.updateReport(
      req.params.id,
      req.body,
      req.user ? req.user.user_id : null,
      companyScope
    );
    await safeRecordAudit(req, {
      module: AUDIT_MODULES.COMPANY_PRODUCTIONS,
      action: "update",
      entityId: req.params.id,
      entityLabel: report?.reporting_period || req.params.id,
      summary: `Updated company production report ${req.params.id}`,
    });

    return res.status(200).json({
      success: true,
      message: "Production report updated successfully.",
      data: report,
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Review / approve / reject a report.
 */
async function reviewReportHandler(req, res, next) {
  try {
    if (req.user?.company_id) {
      return res.status(403).json({
        success: false,
        message: "Company accounts cannot review production reports.",
      });
    }

    const { action, review_comments } = req.body;
    const report = await companyProductionService.reviewReport(
      req.params.id,
      { action, review_comments },
      req.user ? req.user.user_id : null
    );

    return res.status(200).json({
      success: true,
      message: `Production report ${action} successfully.`,
      data: report,
    });
  } catch (error) {
    next(error);
  }
}

/**
 * List production reports with pagination and filtering.
 */
async function listReportsHandler(req, res, next) {
  try {
    const companyScope = req.user && req.user.company_id ? req.user.company_id : null;
    const result = await companyProductionService.listReports(req.query, companyScope);

    return res.status(200).json({
      success: true,
      data: result.reports,
      pagination: {
        total: result.total,
        page: result.page,
        totalPages: result.totalPages,
      },
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Calculation Engine: Get production performance against targets.
 */
async function getPerformanceHandler(req, res, next) {
  try {
    let companyId = req.query.company_id;
    if (req.user && req.user.company_id) {
      companyId = req.user.company_id;
    }

    if (!companyId || !req.query.production_item_id) {
      return res.status(400).json({
        success: false,
        message: "company_id and production_item_id are required query parameters.",
      });
    }

    const performance = await companyProductionService.calculateProductionPerformance({
      companyId,
      productionItemId: req.query.production_item_id,
      startDate: req.query.start_date,
      endDate: req.query.end_date,
      periodType: req.query.period_type || "quarter",
      periodLabel: req.query.period_label,
      asOfDate: req.query.as_of_date,
    });

    return res.status(200).json({
      success: true,
      data: performance,
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Federal Production Dashboard overview.
 */
async function getFederalDashboardHandler(req, res, next) {
  try {
    // Only federal accounts can view overall federal dashboard
    if (req.user && req.user.company_id) {
      return res.status(403).json({
        success: false,
        message: "Forbidden: Company users cannot access the Federal Production Dashboard.",
      });
    }

    const dashboard = await companyProductionService.getFederalDashboard(req.query);
    return res.status(200).json({
      success: true,
      data: dashboard,
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Company Production Dashboard overview.
 */
async function getCompanyDashboardHandler(req, res, next) {
  try {
    let companyId = req.params.companyId || req.query.company_id;

    if (req.user && req.user.company_id) {
      companyId = req.user.company_id;
    }

    if (!companyId) {
      return res.status(400).json({
        success: false,
        message: "Company ID is required.",
      });
    }

    const dashboard = await companyProductionService.getCompanyDashboard(companyId, req.query);
    return res.status(200).json({
      success: true,
      data: dashboard,
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Submit target amendment request for an approved assignment.
 */
async function submitTargetAmendmentHandler(req, res, next) {
  try {
    const { id } = req.params;
    const {
      proposed_annual_target,
      period_allocations,
      amendment_reason,
      effective_date,
      submission_notes,
    } = req.body;

    const companyScope = req.user && req.user.company_id ? req.user.company_id : null;

    const result = await companyProductionService.submitTargetAmendment({
      assignmentId: id,
      proposedAnnualTarget: proposed_annual_target,
      periodAllocations: period_allocations,
      amendmentReason: amendment_reason,
      effectiveDate: effective_date,
      submissionNotes: submission_notes,
      userId: req.user ? req.user.user_id : null,
      companyScope,
    });
    await safeRecordAudit(req, {
      module: AUDIT_MODULES.COMPANY_PRODUCTIONS,
      action: "create",
      entityId: result?.amendment_id || id,
      entityLabel: result?.amendment_reference || "Target Amendment",
      summary: `Submitted target amendment ${result?.amendment_reference || ""}`.trim(),
    });

    return res.status(201).json({
      success: true,
      data: result,
      message: "Target amendment request submitted successfully for Federal review.",
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Get side-by-side comparison between approved target and proposed amendment target.
 */
async function getAmendmentComparisonHandler(req, res, next) {
  try {
    const { id, amendmentId } = req.params;
    const queryAmendmentId = amendmentId || req.query.amendment_id;

    const comparison = await companyProductionService.getAmendmentComparison({
      assignmentId: id,
      amendmentId: queryAmendmentId,
    });

    return res.status(200).json({
      success: true,
      data: comparison,
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Review target amendment (Federal/Private level).
 */
async function reviewTargetAmendmentHandler(req, res, next) {
  try {
    const { amendmentId } = req.params;
    const { decision, review_comments, effective_date } = req.body;

    const result = await companyProductionService.reviewTargetAmendment({
      amendmentId,
      decision,
      reviewComments: review_comments,
      effectiveDate: effective_date,
      userId: req.user ? req.user.user_id : null,
    });

    return res.status(200).json({
      success: true,
      data: result,
      message: `Target amendment review decision '${decision}' successfully recorded.`,
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Revise and resubmit a target amendment.
 */
async function reviseTargetAmendmentHandler(req, res, next) {
  try {
    const { amendmentId } = req.params;
    const {
      proposed_annual_target,
      period_allocations,
      amendment_reason,
      effective_date,
      submission_notes,
    } = req.body;

    const companyScope = req.user && req.user.company_id ? req.user.company_id : null;

    const result = await companyProductionService.reviseTargetAmendment({
      amendmentId,
      proposedAnnualTarget: proposed_annual_target,
      periodAllocations: period_allocations,
      amendmentReason: amendment_reason,
      effectiveDate: effective_date,
      submissionNotes: submission_notes,
      userId: req.user ? req.user.user_id : null,
      companyScope,
    });
    await safeRecordAudit(req, {
      module: AUDIT_MODULES.COMPANY_PRODUCTIONS,
      action: "update",
      entityId: amendmentId,
      entityLabel: result?.amendment_reference || "Target Amendment",
      summary: `Revised target amendment ${result?.amendment_reference || amendmentId}`,
    });

    return res.status(200).json({
      success: true,
      data: result,
      message: "Target amendment revision resubmitted successfully for Federal review.",
    });
  } catch (error) {
    next(error);
  }
}

/**
 * List target amendments for an assignment.
 */
async function listTargetAmendmentsHandler(req, res, next) {
  try {
    const { id } = req.params;
    const filters = { ...req.query, assignment_id: id };
    if (req.user && req.user.company_id) {
      filters.company_id = req.user.company_id;
    }

    const amendments = await companyProductionService.listTargetAmendments(filters);
    return res.status(200).json({
      success: true,
      data: amendments,
    });
  } catch (error) {
    next(error);
  }
}

/**
 * List all target amendments across companies (Federal review view).
 */
async function listAllAmendmentsHandler(req, res, next) {
  try {
    const filters = { ...req.query };
    if (req.user && req.user.company_id) {
      filters.company_id = req.user.company_id;
    }

    const amendments = await companyProductionService.listTargetAmendments(filters);
    return res.status(200).json({
      success: true,
      data: amendments,
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Get target-aligned reporting hierarchy for an assignment.
 */
async function getReportingHierarchyHandler(req, res, next) {
  try {
    const { id } = req.params;
    const { year } = req.query;
    const companyScope = req.user && req.user.company_id ? req.user.company_id : null;

    const result = await companyProductionService.getReportingHierarchy({
      assignmentId: id,
      year,
      companyScope,
    });

    return res.status(200).json({
      success: true,
      data: result,
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Get daily reporting calendar matrix for a specific month.
 */
async function getDailyReportingMatrixHandler(req, res, next) {
  try {
    const { id } = req.params;
    const { month } = req.query;
    const companyScope = req.user && req.user.company_id ? req.user.company_id : null;

    if (!month) {
      return res.status(400).json({
        success: false,
        message: "Query parameter 'month' (YYYY-MM) is required.",
      });
    }

    const result = await companyProductionService.getDailyReportingMatrix({
      assignmentId: id,
      month,
      companyScope,
    });

    return res.status(200).json({
      success: true,
      data: result,
    });
  } catch (error) {
    next(error);
  }
}

async function duplicateAssignmentNextYearHandler(req, res, next) {
  try {
    if (req.user?.company_id) {
      return res.status(403).json({
        success: false,
        message: "Forbidden: Only ministry administrators can roll over assignments to the next year.",
      });
    }
    const created = await companyProductionService.duplicateAssignmentToNextYear(
      req.params.id,
      req.body || {},
      req.user ? req.user.user_id : null
    );
    return res.status(201).json({
      success: true,
      message: "Assignment duplicated for the next reporting year.",
      data: created,
    });
  } catch (err) {
    next(err);
  }
}

async function listCompanyPlansHandler(req, res, next) {
  try {
    const companyScope = req.user?.company_id || null;
    const plans = await companyProductionService.listCompanyPlans(req.query, companyScope);
    return res.status(200).json({ success: true, data: plans });
  } catch (err) {
    next(err);
  }
}

async function initiateCompanyPlanHandler(req, res, next) {
  try {
    if (req.user?.company_id) {
      return res.status(403).json({ success: false, message: "Forbidden." });
    }
    const plan = await companyProductionService.initiateCompanyPlan(req.params.id, req.user?.user_id || null);
    return res.status(200).json({ success: true, message: "Company reporting plan initiated.", data: plan });
  } catch (err) {
    next(err);
  }
}

async function closeCompanyPlanHandler(req, res, next) {
  try {
    if (req.user?.company_id) {
      return res.status(403).json({ success: false, message: "Forbidden." });
    }
    const plan = await companyProductionService.closeCompanyPlan(req.params.id, req.user?.user_id || null);
    return res.status(200).json({ success: true, message: "Company reporting plan closed.", data: plan });
  } catch (err) {
    next(err);
  }
}

async function extendCompanyPlanHandler(req, res, next) {
  try {
    if (req.user?.company_id) {
      return res.status(403).json({ success: false, message: "Forbidden." });
    }
    const plan = await companyProductionService.extendCompanyPlan(req.params.id, req.body || {}, req.user?.user_id || null);
    return res.status(200).json({ success: true, message: "Company reporting plan extended.", data: plan });
  } catch (err) {
    next(err);
  }
}

async function createCompanyPlanHandler(req, res, next) {
  try {
    if (req.user?.company_id) {
      return res.status(403).json({ success: false, message: "Forbidden." });
    }
    const plan = await companyProductionService.createCompanyPlan(req.body, req.user?.user_id || null);
    return res.status(201).json({ success: true, message: "Company reporting plan created.", data: plan });
  } catch (err) {
    next(err);
  }
}

async function updateCompanyPlanHandler(req, res, next) {
  try {
    if (req.user?.company_id) {
      return res.status(403).json({ success: false, message: "Forbidden." });
    }
    const plan = await companyProductionService.updateCompanyPlan(req.params.id, req.body, req.user?.user_id || null);
    return res.status(200).json({ success: true, message: "Company reporting plan updated.", data: plan });
  } catch (err) {
    next(err);
  }
}

async function deleteCompanyPlanHandler(req, res, next) {
  try {
    if (req.user?.company_id) {
      return res.status(403).json({ success: false, message: "Forbidden." });
    }
    await companyProductionService.deleteCompanyPlan(req.params.id);
    return res.status(200).json({ success: true, message: "Company reporting plan deleted." });
  } catch (err) {
    next(err);
  }
}

async function duplicateCompanyPlanHandler(req, res, next) {
  try {
    if (req.user?.company_id) {
      return res.status(403).json({ success: false, message: "Forbidden." });
    }
    const plan = await companyProductionService.duplicateCompanyPlan(req.params.id, req.body || {}, req.user?.user_id || null);
    return res.status(201).json({ success: true, message: "Company reporting plan duplicated for next year.", data: plan });
  } catch (err) {
    next(err);
  }
}

async function getFavoriteAssignmentsHandler(req, res, next) {
  try {
    const favorites = await companyProductionService.getUserFavoriteAssignments(
      req.user?.user_id || null
    );
    return res.status(200).json({ success: true, data: favorites });
  } catch (err) {
    next(err);
  }
}

async function toggleFavoriteAssignmentHandler(req, res, next) {
  try {
    if (!(await ensureCompanyOwnsAssignment(req, res, req.params.id))) return;
    const result = await companyProductionService.toggleUserFavoriteAssignment(
      req.user?.user_id || null,
      req.params.id
    );
    return res.status(200).json({ success: true, data: result });
  } catch (err) {
    next(err);
  }
}

async function unlockReportHandler(req, res, next) {
  try {
    if (req.user && req.user.company_id) {
      return res.status(403).json({
        success: false,
        message: "Forbidden: Company accounts cannot unlock submitted production reports.",
      });
    }
    const result = await companyProductionService.unlockReport(
      req.params.id,
      { reason: req.body?.reason },
      req.user ? req.user.user_id : null
    );
    await safeRecordAudit(req, {
      module: AUDIT_MODULES.COMPANY_PRODUCTIONS,
      action: "update",
      entityId: req.params.id,
      entityLabel: "Production Report Unlock",
      summary: `Unlocked production report ${req.params.id}`,
    });
    return res.status(200).json({
      success: true,
      message: "Production report unlocked for editing.",
      data: result,
    });
  } catch (err) {
    next(err);
  }
}

async function getMonthlyOverviewHandler(req, res, next) {
  try {
    const query = { ...req.query };
    if (req.user && req.user.company_id) {
      query.company_id = req.user.company_id;
    }
    const data = await companyProductionService.getMonthlyReportOverview(query);
    return res.status(200).json({ success: true, data });
  } catch (err) {
    next(err);
  }
}

async function exportReportsHandler(req, res, next) {
  try {
    const query = { ...req.query };
    if (req.user && req.user.company_id) {
      query.company_id = req.user.company_id;
    }
    const { buffer, filename } = await companyProductionService.exportProductionReportsWorkbook(query);
    res.setHeader("Content-Type", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
    res.setHeader("Content-Disposition", `attachment; filename="${filename}"`);
    return res.status(200).send(buffer);
  } catch (err) {
    next(err);
  }
}

async function getReportsMatrixHandler(req, res, next) {
  try {
    const query = { ...req.query };
    if (req.user && req.user.company_id) {
      query.company_id = req.user.company_id;
    }
    const data = await companyProductionService.getReportsMatrix(query);
    return res.status(200).json({ success: true, data });
  } catch (err) {
    next(err);
  }
}

async function exportReportsMatrixHandler(req, res, next) {
  try {
    const query = { ...req.query };
    if (req.user && req.user.company_id) {
      query.company_id = req.user.company_id;
    }
    const { buffer, filename } = await companyProductionService.exportReportsMatrixWorkbook(query);
    res.setHeader("Content-Type", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
    res.setHeader("Content-Disposition", `attachment; filename="${filename}"`);
    return res.status(200).send(buffer);
  } catch (err) {
    next(err);
  }
}

async function exportReportListHandler(req, res, next) {
  try {
    const companyScope = req.user && req.user.company_id ? req.user.company_id : null;
    const { buffer, filename } = await companyProductionService.exportReportListWorkbook(req.query, companyScope);
    res.setHeader("Content-Type", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
    res.setHeader("Content-Disposition", `attachment; filename="${filename}"`);
    return res.status(200).send(buffer);
  } catch (err) {
    next(err);
  }
}

async function setCompanyZeroTargetPermissionHandler(req, res, next) {
  try {
    if (req.user && req.user.company_id) {
      return res.status(403).json({
        success: false,
        message: "Forbidden: Company accounts cannot change zero-target permissions.",
      });
    }
    const result = await companyProductionService.setCompanyZeroTargetPermission(
      req.params.companyId,
      req.body?.allow_zero_production_target
    );
    await safeRecordAudit(req, {
      module: AUDIT_MODULES.COMPANY_PRODUCTIONS,
      action: "update",
      entityId: req.params.companyId,
      entityLabel: result.name || "Company",
      summary: `${result.allow_zero_production_target ? "Enabled" : "Disabled"} zero annual production target for ${result.name}`,
    });
    return res.status(200).json({
      success: true,
      message: `Zero annual production target ${result.allow_zero_production_target ? "enabled" : "disabled"} for ${result.name}.`,
      data: result,
    });
  } catch (err) {
    next(err);
  }
}

module.exports = {
  listCompanyPlansHandler,
  createCompanyPlanHandler,
  updateCompanyPlanHandler,
  deleteCompanyPlanHandler,
  duplicateCompanyPlanHandler,
  initiateCompanyPlanHandler,
  closeCompanyPlanHandler,
  extendCompanyPlanHandler,
  listAssignmentsHandler,
  getFavoriteAssignmentsHandler,
  toggleFavoriteAssignmentHandler,
  getAssignmentByIdHandler,
  createAssignmentHandler,
  updateAssignmentHandler,
  deleteAssignmentHandler,
  duplicateAssignmentNextYearHandler,
  saveTargetHierarchyHandler,
  saveTargetProposalHandler,
  submitTargetProposalHandler,
  reviewTargetProposalHandler,
  getApprovalHistoryHandler,
  manageResponsibilitiesHandler,
  listResponsibilitiesHandler,
  getProductionDetailHandler,
  getTargetsByAssignmentHandler,
  submitReportHandler,
  getReportByIdHandler,
  updateReportHandler,
  unlockReportHandler,
  reviewReportHandler,
  listReportsHandler,
  getMonthlyOverviewHandler,
  exportReportsHandler,
  getReportsMatrixHandler,
  exportReportsMatrixHandler,
  exportReportListHandler,
  setCompanyZeroTargetPermissionHandler,
  getPerformanceHandler,
  getFederalDashboardHandler,
  getCompanyDashboardHandler,
  submitTargetAmendmentHandler,
  getAmendmentComparisonHandler,
  reviewTargetAmendmentHandler,
  reviseTargetAmendmentHandler,
  listTargetAmendmentsHandler,
  listAllAmendmentsHandler,
  getReportingHierarchyHandler,
  getDailyReportingMatrixHandler,
};