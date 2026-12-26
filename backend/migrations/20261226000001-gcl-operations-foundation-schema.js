"use strict";

const { v4: uuidv4 } = require("uuid");
const { QueryTypes } = require("sequelize");

const SUPER_ADMIN_ROLE_ID = "00000000-0000-4000-8000-000000000002";

const GCL_ADMIN_ROLE_ID = "50000000-0000-4000-8000-000000000001";
const GCL_OFFICER_ROLE_ID = "50000000-0000-4000-8000-000000000002";
const GCL_VIEWER_ROLE_ID = "50000000-0000-4000-8000-000000000003";

const GCL_PERMISSIONS = [
  // Private/Federal Administration of GCL Operations & Producers
  { resource: "gcl_operations", action: "read", permission_tier: "standard" },
  { resource: "gcl_operations", action: "manage", permission_tier: "standard" },

  { resource: "gcl_producers", action: "create", permission_tier: "standard" },
  { resource: "gcl_producers", action: "read", permission_tier: "standard" },
  { resource: "gcl_producers", action: "update", permission_tier: "standard" },
  { resource: "gcl_producers", action: "delete", permission_tier: "standard" },
  { resource: "gcl_producers", action: "manage", permission_tier: "standard" },

  { resource: "gcl_sites", action: "create", permission_tier: "standard" },
  { resource: "gcl_sites", action: "read", permission_tier: "standard" },
  { resource: "gcl_sites", action: "update", permission_tier: "standard" },
  { resource: "gcl_sites", action: "delete", permission_tier: "standard" },
  { resource: "gcl_sites", action: "manage", permission_tier: "standard" },

  { resource: "gcl_daily_reports", action: "create", permission_tier: "standard" },
  { resource: "gcl_daily_reports", action: "read", permission_tier: "standard" },
  { resource: "gcl_daily_reports", action: "update", permission_tier: "standard" },
  { resource: "gcl_daily_reports", action: "submit", permission_tier: "standard" },
  { resource: "gcl_daily_reports", action: "approve", permission_tier: "standard" },
  { resource: "gcl_daily_reports", action: "manage", permission_tier: "standard" },

  // GCL Producer Portal Permissions
  { resource: "gcl_dashboard", action: "view", permission_tier: "standard" },

  { resource: "gcl_structures", action: "create", permission_tier: "standard" },
  { resource: "gcl_structures", action: "read", permission_tier: "standard" },
  { resource: "gcl_structures", action: "update", permission_tier: "standard" },
  { resource: "gcl_structures", action: "delete", permission_tier: "standard" },
  { resource: "gcl_structures", action: "manage", permission_tier: "standard" },

  { resource: "gcl_users", action: "create", permission_tier: "standard" },
  { resource: "gcl_users", action: "read", permission_tier: "standard" },
  { resource: "gcl_users", action: "update", permission_tier: "standard" },
  { resource: "gcl_users", action: "delete", permission_tier: "standard" },
  { resource: "gcl_users", action: "assign_role", permission_tier: "standard" },
  { resource: "gcl_users", action: "manage", permission_tier: "standard" },

  { resource: "gcl_roles", action: "create", permission_tier: "standard" },
  { resource: "gcl_roles", action: "read", permission_tier: "standard" },
  { resource: "gcl_roles", action: "update", permission_tier: "standard" },
  { resource: "gcl_roles", action: "delete", permission_tier: "standard" },
  { resource: "gcl_roles", action: "manage", permission_tier: "standard" },

  { resource: "gcl_permission_groups", action: "create", permission_tier: "standard" },
  { resource: "gcl_permission_groups", action: "read", permission_tier: "standard" },
  { resource: "gcl_permission_groups", action: "update", permission_tier: "standard" },
  { resource: "gcl_permission_groups", action: "delete", permission_tier: "standard" },
  { resource: "gcl_permission_groups", action: "manage", permission_tier: "standard" },

  { resource: "gcl_permissions", action: "read", permission_tier: "standard" },
  { resource: "gcl_permissions", action: "manage", permission_tier: "standard" },

  { resource: "gcl_branding", action: "read", permission_tier: "standard" },
  { resource: "gcl_branding", action: "update", permission_tier: "standard" },
  { resource: "gcl_branding", action: "manage", permission_tier: "standard" },

  { resource: "gcl_audit_logs", action: "read", permission_tier: "standard" },
];

