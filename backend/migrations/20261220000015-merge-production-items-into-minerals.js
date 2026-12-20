"use strict";

const { v4: uuidv4 } = require("uuid");
const { QueryTypes } = require("sequelize");

module.exports = {
  async up(queryInterface) {
    const now = new Date();
    const t = await queryInterface.sequelize.transaction();
    try {
      // 1. Add unit columns + legacy_production_item_id to minerals
      await queryInterface.sequelize.query(
        `ALTER TABLE minerals
           ADD COLUMN IF NOT EXISTS base_unit_id UUID REFERENCES gold_measurement_units(unit_id) ON DELETE SET NULL,
           ADD COLUMN IF NOT EXISTS default_reporting_unit_id UUID REFERENCES gold_measurement_units(unit_id) ON DELETE SET NULL,
           ADD COLUMN IF NOT EXISTS legacy_production_item_id UUID;`,
        { transaction: t }
      );

      // 2. Create mineral_units table
      await queryInterface.sequelize.query(
        `CREATE TABLE IF NOT EXISTS mineral_units (
          mineral_unit_id UUID PRIMARY KEY,
          mineral_id UUID NOT NULL REFERENCES minerals(mineral_id) ON DELETE CASCADE,
          unit_id UUID NOT NULL REFERENCES gold_measurement_units(unit_id) ON DELETE RESTRICT,
          conversion_factor_to_base NUMERIC(18, 6) NOT NULL DEFAULT 1,
          is_default_reporting_unit BOOLEAN NOT NULL DEFAULT false,
          is_active BOOLEAN NOT NULL DEFAULT true,
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );`,
        { transaction: t }
      );
      await queryInterface.sequelize.query(
        `CREATE UNIQUE INDEX IF NOT EXISTS uq_mineral_units_pair ON mineral_units (mineral_id, unit_id);`,
        { transaction: t }
      );

      // 3. Add mineral_id to company_production_assignments & company_production_reports
      await queryInterface.sequelize.query(
        `ALTER TABLE company_production_assignments
           ADD COLUMN IF NOT EXISTS mineral_id UUID REFERENCES minerals(mineral_id) ON DELETE RESTRICT,
           ALTER COLUMN production_item_id DROP NOT NULL;`,
        { transaction: t }
      );
      await queryInterface.sequelize.query(
        `ALTER TABLE company_production_reports
           ADD COLUMN IF NOT EXISTS mineral_id UUID REFERENCES minerals(mineral_id) ON DELETE RESTRICT,
           ALTER COLUMN production_item_id DROP NOT NULL;`,
        { transaction: t }
      );

      // 4. Load existing production_items & minerals for deduplicated migration
      const items = await queryInterface.sequelize.query(
        `SELECT * FROM production_items WHERE deleted_at IS NULL ORDER BY is_active DESC, created_at ASC`,
        { type: QueryTypes.SELECT, transaction: t }
      );

      const itemToMineralMap = new Map();

      for (const item of items) {
        const cleanName = String(item.name || "").trim();
        let matchedMineral = null;

        // 4a. Match by exact normalized name
        const byName = await queryInterface.sequelize.query(
          `SELECT mineral_id, base_unit_id, default_reporting_unit_id, legacy_production_item_id
           FROM minerals WHERE LOWER(TRIM(name)) = LOWER(:name) LIMIT 1`,
          { replacements: { name: cleanName }, type: QueryTypes.SELECT, transaction: t }
        );
        if (byName.length) {
          matchedMineral = byName[0];
        } else {
          // 4b. Match via production_item_minerals link (if item is linked to a single mineral)
          const byLink = await queryInterface.sequelize.query(
            `SELECT m.mineral_id, m.base_unit_id, m.default_reporting_unit_id, m.legacy_production_item_id
             FROM production_item_minerals pim
             JOIN minerals m ON m.mineral_id = pim.mineral_id
             WHERE pim.production_item_id = :pid
             ORDER BY m.name ASC LIMIT 1`,
            { replacements: { pid: item.production_item_id }, type: QueryTypes.SELECT, transaction: t }
          );
          if (byLink.length && !byLink[0].legacy_production_item_id) {
            matchedMineral = byLink[0];
          }
        }

        // Resolve mineral_category_id if item has a category
        let resolvedCategoryId = null;
        let resolvedCategoryName = item.category ? String(item.category).trim() : null;
        if (resolvedCategoryName) {
          const catRow = await queryInterface.sequelize.query(
            `SELECT mineral_category_id, name FROM mineral_categories WHERE LOWER(TRIM(name)) = LOWER(:cname) LIMIT 1`,
            { replacements: { cname: resolvedCategoryName }, type: QueryTypes.SELECT, transaction: t }
          );
          if (catRow.length) {
            resolvedCategoryId = catRow[0].mineral_category_id;
            resolvedCategoryName = catRow[0].name;
          }
        }

        let targetMineralId = matchedMineral?.mineral_id || null;

        if (targetMineralId) {
          // Update unit fields on existing mineral if not yet set
          await queryInterface.sequelize.query(
            `UPDATE minerals
             SET base_unit_id = COALESCE(base_unit_id, :baseUnitId),
                 default_reporting_unit_id = COALESCE(default_reporting_unit_id, :defUnitId),
                 legacy_production_item_id = COALESCE(legacy_production_item_id, :legacyId),
                 updated_at = NOW()
             WHERE mineral_id = :mid`,
            {
              replacements: {
                mid: targetMineralId,
                baseUnitId: item.base_unit_id || null,
                defUnitId: item.default_reporting_unit_id || item.base_unit_id || null,
                legacyId: item.production_item_id,
              },
              transaction: t,
            }
          );
        } else {
          // Create new mineral from unmerged production_item (avoid code collision)
          targetMineralId = uuidv4();
          let code = String(item.code || "").trim().toUpperCase() || `MIN-${targetMineralId.slice(0, 8).toUpperCase()}`;
          const codeExists = await queryInterface.sequelize.query(
            `SELECT 1 FROM minerals WHERE UPPER(code) = :code LIMIT 1`,
            { replacements: { code }, type: QueryTypes.SELECT, transaction: t }
          );
          if (codeExists.length) {
            code = `${code}-${targetMineralId.slice(0, 4).toUpperCase()}`;
          }

          await queryInterface.bulkInsert(
            "minerals",
            [
              {
                mineral_id: targetMineralId,
                name: cleanName,
                code,
                mineral_category_id: resolvedCategoryId,
                category: resolvedCategoryName,
                base_unit_id: item.base_unit_id || null,
                default_reporting_unit_id: item.default_reporting_unit_id || item.base_unit_id || null,
                legacy_production_item_id: item.production_item_id,
                description: item.description || null,
                is_active: Boolean(item.is_active),
                created_at: now,
                updated_at: now,
              },
            ],
            { transaction: t }
          );
        }

        itemToMineralMap.set(item.production_item_id, targetMineralId);

        // 5. Migrate production_item_units -> mineral_units (deduplicated)
        const pUnits = await queryInterface.sequelize.query(
          `SELECT * FROM production_item_units WHERE production_item_id = :pid`,
          { replacements: { pid: item.production_item_id }, type: QueryTypes.SELECT, transaction: t }
        );
        for (const pu of pUnits) {
          const exists = await queryInterface.sequelize.query(
            `SELECT 1 FROM mineral_units WHERE mineral_id = :mid AND unit_id = :uid LIMIT 1`,
            { replacements: { mid: targetMineralId, uid: pu.unit_id }, type: QueryTypes.SELECT, transaction: t }
          );
          if (!exists.length) {
            await queryInterface.bulkInsert(
              "mineral_units",
              [
                {
                  mineral_unit_id: uuidv4(),
                  mineral_id: targetMineralId,
                  unit_id: pu.unit_id,
                  conversion_factor_to_base: pu.conversion_factor_to_base,
                  is_default_reporting_unit: Boolean(pu.is_default_reporting_unit),
                  is_active: Boolean(pu.is_active),
                  created_at: now,
                  updated_at: now,
                },
              ],
              { transaction: t }
            );
          }
        }
      }

      // 6. Backfill company_production_assignments.mineral_id & company_production_reports.mineral_id
      for (const [pid, mid] of itemToMineralMap.entries()) {
        await queryInterface.sequelize.query(
          `UPDATE company_production_assignments SET mineral_id = :mid WHERE production_item_id = :pid AND mineral_id IS NULL`,
          { replacements: { mid, pid }, transaction: t }
        );
        await queryInterface.sequelize.query(
          `UPDATE company_production_reports SET mineral_id = :mid WHERE production_item_id = :pid AND mineral_id IS NULL`,
          { replacements: { mid, pid }, transaction: t }
        );
      }

      // 7. Categorize migrated minerals by license_type_id from company_production_assignments -> company_licenses
      const assignPairs = await queryInterface.sequelize.query(
        `SELECT DISTINCT a.mineral_id, cl.license_type_id
         FROM company_production_assignments a
         JOIN company_licenses cl ON cl.license_id = a.license_id
         WHERE a.mineral_id IS NOT NULL AND cl.license_type_id IS NOT NULL AND cl.deleted_at IS NULL`,
        { type: QueryTypes.SELECT, transaction: t }
      );
      for (const pair of assignPairs) {
        const exists = await queryInterface.sequelize.query(
          `SELECT 1 FROM mineral_license_types WHERE mineral_id = :mid AND license_type_id = :ltid LIMIT 1`,
          { replacements: { mid: pair.mineral_id, ltid: pair.license_type_id }, type: QueryTypes.SELECT, transaction: t }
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

      await t.commit();
    } catch (err) {
      await t.rollback();
      throw err;
    }
  },

  async down(queryInterface) {
    const t = await queryInterface.sequelize.transaction();
    try {
      await queryInterface.sequelize.query(`ALTER TABLE company_production_reports DROP COLUMN IF EXISTS mineral_id;`, { transaction: t });
      await queryInterface.sequelize.query(`ALTER TABLE company_production_assignments DROP COLUMN IF EXISTS mineral_id;`, { transaction: t });
      await queryInterface.sequelize.query(`DROP TABLE IF EXISTS mineral_units;`, { transaction: t });
      await queryInterface.sequelize.query(
        `ALTER TABLE minerals DROP COLUMN IF EXISTS legacy_production_item_id, DROP COLUMN IF EXISTS default_reporting_unit_id, DROP COLUMN IF EXISTS base_unit_id;`,
        { transaction: t }
      );
      await t.commit();
    } catch (err) {
      await t.rollback();
      throw err;
    }
  },
};
