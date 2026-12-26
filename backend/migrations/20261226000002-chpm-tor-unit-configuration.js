"use strict";

const { randomUUID } = require("crypto");

/**
 * CHPM ToR (Sections 8 & 9) Unit Configuration Additions
 * Adds Energy (MMBtu), Count, Duration (hr), and GCL Volume/Mass units (Cubic Foot, US Barrel, Tonne)
 * without altering existing Mass (gram) or Volume (liter) canonical bases.
 */
module.exports = {
  async up(queryInterface) {
    await queryInterface.sequelize.transaction(async (transaction) => {
      const ensureCategory = async (name, code, description, isDefault = false) => {
        const [existing] = await queryInterface.sequelize.query(
          `SELECT unit_category_id FROM unit_categories WHERE LOWER(code) = :code OR LOWER(name) = :name LIMIT 1`,
          { replacements: { code: code.toLowerCase(), name: name.toLowerCase() }, transaction }
        );
        if (existing.length > 0) return existing[0].unit_category_id;
        const id = randomUUID();
        await queryInterface.sequelize.query(
          `
          INSERT INTO unit_categories (unit_category_id, name, code, description, is_system_default, is_active, created_at, updated_at)
          VALUES (:id, :name, :code, :description, :isDefault, true, NOW(), NOW())
          `,
          { replacements: { id, name, code, description, isDefault }, transaction }
        );
        return id;
      };

      const ensureUnit = async ({
        name,
        code,
        symbol,
        description,
        conversion_factor,
        is_canonical_base,
        unit_category_id,
      }) => {
        const [existing] = await queryInterface.sequelize.query(
          `SELECT unit_id FROM gold_measurement_units WHERE LOWER(code) = :code OR LOWER(name) = :name LIMIT 1`,
          { replacements: { code: code.toLowerCase(), name: name.toLowerCase() }, transaction }
        );
        if (existing.length > 0) return existing[0].unit_id;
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

      const massCategoryId = await ensureCategory(
        "Mass",
        "mass",
        "Weight and mass measurement units (canonical base: Gram)",
        true
      );
      const volumeCategoryId = await ensureCategory(
        "Volume",
        "volume",
        "Liquid and gas volume measurement units (canonical base: Liter)",
        true
      );
      const energyCategoryId = await ensureCategory(
        "Energy",
        "energy",
        "Thermal energy units for Natural Gas & LNG reporting (canonical base: MMBtu, CHPM ToR Sec. 9)",
        false
      );
      const countCategoryId = await ensureCategory(
        "Count",
        "count",
        "Operational discrete counts (tank platforms, tank trucks, vehicles - CHPM ToR Sec. 8.2)",
        false
      );
      const durationCategoryId = await ensureCategory(
        "Duration",
        "duration",
        "Plant operating and downtime hours (CHPM ToR Sec. 8.4)",
        false
      );

      // Mass: Metric Tonne (1 t = 1,000,000 g)
      await ensureUnit({
        name: "Metric Tonne",
        code: "tonne",
        symbol: "Ton",
        description: "Metric tonne for LNG & condensate production/dispatch/inventory (1 Ton = 1,000,000 g)",
        conversion_factor: 1000000.0,
        is_canonical_base: false,
        unit_category_id: massCategoryId,
      });

      // Volume: Cubic Foot & US Barrel (relative to canonical base Liter)
      await ensureUnit({
        name: "Cubic Foot",
        code: "cubic_foot",
        symbol: "ft³",
        description: "Gas volume reference unit (1 m³ = 35.314 ft³; 1 ft³ = 28.3174 L)",
        conversion_factor: 28.317381,
        is_canonical_base: false,
        unit_category_id: volumeCategoryId,
      });

      await ensureUnit({
        name: "US Barrel",
        code: "barrel",
        symbol: "bbl",
        description: "Hydrocarbon/condensate liquid barrel (1 m³ ≈ 6.29 US barrels; 1 bbl = 158.9825 L)",
        conversion_factor: 158.982512,
        is_canonical_base: false,
        unit_category_id: volumeCategoryId,
      });

      // Energy: MMBtu canonical base
      await ensureUnit({
        name: "MMBtu",
        code: "mmbtu",
        symbol: "MMBtu",
        description: "Million British Thermal Units (canonical energy base for Natural Gas & LNG, CHPM ToR Sec. 9)",
        conversion_factor: 1.0,
        is_canonical_base: true,
        unit_category_id: energyCategoryId,
      });

      // Count: Count canonical base
      await ensureUnit({
        name: "Count",
        code: "count",
        symbol: "count",
        description: "Discrete operational count (platforms, tank trucks, vehicles)",
        conversion_factor: 1.0,
        is_canonical_base: true,
        unit_category_id: countCategoryId,
      });

      // Duration: Hour canonical base
      await ensureUnit({
        name: "Hour",
        code: "hour",
        symbol: "hr",
        description: "Plant operating and downtime hours (24-hour operational window)",
        conversion_factor: 1.0,
        is_canonical_base: true,
        unit_category_id: durationCategoryId,
      });
    });
  },

  async down() {
    // Additive unit seeding; keep existing units intact
  },
};
