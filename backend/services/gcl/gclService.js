"use strict";

const { Op } = require("sequelize");
const {
  GclProducer,
  GclStructure,
  GclProducerBrandingSetting,
  GclSite,
  GclFacility,
  GclDailyReport,
  GclReportObservation,
  GclProductionItem,
  GoldMeasurementUnit,
  Region,
  User,
  Role,
  sequelize,
} = require("../../models");
const {
  convertGregorianToEthiopian,
  convertEthiopianToGregorian,
  generateCalendarPeriods: generateEcCalendarPeriods,
} = require("../../utils/calendarUtils");

function getEcMonthAndYtdWindow(refDateStr) {
  const ec = convertGregorianToEthiopian(refDateStr);
  if (!ec) {
    return {
      ecMonthName: refDateStr.slice(0, 7),
      mtdStart: `${refDateStr.slice(0, 7)}-01`,
      mtdEnd: refDateStr,
      ytdStart: `${refDateStr.slice(0, 4)}-01-01`,
      ytdEnd: refDateStr,
    };
  }
  const fiscalStartEcYear = ec.month >= 11 ? ec.year : ec.year - 1;
  const ytdStart = convertEthiopianToGregorian(fiscalStartEcYear, 11, 1).dateStr;
  const fiscalEndEcYear = fiscalStartEcYear + 1;
  const ytdEnd = convertEthiopianToGregorian(fiscalEndEcYear, 10, 30).dateStr;
  const ecSlices = generateEcCalendarPeriods(ytdStart, ytdEnd, "monthly", "EC");
  const currentSlice =
    ecSlices.find((s) => refDateStr >= s.start_date && refDateStr <= s.end_date) ||
    ecSlices[ecSlices.length - 1];
  const EC_MONTH_NAMES = {
    1: "Meskerem",
    2: "Tikimt",
    3: "Hidar",
    4: "Tahsas",
    5: "Tir",
    6: "Yekatit",
    7: "Megabit",
    8: "Miazia",
    9: "Ginbot",
    10: "Sene",
    11: "Hamle",
    12: "Nehase",
    13: "Nehase",
  };
  return {
    ecMonthName: EC_MONTH_NAMES[ec.month] || currentSlice?.label || "EC Month",
    mtdStart: currentSlice ? currentSlice.start_date : ytdStart,
    mtdEnd: currentSlice ? (currentSlice.end_date < refDateStr ? currentSlice.end_date : refDateStr) : refDateStr,
    ytdStart,
    ytdEnd: refDateStr,
  };
}

function buildOperationalWindow(reportDate) {
  const start = new Date(`${reportDate}T08:00:00.000Z`);
  const end = new Date(start.getTime() + 24 * 60 * 60 * 1000);
  return { start, end };
}

async function listProducers(query = {}, scopedProducerId = null) {
  const where = {};
  if (scopedProducerId) {
    where.producer_id = scopedProducerId;
  }
  if (query.is_active !== undefined) {
    where.is_active = String(query.is_active) === "true";
  }
  if (query.search) {
    const q = `%${String(query.search).trim()}%`;
    where[Op.or] = [{ name: { [Op.iLike]: q } }, { code: { [Op.iLike]: q } }];
  }

  return await GclProducer.findAll({
    where,
    include: [
      { model: Region, as: "region", attributes: ["region_id", "name", "code"], required: false },
      { model: GclFacility, as: "facilities", required: false },
      { model: GclStructure, as: "structures", attributes: ["gcl_structure_id"], required: false },
      { model: User, as: "users", attributes: ["user_id", "full_name", "email", "is_active"], required: false },
    ],
    order: [["name", "ASC"]],
  });
}

async function getProducerById(producerId) {
  const producer = await GclProducer.findByPk(producerId, {
    include: [
      { model: Region, as: "region", attributes: ["region_id", "name", "code"], required: false },
      { model: GclProducerBrandingSetting, as: "branding", required: false },
      { model: GclFacility, as: "facilities", required: false },
      {
        model: User,
        as: "users",
        attributes: ["user_id", "full_name", "email", "phone_number", "is_active", "gcl_structure_id"],
        required: false,
      },
    ],
  });
  if (!producer) {
    const err = new Error("GCL producer not found.");
    err.status = 404;
    throw err;
  }
  return producer;
}

async function createProducer(data) {
  const name = String(data.name || "").trim();
  const code = String(data.code || "").trim().toUpperCase();
  if (!name || !code) {
    const err = new Error("Producer name and code are required.");
    err.status = 400;
    throw err;
  }
  const created = await GclProducer.create({
    name,
    code,
    email: data.email || null,
    phone_number: data.phone_number || null,
    address: data.address || null,
    region_id: data.region_id || null,
    location_details: data.location_details || null,
    description: data.description || null,
    is_active: data.is_active !== undefined ? Boolean(data.is_active) : true,
  });
  return await getProducerById(created.producer_id);
}