async function ensurePermission(queryInterface, perm, now) {
  const existing = await queryInterface.sequelize.query(
    `SELECT permission_id FROM permissions WHERE LOWER(resource) = LOWER(:resource) AND LOWER(action) = LOWER(:action) LIMIT 1`,
    {
      replacements: { resource: perm.resource, action: perm.action },
      type: QueryTypes.SELECT,
    }
  );

  let permId;
  if (!existing || existing.length === 0) {
    permId = uuidv4();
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
  } else {
    permId = existing[0].permission_id;
  }

  return permId;
}

async function grantPermissionToRole(queryInterface, roleId, permId, now) {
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

    // 1. Create gcl_producers
    await queryInterface.sequelize.query(`
      CREATE TABLE IF NOT EXISTS public.gcl_producers (
        producer_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        name VARCHAR(255) NOT NULL UNIQUE,
        code VARCHAR(50) NOT NULL UNIQUE,
        email VARCHAR(255) NULL,
        phone_number VARCHAR(50) NULL,
        address TEXT NULL,
        description TEXT NULL,
        logo_path VARCHAR(500) NULL,
        is_active BOOLEAN NOT NULL DEFAULT true,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        deleted_at TIMESTAMPTZ NULL
      );

      CREATE INDEX IF NOT EXISTS idx_gcl_producers_active ON public.gcl_producers (is_active) WHERE deleted_at IS NULL;
    `);

    // 2. Create gcl_structures (internal departments for GCL Producers)
    await queryInterface.sequelize.query(`
      CREATE TABLE IF NOT EXISTS public.gcl_structures (
        gcl_structure_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        gcl_producer_id UUID NOT NULL REFERENCES public.gcl_producers(producer_id) ON DELETE CASCADE,
        parent_id UUID NULL REFERENCES public.gcl_structures(gcl_structure_id) ON DELETE CASCADE,
        name VARCHAR(255) NOT NULL,
        code VARCHAR(50) NULL,
        level INTEGER NOT NULL DEFAULT 1,
        description TEXT NULL,
        is_active BOOLEAN NOT NULL DEFAULT true,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        deleted_at TIMESTAMPTZ NULL
      );

      CREATE INDEX IF NOT EXISTS idx_gcl_structures_producer ON public.gcl_structures (gcl_producer_id);
      CREATE INDEX IF NOT EXISTS idx_gcl_structures_parent ON public.gcl_structures (parent_id);
    `);

    // 3. Create gcl_producer_branding_settings
    await queryInterface.sequelize.query(`
      CREATE TABLE IF NOT EXISTS public.gcl_producer_branding_settings (
        setting_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        gcl_producer_id UUID NOT NULL REFERENCES public.gcl_producers(producer_id) ON DELETE CASCADE,
        system_name_full VARCHAR(255) NULL,
        system_name_short VARCHAR(100) NULL,
        system_tagline VARCHAR(255) NULL,
        logo_primary_path VARCHAR(500) NULL,
        logo_secondary_path VARCHAR(500) NULL,
        logo_dark_path VARCHAR(500) NULL,
        favicon_path VARCHAR(500) NULL,
        primary_color VARCHAR(50) NULL DEFAULT '#0f766e',
        secondary_color VARCHAR(50) NULL DEFAULT '#0ea5e9',
        accent_color VARCHAR(50) NULL DEFAULT '#38bdf8',
        success_color VARCHAR(50) NULL DEFAULT '#10b981',
        warning_color VARCHAR(50) NULL DEFAULT '#f59e0b',
        error_color VARCHAR(50) NULL DEFAULT '#ef4444',
        info_color VARCHAR(50) NULL DEFAULT '#0284c7',
        background_color VARCHAR(50) NULL DEFAULT '#f8fafc',
        surface_color VARCHAR(50) NULL DEFAULT '#ffffff',
        sidebar_color VARCHAR(50) NULL DEFAULT '#0f172a',
        header_color VARCHAR(50) NULL DEFAULT '#ffffff',
        text_primary_color VARCHAR(50) NULL DEFAULT '#0f172a',
        text_secondary_color VARCHAR(50) NULL DEFAULT '#64748b',
        border_color VARCHAR(50) NULL DEFAULT '#e2e8f0',
        sidebar_nav_hover_color VARCHAR(50) NULL,
        sidebar_nav_active_color VARCHAR(50) NULL,
        sidebar_nav_active_text_color VARCHAR(50) NULL,
        sidebar_subnav_active_color VARCHAR(50) NULL,
        sidebar_subnav_active_text_color VARCHAR(50) NULL,
        sidebar_header_text_color VARCHAR(50) NULL,
        toolbar_button_color VARCHAR(50) NULL,
        toolbar_button_hover_color VARCHAR(50) NULL,
        toolbar_button_text_color VARCHAR(50) NULL,
        table_header_color VARCHAR(50) NULL,
        table_header_hover_color VARCHAR(50) NULL,
        table_header_text_color VARCHAR(50) NULL,
        theme_preference VARCHAR(20) NULL DEFAULT 'system',
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        CONSTRAINT uq_gcl_producer_branding_setting UNIQUE (gcl_producer_id)
      );
    `);

    // 4. Create gcl_sites & gcl_facilities (CHPM ToR Section 12.1)
    await queryInterface.sequelize.query(`
      CREATE TABLE IF NOT EXISTS public.gcl_sites (
        site_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        gcl_producer_id UUID NULL REFERENCES public.gcl_producers(producer_id) ON DELETE SET NULL,
        name VARCHAR(150) NOT NULL,
        code VARCHAR(50) NOT NULL UNIQUE,
        region VARCHAR(100) NULL DEFAULT 'Somali',
        description TEXT NULL,
        is_active BOOLEAN NOT NULL DEFAULT true,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        deleted_at TIMESTAMPTZ NULL
      );

      CREATE TABLE IF NOT EXISTS public.gcl_facilities (
        facility_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        site_id UUID NOT NULL REFERENCES public.gcl_sites(site_id) ON DELETE CASCADE,
        gcl_producer_id UUID NULL REFERENCES public.gcl_producers(producer_id) ON DELETE SET NULL,
        name VARCHAR(150) NOT NULL,
        code VARCHAR(50) NOT NULL UNIQUE,
        facility_type VARCHAR(80) NOT NULL DEFAULT 'lng_plant',
        description TEXT NULL,
        is_active BOOLEAN NOT NULL DEFAULT true,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        deleted_at TIMESTAMPTZ NULL
      );
    `);

    // 5. Create gcl_daily_reports (CHPM ToR Sections 6, 7, 8, 10, 12.3)
    await queryInterface.sequelize.query(`
      CREATE TABLE IF NOT EXISTS public.gcl_daily_reports (
        report_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        gcl_producer_id UUID NULL REFERENCES public.gcl_producers(producer_id) ON DELETE SET NULL,
        site_id UUID NOT NULL REFERENCES public.gcl_sites(site_id) ON DELETE RESTRICT,
        facility_id UUID NULL REFERENCES public.gcl_facilities(facility_id) ON DELETE SET NULL,
        report_date DATE NOT NULL,
        operational_window_start TIMESTAMPTZ NULL,
        operational_window_end TIMESTAMPTZ NULL,
        entry_location VARCHAR(50) NULL DEFAULT 'addis_ababa',
        source_sender VARCHAR(255) NULL,
        source_subject VARCHAR(500) NULL,
        source_received_at TIMESTAMPTZ NULL,
        source_file_name VARCHAR(255) NULL,
        source_file_path VARCHAR(500) NULL,
        wellhead_gas_m3 DECIMAL(18, 4) NULL,
        gas_lng_plant_m3 DECIMAL(18, 4) NULL,
        gas_crypto_mining_m3 DECIMAL(18, 4) NULL,
        gas_camp_m3 DECIMAL(18, 4) NULL,
        gas_other_m3 DECIMAL(18, 4) NULL,
        lng_produced_ton DECIMAL(18, 4) NULL,
        lng_weighing_ton DECIMAL(18, 4) NULL,
        lng_camp_generator_ton DECIMAL(18, 4) NULL,
        lng_camp_kitchen_ton DECIMAL(18, 4) NULL,
        lng_delivered_tank_ton DECIMAL(18, 4) NULL,
        lng_delivered_truck_engine_ton DECIMAL(18, 4) NULL,
        lng_inventory_closing_ton DECIMAL(18, 4) NULL,
        tank_platform_count INTEGER NULL,
        tanker_filling_ton DECIMAL(18, 4) NULL,
        tank_truck_count INTEGER NULL,
        heavy_hydrocarbon_bbl DECIMAL(18, 4) NULL,
        condensate_produced_ton DECIMAL(18, 4) NULL,
        condensate_weighing_ton DECIMAL(18, 4) NULL,
        condensate_delivered_ton DECIMAL(18, 4) NULL,
        condensate_inventory_closing_ton DECIMAL(18, 4) NULL,
        plant_status VARCHAR(40) NULL DEFAULT 'operating',
        operating_hours DECIMAL(6, 2) NULL,
        downtime_hours DECIMAL(6, 2) NULL,
        availability_pct DECIMAL(6, 2) NULL,
        highlights_remarks TEXT NULL,
        observations_json JSONB NOT NULL DEFAULT '{}'::jsonb,
        status VARCHAR(30) NOT NULL DEFAULT 'draft',
        submitted_by UUID NULL REFERENCES public.users(user_id) ON DELETE SET NULL,
        submitted_at TIMESTAMPTZ NULL,
        reviewed_by UUID NULL REFERENCES public.users(user_id) ON DELETE SET NULL,
        reviewed_at TIMESTAMPTZ NULL,
        review_comments TEXT NULL,
        revision_number INTEGER NOT NULL DEFAULT 1,
        created_by UUID NULL REFERENCES public.users(user_id) ON DELETE SET NULL,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        deleted_at TIMESTAMPTZ NULL
      );

      CREATE UNIQUE INDEX IF NOT EXISTS uq_gcl_daily_report_site_date
      ON public.gcl_daily_reports (site_id, COALESCE(facility_id, '00000000-0000-0000-0000-000000000000'::uuid), report_date)
      WHERE deleted_at IS NULL;
    `);

    // 6. Add gcl_producer_id / gcl_structure_id to users, roles, permission_groups and update 5-way exclusivity constraint
    await queryInterface.sequelize.query(`
      DO $$
      BEGIN
        IF NOT EXISTS (
          SELECT 1 FROM information_schema.columns
          WHERE table_schema = 'public' AND table_name = 'users' AND column_name = 'gcl_producer_id'
        ) THEN
          ALTER TABLE public.users
          ADD COLUMN gcl_producer_id UUID NULL REFERENCES public.gcl_producers(producer_id) ON DELETE SET NULL;
        END IF;

        IF NOT EXISTS (
          SELECT 1 FROM information_schema.columns
          WHERE table_schema = 'public' AND table_name = 'users' AND column_name = 'gcl_structure_id'
        ) THEN
          ALTER TABLE public.users
          ADD COLUMN gcl_structure_id UUID NULL REFERENCES public.gcl_structures(gcl_structure_id) ON DELETE SET NULL;
        END IF;

        IF NOT EXISTS (
          SELECT 1 FROM information_schema.columns
          WHERE table_schema = 'public' AND table_name = 'roles' AND column_name = 'gcl_producer_id'
        ) THEN
          ALTER TABLE public.roles
          ADD COLUMN gcl_producer_id UUID NULL REFERENCES public.gcl_producers(producer_id) ON DELETE CASCADE;
        END IF;

        IF NOT EXISTS (
          SELECT 1 FROM information_schema.columns
          WHERE table_schema = 'public' AND table_name = 'permission_groups' AND column_name = 'gcl_producer_id'
        ) THEN
          ALTER TABLE public.permission_groups
          ADD COLUMN gcl_producer_id UUID NULL REFERENCES public.gcl_producers(producer_id) ON DELETE CASCADE;
        END IF;

        ALTER TABLE public.users DROP CONSTRAINT IF EXISTS chk_user_domain_exclusive;
        ALTER TABLE public.users
        ADD CONSTRAINT chk_user_domain_exclusive
        CHECK (
          (CASE WHEN government_structure_id IS NOT NULL THEN 1 ELSE 0 END +
           CASE WHEN region_id IS NOT NULL THEN 1 ELSE 0 END +
           CASE WHEN company_id IS NOT NULL THEN 1 ELSE 0 END +
           CASE WHEN purchasing_center_id IS NOT NULL THEN 1 ELSE 0 END +
           CASE WHEN gcl_producer_id IS NOT NULL THEN 1 ELSE 0 END) <= 1
        );
      END $$;
    `);

    // 7. Seed GCL permissions
    const permIds = {};
    for (const p of GCL_PERMISSIONS) {
      permIds[`${p.resource}:${p.action}`] = await ensurePermission(queryInterface, p, now);
    }

    // 8. Seed GCL Producer roles (scope = 'gcl_producer')
    const seedRole = async (roleId, name, description) => {
      const exists = await queryInterface.sequelize.query(
        `SELECT role_id FROM roles WHERE role_id = :roleId LIMIT 1`,
        { replacements: { roleId }, type: QueryTypes.SELECT }
      );
      if (!exists.length) {
        await queryInterface.bulkInsert("roles", [
          {
            role_id: roleId,
            name,
            description,
            scope: "gcl_producer",
            is_active: true,
            created_at: now,
            updated_at: now,
          },
        ]);
      }
    };

    await seedRole(
      GCL_ADMIN_ROLE_ID,
      "GCL Producer Administrator",
      "Full administrative access for a GCL Producer workspace (users, roles, departments, settings, audit logs, and reporting)."
    );
    await seedRole(
      GCL_OFFICER_ROLE_ID,
      "GCL Producer Officer",
      "Operational officer role for GCL Producer data entry and daily reporting."
    );
    await seedRole(
      GCL_VIEWER_ROLE_ID,
      "GCL Producer Viewer",
      "Read-only viewer role for GCL Producer dashboards and reports."
    );

    // Grant portal + reporting permissions to GCL Producer Administrator
    const gclAdminPermKeys = GCL_PERMISSIONS.filter(
      (p) => !["gcl_producers", "gcl_operations"].includes(p.resource)
    ).map((p) => `${p.resource}:${p.action}`);
    gclAdminPermKeys.push("user_session:view", "user_session:manage");

    for (const key of gclAdminPermKeys) {
      let pid = permIds[key];
      if (!pid) {
        const [res, act] = key.split(":");
        const found = await queryInterface.sequelize.query(
          `SELECT permission_id FROM permissions WHERE LOWER(resource) = LOWER(:res) AND LOWER(action) = LOWER(:act) LIMIT 1`,
          { replacements: { res, act }, type: QueryTypes.SELECT }
        );
        if (found.length) pid = found[0].permission_id;
      }
      if (pid) await grantPermissionToRole(queryInterface, GCL_ADMIN_ROLE_ID, pid, now);
    }

    // Officer & Viewer permissions
    for (const key of ["gcl_dashboard:view", "gcl_daily_reports:read", "gcl_daily_reports:create", "gcl_daily_reports:update", "gcl_daily_reports:submit", "gcl_sites:read"]) {
      if (permIds[key]) await grantPermissionToRole(queryInterface, GCL_OFFICER_ROLE_ID, permIds[key], now);
    }
    for (const key of ["gcl_dashboard:view", "gcl_daily_reports:read", "gcl_sites:read"]) {
      if (permIds[key]) await grantPermissionToRole(queryInterface, GCL_VIEWER_ROLE_ID, permIds[key], now);
    }

    // Grant all GCL permissions to Super Admin / System Administration roles
    const adminRoles = await queryInterface.sequelize.query(
      `SELECT role_id FROM roles
       WHERE role_id = :superAdminId
          OR (scope IN ('private', 'federal', 'global', 'structure')
              AND (LOWER(name) LIKE '%system admin%' OR LOWER(name) LIKE '%super admin%'))`,
      { replacements: { superAdminId: SUPER_ADMIN_ROLE_ID }, type: QueryTypes.SELECT }
    );

    for (const r of adminRoles) {
      for (const pid of Object.values(permIds)) {
        await grantPermissionToRole(queryInterface, r.role_id, pid, now);
      }
    }

    // 9. Seed initial Calub & Hilala Sites/Facilities (CHPM ToR Section 12.1)
    const calubSiteId = uuidv4();
    const hilalaSiteId = uuidv4();
    await queryInterface.sequelize.query(
      `
      INSERT INTO public.gcl_sites (site_id, name, code, region, description, is_active, created_at, updated_at)
      VALUES
        (:calubId, 'Calub', 'CALUB', 'Somali', 'Calub Gas Field & LNG Plant initial deployment site (CHPM ToR)', true, NOW(), NOW()),
        (:hilalaId, 'Hilala', 'HILALA', 'Somali', 'Hilala Gas Field configured for future activation (CHPM ToR)', false, NOW(), NOW())
      ON CONFLICT (code) DO NOTHING;
      `,
      { replacements: { calubId: calubSiteId, hilalaId: hilalaSiteId } }
    );

    const [calubRows] = await queryInterface.sequelize.query(
      `SELECT site_id FROM public.gcl_sites WHERE code = 'CALUB' LIMIT 1`
    );
    if (calubRows.length) {
      const resolvedCalubId = calubRows[0].site_id;
      await queryInterface.sequelize.query(
        `
        INSERT INTO public.gcl_facilities (facility_id, site_id, name, code, facility_type, description, is_active, created_at, updated_at)
        VALUES
          (:f1, :siteId, 'Calub LNG Plant', 'CALUB-LNG', 'lng_plant', 'Main Calub LNG liquefaction, gas utilization, and plant dispatch facility', true, NOW(), NOW()),
          (:f2, :siteId, 'Calub Camp', 'CALUB-CAMP', 'camp_dispatch', 'Calub Camp generator/kitchen consumption and condensate inventory location', true, NOW(), NOW())
        ON CONFLICT (code) DO NOTHING;
        `,
        { replacements: { f1: uuidv4(), f2: uuidv4(), siteId: resolvedCalubId } }
      );
    }
  },

  async down(queryInterface) {
    await queryInterface.sequelize.query(`
      ALTER TABLE public.users DROP CONSTRAINT IF EXISTS chk_user_domain_exclusive;
      ALTER TABLE public.users DROP COLUMN IF EXISTS gcl_structure_id;
      ALTER TABLE public.users DROP COLUMN IF EXISTS gcl_producer_id;
      ALTER TABLE public.roles DROP COLUMN IF EXISTS gcl_producer_id;
      ALTER TABLE public.permission_groups DROP COLUMN IF EXISTS gcl_producer_id;
      ALTER TABLE public.users
      ADD CONSTRAINT chk_user_domain_exclusive
      CHECK (
        (CASE WHEN government_structure_id IS NOT NULL THEN 1 ELSE 0 END +
         CASE WHEN region_id IS NOT NULL THEN 1 ELSE 0 END +
         CASE WHEN company_id IS NOT NULL THEN 1 ELSE 0 END +
         CASE WHEN purchasing_center_id IS NOT NULL THEN 1 ELSE 0 END) <= 1
      );
      DROP TABLE IF EXISTS public.gcl_daily_reports;
      DROP TABLE IF EXISTS public.gcl_facilities;
      DROP TABLE IF EXISTS public.gcl_sites;
      DROP TABLE IF EXISTS public.gcl_producer_branding_settings;
      DROP TABLE IF EXISTS public.gcl_structures;
      DROP TABLE IF EXISTS public.gcl_producers;
    `);
  },
};
