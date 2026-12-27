"use strict";

const { v4: uuidv4 } = require("uuid");
const { QueryTypes } = require("sequelize");

const SUPER_ADMIN_ROLE_ID = "00000000-0000-4000-8000-000000000002";
const GCL_ADMIN_ROLE_ID = "50000000-0000-4000-8000-000000000001";
const GCL_OFFICER_ROLE_ID = "50000000-0000-4000-8000-000000000002";
const GCL_VIEWER_ROLE_ID = "50000000-0000-4000-8000-000000000003";

const NEW_PERMISSIONS = [
  { resource: "gcl_reporting_plans", action: "create", permission_tier: "standard" },
  { resource: "gcl_reporting_plans", action: "read", permission_tier: "standard" },
  { resource: "gcl_reporting_plans", action: "update", permission_tier: "standard" },
  { resource: "gcl_reporting_plans", action: "delete", permission_tier: "standard" },
  { resource: "gcl_reporting_plans", action: "initiate", permission_tier: "standard" },
  { resource: "gcl_reporting_plans", action: "close", permission_tier: "standard" },
  { resource: "gcl_reporting_plans", action: "manage", permission_tier: "standard" },

  { resource: "gcl_production_items", action: "create", permission_tier: "standard" },
  { resource: "gcl_production_items", action: "read", permission_tier: "standard" },
  { resource: "gcl_production_items", action: "update", permission_tier: "standard" },
  { resource: "gcl_production_items", action: "delete", permission_tier: "standard" },
  { resource: "gcl_production_items", action: "manage", permission_tier: "standard" },

  { resource: "gcl_assignments", action: "create", permission_tier: "standard" },
  { resource: "gcl_assignments", action: "read", permission_tier: "standard" },
  { resource: "gcl_assignments", action: "update", permission_tier: "standard" },
  { resource: "gcl_assignments", action: "delete", permission_tier: "standard" },
  { resource: "gcl_assignments", action: "manage", permission_tier: "standard" },

  { resource: "gcl_windows", action: "manage", permission_tier: "standard" },
];

