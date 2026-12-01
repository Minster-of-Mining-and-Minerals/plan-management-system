"use strict";

/**
 * Seed internal organograms (internal_structures) and 1 test user per department
 * for the ALREADY EXISTING MIDI and GIE sub-sectors in government_structures.
 *
 * - Does NOT create or modify government_structures.
 * - Uses existing "Ethiopian Geological Institute (GIE)" and
 *   "Mining Industry Development Institute (MIDI)" sub-sectors.
 * - Creates a 3-level internal organogram (Director General -> Departments/Directorates -> Desks/Units)
 *   for each sector, mirroring MoM's internal organogram pattern.
 * - Creates 1 test user per department with @midi-test.com and @gie-test.com emails,
 *   password "password", no forced password change, and "Plan Management Role"
 *   (falling back to default "User" role if not found).
 *
 * Usage (from backend/):
 *   node scripts/seed-midi-gie-organogram-and-users.js
 */

const path = require("path");
const bcrypt = require("bcrypt");
const { v4: uuidv4, v5: uuidv5 } = require("uuid");

const db = require(path.join(__dirname, "..", "models"));
const { USER_ROLE_ID } = require(path.join(__dirname, "..", "constants", "systemRoles"));
const { INSTITUTES } = require(path.join(
  __dirname,
  "..",
  "seeders",
  "data",
  "alternativeMomInstitutesOrganogram.data"
));

const ID_NAMESPACE = "6ba7b810-9dad-11d1-80b4-00c04fd430c8";
const DEFAULT_PASSWORD = "password";
const PLAN_MANAGEMENT_ROLE_ID = "7f8c952d-405c-48f2-96e9-11bc0f1322e2";

const SECTOR_CONFIGS = [
  {
    key: "gie",
    emailDomain: "gie-test.com",
    shortLabel: "GIE",
    preferredSectorId: "10000000-0000-4000-8000-000000000005",
    namePatterns: ["Ethiopian Geological Institute (GIE)", "Ethiopian Geological Institute", "GIE"],
    instituteDataKey: "alt-mom-egi",
  },
  {
    key: "midi",
    emailDomain: "midi-test.com",
    shortLabel: "MIDI",
    preferredSectorId: "10000000-0000-4000-8000-000000000006",
    namePatterns: [
      "Mining Industry Development Institute (MIDI)",
      "Mining Industry Development Institute",
      "MIDI",
    ],
    instituteDataKey: "alt-mom-midi",
  },
];

function slugify(value) {
  return String(value || "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

function entityId(type, keyPath) {
  return uuidv5(`${type}:${keyPath}`, ID_NAMESPACE);
}

async function resolveExistingSector(config, transaction) {
  const { GovernmentStructure } = db;
  const byId = await GovernmentStructure.findByPk(config.preferredSectorId, { transaction });
  if (byId) return byId;

  for (const name of config.namePatterns) {
    const found = await GovernmentStructure.findOne({
      where: db.sequelize.where(
        db.sequelize.fn("LOWER", db.sequelize.fn("TRIM", db.sequelize.col("name"))),
        name.toLowerCase()
      ),
      transaction,
    });
    if (found) return found;
  }

  throw new Error(
    `Existing sub-sector for ${config.shortLabel} not found in government_structures. ` +
      `Aborting without creating new government structures.`
  );
}

async function ensureDepartmentTree(nodes, sectorId, sectorKey, parentId, level, transaction, collected) {
  const { InternalStructure } = db;

  for (const node of nodes) {
    let dept = await InternalStructure.findOne({
      where: {
        government_structure_id: sectorId,
        parent_id: parentId,
        name: node.name,
      },
      transaction,
    });

    let created = false;
    if (!dept) {
      const deterministicId = entityId("department", `${sectorKey}/${level}/${parentId || "root"}/${slugify(node.name)}`);
      dept = await InternalStructure.create(
        {
          internal_structure_id: deterministicId,
          government_structure_id: sectorId,
          parent_id: parentId,
          name: node.name,
          level,
          is_active: true,
        },
        { transaction }
      );
      created = true;
    }

    collected.push({ dept, created });

    if (node.children && node.children.length > 0) {
      await ensureDepartmentTree(
        node.children,
        sectorId,
        sectorKey,
        dept.internal_structure_id,
        level + 1,
        transaction,
        collected
      );
    }
  }
}

async function main() {
  const { User, UserRoles, Role, sequelize } = db;

  let targetRole = await Role.findByPk(PLAN_MANAGEMENT_ROLE_ID);
  if (!targetRole) {
    targetRole = await Role.findOne({ where: { name: "Plan Management Role" } });
  }
  if (!targetRole) {
    targetRole = await Role.findByPk(USER_ROLE_ID);
  }
  if (!targetRole) {
    throw new Error("Neither Plan Management Role nor default User role was found.");
  }

  const passwordHash = await bcrypt.hash(DEFAULT_PASSWORD, 10);
  const now = new Date();
  const summary = [];

  const t = await sequelize.transaction();
  try {
    for (const cfg of SECTOR_CONFIGS) {
      const sector = await resolveExistingSector(cfg, t);
      const instituteDef = INSTITUTES.find((i) => i.sectorKey === cfg.instituteDataKey);
      if (!instituteDef) {
        throw new Error(`Institute tree definition "${cfg.instituteDataKey}" not found.`);
      }

      const departments = [];
      await ensureDepartmentTree(
        instituteDef.departmentTree,
        sector.government_structure_id,
        cfg.key,
        null,
        1,
        t,
        departments
      );

      let usersCreated = 0;
      let usersSkipped = 0;
      const usedEmails = new Set();

      for (const { dept } of departments) {
        let baseSlug = slugify(dept.name);
        let email = `${baseSlug}@${cfg.emailDomain}`;
        if (usedEmails.has(email)) {
          email = `${baseSlug}-l${dept.level}@${cfg.emailDomain}`;
        }
        usedEmails.add(email);

        const existingUser = await User.unscoped().findOne({
          where: { email },
          transaction: t,
        });

        if (existingUser) {
          usersSkipped += 1;
          continue;
        }

        const phoneSuffix = String(
          parseInt(dept.internal_structure_id.replace(/-/g, "").slice(0, 10), 16) % 10_000_000
        ).padStart(7, "0");

        const user = await User.create(
          {
            user_id: uuidv4(),
            full_name: `${dept.name} (${cfg.shortLabel})`,
            email,
            password: passwordHash,
            phone_number: `2519${phoneSuffix}`,
            is_first_logged_in: false,
            password_changed_at: now,
            is_active: true,
            government_structure_id: sector.government_structure_id,
            internal_structure_id: dept.internal_structure_id,
          },
          { transaction: t }
        );

        await UserRoles.create(
          {
            user_role_id: uuidv4(),
            user_id: user.user_id,
            role_id: targetRole.role_id,
          },
          { transaction: t }
        );

        usersCreated += 1;
      }

      const deptsCreated = departments.filter((d) => d.created).length;
      summary.push({
        sector: sector.name,
        sectorId: sector.government_structure_id,
        totalDepartments: departments.length,
        departmentsCreated: deptsCreated,
        usersCreated,
        usersSkipped,
        roleAssigned: targetRole.name,
        sampleEmails: Array.from(usedEmails).slice(0, 5),
      });
    }

    await t.commit();
    console.log(JSON.stringify({ success: true, summary }, null, 2));
    process.exit(0);
  } catch (err) {
    await t.rollback();
    console.error("Failed to seed MIDI/GIE organograms and users:", err);
    process.exit(1);
  }
}

main();