async function updateProducer(producerId, data) {
  const producer = await GclProducer.findByPk(producerId);
  if (!producer) {
    const err = new Error("GCL producer not found.");
    err.status = 404;
    throw err;
  }
  const updates = {};
  for (const f of ["name", "email", "phone_number", "address", "region_id", "location_details", "description", "is_active", "logo_path"]) {
    if (data[f] !== undefined) updates[f] = data[f] === "" ? null : data[f];
  }
  if (data.code !== undefined) updates.code = String(data.code).trim().toUpperCase();
  await producer.update(updates);
  return await getProducerById(producerId);
}

async function deleteProducer(producerId) {
  const producer = await GclProducer.findByPk(producerId);
  if (!producer) {
    const err = new Error("GCL producer not found.");
    err.status = 404;
    throw err;
  }
  await producer.destroy();
  return { deleted: true, producer_id: producerId };
}

// ---------------- Departments (GclStructure) ----------------
async function listStructures(producerId) {
  return await GclStructure.findAll({
    where: { gcl_producer_id: producerId },
    include: [
      { model: User, as: "users", attributes: ["user_id", "full_name", "email", "is_active"], required: false },
    ],
    order: [["level", "ASC"], ["name", "ASC"]],
  });
}

async function createStructure(producerId, data) {
  const name = String(data.name || "").trim();
  if (!name) {
    const err = new Error("Department name is required.");
    err.status = 400;
    throw err;
  }
  let level = 1;
  if (data.parent_id) {
    const parent = await GclStructure.findByPk(data.parent_id);
    if (!parent || parent.gcl_producer_id !== producerId) {
      const err = new Error("Parent department not found for this GCL producer.");
      err.status = 400;
      throw err;
    }
    level = (parent.level || 1) + 1;
  }
  return await GclStructure.create({
    gcl_producer_id: producerId,
    parent_id: data.parent_id || null,
    name,
    code: data.code || null,
    level,
    description: data.description || null,
    is_active: data.is_active !== undefined ? Boolean(data.is_active) : true,
  });
}

async function updateStructure(producerId, structureId, data) {
  const row = await GclStructure.findOne({
    where: { gcl_structure_id: structureId, gcl_producer_id: producerId },
  });
  if (!row) {
    const err = new Error("GCL department not found.");
    err.status = 404;
    throw err;
  }
  const updates = {};
  for (const f of ["name", "code", "description", "is_active"]) {
    if (data[f] !== undefined) updates[f] = data[f];
  }
  await row.update(updates);
  return row;
}

async function deleteStructure(producerId, structureId) {
  const row = await GclStructure.findOne({
    where: { gcl_structure_id: structureId, gcl_producer_id: producerId },
  });
  if (!row) {
    const err = new Error("GCL department not found.");
    err.status = 404;
    throw err;
  }
  await row.destroy();
  return { deleted: true, gcl_structure_id: structureId };
}

const { DEFAULT_BRANDING } = require("../brandingService");
const { brandingToCssVariables } = require("../regionalBrandingService");

// ---------------- Branding & Settings ----------------
const GCL_BRANDING_FIELDS = [
  "system_name_full",
  "system_name_short",
  "system_tagline",
  "logo_primary_path",
  "logo_secondary_path",
  "logo_dark_path",
  "favicon_path",
  "primary_color",
  "secondary_color",
  "accent_color",
  "success_color",
  "warning_color",
  "error_color",
  "info_color",
  "background_color",
  "surface_color",
  "sidebar_color",
  "header_color",
  "text_primary_color",
  "text_secondary_color",
  "border_color",
  "sidebar_nav_hover_color",
  "sidebar_nav_active_color",
  "sidebar_nav_active_text_color",
  "sidebar_subnav_active_color",
  "sidebar_subnav_active_text_color",
  "sidebar_header_text_color",
  "toolbar_button_color",
  "toolbar_button_hover_color",
  "toolbar_button_text_color",
  "table_header_color",
  "table_header_hover_color",
  "table_header_text_color",
  "theme_preference",
];

async function getProducerBranding(producerId) {
  const producer = await GclProducer.findByPk(producerId);
  if (!producer) {
    const err = new Error("GCL producer not found.");
    err.status = 404;
    throw err;
  }
  const branding = await GclProducerBrandingSetting.findOne({
    where: { gcl_producer_id: producerId },
  });
  const effective = branding
    ? { ...DEFAULT_BRANDING, ...branding.toJSON(), is_using_default: false }
    : {
        ...DEFAULT_BRANDING,
        gcl_producer_id: producerId,
        system_name_full: producer.name,
        system_name_short: producer.code,
        system_tagline: "GCL Natural Gas, LNG & Condensate Operations",
        primary_color: "#0f766e",
        secondary_color: "#0ea5e9",
        theme_preference: "system",
        is_using_default: true,
      };
  return {
    ...effective,
    css_variables: brandingToCssVariables(effective),
    scope: "gcl_producer",
  };
}

