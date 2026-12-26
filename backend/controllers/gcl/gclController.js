"use strict";

const gclService = require("../../services/gcl/gclService");
const { AUDIT_MODULES, safeRecordAudit } = require("../../services/auditLogService");

function scopedProducerOf(req) {
  return req.user?.gcl_producer_id || null;
}

function sendErr(res, next, err) {
  if (err && err.status) {
    return res.status(err.status).json({ success: false, message: err.message });
  }
  return next(err);
}

async function listProducersHandler(req, res, next) {
  try {
    const data = await gclService.listProducers(req.query, scopedProducerOf(req));
    return res.status(200).json({ success: true, data });
  } catch (err) {
    return sendErr(res, next, err);
  }
}

async function getProducerByIdHandler(req, res, next) {
  try {
    const scopedId = scopedProducerOf(req);
    if (scopedId && scopedId !== req.params.id) {
      return res.status(403).json({ success: false, message: "Forbidden: cannot access another GCL producer." });
    }
    const data = await gclService.getProducerById(req.params.id);
    return res.status(200).json({ success: true, data });
  } catch (err) {
    return sendErr(res, next, err);
  }
}

async function createProducerHandler(req, res, next) {
  try {
    if (scopedProducerOf(req)) {
      return res.status(403).json({ success: false, message: "Forbidden: GCL producer accounts cannot create producers." });
    }
    const data = await gclService.createProducer(req.body);
    await safeRecordAudit(req, {
      module: AUDIT_MODULES.GCL_PRODUCERS,
      action: "create",
      entityId: data.producer_id,
      entityLabel: data.name,
      summary: `Created GCL producer ${data.name} (${data.code})`,
    });
    return res.status(201).json({ success: true, message: "GCL producer created successfully.", data });
  } catch (err) {
    return sendErr(res, next, err);
  }
}

async function updateProducerHandler(req, res, next) {
  try {
    const scopedId = scopedProducerOf(req);
    if (scopedId && scopedId !== req.params.id) {
      return res.status(403).json({ success: false, message: "Forbidden: cannot update another GCL producer." });
    }
    const data = await gclService.updateProducer(req.params.id, req.body);
    await safeRecordAudit(req, {
      module: AUDIT_MODULES.GCL_PRODUCERS,
      action: "update",
      entityId: req.params.id,
      entityLabel: data.name,
      summary: `Updated GCL producer ${data.name}`,
    });
    return res.status(200).json({ success: true, message: "GCL producer updated successfully.", data });
  } catch (err) {
    return sendErr(res, next, err);
  }
}

async function deleteProducerHandler(req, res, next) {
  try {
    if (scopedProducerOf(req)) {
      return res.status(403).json({ success: false, message: "Forbidden." });
    }
    const data = await gclService.deleteProducer(req.params.id);
    await safeRecordAudit(req, {
      module: AUDIT_MODULES.GCL_PRODUCERS,
      action: "delete",
      entityId: req.params.id,
      entityLabel: req.params.id,
      summary: "Deleted GCL producer",
    });
    return res.status(200).json({ success: true, message: "GCL producer deleted successfully.", data });
  } catch (err) {
    return sendErr(res, next, err);
  }
}

// Departments
async function listStructuresHandler(req, res, next) {
  try {
    const scopedId = scopedProducerOf(req);
    if (scopedId && scopedId !== req.params.id) {
      return res.status(403).json({ success: false, message: "Forbidden." });
    }
    const data = await gclService.listStructures(req.params.id);
    return res.status(200).json({ success: true, data });
  } catch (err) {
    return sendErr(res, next, err);
  }
}

async function createStructureHandler(req, res, next) {
  try {
    const scopedId = scopedProducerOf(req);
    if (scopedId && scopedId !== req.params.id) {
      return res.status(403).json({ success: false, message: "Forbidden." });
    }
    const data = await gclService.createStructure(req.params.id, req.body);
    await safeRecordAudit(req, {
      module: AUDIT_MODULES.GCL_STRUCTURES,
      action: "create",
      entityId: data.gcl_structure_id,
      entityLabel: data.name,
      summary: `Created GCL department ${data.name}`,
    });
    return res.status(201).json({ success: true, message: "Department created successfully.", data });
  } catch (err) {
    return sendErr(res, next, err);
  }
}

