"use strict";

const path = require("path");
require("dotenv").config({ path: path.join(__dirname, "../.env") });
const { v4: uuidv4 } = require("uuid");
const bcrypt = require("bcrypt");
const db = require("../models");
const { seedRegionalTestUsers } = require("./seed-regional-test-users");

const { Permission, Role, RolePermission, User, UserRoles, Region, sequelize } = db;
const REGIONAL_ADMIN_ROLE_ID = "20000000-0000-4000-8000-000000000001";

const REQUIRED_REGIONAL_PERMISSIONS = [
  // National Reporting (Regional)
  { resource: "regional_national_reporting", action: "read_assigned" },
  { resource: "regional_national_reporting", action: "create_mapping" },
  { resource: "regional_national_reporting", action: "update_mapping" },
  { resource: "regional_national_reporting", action: "delete_mapping" },
  { resource: "regional_national_reporting", action: "confirm_mapping" },
  { resource: "regional_national_reporting", action: "publish_validated" },
  { resource: "regional_national_reporting", action: "read_history" },
  { resource: "regional_national_reporting", action: "manage" },
  { resource: "regional_national_reporting", action: "read_dashboard" },

  // Regional Plans
  { resource: "regional_plans", action: "read" },
  { resource: "regional_plans", action: "create" },
  { resource: "regional_plans", action: "edit" },
  { resource: "regional_plans", action: "delete" },
  { resource: "regional_plans", action: "assign" },
  { resource: "regional_plans", action: "manage" },
  { resource: "regional_plans", action: "approve" },
  { resource: "regional_plans", action: "report" },

  // Regional Operational
  { resource: "regional_operational", action: "read" },
  { resource: "regional_operational", action: "create" },
  { resource: "regional_operational", action: "edit" },
  { resource: "regional_operational", action: "delete" },
  { resource: "regional_operational", action: "manage" },

  // Regional Issues
  { resource: "regional_issues", action: "read" },
  { resource: "regional_issues", action: "read_all" },
  { resource: "regional_issues", action: "create" },
  { resource: "regional_issues", action: "manage" },
  { resource: "regional_issues", action: "view_dashboard" },
];

async function reseedRegionalPermissionsAndUsers() {
  console.log("==============================================================================");
  console.log("RESEEDING REGIONAL PERMISSIONS AND TEST USERS WITH FULL ACCESS");
  console.log("==============================================================================");

  const t = await sequelize.transaction();

  try {
    // 1. Ensure Regional Administrator role exists
    let regionalRole = await Role.findByPk(REGIONAL_ADMIN_ROLE_ID, { transaction: t });
    if (!regionalRole) {
      regionalRole = await Role.create(
        {
          role_id: REGIONAL_ADMIN_ROLE_ID,
          name: "Regional Administrator",
          description: "Full administrative access for regional planning and national reporting",
          is_active: true,
        },
        { transaction: t }
      );
      console.log("[ROLE] Created Regional Administrator role");
    }

    // 2. Ensure all required permissions exist and are linked to the role
    const now = new Date();
    for (const pDef of REQUIRED_REGIONAL_PERMISSIONS) {
      let perm = await Permission.findOne({
        where: sequelize.where(
          sequelize.fn("LOWER", sequelize.col("resource")),
          pDef.resource.toLowerCase()
        ),
        where: {
          [sequelize.Op.and]: [
            sequelize.where(
              sequelize.fn("LOWER", sequelize.col("resource")),
              pDef.resource.toLowerCase()
            ),
            sequelize.where(
              sequelize.fn("LOWER", sequelize.col("action")),
              pDef.action.toLowerCase()
            ),
          ],
        },
        transaction: t,
      });

      if (!perm) {
        perm = await Permission.create(
          {
            permission_id: uuidv4(),
            resource: pDef.resource,
            action: pDef.action,
            permission_tier: "standard",
            is_active: true,
            created_at: now,
            updated_at: now,
          },
          { transaction: t }
        );
        console.log(`[PERMISSION] Created permission: ${pDef.resource}:${pDef.action}`);
      }

      // Link to Regional Administrator role
      const [rolePerm, rpCreated] = await RolePermission.findOrCreate({
        where: {
          role_id: REGIONAL_ADMIN_ROLE_ID,
          permission_id: perm.permission_id,
        },
        defaults: {
          role_permission_id: uuidv4(),
          role_id: REGIONAL_ADMIN_ROLE_ID,
          permission_id: perm.permission_id,
          is_active: true,
          created_at: now,
          updated_at: now,
        },
        transaction: t,
      });

      if (!rpCreated && !rolePerm.is_active) {
        await rolePerm.update({ is_active: true }, { transaction: t });
      }
    }

    await t.commit();
    console.log("[PERMISSIONS] All regional permissions verified and linked to Regional Administrator.");

    // 3. Reseed the 14 regional test users
    console.log("\n[USERS] Reseeding 14 regional test accounts...");
    await seedRegionalTestUsers();

    console.log("\n==============================================================================");
    console.log("RESEEDING REGIONAL FULL PERMISSIONS AND TEST USERS COMPLETED SUCCESSFULLY");
    console.log("==============================================================================");
  } catch (error) {
    await t.rollback();
    console.error("[FATAL ERROR] Reseeding failed:", error);
    throw error;
  }
}

if (require.main === module) {
  reseedRegionalPermissionsAndUsers()
    .then(() => {
      console.log("Done.");
      process.exit(0);
    })
    .catch((err) => {
      console.error(err);
      process.exit(1);
    });
}

module.exports = { reseedRegionalPermissionsAndUsers };