const TOR_METRIC_CATALOG = [
  // Natural Gas Production & Utilization (CHPM ToR Sec. 8.1)
  {
    code: "WELLHEAD_GAS_FLOW",
    name: "Wellhead Gas Production / Flow Rate",
    category: "gas_production",
    unit_codes: ["cubic_meter", "m3"],
    aggregation_type: "sum",
    allow_negative: false,
    allow_status_values: false,
    sort_order: 1,
    description: "Daily online flow meter volume of wellhead natural gas.",
    conversion_rules_json: [
      { target_unit_code: "mmbtu", target_symbol: "MMBtu", factor: 0.037, status: "active", note: "1 m³ gas ≈ 0.037 MMBtu (CHPM ToR Sec. 9.1)" },
      { target_unit_code: "cubic_foot", target_symbol: "ft³", factor: 35.314, status: "active", note: "1 m³ = 35.314 ft³ (GCL daily sheet)" },
    ],
  },
  {
    code: "GAS_LNG_PLANT",
    name: "Gas Utilized for LNG Plant",
    category: "gas_utilization",
    unit_codes: ["cubic_meter", "m3"],
    aggregation_type: "sum",
    allow_negative: true,
    allow_status_values: false,
    sort_order: 2,
    description: "Natural gas feed utilized by the LNG liquefaction plant.",
    conversion_rules_json: [
      { target_unit_code: "mmbtu", target_symbol: "MMBtu", factor: 0.037, status: "active", note: "1 m³ gas ≈ 0.037 MMBtu" },
    ],
  },
  {
    code: "GAS_CRYPTOMINING",
    name: "Gas Utilized for Cryptomining / 10 MW Computing Power",
    category: "gas_utilization",
    unit_codes: ["cubic_meter", "m3"],
    aggregation_type: "sum",
    allow_negative: false,
    allow_status_values: false,
    sort_order: 3,
    description: "Natural gas allocated to power generation for cryptomining / 10 MW computing.",
    conversion_rules_json: [
      { target_unit_code: "mmbtu", target_symbol: "MMBtu", factor: 0.037, status: "active", note: "1 m³ gas ≈ 0.037 MMBtu" },
    ],
  },
  {
    code: "GAS_CAMP_CONSUMPTION",
    name: "Camp Gas Consumption",
    category: "gas_utilization",
    unit_codes: ["cubic_meter", "m3"],
    aggregation_type: "sum",
    allow_negative: false,
    allow_status_values: false,
    sort_order: 4,
    description: "Gas consumed at camp facilities.",
    conversion_rules_json: [
      { target_unit_code: "mmbtu", target_symbol: "MMBtu", factor: 0.037, status: "active", note: "1 m³ gas ≈ 0.037 MMBtu" },
    ],
  },
  // LNG Output, Use, Dispatch & Inventory (CHPM ToR Sec. 8.2)
  {
    code: "LNG_PRODUCED",
    name: "LNG Produced",
    category: "lng_output",
    unit_codes: ["tonne", "ton"],
    aggregation_type: "sum",
    allow_negative: false,
    allow_status_values: false,
    sort_order: 5,
    description: "Daily LNG output produced by the liquefaction plant.",
    conversion_rules_json: [
      { target_unit_code: "cubic_meter", target_symbol: "m³", factor: 2.28, status: "active", note: "1 tonne LNG ≈ 2.28 m³ liquid" },
      { target_unit_code: "mmbtu", target_symbol: "MMBtu", factor: 49.02, status: "active", note: "2.28 m³ × 21.5 MMBtu/m³" },
    ],
  },
  {
    code: "LNG_WEIGHING_QTY",
    name: "LNG-Weighing QTY",
    category: "lng_output",
    unit_codes: ["tonne", "ton"],
    aggregation_type: "sum",
    allow_negative: false,
    allow_status_values: false,
    sort_order: 6,
    description: "LNG quantity measured by balance / gas refilling machine.",
    conversion_rules_json: [],
  },
  {
    code: "LNG_CAMP_GENERATOR",
    name: "LNG Utilized for Generator at Camp",
    category: "lng_dispatch",
    unit_codes: ["tonne", "ton"],
    aggregation_type: "sum",
    allow_negative: false,
    allow_status_values: false,
    sort_order: 7,
    description: "Internal LNG consumed by camp power generators.",
    conversion_rules_json: [
      { target_unit_code: "cubic_meter", target_symbol: "m³", factor: 2.28, status: "active" },
      { target_unit_code: "mmbtu", target_symbol: "MMBtu", factor: 49.02, status: "active" },
    ],
  },
  {
    code: "LNG_CAMP_KITCHEN",
    name: "LNG Utilized for Kitchen at Camp",
    category: "lng_dispatch",
    unit_codes: ["tonne", "ton"],
    aggregation_type: "sum",
    allow_negative: false,
    allow_status_values: false,
    sort_order: 8,
    description: "Internal LNG consumed by camp kitchen.",
    conversion_rules_json: [
      { target_unit_code: "cubic_meter", target_symbol: "m³", factor: 2.28, status: "active" },
      { target_unit_code: "mmbtu", target_symbol: "MMBtu", factor: 49.02, status: "active" },
    ],
  },
  {
    code: "LNG_DELIVERED_OFF_CAMP_TANK",
    name: "LNG Delivered off-Calub-camp (LNG tank)",
    category: "lng_dispatch",
    unit_codes: ["tonne", "ton"],
    aggregation_type: "sum",
    allow_negative: false,
    allow_status_values: false,
    sort_order: 9,
    description: "Off-site LNG deliveries transported by tank trucks.",
    conversion_rules_json: [
      { target_unit_code: "cubic_meter", target_symbol: "m³", factor: 2.28, status: "active" },
      { target_unit_code: "mmbtu", target_symbol: "MMBtu", factor: 49.02, status: "active" },
    ],
  },
  {
    code: "LNG_DELIVERED_TRUCK_ENGINE",
    name: "LNG Delivered off-Calub-camp (LNG for truck engine)",
    category: "lng_dispatch",
    unit_codes: ["tonne", "ton"],
    aggregation_type: "sum",
    allow_negative: false,
    allow_status_values: false,
    sort_order: 10,
    description: "LNG dispensed for truck engine fuel off-site.",
    conversion_rules_json: [
      { target_unit_code: "cubic_meter", target_symbol: "m³", factor: 2.28, status: "active" },
      { target_unit_code: "mmbtu", target_symbol: "MMBtu", factor: 49.02, status: "active" },
    ],
  },
  {
    code: "LNG_INVENTORY_CLOSING",
    name: "LNG Inventory at LNG Plant (Closing)",
    category: "lng_inventory",
    unit_codes: ["tonne", "ton"],
    aggregation_type: "closing_snapshot",
    allow_negative: false,
    allow_status_values: false,
    sort_order: 11,
    description: "Point-in-time closing LNG stock snapshot at plant (never summed across dates).",
    conversion_rules_json: [
      { target_unit_code: "cubic_meter", target_symbol: "m³", factor: 2.28, status: "active" },
      { target_unit_code: "mmbtu", target_symbol: "MMBtu", factor: 49.02, status: "active" },
    ],
  },
  {
    code: "TANK_PLATFORM_COUNT",
    name: "Number of Tank (platform)",
    category: "lng_dispatch",
    unit_codes: ["count"],
    aggregation_type: "sum",
    allow_negative: false,
    allow_status_values: false,
    sort_order: 12,
    description: "Supplementary count of tank platforms used.",
    conversion_rules_json: [],
  },
  {
    code: "TANKER_FILLING_VOLUME",
    name: "Tanker Filling Volume",
    category: "lng_dispatch",
    unit_codes: ["tonne", "ton"],
    aggregation_type: "sum",
    allow_negative: false,
    allow_status_values: false,
    sort_order: 13,
    description: "Supplementary tanker loading/filling volume.",
    conversion_rules_json: [],
  },
  {
    code: "TANK_TRUCK_COUNT",
    name: "Number of Tank Trucks",
    category: "lng_dispatch",
    unit_codes: ["count"],
    aggregation_type: "sum",
    allow_negative: false,
    allow_status_values: false,
    sort_order: 14,
    description: "Operational count of tank trucks.",
    conversion_rules_json: [],
  },
  {
    code: "HEAVY_HYDROCARBON_WEIGHING",
    name: "Heavy Hydrocarbon Weighing",
    category: "condensate",
    unit_codes: ["barrel"],
    aggregation_type: "sum",
    allow_negative: false,
    allow_status_values: true,
    sort_order: 15,
    description: "Heavy hydrocarbon barrels or 'Not loaded' status.",
    conversion_rules_json: [],
  },
  // Condensate Production, Dispatch & Inventory (CHPM ToR Sec. 8.3)
  {
    code: "CONDENSATE_PRODUCED",
    name: "Condensate Produced",
    category: "condensate",
    unit_codes: ["tonne", "ton"],
    aggregation_type: "sum",
    allow_negative: false,
    allow_status_values: false,
    sort_order: 16,
    description: "Daily condensate produced (relative density 0.75).",
    conversion_rules_json: [
      { target_unit_code: "cubic_meter", target_symbol: "m³", factor: 1.3333, status: "active", note: "1 Ton / 0.75 relative density" },
      { target_unit_code: "barrel", target_symbol: "bbl", factor: 7.33, status: "inactive", note: "Disputed (7.33 vs 9.54 bbl/ton) - awaiting metrology confirmation" },
    ],
  },
  {
    code: "CONDENSATE_DELIVERED",
    name: "Condensate Delivered off-Calub-camp",
    category: "condensate",
    unit_codes: ["tonne", "ton"],
    aggregation_type: "sum",
    allow_negative: false,
    allow_status_values: false,
    sort_order: 17,
    description: "Off-site condensate deliveries.",
    conversion_rules_json: [
      { target_unit_code: "cubic_meter", target_symbol: "m³", factor: 1.3333, status: "active" },
    ],
  },
  {
    code: "CONDENSATE_INVENTORY_CLOSING",
    name: "Condensate Inventory at Calub Camp (Closing)",
    category: "condensate",
    unit_codes: ["tonne", "ton"],
    aggregation_type: "closing_snapshot",
    allow_negative: false,
    allow_status_values: false,
    sort_order: 18,
    description: "Point-in-time closing condensate stock at Calub Camp (never summed across dates).",
    conversion_rules_json: [
      { target_unit_code: "cubic_meter", target_symbol: "m³", factor: 1.3333, status: "active" },
    ],
  },
  // Plant Operations (CHPM ToR Sec. 8.4)
  {
    code: "OPERATING_HOURS",
    name: "Plant Operating Hours",
    category: "operations",
    unit_codes: ["hour"],
    aggregation_type: "sum",
    allow_negative: false,
    allow_status_values: true,
    sort_order: 19,
    description: "Plant operating hours within the 24-hour window.",
    conversion_rules_json: [],
  },
  {
    code: "DOWNTIME_HOURS",
    name: "Plant Downtime Hours",
    category: "operations",
    unit_codes: ["hour"],
    aggregation_type: "sum",
    allow_negative: false,
    allow_status_values: true,
    sort_order: 20,
    description: "Plant downtime hours within the 24-hour window.",
    conversion_rules_json: [],
  },
];

