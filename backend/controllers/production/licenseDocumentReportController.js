"use strict";

const { Op } = require("sequelize");
const {
  LicenseDocumentReport,
  CompanyLicense,
  LicenseType,
  CompanyProductionAssignment,
  ProductionItem,
  Company,
  User,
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

    const fmtDate = (d) => (d ? new Date(d).toISOString().slice(0, 10) : "");
    const sheetData = rows.map((r) => ({
      Company: r.company?.name || "",
      "Company Code": r.company?.code || "",
      "License Number": r.license?.license_number || "",
      "License Type": r.license?.licenseType?.name || "",
      Region: r.license?.region || "",
      "Item / Mineral": r.assignment?.productionItem?.name || "—",
      "Reporting Period": r.reporting_period_label || "",
      "Report Title": r.title || "",
      "Report Date": r.report_date || "",
      "Submitted On": fmtDate(r.created_at),
      "Submitted By": r.submitter?.full_name || "—",
      "Submitter Email": r.submitter?.email || "—",
      "Submitter Phone": r.submitter?.phone_number || "—",
      Status: r.status || "",
      "Reviewed By": r.reviewer?.full_name || "",
      "Reviewed On": fmtDate(r.reviewed_at),
      "Review Comment": r.review_comment || "",
      Notes: r.notes || "",
      "Has Attachment": Array.isArray(r.attachments) && r.attachments.length > 0 ? "Yes" : "No",
    }));

    const wb = XLSX.utils.book_new();
    const ws = XLSX.utils.json_to_sheet(
      sheetData.length > 0 ? sheetData : [{ Message: "No document reports match the selected filters." }]
    );
    XLSX.utils.book_append_sheet(wb, ws, "Document Reports");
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