async function updateStructureHandler(req, res, next) {
  try {
    const scopedId = scopedProducerOf(req);
    if (scopedId && scopedId !== req.params.id) {
      return res.status(403).json({ success: false, message: "Forbidden." });
    }
    const data = await gclService.updateStructure(req.params.id, req.params.structureId, req.body);
    await safeRecordAudit(req, {
      module: AUDIT_MODULES.GCL_STRUCTURES,
      action: "update",
      entityId: data.gcl_structure_id,
      entityLabel: data.name,
      summary: `Updated GCL department ${data.name}`,
    });
    return res.status(200).json({ success: true, message: "Department updated successfully.", data });
  } catch (err) {
    return sendErr(res, next, err);
  }
}

async function deleteStructureHandler(req, res, next) {
  try {
    const scopedId = scopedProducerOf(req);
    if (scopedId && scopedId !== req.params.id) {
      return res.status(403).json({ success: false, message: "Forbidden." });
    }
    const data = await gclService.deleteStructure(req.params.id, req.params.structureId);
    await safeRecordAudit(req, {
      module: AUDIT_MODULES.GCL_STRUCTURES,
      action: "delete",
      entityId: req.params.structureId,
      entityLabel: req.params.structureId,
      summary: "Deleted GCL department",
    });
    return res.status(200).json({ success: true, message: "Department deleted successfully.", data });
  } catch (err) {
    return sendErr(res, next, err);
  }
}

// Branding / Settings
async function getBrandingHandler(req, res, next) {
  try {
    const scopedId = scopedProducerOf(req);
    if (scopedId && scopedId !== req.params.id) {
      return res.status(403).json({ success: false, message: "Forbidden." });
    }
    const data = await gclService.getProducerBranding(req.params.id);
    return res.status(200).json({ success: true, data });
  } catch (err) {
    return sendErr(res, next, err);
  }
}

async function upsertBrandingHandler(req, res, next) {
  try {
    const scopedId = scopedProducerOf(req);
    if (scopedId && scopedId !== req.params.id) {
      return res.status(403).json({ success: false, message: "Forbidden." });
    }
    const data = await gclService.upsertProducerBranding(req.params.id, req.body);
    await safeRecordAudit(req, {
      module: AUDIT_MODULES.BRANDING_SETTINGS,
      action: "update",
      entityId: req.params.id,
      entityLabel: data.system_name_full || req.params.id,
      summary: "Updated GCL producer settings & branding",
    });
    return res.status(200).json({ success: true, message: "Settings saved successfully.", data });
  } catch (err) {
    return sendErr(res, next, err);
  }
}

// Sites & Facilities
async function listSitesHandler(req, res, next) {
  try {
    const data = await gclService.listSites({
      ...req.query,
      ...(scopedProducerOf(req) ? { gcl_producer_id: scopedProducerOf(req) } : {}),
    });
    return res.status(200).json({ success: true, data });
  } catch (err) {
    return sendErr(res, next, err);
  }
}

async function createSiteHandler(req, res, next) {
  try {
    const data = await gclService.createSite(req.body);
    return res.status(201).json({ success: true, message: "GCL site created successfully.", data });
  } catch (err) {
    return sendErr(res, next, err);
  }
}

async function createFacilityHandler(req, res, next) {
  try {
    const data = await gclService.createFacility(req.params.siteId, req.body);
    return res.status(201).json({ success: true, message: "GCL facility created successfully.", data });
  } catch (err) {
    return sendErr(res, next, err);
  }
}

async function listFacilitiesHandler(req, res, next) {
  try {
    const producerId = req.params.id || req.query.gcl_producer_id || scopedProducerOf(req);
    const data = await gclService.listFacilities(producerId);
    return res.status(200).json({ success: true, data });
  } catch (err) {
    return sendErr(res, next, err);
  }
}

async function createProducerFacilityHandler(req, res, next) {
  try {
    const scopedId = scopedProducerOf(req);
    if (scopedId && scopedId !== req.params.id) {
      return res.status(403).json({ success: false, message: "Forbidden." });
    }
    const data = await gclService.createFacilityForProducer(req.params.id, req.body);
    return res.status(201).json({ success: true, message: "Facility created successfully.", data });
  } catch (err) {
    return sendErr(res, next, err);
  }
}