async function ensurePermission(queryInterface, perm, now) {
  const existing = await queryInterface.sequelize.query(
    `SELECT permission_id FROM permissions WHERE LOWER(resource) = LOWER(:resource) AND LOWER(action) = LOWER(:action) LIMIT 1`,
    {
      replacements: { resource: perm.resource, action: perm.action },
      type: QueryTypes.SELECT,
    }
  );
  if (existing && existing.length > 0) return existing[0].permission_id;

  const permId = uuidv4();
  await queryInterface.bulkInsert("permissions", [
    {
      permission_id: permId,
      resource: perm.resource,
      action: perm.action,
      permission_tier: perm.permission_tier,
      is_active: true,
      created_at: now,
      updated_at: now,
    },
  ]);
  return permId;
}

async function grantPermissionToRole(queryInterface, roleId, permId, now) {
  const roleExists = await queryInterface.sequelize.query(
    `SELECT role_id FROM roles WHERE role_id = :roleId LIMIT 1`,
    { replacements: { roleId }, type: QueryTypes.SELECT }
  );
  if (!roleExists || roleExists.length === 0) return;

  const existing = await queryInterface.sequelize.query(
    `SELECT role_permission_id FROM role_permissions WHERE role_id = :roleId AND permission_id = :permId LIMIT 1`,
    { replacements: { roleId, permId }, type: QueryTypes.SELECT }
  );
  if (!existing || existing.length === 0) {
    await queryInterface.bulkInsert("role_permissions", [
      {
        role_permission_id: uuidv4(),
        role_id: roleId,
        permission_id: permId,
        is_active: true,
        created_at: now,
        updated_at: now,
      },
    ]);
  }
}