async function upsertProducerBranding(producerId, data) {
  const producer = await GclProducer.findByPk(producerId);
  if (!producer) {
    const err = new Error("GCL producer not found.");
    err.status = 404;
    throw err;
  }
  const existing = await GclProducerBrandingSetting.findOne({
    where: { gcl_producer_id: producerId },
  });
  const payload = { gcl_producer_id: producerId };
  for (const f of GCL_BRANDING_FIELDS) {
    if (data[f] !== undefined) payload[f] = data[f];
  }
  if (existing) {
    await existing.update(payload);
  } else {
    await GclProducerBrandingSetting.create(payload);
  }
  return getProducerBranding(producerId);
}

// ---------------- Sites & Facilities ----------------
async function listSites(query = {}) {
  const where = {};
  if (query.gcl_producer_id) where.gcl_producer_id = query.gcl_producer_id;
  if (query.is_active !== undefined) where.is_active = String(query.is_active) === "true";

  return await GclSite.findAll({
    where,
    include: [
      { model: GclFacility, as: "facilities", required: false },
      { model: GclProducer, as: "gclProducer", attributes: ["producer_id", "name", "code"], required: false },
    ],
    order: [["name", "ASC"]],
  });
}

async function createSite(data) {
  if (!data.name || !data.code) {
    const err = new Error("Site name and code are required.");
    err.status = 400;
    throw err;
  }
  return await GclSite.create({
    gcl_producer_id: data.gcl_producer_id || null,
    name: String(data.name).trim(),
    code: String(data.code).trim().toUpperCase(),
    region: data.region || "Somali",
    description: data.description || null,
    is_active: data.is_active !== undefined ? Boolean(data.is_active) : true,
  });
}

async function createFacility(siteId, data) {
  const site = await GclSite.findByPk(siteId);
  if (!site) {
    const err = new Error("GCL site not found.");
    err.status = 404;
    throw err;
  }
  if (!data.name || !data.code) {
    const err = new Error("Facility name and code are required.");
    err.status = 400;
    throw err;
  }
  return await GclFacility.create({
    site_id: siteId,
    gcl_producer_id: data.gcl_producer_id || site.gcl_producer_id || null,
    name: String(data.name).trim(),
    code: String(data.code).trim().toUpperCase(),
    facility_type: data.facility_type || "lng_plant",
    description: data.description || null,
    is_active: data.is_active !== undefined ? Boolean(data.is_active) : true,
  });
}

async function listFacilities(producerId = null) {
  const where = {};
  if (producerId) where.gcl_producer_id = producerId;
  return await GclFacility.findAll({
    where,
    include: [{ model: GclProducer, as: "gclProducer", attributes: ["producer_id", "name", "code"], required: false }],
    order: [["name", "ASC"]],
  });
}

async function createFacilityForProducer(producerId, data) {
  const producer = await GclProducer.findByPk(producerId);
  if (!producer) {
    const err = new Error("GCL producer not found.");
    err.status = 404;
    throw err;
  }
  if (!data.name || !data.code) {
    const err = new Error("Facility name and code are required.");
    err.status = 400;
    throw err;
  }
  return await GclFacility.create({
    gcl_producer_id: producerId,
    site_id: data.site_id || null,
    name: String(data.name).trim(),
    code: String(data.code).trim().toUpperCase(),
    facility_type: data.facility_type || "lng_plant",
    description: data.description || null,
    is_active: data.is_active !== undefined ? Boolean(data.is_active) : true,
  });
}

async function updateFacilityForProducer(producerId, facilityId, data) {
  const fac = await GclFacility.findOne({
    where: { facility_id: facilityId, gcl_producer_id: producerId },
  });
  if (!fac) {
    const err = new Error("Facility not found for this GCL producer.");
    err.status = 404;
    throw err;
  }
  const updates = {};
  for (const f of ["name", "facility_type", "description", "is_active"]) {
    if (data[f] !== undefined) updates[f] = data[f];
  }
  if (data.code !== undefined) updates.code = String(data.code).trim().toUpperCase();
  await fac.update(updates);
  return fac;
}

async function deleteFacilityForProducer(producerId, facilityId) {
  const fac = await GclFacility.findOne({
    where: { facility_id: facilityId, gcl_producer_id: producerId },
  });
  if (!fac) {
    const err = new Error("Facility not found for this GCL producer.");
    err.status = 404;
    throw err;
  }
  await fac.destroy();
  return { deleted: true, facility_id: facilityId };
}

