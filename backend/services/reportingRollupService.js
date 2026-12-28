"use strict";

/**
 * Cascaded reporting roll-up.
 *
 * A region (or zone) can link its own KPI to a KPI assigned to it by the level
 * above (linked_requirement_id). The results the units below publish for the
 * linked KPI(s) are added up per period here. Read only; works at any depth.
 */

const { Op } = require("sequelize");
const db = require("../models");

const num = (v) => {
  const n = Number(v);
  return v === null || v === undefined || Number.isNaN(n) ? null : n;
};

async function getRollup(unitId, parentRequirementId) {
  const {
    Region,
    NationalReportingRequirement,
    NationalReportingAssignment,
    NationalPublishedRecord,
  } = db;

  const parent = await NationalReportingRequirement.findByPk(parentRequirementId, {
    attributes: ["requirement_id", "code", "title", "expected_unit"],
    skipOwnerScope: true,
  });

  const linked = await NationalReportingRequirement.findAll({
    where: { owner_region_id: unitId, linked_requirement_id: parentRequirementId },
    attributes: ["requirement_id", "code", "title", "expected_unit", "frequency", "is_active"],
    skipOwnerScope: true,
  });

  const children = await Region.findAll({
    where: { parent_region_id: unitId },
    attributes: ["region_id", "name", "code", "unit_level", "is_active"],
    order: [["name", "ASC"]],
  });

  if (!linked.length) {
    return {
      parent_requirement: parent,
      linked_kpis: [],
      units: [],
      periods: [],
      total_target: null,
      total_actual: 0,
      unit_mismatch: false,
    };
  }

  const linkedIds = linked.map((r) => r.requirement_id);
  const [assignments, records] = await Promise.all([
    NationalReportingAssignment.findAll({
      where: { requirement_id: { [Op.in]: linkedIds }, status: "active" },
      attributes: ["assignment_id", "requirement_id", "region_id", "annual_target"],
      skipOwnerScope: true,
    }),
    NationalPublishedRecord.findAll({
      where: {
        requirement_id: { [Op.in]: linkedIds },
        superseded_by_id: null,
        status: { [Op.ne]: "superseded" },
      },
      attributes: [
        "published_record_id",
        "requirement_id",
        "region_id",
        "reporting_year",
        "reporting_period_label",
        "reported_actual",
        "local_unit",
        "standardized_actual",
        "standardized_unit",
        "status",
        "published_at",
      ],
      order: [["published_at", "DESC"]],
      skipOwnerScope: true,
    }),
  ]);

  const unitRows = new Map(
    children.map((c) => [
      c.region_id,
      {
        region_id: c.region_id,
        name: c.name,
        code: c.code,
        unit_level: c.unit_level,
        is_active: c.is_active,
        annual_target: null,
        total_actual: 0,
        reports: 0,
        by_period: {},
      },
    ])
  );

  for (const a of assignments) {
    const row = unitRows.get(a.region_id);
    if (!row) continue;
    const t = num(a.annual_target);
    if (t !== null) row.annual_target = (row.annual_target || 0) + t;
  }

  const periodMap = new Map(); // key year|label
  // Keep only the latest record per unit / KPI / year / period
  const seen = new Set();
  const totalsByUnitMap = new Map();
  for (const r of records) {
    const key = `${r.region_id}|${r.requirement_id}|${r.reporting_year}|${r.reporting_period_label}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const row = unitRows.get(r.region_id);
    const rawStd = r.standardized_actual !== null && r.standardized_actual !== undefined
      ? r.standardized_actual
      : r.reported_actual;
    const actual = num(rawStd);
    if (!row || actual === null) continue;
    row.total_actual += actual;
    row.reports += 1;
    const uKey = String(r.standardized_unit || r.local_unit || parent?.expected_unit || "unit");
    totalsByUnitMap.set(uKey, (totalsByUnitMap.get(uKey) || 0) + actual);
    const pk = `${r.reporting_year}|${r.reporting_period_label}`;
    row.by_period[pk] = (row.by_period[pk] || 0) + actual;
    if (!periodMap.has(pk)) {
      periodMap.set(pk, {
        key: pk,
        reporting_year: r.reporting_year,
        reporting_period_label: r.reporting_period_label,
        total: 0,
        units_reported: new Set(),
      });
    }
    const p = periodMap.get(pk);
    p.total += actual;
    p.units_reported.add(r.region_id);
  }

  const units = [...unitRows.values()];
  const assignedUnitIds = new Set(assignments.map((a) => a.region_id));
  const periods = [...periodMap.values()]
    .map((p) => ({ ...p, units_reported: p.units_reported.size, units_assigned: assignedUnitIds.size }))
    .sort((a, b) =>
      a.reporting_year === b.reporting_year
        ? String(a.reporting_period_label).localeCompare(String(b.reporting_period_label))
        : a.reporting_year - b.reporting_year
    );

  const targets = units.map((u) => u.annual_target).filter((v) => v !== null);
  const expectedUnit = parent?.expected_unit ? String(parent.expected_unit).toLowerCase() : null;
  const unitMismatch = !!expectedUnit && linked.some((k) => String(k.expected_unit || "").toLowerCase() !== expectedUnit);
  const totalsByUnit = Array.from(totalsByUnitMap.entries()).map(([unit, actual]) => ({ unit, actual }));

  return {
    parent_requirement: parent,
    linked_kpis: linked,
    units: units.filter((u) => assignedUnitIds.has(u.region_id) || u.reports > 0),
    periods,
    total_target: unitMismatch ? null : (targets.length ? targets.reduce((a, b) => a + b, 0) : null),
    total_actual: unitMismatch ? null : units.reduce((a, u) => a + u.total_actual, 0),
    totals_by_unit: totalsByUnit,
    unit_mismatch: unitMismatch,
  };
}

module.exports = { getRollup };
