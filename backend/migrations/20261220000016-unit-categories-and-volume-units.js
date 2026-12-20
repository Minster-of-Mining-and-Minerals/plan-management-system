"use strict";

const { randomUUID } = require("crypto");

module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.sequelize.transaction(async (transaction) => {
      // 1. Create unit_categories table
      await queryInterface.sequelize.query(
        `
        CREATE TABLE IF NOT EXISTS unit_categories (
          unit_category_id UUID PRIMARY KEY,
          name VARCHAR(100) NOT NULL UNIQUE,
          code VARCHAR(50) NOT NULL UNIQUE,
          description TEXT,
          is_system_default BOOLEAN NOT NULL DEFAULT false,
          is_active BOOLEAN NOT NULL DEFAULT true,
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );
        `,
        { transaction }
      );

      // 2. Add unit_category_id to gold_measurement_units and minerals
      await queryInterface.sequelize.query(
        `
        ALTER TABLE gold_measurement_units
        ADD COLUMN IF NOT EXISTS unit_category_id UUID REFERENCES unit_categories(unit_category_id) ON UPDATE CASCADE ON DELETE SET NULL;
        `,
        { transaction }
      );
      await queryInterface.sequelize.query(
        `
        CREATE INDEX IF NOT EXISTS idx_gold_measurement_units_category ON gold_measurement_units(unit_category_id);
        `,
        { transaction }
      );

      await queryInterface.sequelize.query(
        `
        ALTER TABLE minerals
        ADD COLUMN IF NOT EXISTS unit_category_id UUID REFERENCES unit_categories(unit_category_id) ON UPDATE CASCADE ON DELETE SET NULL;
        `,
        { transaction }
      );

      // 3. Seed default Mass and Volume categories
      const ensureCategory = async (name, code, description) => {
        const [existing] = await queryInterface.sequelize.query(
          `SELECT unit_category_id FROM unit_categories WHERE LOWER(code) = :code OR LOWER(name) = :name LIMIT 1`,
          { replacements: { code: code.toLowerCase(), name: name.toLowerCase() }, transaction }
        );
        if (existing.length > 0) return existing[0].unit_category_id;
        const id = randomUUID();
        await queryInterface.sequelize.query(
          `
          INSERT INTO unit_categories (unit_category_id, name, code, description, is_system_default, is_active, created_at, updated_at)
          VALUES (:id, :name, :code, :description, true, true, NOW(), NOW())
          `,
          { replacements: { id, name, code, description }, transaction }
        );
        return id;
      };

      const massCategoryId = await ensureCategory(
        "Mass",
        "mass",
        "Weight and mass measurement units (canonical base: Gram)"
      );
      const volumeCategoryId = await ensureCategory(
        "Volume",
        "volume",
        "Liquid and bulk volume measurement units (canonical base: Liter)"
      );

      // 4. Link all existing gold_measurement_units (without category) to Mass
      await queryInterface.sequelize.query(
        `
        UPDATE gold_measurement_units
        SET unit_category_id = :massCategoryId
        WHERE unit_category_id IS NULL
        `,
        { replacements: { massCategoryId }, transaction }
      );

      // 5. Seed Volume units (Liter as canonical base, Milliliter, Cubic Meter)
      const ensureUnit = async ({ name, code, symbol, description, conversion_factor, is_canonical_base, unit_category_id }) => {
        const [existing] = await queryInterface.sequelize.query(
          `SELECT unit_id FROM gold_measurement_units WHERE LOWER(code) = :code OR LOWER(name) = :name LIMIT 1`,
          { replacements: { code: code.toLowerCase(), name: name.toLowerCase() }, transaction }
        );
        if (existing.length > 0) {
          await queryInterface.sequelize.query(
            `UPDATE gold_measurement_units SET unit_category_id = :unit_category_id WHERE unit_id = :id AND unit_category_id IS NULL`,
            { replacements: { unit_category_id, id: existing[0].unit_id }, transaction }
          );
          return existing[0].unit_id;
        }
        const id = randomUUID();
        await queryInterface.sequelize.query(
          `
          INSERT INTO gold_measurement_units (
            unit_id, name, code, symbol, description, conversion_factor,
            is_canonical_base, unit_category_id, is_active, created_at, updated_at
          )
          VALUES (
            :id, :name, :code, :symbol, :description, :conversion_factor,
            :is_canonical_base, :unit_category_id, true, NOW(), NOW()
          )
          `,
          {
            replacements: {
              id,
              name,
              code,
              symbol,
              description,
              conversion_factor,
              is_canonical_base,
              unit_category_id,
            },
            transaction,
          }
        );
        return id;
      };

      await ensureUnit({
        name: "Liter",
        code: "liter",
        symbol: "L",
        description: "Canonical base unit for volume measurement",
        conversion_factor: 1.0,
        is_canonical_base: true,
        unit_category_id: volumeCategoryId,
      });

      await ensureUnit({
        name: "Milliliter",
        code: "milliliter",
        symbol: "mL",
        description: "Metric volume unit (1 mL = 0.001 L)",
        conversion_factor: 0.001,
        is_canonical_base: false,
        unit_category_id: volumeCategoryId,
      });

      await ensureUnit({
        name: "Cubic Meter",
        code: "cubic_meter",
        symbol: "m³",
        description: "Metric volume unit (1 m³ = 1000 L)",
        conversion_factor: 1000.0,
        is_canonical_base: false,
        unit_category_id: volumeCategoryId,
      });

      // 6. Backfill minerals.unit_category_id from base_unit_id
      await queryInterface.sequelize.query(
        `
        UPDATE minerals m
        SET unit_category_id = u.unit_category_id
        FROM gold_measurement_units u
        WHERE m.base_unit_id = u.unit_id
          AND m.unit_category_id IS NULL
        `,
        { transaction }
      );
    });
  },

  async down(queryInterface) {
    await queryInterface.sequelize.transaction(async (transaction) => {
      await queryInterface.sequelize.query(
        `ALTER TABLE minerals DROP COLUMN IF EXISTS unit_category_id;`,
        { transaction }
      );
      await queryInterface.sequelize.query(
        `ALTER TABLE gold_measurement_units DROP COLUMN IF EXISTS unit_category_id;`,
        { transaction }
      );
      await queryInterface.sequelize.query(
        `DROP TABLE IF EXISTS unit_categories;`,
        { transaction }
      );
    });
  },
};