// ---------------- Daily Reports (CHPM ToR Sec. 6, 7, 8) ----------------
async function listDailyReports(query = {}, scopedProducerId = null) {
  const where = {};
  if (scopedProducerId) where.gcl_producer_id = scopedProducerId;
  else if (query.gcl_producer_id) where.gcl_producer_id = query.gcl_producer_id;
  if (query.site_id) where.site_id = query.site_id;
  if (query.facility_id) where.facility_id = query.facility_id;
  if (query.status && query.status !== "all") where.status = query.status;
  if (query.start_date || query.end_date) {
    where.report_date = {};
    if (query.start_date) where.report_date[Op.gte] = query.start_date;
    if (query.end_date) where.report_date[Op.lte] = query.end_date;
  }

  return await GclDailyReport.findAll({
    where,
    include: [
      { model: GclSite, as: "site", attributes: ["site_id", "name", "code"], required: false },
      { model: GclFacility, as: "facility", attributes: ["facility_id", "name", "code"], required: false },
      { model: GclProducer, as: "gclProducer", attributes: ["producer_id", "name", "code"], required: false },
      { model: User, as: "submitter", attributes: ["user_id", "full_name", "email"], required: false },
      { model: User, as: "reviewer", attributes: ["user_id", "full_name", "email"], required: false },
    ],
    order: [["report_date", "DESC"], ["created_at", "DESC"]],
  });
}

async function createDailyReport(data, userId, scopedProducerId = null) {
  const resolvedProducerId = scopedProducerId || data.gcl_producer_id || null;
  if ((!resolvedProducerId && !data.site_id) || !data.report_date) {
    const err = new Error("gcl_producer_id and report_date are required.");
    err.status = 400;
    throw err;
  }

  const dupWhere = {
    report_date: data.report_date,
    facility_id: data.facility_id || null,
    ...(resolvedProducerId ? { gcl_producer_id: resolvedProducerId } : { site_id: data.site_id }),
  };
  const existing = await GclDailyReport.findOne({ where: dupWhere });
  if (existing) {
    const err = new Error(
      `A daily report already exists for this producer/facility on ${data.report_date} (status: ${existing.status}).`
    );
    err.status = 409;
    throw err;
  }

  const { start, end } = buildOperationalWindow(data.report_date);
  return await GclDailyReport.create({
    ...data,
    gcl_producer_id: resolvedProducerId,
    site_id: data.site_id || null,
    operational_window_start: start,
    operational_window_end: end,
    status: "draft",
    created_by: userId || null,
  });
}

async function updateDailyReport(reportId, data, scopedProducerId = null) {
  const report = await GclDailyReport.findByPk(reportId);
  if (!report) {
    const err = new Error("Daily report not found.");
    err.status = 404;
    throw err;
  }
  if (scopedProducerId && report.gcl_producer_id !== scopedProducerId) {
    const err = new Error("Forbidden: report belongs to another GCL producer.");
    err.status = 403;
    throw err;
  }
  if (report.status === "submitted" || report.status === "approved") {
    const err = new Error(`Cannot edit a report in '${report.status}' state unless returned for correction.`);
    err.status = 400;
    throw err;
  }
  await report.update(data);
  return report;
}

async function submitDailyReport(reportId, userId, scopedProducerId = null) {
  const report = await GclDailyReport.findByPk(reportId);
  if (!report) {
    const err = new Error("Daily report not found.");
    err.status = 404;
    throw err;
  }
  if (scopedProducerId && report.gcl_producer_id !== scopedProducerId) {
    const err = new Error("Forbidden: report belongs to another GCL producer.");
    err.status = 403;
    throw err;
  }
  await report.update({
    status: "submitted",
    submitted_by: userId,
    submitted_at: new Date(),
  });
  return report;
}

async function reviewDailyReport(reportId, { decision, comments }, userId) {
  if (!["approved", "returned"].includes(decision)) {
    const err = new Error("Decision must be 'approved' or 'returned'.");
    err.status = 400;
    throw err;
  }
  if (decision === "returned" && (!comments || !String(comments).trim())) {
    const err = new Error("Review comments are mandatory when returning a daily report for correction.");
    err.status = 400;
    throw err;
  }
  const report = await GclDailyReport.findByPk(reportId);
  if (!report) {
    const err = new Error("Daily report not found.");
    err.status = 404;
    throw err;
  }
  await report.update({
    status: decision,
    reviewed_by: userId,
    reviewed_at: new Date(),
    review_comments: comments || null,
  });
  return report;
}

