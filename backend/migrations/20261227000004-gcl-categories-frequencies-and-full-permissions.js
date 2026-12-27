"use strict";

const { v4: uuidv4 } = require("uuid");
const { QueryTypes } = require("sequelize");

const SUPER_ADMIN_ROLE_ID = "00000000-0000-4000-8000-000000000002";
const GCL_ADMIN_ROLE_ID = "50000000-0000-4000-8000-000000000001";
const GCL_OFFICER_ROLE_ID = "50000000-0000-4000-8000-000000000002";

const NEW_PERMISSIONS = [
  { resource: "gcl_categories", action: "create", permission_tier: "standard" },
  { resource: "gcl_categories", action: "read", permission_tier: "standard" },
  { resource: "gcl_categories", action: "update", permission_tier: "standard" },
  { resource: "gcl_categories", action: "delete", permission_tier: "standard" },
  { resource: "gcl_categories", action: "manage", permission_tier: "standard" },

  { resource: "gcl_frequencies", action: "create", permission_tier: "standard" },
  { resource: "gcl_frequencies", action: "read", permission_tier: "standard" },
  { resource: "gcl_frequencies", action: "update", permission_tier: "standard" },
  { resource: "gcl_frequencies", action: "delete", permission_tier: "standard" },
  { resource: "gcl_frequencies", action: "manage", permission_tier: "standard" },
];

const DEFAULT_CATEGORIES = [
  { code: "gas_production", name: "Natural Gas Production", sort_order: 1, description: "Wellhead natural gas flow and production metrics." },
  { code: "gas_utilization", name: "Natural Gas Utilization", sort_order: 2, description: "Gas utilized for LNG plant, cryptomining/computing, and camp." },
  { code: "lng_output", name: "LNG Plant Output", sort_order: 3, description: "LNG produced and weighing quantities." },
  { code: "lng_dispatch", name: "LNG Dispatch & Loading", sort_order: 4, description: "Off-camp deliveries, camp fuel, tank platforms, and trucks." },
  { code: "lng_inventory", name: "LNG Inventory (Snapshot)", sort_order: 5, description: "Closing LNG stock snapshot at plant." },
  { code: "condensate", name: "Condensate", sort_order: 6, description: "Condensate production, deliveries, heavy hydrocarbons, and camp inventory." },
  { code: "operations", name: "Plant Operations", sort_order: 7, description: "Operating hours, downtime, availability, and operational remarks." },
];

async function ensurePermission(queryInterface, resource, action, now) {
  const existing = await queryInterface.sequelize.query(
    `SELECT permission_id FROM permissions WHERE LOWER(resource) = LOWER(:resource) AND LOWER(action) = LOWER(:action) LIMIT 1`,
    { replacements: { resource, action }, type: QueryTypes.SELECT }
  );
  if (existing && existing.length > 0) return existing[0].permission_id;

  const permId = uuidv4();
  await queryInterface.bulkInsert("permissions", [
    {
      permission_id: permId,
      resource,
      action,
      permission_tier: "standard",
      is_active: true,
      created_at: now,
      updated_at: now,
    },
  ]);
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

    // 1. Create gcl_categories
    await queryInterface.sequelize.query(`
      CREATE TABLE IF NOT EXISTS public.gcl_categories (
        category_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        code VARCHAR(80) NOT NULL UNIQUE,
        name VARCHAR(255) NOT NULL,
        description TEXT NULL,
        sort_order INTEGER NOT NULL DEFAULT 0,
        is_active BOOLEAN NOT NULL DEFAULT true,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        deleted_at TIMESTAMPTZ NULL
      );
    `);

    for (const cat of DEFAULT_CATEGORIES) {
      const existing = await queryInterface.sequelize.query(
        `SELECT category_id FROM gcl_categories WHERE code = :code LIMIT 1`,
        { replacements: { code: cat.code }, type: QueryTypes.SELECT }
      );
      if (!existing || existing.length === 0) {
        await queryInterface.bulkInsert("gcl_categories", [
          {
            category_id: uuidv4(),
            code: cat.code,
            name: cat.name,
            description: cat.description,
            sort_order: cat.sort_order,
            is_active: true,
            created_at: now,
            updated_at: now,
          },
        ]);
      }
    }

    // 2. Ensure new permissions exist
    for (const p of NEW_PERMISSIONS) {
      await ensurePermission(queryInterface, p.resource, p.action, now);
    }

    // 3. Assign ALL gcl_* permissions to Private Administration (Super Admin & System Administration)
    const allGclPerms = await queryInterface.sequelize.query(
      `SELECT permission_id, LOWER(resource) AS resource, LOWER(action) AS action
       FROM permissions WHERE LOWER(resource) LIKE 'gcl_%'`,
      { type: QueryTypes.SELECT }
    );

    const privateAdminRoles = await queryInterface.sequelize.query(
      `SELECT role_id FROM roles
       WHERE deleted_at IS NULL
         AND (role_id = :superAdminId
           OR (scope IN ('private', 'federal', 'global', 'structure')
               AND (LOWER(name) LIKE '%system admin%' OR LOWER(name) LIKE '%super admin%' OR LOWER(name) LIKE '%administrator%')))`,
      { replacements: { superAdminId: SUPER_ADMIN_ROLE_ID }, type: QueryTypes.SELECT }
    );
    for (const r of privateAdminRoles) {
      for (const p of allGclPerms) {
        await grantPermissionToRole(queryInterface, r.role_id, p.permission_id, now);
      }
    }

    // 4. Assign GCL portal & configuration read/manage permissions to GCL Producer Administration roles
    const gclPortalPerms = allGclPerms.filter(
      (p) => p.resource !== "gcl_producers" && p.resource !== "gcl_operations"
    );
    const gclAdminRoles = await queryInterface.sequelize.query(
      `SELECT role_id FROM roles
       WHERE deleted_at IS NULL
         AND (role_id = :gclAdminId OR (scope = 'gcl_producer' AND LOWER(name) LIKE '%admin%'))`,
      { replacements: { gclAdminId: GCL_ADMIN_ROLE_ID }, type: QueryTypes.SELECT }
    );
    for (const r of gclAdminRoles) {
      for (const p of gclPortalPerms) {
        await grantPermissionToRole(queryInterface, r.role_id, p.permission_id, now);
      }
    }

    // 5. Ensure GCL Officer has read access to categories & frequencies
    for (const p of allGclPerms) {
      if (["gcl_categories", "gcl_frequencies"].includes(p.resource) && p.action === "read") {
        await grantPermissionToRole(queryInterface, GCL_OFFICER_ROLE_ID, p.permission_id, now);
      }
    }
  },

  async down(queryInterface) {
    await queryInterface.sequelize.query(`DROP TABLE IF EXISTS public.gcl_categories;`);
  },
};
