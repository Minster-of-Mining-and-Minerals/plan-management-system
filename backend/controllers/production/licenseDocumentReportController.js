"use strict";

const { Op } = require("sequelize");
const {
  LicenseDocumentReport,
  CompanyLicense,
  LicenseType,
  CompanyProductionAssignment,
  CompanyReportingPlan,
  ProductionItem,
  Company,
  User,
  sequelize,
} = require("../../models");
const { AUDIT_MODULES, safeRecordAudit } = require("../../services/auditLogService");

async function listAllDocumentReports(req, res) {
  try {
    const where = {};
    if (req.user?.company_id) {
      where.company_id = req.user.company_id;
    } else if (req.query.company_id) {
      where.company_id = req.query.company_id;
    }
    if (req.query.license_id) {
      where.license_id = req.query.license_id;
    }
    if (req.query.assignment_id) {
      where.assignment_id = req.query.assignment_id;
    }
    if (req.query.status) {
      where.status = req.query.status;
    }
    if (req.query.start_date || req.query.end_date) {
      where.report_date = {};
      if (req.query.start_date) where.report_date[Op.gte] = req.query.start_date;
      if (req.query.end_date) where.report_date[Op.lte] = req.query.end_date;
    }

    const reports = await LicenseDocumentReport.findAll({
      where,
      include: [
        { model: Company, as: "company", attributes: ["company_id", "name"] },
        {
          model: CompanyLicense,
          as: "license",
          attributes: ["license_id", "license_number", "license_name", "license_type_id"],
          required: Boolean(req.query.license_type_id),
          ...(req.query.license_type_id ? { where: { license_type_id: req.query.license_type_id } } : {}),
          include: [{ model: LicenseType, as: "licenseType", attributes: ["license_type_id", "name", "code", "reporting_mode"] }],
        },
        {
          model: CompanyProductionAssignment,
          as: "assignment",
          attributes: ["assignment_id", "production_item_id", "mineral_id"],
          required: Boolean(req.query.production_item_id),
          ...(req.query.production_item_id
            ? {
                where: {
                  [Op.or]: [
                    { production_item_id: req.query.production_item_id },
                    { mineral_id: req.query.production_item_id },
                  ],
                },
              }
            : {}),
          include: [{ model: ProductionItem, as: "productionItem", attributes: ["production_item_id", "name", "code"] }],
        },
        { model: User, as: "submitter", attributes: ["user_id", "full_name", "email"] },
        { model: User, as: "reviewer", attributes: ["user_id", "full_name", "email"] },
      ],
      order: [["report_date", "DESC"], ["created_at", "DESC"]],
    });

    return res.status(200).json({ success: true, data: reports });
  } catch (err) {
    console.error("Error listing document reports:", err);
    return res.status(500).json({ success: false, message: err.message });
  }
}

/**
 * Excel export of the Document Reports tab (exploration / document-only reporting).
 * Same filters as listAllDocumentReports plus the tab's search text.
 * Attached documents are NOT exported, only a "Has Attachment" Yes/No column.
 */
