"use strict";

const { v4: uuidv4 } = require("uuid");
const { QueryTypes } = require("sequelize");

const DEFAULT_MINERAL_CATEGORIES = [
  "Base & Ferrous Metals",
  "Construction & Dimension Stones",
  "Energy Minerals",
  "Gemstones",
  "Industrial Minerals",
  "Precious Metals",
  "Processed Products",
  "Strategic Minerals",
];

const toCategoryCode = (name) =>
  "MCAT-" +
  String(name)
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, "-")
    .replace(/^-|-$/g, "");

module.exports = {
  async up(queryInterface, Sequelize) {
    const now = new Date();
    const t = await queryInterface.sequelize.transaction();
    try {
      // 1. Create mineral_categories table
      await queryInterface.sequelize.query(
        `CREATE TABLE IF NOT EXISTS mineral_categories (
          mineral_category_id UUID PRIMARY KEY,
          name VARCHAR(120) NOT NULL UNIQUE,
          code VARCHAR(60) NOT NULL UNIQUE,
          description TEXT,
          is_active BOOLEAN NOT NULL DEFAULT true,
          created_by UUID,
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          deleted_at TIMESTAMPTZ
        );`,
        { transaction: t }
      );

      // 2. Add mineral_category_id column on minerals
      await queryInterface.sequelize.query(
        `ALTER TABLE minerals ADD COLUMN IF NOT EXISTS mineral_category_id UUID REFERENCES mineral_categories(mineral_category_id) ON DELETE SET NULL;`,
        { transaction: t }
      );

      // 3. Create mineral_license_types join table
      await queryInterface.sequelize.query(
        `CREATE TABLE IF NOT EXISTS mineral_license_types (
          mineral_license_type_id UUID PRIMARY KEY,
          mineral_id UUID NOT NULL REFERENCES minerals(mineral_id) ON DELETE CASCADE,
          license_type_id UUID NOT NULL REFERENCES license_types(license_type_id) ON DELETE CASCADE,
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );`,
        { transaction: t }
      );
      await queryInterface.sequelize.query(
        `CREATE UNIQUE INDEX IF NOT EXISTS uq_mineral_license_types_pair ON mineral_license_types (mineral_id, license_type_id);`,
        { transaction: t }
      );

      // 4. Seed mineral categories from existing minerals + default list (no duplicates)
      const existingCats = await queryInterface.sequelize.query(
        `SELECT DISTINCT TRIM(category) AS name FROM minerals WHERE category IS NOT NULL AND TRIM(category) <> ''`,
        { type: QueryTypes.SELECT, transaction: t }
      );
      const allNames = new Set([
        ...DEFAULT_MINERAL_CATEGORIES,
        ...existingCats.map((r) => r.name),
      ]);

      for (const name of allNames) {
        const clean = String(name).trim();
        if (!clean) continue;
        const found = await queryInterface.sequelize.query(
          `SELECT mineral_category_id FROM mineral_categories WHERE LOWER(TRIM(name)) = LOWER(:name) LIMIT 1`,
          { replacements: { name: clean }, type: QueryTypes.SELECT, transaction: t }
        );
        if (!found.length) {
          await queryInterface.bulkInsert(
            "mineral_categories",
            [
              {
                mineral_category_id: uuidv4(),
                name: clean,
                code: toCategoryCode(clean),
                description: null,
                is_active: true,
                created_at: now,
                updated_at: now,
              },
            ],
            { transaction: t }
          );
        }
      }

      // 5. Backfill minerals.mineral_category_id from minerals.category
      await queryInterface.sequelize.query(
        `UPDATE minerals m
         SET mineral_category_id = mc.mineral_category_id,
             category = mc.name,
             updated_at = NOW()
         FROM mineral_categories mc
         WHERE m.mineral_category_id IS NULL
           AND m.category IS NOT NULL
           AND LOWER(TRIM(m.category)) = LOWER(TRIM(mc.name));`,
        { transaction: t }
      );

      // 6. Backfill mineral_license_types from existing license assignments (no duplicates)
      const pairs = await queryInterface.sequelize.query(
        `SELECT DISTINCT lm.mineral_id, cl.license_type_id
         FROM license_minerals lm
         JOIN company_licenses cl ON cl.license_id = lm.license_id
         WHERE cl.deleted_at IS NULL AND cl.license_type_id IS NOT NULL`,
        { type: QueryTypes.SELECT, transaction: t }
      );

      for (const pair of pairs) {
        const exists = await queryInterface.sequelize.query(
          `SELECT 1 FROM mineral_license_types WHERE mineral_id = :mid AND license_type_id = :ltid LIMIT 1`,
          {
            replacements: { mid: pair.mineral_id, ltid: pair.license_type_id },
            type: QueryTypes.SELECT,
            transaction: t,
          }
        );
        if (!exists.length) {
          await queryInterface.bulkInsert(
            "mineral_license_types",
            [
              {
                mineral_license_type_id: uuidv4(),
                mineral_id: pair.mineral_id,
                license_type_id: pair.license_type_id,
                created_at: now,
                updated_at: now,
              },
            ],
            { transaction: t }
          );
        }
      }

      // 7. Seed permissions for mineral_categories, minerals, and license_types and grant to Super Admin / admin roles
      const resources = ["mineral_categories", "minerals", "license_types"];
      const actions = ["read", "create", "update", "delete", "manage"];
      const permIds = [];

      for (const resource of resources) {
        for (const action of actions) {
          const existingPerm = await queryInterface.sequelize.query(
            `SELECT permission_id FROM permissions WHERE resource = :resource AND action = :action LIMIT 1`,
            { replacements: { resource, action }, type: QueryTypes.SELECT, transaction: t }
          );
          if (existingPerm.length) {
            permIds.push(existingPerm[0].permission_id);
          } else {
            const pid = uuidv4();
            await queryInterface.bulkInsert(
              "permissions",
              [
                {
                  permission_id: pid,
                  resource,
                  action,
                  created_at: now,
                  updated_at: now,
                },
              ],
              { transaction: t }
            );
            permIds.push(pid);
          }
        }
      }

      const adminRoles = await queryInterface.sequelize.query(
        `SELECT role_id FROM roles WHERE name = 'Super Admin' OR (scope = 'federal' AND LOWER(name) LIKE '%admin%')`,
        { type: QueryTypes.SELECT, transaction: t }
      );
      for (const role of adminRoles) {
        for (const pid of permIds) {
          const exists = await queryInterface.sequelize.query(
            `SELECT 1 FROM role_permissions WHERE role_id = :rid AND permission_id = :pid LIMIT 1`,
            { replacements: { rid: role.role_id, pid }, type: QueryTypes.SELECT, transaction: t }
          );
          if (!exists.length) {
            await queryInterface.bulkInsert(
              "role_permissions",
              [
                {
                  role_permission_id: uuidv4(),
                  role_id: role.role_id,
                  permission_id: pid,
                  created_at: now,
                  updated_at: now,
                },
              ],
              { transaction: t }
            );
          }
        }
      }

      await t.commit();
    } catch (err) {
      await t.rollback();
      throw err;
    }
  },

  async down(queryInterface) {
    const t = await queryInterface.sequelize.transaction();
    try {
      await queryInterface.sequelize.query(`DROP TABLE IF EXISTS mineral_license_types;`, { transaction: t });
      await queryInterface.sequelize.query(`ALTER TABLE minerals DROP COLUMN IF EXISTS mineral_category_id;`, { transaction: t });
      await queryInterface.sequelize.query(`DROP TABLE IF EXISTS mineral_categories;`, { transaction: t });
      await t.commit();
    } catch (err) {
      await t.rollback();
      throw err;
    }
  },
};