// ---------------- Operations Dashboard (Approved Records Only - ToR Sec. 11.3) ----------------
async function getOperationsDashboard(query = {}, scopedProducerId = null) {
  const approvalFilter = String(query.approval_filter || "approved_only").toLowerCase();
  const negativeFilter = String(query.negative_filter || "include").toLowerCase();
  const categoryFilter = query.category ? String(query.category) : "";
  const itemFilter = query.production_item_id ? String(query.production_item_id) : "";
  const unitCodeFilter = query.unit_code && query.unit_code !== "all" ? String(query.unit_code) : "";
  const periodFilter = String(query.period || "today").toLowerCase();

  const whereReports = {};
  if (approvalFilter === "approved_only") {
    whereReports.status = "approved";
  } else if (approvalFilter === "unapproved") {
    whereReports.status = { [Op.in]: ["draft", "submitted", "returned"] };
  } else if (["submitted", "draft", "returned", "approved"].includes(approvalFilter)) {
    whereReports.status = approvalFilter;
  }
  // "all" leaves status unfiltered

  if (scopedProducerId) whereReports.gcl_producer_id = scopedProducerId;
  else if (query.gcl_producer_id) whereReports.gcl_producer_id = query.gcl_producer_id;
  if (query.site_id) whereReports.site_id = query.site_id;
  if (query.facility_id) whereReports.facility_id = query.facility_id;
  if (query.date_from || query.date_to) {
    whereReports.report_date = {};
    if (query.date_from) whereReports.report_date[Op.gte] = query.date_from;
    if (query.date_to) whereReports.report_date[Op.lte] = query.date_to;
  }

  const rawReports = await GclDailyReport.findAll({
    where: whereReports,
    include: [
      { model: GclSite, as: "site", attributes: ["site_id", "name", "code"], required: false },
      { model: GclFacility, as: "facility", attributes: ["facility_id", "name", "code"], required: false },
      {
        model: GclReportObservation,
        as: "observations",
        required: false,
        include: [
          {
            model: GclProductionItem,
            as: "productionItem",
            attributes: ["item_id", "code", "name", "category", "aggregation_type", "conversion_rules_json"],
            include: [
              { model: GoldMeasurementUnit, as: "primaryUnit", attributes: ["unit_id", "code", "name", "symbol"], required: false },
            ],
          },
          { model: GoldMeasurementUnit, as: "sourceUnit", attributes: ["unit_id", "code", "name", "symbol"], required: false },
        ],
      },
    ],
    order: [["report_date", "DESC"]],
    limit: 366,
  });

  // Map normalized observation codes onto report fields so both legacy sheet & assignment reports aggregate seamlessly
  const CODE_TO_FIELD = {
    WELLHEAD_GAS_FLOW: "wellhead_gas_m3",
    GAS_LNG_PLANT: "gas_lng_plant_m3",
    GAS_CRYPTOMINING: "gas_crypto_mining_m3",
    GAS_CAMP_CONSUMPTION: "gas_camp_m3",
    LNG_PRODUCED: "lng_produced_ton",
    LNG_WEIGHING_QTY: "lng_weighing_ton",
    LNG_CAMP_GENERATOR: "lng_camp_generator_ton",
    LNG_CAMP_KITCHEN: "lng_camp_kitchen_ton",
    LNG_DELIVERED_OFF_CAMP_TANK: "lng_delivered_tank_ton",
    LNG_DELIVERED_TRUCK_ENGINE: "lng_delivered_truck_engine_ton",
    LNG_INVENTORY_CLOSING: "lng_inventory_closing_ton",
    CONDENSATE_PRODUCED: "condensate_produced_ton",
    CONDENSATE_DELIVERED: "condensate_delivered_ton",
    CONDENSATE_INVENTORY_CLOSING: "condensate_inventory_closing_ton",
    OPERATING_HOURS: "operating_hours",
    DOWNTIME_HOURS: "downtime_hours",
  };

  const approvedReports = rawReports.map((r) => {
    const json = r.toJSON();
    for (const obs of json.observations || []) {
      const code = obs.productionItem?.code;
      const field = CODE_TO_FIELD[code];
      if (field && obs.data_state === "numeric" && obs.value_numeric !== null && obs.value_numeric !== undefined) {
        if (json[field] === null || json[field] === undefined) {
          json[field] = Number(obs.value_numeric);
        }
      }
    }
    return json;
  });

  const latest = approvedReports[0] || null;
  const prev = approvedReports[1] || null;

  const num = (v) => {
    if (v === null || v === undefined) return 0;
    const n = Number(v);
    if (Number.isNaN(n)) return 0;
    if (negativeFilter === "exclude" && n < 0) return 0;
    if (negativeFilter === "only_negative" && n >= 0) return 0;
    return n;
  };
  const pctChange = (currVal, prevVal) => {
    if (currVal === null || prevVal === null || Number(prevVal) === 0) return null;
    return Number((((Number(currVal) - Number(prevVal)) / Number(prevVal)) * 100).toFixed(1));
  };

  // Workflow counts (non-approved remain separate per ToR Sec. 11.3)
  const workflowWhere = {};
  if (scopedProducerId) workflowWhere.gcl_producer_id = scopedProducerId;
  else if (query.gcl_producer_id) workflowWhere.gcl_producer_id = query.gcl_producer_id;
  if (query.site_id) workflowWhere.site_id = query.site_id;
  if (query.facility_id) workflowWhere.facility_id = query.facility_id;

  const allWorkflowCounts = await GclDailyReport.findAll({
    where: workflowWhere,
    attributes: ["status", [sequelize.fn("COUNT", sequelize.col("report_id")), "cnt"]],
    group: ["status"],
    raw: true,
  });

  const workflowSummary = { draft: 0, submitted: 0, approved: 0, returned: 0 };
  for (const row of allWorkflowCounts) {
    workflowSummary[row.status] = Number(row.cnt || 0);
  }

  // MTD & YTD using EC fiscal calendar (Hamle 1 – Sene 30, Nehase + Pagume merged)
  const refDate = latest?.report_date || new Date().toISOString().slice(0, 10);
  const ecWin = getEcMonthAndYtdWindow(refDate);

  // Period-filtered reports for dynamic analytics
  let periodReports = approvedReports;
  if (periodFilter === "today" && latest?.report_date) {
    periodReports = approvedReports.filter((r) => r.report_date === latest.report_date);
  } else if (periodFilter === "weekly" && latest?.report_date) {
    const endDt = new Date(`${latest.report_date}T00:00:00Z`);
    const startDt = new Date(endDt.getTime() - 6 * 86400000);
    const startStr = startDt.toISOString().slice(0, 10);
    periodReports = approvedReports.filter((r) => r.report_date >= startStr && r.report_date <= latest.report_date);
  } else if (periodFilter === "monthly") {
    periodReports = approvedReports.filter(
      (r) => String(r.report_date) >= ecWin.mtdStart && String(r.report_date) <= ecWin.mtdEnd
    );
  } else if (periodFilter === "ytd") {
    periodReports = approvedReports.filter(
      (r) => String(r.report_date) >= ecWin.ytdStart && String(r.report_date) <= ecWin.ytdEnd
    );
  }

  // Collect available units & compute dynamic observation-based analytics
  const unitMap = new Map();
  const extractMatchedObs = (reportsList) => {
    const matched = [];
    const perReportTotals = [];
    for (const r of reportsList) {
      let reportSum = 0;
      let reportHasMatch = false;
      for (const obs of r.observations || []) {
        const pItem = obs.productionItem;
        if (!pItem) continue;
        if (categoryFilter && pItem.category !== categoryFilter) continue;
        if (itemFilter && pItem.item_id !== itemFilter) continue;

        const srcUnit = obs.sourceUnit || pItem.primaryUnit || null;
        if (srcUnit?.code) {
          unitMap.set(srcUnit.code, {
            code: srcUnit.code,
            name: srcUnit.name || srcUnit.code,
            symbol: srcUnit.symbol || srcUnit.code,
          });
        }
        const rules = Array.isArray(pItem.conversion_rules_json) ? pItem.conversion_rules_json : [];
        for (const rule of rules) {
          if (rule.status === "active" && rule.target_unit_code) {
            if (!unitMap.has(rule.target_unit_code)) {
              unitMap.set(rule.target_unit_code, {
                code: rule.target_unit_code,
                name: rule.target_unit_code,
                symbol: rule.target_symbol || rule.target_unit_code,
              });
            }
          }
        }

        if (obs.data_state !== "numeric" || obs.value_numeric === null || obs.value_numeric === undefined) {
          continue;
        }

        let val = Number(obs.value_numeric);
        if (Number.isNaN(val)) continue;
        let outSymbol = srcUnit?.symbol || srcUnit?.code || "";

        if (unitCodeFilter) {
          if (srcUnit?.code === unitCodeFilter) {
            outSymbol = srcUnit.symbol || srcUnit.code;
          } else {
            const conv = rules.find((rl) => rl.status === "active" && rl.target_unit_code === unitCodeFilter);
            if (!conv || !conv.factor) continue;
            val = val * Number(conv.factor);
            outSymbol = conv.target_symbol || conv.target_unit_code;
          }
        }

        if (negativeFilter === "exclude" && val < 0) continue;
        if (negativeFilter === "only_negative" && val >= 0) continue;

        matched.push({
          report_id: r.report_id,
          report_date: r.report_date,
          gcl_producer_id: r.gcl_producer_id,
          facility_id: r.facility_id,
          item_id: pItem.item_id,
          aggregation_type: pItem.aggregation_type,
          value: val,
          unit_symbol: outSymbol,
        });
        reportSum += val;
        reportHasMatch = true;
      }
      if (reportHasMatch) {
        perReportTotals.push({ report_date: r.report_date, total: reportSum });
      }
    }
    return { matched, perReportTotals };
  };

  // Populate available units from all approvedReports in scope, then compute metrics on periodReports
  extractMatchedObs(approvedReports);
  const { matched: matchedObs, perReportTotals } = extractMatchedObs(periodReports);
  const { perReportTotals: allPeriodReportTotals } = extractMatchedObs(approvedReports);

  const uniqueProducers = new Set(matchedObs.map((m) => m.gcl_producer_id).filter(Boolean));
  const uniqueFacilities = new Set(matchedObs.map((m) => m.facility_id).filter(Boolean));
  const uniqueUnits = Array.from(new Set(matchedObs.map((m) => m.unit_symbol).filter(Boolean)));
  const resolvedUnitSymbol =
    unitCodeFilter
      ? unitMap.get(unitCodeFilter)?.symbol || unitCodeFilter
      : uniqueUnits.length === 1
      ? uniqueUnits[0]
      : uniqueUnits.length > 1
      ? "Mixed"
      : "";

  const isMixedUnits = !unitCodeFilter && uniqueUnits.length > 1;
  const sumAllObs = matchedObs.reduce((s, m) => s + m.value, 0);
  const selectedAggType = itemFilter && matchedObs[0]?.aggregation_type ? matchedObs[0].aggregation_type : "sum";
  const aggregatedTotal =
    matchedObs.length === 0 || isMixedUnits
      ? null
      : selectedAggType === "closing_snapshot"
      ? Number(matchedObs[0].value.toFixed(2))
      : selectedAggType === "average"
      ? Number((sumAllObs / matchedObs.length).toFixed(2))
      : Number(sumAllObs.toFixed(2));

  const latestObsVal = isMixedUnits ? null : allPeriodReportTotals[0]?.total ?? null;
  const prevObsVal = isMixedUnits ? null : allPeriodReportTotals[1]?.total ?? null;
  const totalSubmissionsCount =
    workflowSummary.draft + workflowSummary.submitted + workflowSummary.approved + workflowSummary.returned;
  const approvalRatePct =
    totalSubmissionsCount > 0 ? Number(((workflowSummary.approved / totalSubmissionsCount) * 100).toFixed(1)) : null;

  const dynamicSummary = {
    total_output: aggregatedTotal,
    is_mixed_units: isMixedUnits,
    aggregation_type: selectedAggType,
    unit_symbol: resolvedUnitSymbol,
    change_pct: pctChange(latestObsVal, prevObsVal),
    reporting_producers_count: uniqueProducers.size,
    reporting_facilities_count: uniqueFacilities.size,
    matched_observations_count: matchedObs.length,
    total_submissions: totalSubmissionsCount,
    approved_submissions: workflowSummary.approved,
    pending_or_returned: workflowSummary.submitted + workflowSummary.returned + workflowSummary.draft,
    approval_rate_pct: approvalRatePct,
    average_per_report:
      !isMixedUnits && perReportTotals.length > 0 ? Number((sumAllObs / perReportTotals.length).toFixed(2)) : null,
    latest_value: latestObsVal !== null ? Number(latestObsVal.toFixed(2)) : null,
    latest_date: allPeriodReportTotals[0]?.report_date || latest?.report_date || null,
    period: periodFilter,
    mtd_label: `Month to date (${ecWin.ecMonthName})`,
    ytd_label: "Year to date (from Hamle 1)",
  };

  const mtdRows = approvedReports.filter(
    (r) => String(r.report_date) >= ecWin.mtdStart && String(r.report_date) <= ecWin.mtdEnd
  );
  const ytdRows = approvedReports.filter(
    (r) => String(r.report_date) >= ecWin.ytdStart && String(r.report_date) <= ecWin.ytdEnd
  );
  const sumField = (rows, field) =>
    Number(rows.reduce((s, r) => s + num(r[field]), 0).toFixed(2));

  const lngDispatchedLatest = latest
    ? num(latest.lng_delivered_tank_ton) + num(latest.lng_delivered_truck_engine_ton)
    : null;
  const lngDispatchedPrev = prev
    ? num(prev.lng_delivered_tank_ton) + num(prev.lng_delivered_truck_engine_ton)
    : null;

  return {
    reference_date: latest?.report_date || null,
    operational_window: latest
      ? { start: latest.operational_window_start, end: latest.operational_window_end }
      : null,
    kpis: {
      wellhead_gas_m3: {
        value: latest ? num(latest.wellhead_gas_m3) : null,
        unit: "m³",
        change_pct: latest && prev ? pctChange(latest.wellhead_gas_m3, prev.wellhead_gas_m3) : null,
      },
      lng_produced_ton: {
        value: latest ? num(latest.lng_produced_ton) : null,
        unit: "Ton",
        change_pct: latest && prev ? pctChange(latest.lng_produced_ton, prev.lng_produced_ton) : null,
      },
      condensate_produced_ton: {
        value: latest ? num(latest.condensate_produced_ton) : null,
        unit: "Ton",
        change_pct: latest && prev ? pctChange(latest.condensate_produced_ton, prev.condensate_produced_ton) : null,
      },
      lng_dispatched_ton: {
        value: lngDispatchedLatest,
        unit: "Ton",
        change_pct: pctChange(lngDispatchedLatest, lngDispatchedPrev),
      },
      lng_inventory_closing_ton: {
        value: latest ? num(latest.lng_inventory_closing_ton) : null,
        unit: "Ton",
        as_of_date: latest?.report_date || null,
      },
    },
    trend: [...approvedReports]
      .slice(0, 14)
      .reverse()
      .map((r) => ({
        report_date: r.report_date,
        lng_produced_ton: num(r.lng_produced_ton),
        condensate_produced_ton: num(r.condensate_produced_ton),
        wellhead_gas_m3: num(r.wellhead_gas_m3),
      })),
    monthly_summary: [
      { item: "Wellhead Gas Production", unit: "m³", mtd: sumField(mtdRows, "wellhead_gas_m3"), ytd: sumField(ytdRows, "wellhead_gas_m3") },
      { item: "Gas Utilized for LNG Plant", unit: "m³", mtd: sumField(mtdRows, "gas_lng_plant_m3"), ytd: sumField(ytdRows, "gas_lng_plant_m3") },
      { item: "Gas Utilized for Crypto Mining / 10 MW", unit: "m³", mtd: sumField(mtdRows, "gas_crypto_mining_m3"), ytd: sumField(ytdRows, "gas_crypto_mining_m3") },
      { item: "LNG Produced", unit: "Ton", mtd: sumField(mtdRows, "lng_produced_ton"), ytd: sumField(ytdRows, "lng_produced_ton") },
      { item: "LNG Dispatched (Off-Camp Tank)", unit: "Ton", mtd: sumField(mtdRows, "lng_delivered_tank_ton"), ytd: sumField(ytdRows, "lng_delivered_tank_ton") },
      { item: "LNG Inventory (Closing)", unit: "Ton", mtd: latest ? num(latest.lng_inventory_closing_ton) : null, ytd: latest ? num(latest.lng_inventory_closing_ton) : null },
      { item: "Condensate Produced", unit: "Ton", mtd: sumField(mtdRows, "condensate_produced_ton"), ytd: sumField(ytdRows, "condensate_produced_ton") },
      { item: "Condensate Dispatched", unit: "Ton", mtd: sumField(mtdRows, "condensate_delivered_ton"), ytd: sumField(ytdRows, "condensate_delivered_ton") },
      { item: "Condensate Inventory (Closing)", unit: "Ton", mtd: latest ? num(latest.condensate_inventory_closing_ton) : null, ytd: latest ? num(latest.condensate_inventory_closing_ton) : null },
    ],
    gas_utilization: latest
      ? {
          total_m3: num(latest.wellhead_gas_m3),
          lng_plant_m3: num(latest.gas_lng_plant_m3),
          crypto_mining_m3: num(latest.gas_crypto_mining_m3),
          camp_m3: num(latest.gas_camp_m3),
          other_m3: num(latest.gas_other_m3),
        }
      : null,
    plant_operation: latest
      ? {
          plant_status: latest.plant_status,
          operating_hours: latest.operating_hours !== null ? Number(latest.operating_hours) : null,
          downtime_hours: latest.downtime_hours !== null ? Number(latest.downtime_hours) : null,
          availability_pct: latest.availability_pct !== null ? Number(latest.availability_pct) : null,
        }
      : null,
    recent_remarks: approvedReports
      .filter((r) => r.highlights_remarks)
      .slice(0, 5)
      .map((r) => ({
        report_id: r.report_id,
        report_date: r.report_date,
        site_name: r.site?.name,
        remarks: r.highlights_remarks,
      })),
    workflow_summary: workflowSummary,
    dynamic_summary: dynamicSummary,
    available_units: Array.from(unitMap.values()),
    applied_filters: {
      gcl_producer_id: scopedProducerId || query.gcl_producer_id || null,
      facility_id: query.facility_id || null,
      category: categoryFilter || null,
      production_item_id: itemFilter || null,
      unit_code: unitCodeFilter || null,
      period: periodFilter,
      approval_filter: approvalFilter,
      negative_filter: negativeFilter,
      date_from: query.date_from || null,
      date_to: query.date_to || null,
    },
  };
}

module.exports = {
  listProducers,
  getProducerById,
  createProducer,
  updateProducer,
  deleteProducer,
  listStructures,
  createStructure,
  updateStructure,
  deleteStructure,
  getProducerBranding,
  upsertProducerBranding,
  listSites,
  createSite,
  createFacility,
  listFacilities,
  createFacilityForProducer,
  updateFacilityForProducer,
  deleteFacilityForProducer,
  listDailyReports,
  createDailyReport,
  updateDailyReport,
  submitDailyReport,
  reviewDailyReport,
  getOperationsDashboard,
};