module.exports = {
  async up(queryInterface) {
    const now = new Date();

    // 1. gcl_reporting_plans
    await queryInterface.sequelize.query(`
      CREATE TABLE IF NOT EXISTS public.gcl_reporting_plans (
        plan_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        title VARCHAR(255) NOT NULL,
        description TEXT NULL,
        duration_years INTEGER NOT NULL DEFAULT 1,
        calendar_system VARCHAR(10) NOT NULL DEFAULT 'GC',
        start_date DATE NOT NULL,
        end_date DATE NOT NULL,
        extended_until DATE NULL,
        initiated_at TIMESTAMPTZ NULL,
        initiated_by UUID NULL,
        closed_at TIMESTAMPTZ NULL,
        closed_by UUID NULL,
        status VARCHAR(50) NOT NULL DEFAULT 'draft',
        is_active BOOLEAN NOT NULL DEFAULT true,
        created_by UUID NULL,
        updated_by UUID NULL,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        deleted_at TIMESTAMPTZ NULL
      );
      CREATE INDEX IF NOT EXISTS idx_gcl_reporting_plans_status ON public.gcl_reporting_plans (status) WHERE deleted_at IS NULL;
    `);

    // 2. gcl_production_items
    await queryInterface.sequelize.query(`
      CREATE TABLE IF NOT EXISTS public.gcl_production_items (
        item_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        code VARCHAR(80) NOT NULL UNIQUE,
        name VARCHAR(255) NOT NULL,
        category VARCHAR(80) NOT NULL DEFAULT 'gas_production',
        primary_unit_id UUID NULL REFERENCES public.gold_measurement_units(unit_id) ON DELETE SET NULL,
        aggregation_type VARCHAR(40) NOT NULL DEFAULT 'sum',
        allow_negative BOOLEAN NOT NULL DEFAULT false,
        allow_status_values BOOLEAN NOT NULL DEFAULT false,
        conversion_rules_json JSONB NOT NULL DEFAULT '[]'::jsonb,
        sort_order INTEGER NOT NULL DEFAULT 0,
        description TEXT NULL,
        is_active BOOLEAN NOT NULL DEFAULT true,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        deleted_at TIMESTAMPTZ NULL
      );
      CREATE INDEX IF NOT EXISTS idx_gcl_production_items_category ON public.gcl_production_items (category) WHERE deleted_at IS NULL;
    `);

    // 3. gcl_production_assignments
    await queryInterface.sequelize.query(`
      CREATE TABLE IF NOT EXISTS public.gcl_production_assignments (
        assignment_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        plan_id UUID NOT NULL REFERENCES public.gcl_reporting_plans(plan_id) ON DELETE CASCADE,
        gcl_producer_id UUID NOT NULL REFERENCES public.gcl_producers(producer_id) ON DELETE CASCADE,
        facility_id UUID NULL REFERENCES public.gcl_facilities(facility_id) ON DELETE SET NULL,
        production_item_id UUID NOT NULL REFERENCES public.gcl_production_items(item_id) ON DELETE CASCADE,
        reporting_frequency_id UUID NOT NULL REFERENCES public.production_reporting_frequencies(frequency_id) ON DELETE RESTRICT,
        default_unit_id UUID NULL REFERENCES public.gold_measurement_units(unit_id) ON DELETE SET NULL,
        requires_target BOOLEAN NOT NULL DEFAULT false,
        operational_day_start_hour INTEGER NOT NULL DEFAULT 8,
        notes TEXT NULL,
        is_active BOOLEAN NOT NULL DEFAULT true,
        created_by UUID NULL,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        deleted_at TIMESTAMPTZ NULL
      );
      CREATE INDEX IF NOT EXISTS idx_gcl_assignments_plan ON public.gcl_production_assignments (plan_id) WHERE deleted_at IS NULL;
      CREATE INDEX IF NOT EXISTS idx_gcl_assignments_producer ON public.gcl_production_assignments (gcl_producer_id) WHERE deleted_at IS NULL;
    `);

    // 4. gcl_period_openings
    await queryInterface.sequelize.query(`
      CREATE TABLE IF NOT EXISTS public.gcl_period_openings (
        opening_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        assignment_id UUID NOT NULL REFERENCES public.gcl_production_assignments(assignment_id) ON DELETE CASCADE,
        period_start_date DATE NOT NULL,
        period_end_date DATE NOT NULL,
        period_label VARCHAR(150) NULL,
        open_until DATE NOT NULL,
        reason TEXT NOT NULL,
        opened_by UUID NULL,
        revoked_at TIMESTAMPTZ NULL,
        revoked_by UUID NULL,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      CREATE INDEX IF NOT EXISTS idx_gcl_period_openings_assignment ON public.gcl_period_openings (assignment_id);
    `);

    // 5. Extend gcl_daily_reports to link with plans, assignments, frequencies, and auto-lock
    await queryInterface.sequelize.query(`
      ALTER TABLE public.gcl_daily_reports
        ADD COLUMN IF NOT EXISTS plan_id UUID NULL REFERENCES public.gcl_reporting_plans(plan_id) ON DELETE SET NULL,
        ADD COLUMN IF NOT EXISTS assignment_id UUID NULL REFERENCES public.gcl_production_assignments(assignment_id) ON DELETE SET NULL,
        ADD COLUMN IF NOT EXISTS reporting_frequency_id UUID NULL REFERENCES public.production_reporting_frequencies(frequency_id) ON DELETE SET NULL,
        ADD COLUMN IF NOT EXISTS period_key VARCHAR(40) NULL,
        ADD COLUMN IF NOT EXISTS period_start_date DATE NULL,
        ADD COLUMN IF NOT EXISTS period_end_date DATE NULL,
        ADD COLUMN IF NOT EXISTS locked_at TIMESTAMPTZ NULL;
    `);

    // 6. gcl_report_observations
    await queryInterface.sequelize.query(`
      CREATE TABLE IF NOT EXISTS public.gcl_report_observations (
        observation_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        report_id UUID NOT NULL REFERENCES public.gcl_daily_reports(report_id) ON DELETE CASCADE,
        assignment_id UUID NULL REFERENCES public.gcl_production_assignments(assignment_id) ON DELETE SET NULL,
        production_item_id UUID NOT NULL REFERENCES public.gcl_production_items(item_id) ON DELETE CASCADE,
        value_numeric DECIMAL(18, 4) NULL,
        data_state VARCHAR(30) NOT NULL DEFAULT 'numeric',
        source_unit_id UUID NULL REFERENCES public.gold_measurement_units(unit_id) ON DELETE SET NULL,
        converted_values_json JSONB NOT NULL DEFAULT '{}'::jsonb,
        entry_method VARCHAR(30) NOT NULL DEFAULT 'direct',
        opening_reading DECIMAL(18, 4) NULL,
        closing_reading DECIMAL(18, 4) NULL,
        exception_flag BOOLEAN NOT NULL DEFAULT false,
        exception_note TEXT NULL,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      CREATE INDEX IF NOT EXISTS idx_gcl_obs_report ON public.gcl_report_observations (report_id);
    `);

    // 7. Ensure 'daily' frequency exists in production_reporting_frequencies
    const existingDaily = await queryInterface.sequelize.query(
      `SELECT frequency_id FROM production_reporting_frequencies WHERE LOWER(code) = 'daily' LIMIT 1`,
      { type: QueryTypes.SELECT }
    );
    if (!existingDaily || existingDaily.length === 0) {
      await queryInterface.bulkInsert("production_reporting_frequencies", [
        {
          frequency_id: uuidv4(),
          code: "daily",
          name: "Daily",
          interval_days: 1,
          description: "Daily 24-hour operational reporting (08:00 to 08:00 next day)",
          calendar_basis: "gregorian",
          reporting_phase_open_days_before: 0,
          reporting_phase_close_days_after: 1,
          allow_grace_period: true,
          phase_description: "Opens on the operational date and closes after grace window.",
          is_active: true,
          created_at: now,
          updated_at: now,
        },
      ]);
    }

    // 8. Seed ToR metric catalog into gcl_production_items
    const units = await queryInterface.sequelize.query(
      `SELECT unit_id, LOWER(code) AS code, LOWER(symbol) AS symbol FROM gold_measurement_units`,
      { type: QueryTypes.SELECT }
    );
    const findUnitId = (codes) => {
      for (const c of codes) {
        const u = units.find((row) => row.code === c.toLowerCase() || row.symbol === c.toLowerCase());
        if (u) return u.unit_id;
      }
      return null;
    };

    for (const item of TOR_METRIC_CATALOG) {
      const existingItem = await queryInterface.sequelize.query(
        `SELECT item_id FROM gcl_production_items WHERE code = :code LIMIT 1`,
        { replacements: { code: item.code }, type: QueryTypes.SELECT }
      );
      if (!existingItem || existingItem.length === 0) {
        await queryInterface.sequelize.query(
          `INSERT INTO gcl_production_items (
            item_id, code, name, category, primary_unit_id, aggregation_type,
            allow_negative, allow_status_values, conversion_rules_json, sort_order,
            description, is_active, created_at, updated_at
          ) VALUES (
            :item_id, :code, :name, :category, :primary_unit_id, :aggregation_type,
            :allow_negative, :allow_status_values, CAST(:conversion_rules_json AS jsonb), :sort_order,
            :description, true, NOW(), NOW()
          )`,
          {
            replacements: {
              item_id: uuidv4(),
              code: item.code,
              name: item.name,
              category: item.category,
              primary_unit_id: findUnitId(item.unit_codes),
              aggregation_type: item.aggregation_type,
              allow_negative: item.allow_negative,
              allow_status_values: item.allow_status_values,
              conversion_rules_json: JSON.stringify(item.conversion_rules_json),
              sort_order: item.sort_order,
              description: item.description,
            },
          }
        );
      }
    }

    // 9. Seed permissions & assign to Super Admin, GCL Admin, GCL Officer, GCL Viewer
    for (const perm of NEW_PERMISSIONS) {
      const permId = await ensurePermission(queryInterface, perm, now);
      await grantPermissionToRole(queryInterface, SUPER_ADMIN_ROLE_ID, permId, now);
      await grantPermissionToRole(queryInterface, GCL_ADMIN_ROLE_ID, permId, now);
      if (perm.action === "read") {
        await grantPermissionToRole(queryInterface, GCL_OFFICER_ROLE_ID, permId, now);
        await grantPermissionToRole(queryInterface, GCL_VIEWER_ROLE_ID, permId, now);
      }
    }
  },

  async down(queryInterface) {
    await queryInterface.sequelize.query(`
      DROP TABLE IF EXISTS public.gcl_report_observations;
      DROP TABLE IF EXISTS public.gcl_period_openings;
      DROP TABLE IF EXISTS public.gcl_production_assignments;
      DROP TABLE IF EXISTS public.gcl_production_items;
      DROP TABLE IF EXISTS public.gcl_reporting_plans;
    `);
  },
};