async function exportAllDocumentReports(req, res) {
  try {
    const XLSX = require("xlsx");
    const where = {};
    if (req.user?.company_id) {
      where.company_id = req.user.company_id;
    } else if (req.query.company_id) {
      where.company_id = req.query.company_id;
    }
    if (req.query.license_id) where.license_id = req.query.license_id;
    if (req.query.assignment_id) where.assignment_id = req.query.assignment_id;
    if (req.query.status) where.status = req.query.status;
    if (req.query.start_date || req.query.end_date) {
      where.report_date = {};
      if (req.query.start_date) where.report_date[Op.gte] = req.query.start_date;
      if (req.query.end_date) where.report_date[Op.lte] = req.query.end_date;
    }

    const reports = await LicenseDocumentReport.findAll({
      where,
      include: [
        { model: Company, as: "company", attributes: ["company_id", "name", "code"] },
        {
          model: CompanyLicense,
          as: "license",
          attributes: ["license_id", "license_number", "license_name", "license_type_id", "region"],
          required: Boolean(req.query.license_type_id),
          ...(req.query.license_type_id ? { where: { license_type_id: req.query.license_type_id } } : {}),
          include: [{ model: LicenseType, as: "licenseType", attributes: ["license_type_id", "name", "code", "reporting_mode"] }],
        },
        {
          model: CompanyProductionAssignment,
          as: "assignment",
          attributes: ["assignment_id", "production_item_id", "mineral_id"],
          required: Boolean(req.query.production_item_id),
          ...(req.query.production_item_id
            ? {
                where: {
                  [Op.or]: [
                    { production_item_id: req.query.production_item_id },
                    { mineral_id: req.query.production_item_id },
                  ],
                },
              }
            : {}),
          include: [{ model: ProductionItem, as: "productionItem", attributes: ["production_item_id", "name", "code"] }],
        },
        { model: User, as: "submitter", attributes: ["user_id", "full_name", "email", "phone_number"] },
        { model: User, as: "reviewer", attributes: ["user_id", "full_name"] },
      ],
      order: [["report_date", "DESC"], ["created_at", "DESC"]],
    });

    const q = String(req.query.search || "").trim().toLowerCase();
    const rows = q
      ? reports.filter((r) =>
          [
            r.title,
            r.company?.name,
            r.license?.license_number,
            r.license?.licenseType?.name,
            r.assignment?.productionItem?.name,
            r.reporting_period_label,
          ].some((v) => String(v || "").toLowerCase().includes(q))
        )
      : reports;

    const includeUsers = String(req.query.include_users ?? "true").toLowerCase() !== "false";

    // Bulk active user counts per company
    const userCountsRaw = await User.findAll({
      attributes: [
        "company_id",
        [sequelize.fn("COUNT", sequelize.col("user_id")), "user_count"],
      ],
      where: { company_id: { [Op.ne]: null }, is_active: true },
      group: ["company_id"],
      raw: true,
    });
    const userCountByCompanyId = new Map();
    for (const uRow of userCountsRaw) {
      if (uRow.company_id) userCountByCompanyId.set(uRow.company_id, Number(uRow.user_count || 0));
    }

    const fmtDate = (d) => (d ? new Date(d).toISOString().slice(0, 10) : "");
    const sheetData = rows.map((r) => {
      const obj = {
        Company: r.company?.name || "",
        "License Number": r.license?.license_number || "",
        "License Type": r.license?.licenseType?.name || "",
        Region: r.license?.region || "",
        "User Accounts": userCountByCompanyId.get(r.company_id) || 0,
        Period: r.reporting_period_label || r.report_date || "",
        "Document Title": r.title || "",
        "Report Date": r.report_date || "",
        Status: r.status || "",
        "Reviewed By": r.reviewer?.full_name || "",
        "Reviewed On": fmtDate(r.reviewed_at),
        Notes: r.notes || "",
        Attachments: Array.isArray(r.attachments) ? r.attachments.length : 0,
      };
      if (includeUsers) {
        obj["Submitted By"] = r.submitter?.full_name || "Removed / Unknown User";
        obj["Submitter Email"] = r.submitter?.email || "—";
        obj["Submitter Phone"] = r.submitter?.phone_number || "—";
      }
      return obj;
    });

    // Second sheet: Missing documents for exploration (document_only) licenses
    const { generateCalendarPeriods, normalizeCalendarSystem } = require("../../utils/calendarUtils");
    const todayStr = new Date().toISOString().slice(0, 10);
    let plan = null;
    if (req.query.plan_id && req.query.plan_id !== "all") {
      plan = await CompanyReportingPlan.findByPk(req.query.plan_id);
    }
    if (!plan) {
      const plans = await CompanyReportingPlan.findAll({ order: [["start_date", "DESC"]] });
      plan = plans.find((p) => p.start_date <= todayStr && todayStr <= p.end_date) || plans[0] || null;
    }
    const rangeStart = req.query.start_date || (plan ? String(plan.start_date).slice(0, 10) : `${new Date().getFullYear()}-07-08`);
    const rangeEnd = req.query.end_date || (plan ? String(plan.end_date).slice(0, 10) : `${new Date().getFullYear() + 1}-07-07`);
    const cal = normalizeCalendarSystem(plan?.calendar_system || "EC", "EC");
    const closedPeriods = generateCalendarPeriods(rangeStart, rangeEnd, "monthly", cal).filter(
      (p) => String(p.end_date).slice(0, 10) < todayStr
    );

    const expLicWhere = {};
    if (req.user?.company_id) expLicWhere.company_id = req.user.company_id;
    else if (req.query.company_id) expLicWhere.company_id = req.query.company_id;
    if (req.query.license_type_id) expLicWhere.license_type_id = req.query.license_type_id;

    const explorationLicenses = await CompanyLicense.findAll({
      where: expLicWhere,
      include: [
        { model: Company, as: "company", attributes: ["company_id", "name"], required: true },
        {
          model: LicenseType,
          as: "licenseType",
          attributes: ["license_type_id", "name", "reporting_mode"],
          where: { reporting_mode: "document_only" },
          required: true,
        },
      ],
    });

    const expLicIds = explorationLicenses.map((l) => l.license_id);
    const allExpDocs = expLicIds.length
      ? await LicenseDocumentReport.findAll({
          where: {
            license_id: expLicIds,
            report_date: { [Op.gte]: rangeStart, [Op.lte]: rangeEnd },
          },
          attributes: ["license_id", "report_date", "reporting_period_label"],
          raw: true,
        })
      : [];

    const missingRows = [];
    for (const lic of explorationLicenses) {
      const licDocs = allExpDocs.filter((d) => d.license_id === lic.license_id);
      const missingPeriods = [];
      for (const p of closedPeriods) {
        const pStart = String(p.start_date).slice(0, 10);
        const pEnd = String(p.end_date).slice(0, 10);
        const pLabel = p.period_label || p.label || `${pStart} – ${pEnd}`;
        const hasDoc = licDocs.some(
          (d) =>
            (d.report_date >= pStart && d.report_date <= pEnd) ||
            (d.reporting_period_label &&
              pLabel &&
              String(d.reporting_period_label).toLowerCase().includes(String(pLabel).split("(")[0].trim().toLowerCase()))
        );
        if (!hasDoc) {
          missingPeriods.push(pLabel);
        }
      }
      if (missingPeriods.length > 0) {
        missingRows.push({
          Company: lic.company?.name || "",
          License: lic.license_number || "",
          Region: lic.region || "—",
          "User Accounts": userCountByCompanyId.get(lic.company_id) || 0,
          "Missing Periods": missingPeriods.join("; "),
        });
      }
    }

    const wb = XLSX.utils.book_new();
    const ws = XLSX.utils.json_to_sheet(
      sheetData.length > 0 ? sheetData : [{ Message: "No document reports match the selected filters." }]
    );
    XLSX.utils.book_append_sheet(wb, ws, "Document Reports");

    const wsMissing = XLSX.utils.json_to_sheet(
      missingRows.length > 0 ? missingRows : [{ Message: "No missing exploration documents for closed periods." }]
    );
    XLSX.utils.book_append_sheet(wb, wsMissing, "Missing documents");
    const buffer = XLSX.write(wb, { type: "buffer", bookType: "xlsx" });
    const filename = `exploration-document-reports-${new Date().toISOString().slice(0, 10)}.xlsx`;
    res.setHeader("Content-Type", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
    res.setHeader("Content-Disposition", `attachment; filename="${filename}"`);
    return res.status(200).send(buffer);
  } catch (err) {
    console.error("Error exporting document reports:", err);
    return res.status(500).json({ success: false, message: err.message });
  }
}

async function listLicenseDocumentReports(req, res) {
  try {
    const { id: licenseId } = req.params;
    const license = await CompanyLicense.findByPk(licenseId, {
      include: [{ model: LicenseType, as: "licenseType" }],
    });
    if (!license) {
      return res.status(404).json({ success: false, message: "License not found." });
    }
    if (req.user?.company_id && license.company_id !== req.user.company_id) {
      return res.status(403).json({ success: false, message: "Access denied." });
    }

    const where = { license_id: licenseId };
    if (req.query.assignment_id) {
      where.assignment_id = req.query.assignment_id;
    }

    const reports = await LicenseDocumentReport.findAll({
      where,
      include: [
        {
          model: CompanyProductionAssignment,
          as: "assignment",
          attributes: ["assignment_id", "production_item_id"],
          include: [{ model: ProductionItem, as: "productionItem", attributes: ["production_item_id", "name", "code"] }],
        },
        { model: User, as: "submitter", attributes: ["user_id", "full_name", "email"] },
        { model: User, as: "reviewer", attributes: ["user_id", "full_name", "email"] },
      ],
      order: [["report_date", "DESC"], ["created_at", "DESC"]],
    });

    return res.status(200).json({ success: true, data: reports });
  } catch (err) {
    console.error("Error listing license document reports:", err);
    return res.status(500).json({ success: false, message: err.message });
  }
}

async function createLicenseDocumentReport(req, res) {
  try {
    const { id: licenseId } = req.params;
    const license = await CompanyLicense.findByPk(licenseId, {
      include: [{ model: LicenseType, as: "licenseType" }],
    });
    if (!license) {
      return res.status(404).json({ success: false, message: "License not found." });
    }
    if (req.user?.company_id && license.company_id !== req.user.company_id) {
      return res.status(403).json({ success: false, message: "Access denied." });
    }
    if (license.licenseType?.reporting_mode !== "document_only") {
      return res.status(400).json({
        success: false,
        message: "This license category uses production target reporting, not document-only reporting.",
      });
    }

    const { title, report_date, reporting_year, reporting_period_label, notes, attachments, assignment_id } = req.body;
    if (!title || !String(title).trim()) {
      return res.status(400).json({ success: false, message: "Document report title is required." });
    }
    const cleanAttachments = Array.isArray(attachments) ? attachments : [];
    if (cleanAttachments.length === 0) {
      return res.status(400).json({
        success: false,
        message: "Please attach at least one report document.",
      });
    }

    const today = new Date().toISOString().slice(0, 10);
    const created = await LicenseDocumentReport.create({
      company_id: license.company_id,
      license_id: licenseId,
      assignment_id: assignment_id || null,
      submitted_by: req.user?.user_id || null,
      reporting_year: reporting_year ? Number(reporting_year) : new Date().getFullYear(),
      reporting_period_label: reporting_period_label ? String(reporting_period_label).trim() : null,
      report_date: report_date || today,
      title: String(title).trim(),
      notes: notes ? String(notes).trim() : null,
      attachments: cleanAttachments,
      status: "submitted",
    });
    await safeRecordAudit(req, {
      module: AUDIT_MODULES.COMPANY_PRODUCTIONS,
      action: "create",
      entityId: created?.report_id || null,
      entityLabel: created?.title || "Document Report",
      summary: `Submitted license document report: ${created?.title || ""}`.trim(),
    });

    return res.status(201).json({ success: true, data: created });
  } catch (err) {
    console.error("Error creating document report:", err);
    return res.status(500).json({ success: false, message: err.message });
  }
}

async function updateLicenseDocumentReport(req, res) {
  try {
    const { reportId } = req.params;
    const report = await LicenseDocumentReport.findByPk(reportId);
    if (!report) {
      return res.status(404).json({ success: false, message: "Document report not found." });
    }
    if (req.user?.company_id && req.user.company_id !== report.company_id) {
      return res.status(403).json({ success: false, message: "Access denied for this document report." });
    }

    const { title, report_date, reporting_year, reporting_period_label, notes, attachments } = req.body;
    if (title !== undefined && !String(title).trim()) {
      return res.status(400).json({ success: false, message: "Document report title is required." });
    }
    if (attachments !== undefined) {
      const cleanAttachments = Array.isArray(attachments) ? attachments : [];
      if (cleanAttachments.length === 0) {
        return res.status(400).json({
          success: false,
          message: "Please attach at least one report document.",
        });
      }
      report.attachments = cleanAttachments;
    }
    if (title !== undefined) report.title = String(title).trim();
    if (report_date !== undefined) report.report_date = report_date || report.report_date;
    if (reporting_year !== undefined) report.reporting_year = Number(reporting_year) || report.reporting_year;
    if (reporting_period_label !== undefined) {
      report.reporting_period_label = reporting_period_label ? String(reporting_period_label).trim() : null;
    }
    if (notes !== undefined) report.notes = notes ? String(notes).trim() : null;
    report.status = "submitted";
    await report.save();
    await safeRecordAudit(req, {
      module: AUDIT_MODULES.COMPANY_PRODUCTIONS,
      action: "update",
      entityId: reportId,
      entityLabel: report?.title || reportId,
      summary: `Updated license document report: ${report?.title || reportId}`,
    });

    return res.status(200).json({ success: true, data: report });
  } catch (err) {
    console.error("Error updating document report:", err);
    return res.status(500).json({ success: false, message: err.message });
  }
}

async function reviewLicenseDocumentReport(req, res) {
  try {
    if (req.user?.company_id) {
      return res.status(403).json({ success: false, message: "Only ministry reviewers can review reports." });
    }
    const { reportId } = req.params;
    const report = await LicenseDocumentReport.findByPk(reportId);
    if (!report) {
      return res.status(404).json({ success: false, message: "Document report not found." });
    }
    await report.update({
      status: "reviewed",
      reviewed_by: req.user?.user_id || null,
      reviewed_at: new Date(),
      review_comment: req.body?.review_comment ? String(req.body.review_comment).trim() : null,
    });
    await safeRecordAudit(req, {
      module: AUDIT_MODULES.COMPANY_PRODUCTIONS,
      action: "update",
      entityId: reportId,
      entityLabel: report?.title || reportId,
      summary: `Reviewed license document report: ${report?.title || reportId}`,
    });
    return res.status(200).json({ success: true, data: report });
  } catch (err) {
    console.error("Error reviewing document report:", err);
    return res.status(500).json({ success: false, message: err.message });
  }
}

module.exports = {
  listAllDocumentReports,
  exportAllDocumentReports,
  listLicenseDocumentReports,
  createLicenseDocumentReport,
  updateLicenseDocumentReport,
  reviewLicenseDocumentReport,
};