async function updateProducerFacilityHandler(req, res, next) {
  try {
    const scopedId = scopedProducerOf(req);
    if (scopedId && scopedId !== req.params.id) {
      return res.status(403).json({ success: false, message: "Forbidden." });
    }
    const data = await gclService.updateFacilityForProducer(req.params.id, req.params.facilityId, req.body);
    return res.status(200).json({ success: true, message: "Facility updated successfully.", data });
  } catch (err) {
    return sendErr(res, next, err);
  }
}

async function deleteProducerFacilityHandler(req, res, next) {
  try {
    const scopedId = scopedProducerOf(req);
    if (scopedId && scopedId !== req.params.id) {
      return res.status(403).json({ success: false, message: "Forbidden." });
    }
    const data = await gclService.deleteFacilityForProducer(req.params.id, req.params.facilityId);
    return res.status(200).json({ success: true, message: "Facility deleted successfully.", data });
  } catch (err) {
    return sendErr(res, next, err);
  }
}

// Daily Reports & Dashboard
async function listDailyReportsHandler(req, res, next) {
  try {
    const data = await gclService.listDailyReports(req.query, scopedProducerOf(req));
    return res.status(200).json({ success: true, data });
  } catch (err) {
    return sendErr(res, next, err);
  }
}

async function createDailyReportHandler(req, res, next) {
  try {
    const data = await gclService.createDailyReport(req.body, req.user?.user_id, scopedProducerOf(req));
    await safeRecordAudit(req, {
      module: AUDIT_MODULES.GCL_DAILY_REPORTS,
      action: "create",
      entityId: data.report_id,
      entityLabel: `GCL Report ${data.report_date}`,
      summary: `Created GCL daily report for ${data.report_date}`,
    });
    return res.status(201).json({ success: true, message: "GCL daily report draft created.", data });
  } catch (err) {
    return sendErr(res, next, err);
  }
}

async function updateDailyReportHandler(req, res, next) {
  try {
    const data = await gclService.updateDailyReport(req.params.reportId, req.body, scopedProducerOf(req));
    return res.status(200).json({ success: true, message: "GCL daily report updated.", data });
  } catch (err) {
    return sendErr(res, next, err);
  }
}

async function submitDailyReportHandler(req, res, next) {
  try {
    const data = await gclService.submitDailyReport(req.params.reportId, req.user?.user_id, scopedProducerOf(req));
    await safeRecordAudit(req, {
      module: AUDIT_MODULES.GCL_DAILY_REPORTS,
      action: "update",
      entityId: data.report_id,
      entityLabel: `GCL Report ${data.report_date}`,
      summary: `Submitted GCL daily report for ${data.report_date} for review`,
    });
    return res.status(200).json({ success: true, message: "GCL daily report submitted for review.", data });
  } catch (err) {
    return sendErr(res, next, err);
  }
}

async function reviewDailyReportHandler(req, res, next) {
  try {
    const data = await gclService.reviewDailyReport(req.params.reportId, req.body, req.user?.user_id);
    await safeRecordAudit(req, {
      module: AUDIT_MODULES.GCL_DAILY_REPORTS,
      action: "update",
      entityId: data.report_id,
      entityLabel: `GCL Report ${data.report_date}`,
      summary: `Marked GCL daily report (${data.report_date}) as ${data.status}`,
    });
    return res.status(200).json({ success: true, message: `GCL daily report ${data.status}.`, data });
  } catch (err) {
    return sendErr(res, next, err);
  }
}

async function getDashboardHandler(req, res, next) {
  try {
    const scopedId = scopedProducerOf(req) || req.params.id || null;
    const data = await gclService.getOperationsDashboard(req.query, scopedId);
    return res.status(200).json({ success: true, data });
  } catch (err) {
    return sendErr(res, next, err);
  }
}

module.exports = {
  listProducersHandler,
  getProducerByIdHandler,
  createProducerHandler,
  updateProducerHandler,
  deleteProducerHandler,
  listStructuresHandler,
  createStructureHandler,
  updateStructureHandler,
  deleteStructureHandler,
  getBrandingHandler,
  upsertBrandingHandler,
  listSitesHandler,
  createSiteHandler,
  createFacilityHandler,
  listFacilitiesHandler,
  createProducerFacilityHandler,
  updateProducerFacilityHandler,
  deleteProducerFacilityHandler,
  listDailyReportsHandler,
  createDailyReportHandler,
  updateDailyReportHandler,
  submitDailyReportHandler,
  reviewDailyReportHandler,
  getDashboardHandler,
};
