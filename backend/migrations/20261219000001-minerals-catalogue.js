"use strict";
/**
 * Minerals catalogue.
 * - minerals: the configured list licenses choose from (multi-select).
 * - license_minerals: which minerals a license covers.
 * - production_item_minerals: which production items belong to which minerals
 *   (the production item dropdown for a license shows only its minerals' items).
 * - company_licenses.mineral_type_original keeps the free text typed before.
 *   company_licenses.mineral_type is rewritten to the selected minerals' names.
 * - Production items: new single items added, duplicate / combined items and
 *   Gas retired (is_active = false; nothing is deleted).
 */
const { v4: uuidv4 } = require("uuid");
const { QueryTypes } = require("sequelize");

const MINERALS = [
  ["Precious Metals", ["Gold"]],
  ["Base & Ferrous Metals", ["Base Metals", "Copper", "Iron Ore", "Nickel", "Chromite"]],
  ["Strategic Minerals", ["Lithium", "Tantalum", "Niobium", "Beryllium", "Rare Earth Elements"]],
  ["Gemstones", ["Gemstones"]],
  ["Industrial Minerals", ["Potash", "Bromine", "Quartz", "Soda Ash", "Salt", "Sulfur", "Clay", "Kaolin"]],
  ["Construction & Dimension Stones", ["Marble", "Granite", "Basalt", "Limestone", "Gypsum", "Marl", "Silica Sand"]],
  ["Energy Minerals", ["Coal"]],
  [
    "Processed Products",
    ["Cement & Clinker", "Ceramic Raw Materials & Products", "Glass & Silica Containers", "Caustic Soda & Chemicals", "Pesticide"],
  ],
];

// Existing license text (lower case, single spaces) -> minerals
const LICENSE_MAP = {
  "gold": ["Gold"],
  "placer gold": ["Gold"],
  "primary gold": ["Gold"],
  "refined gold & precious metals": ["Gold"],
  "gold and related mierals": ["Gold"],
  "gold and related minerals": ["Gold"],
  "gold and basemetals": ["Gold", "Base Metals"],
  "gold and base metals": ["Gold", "Base Metals"],
  "base metals, gold": ["Gold", "Base Metals"],
  "gold, iron ore mineral, tantalum": ["Gold", "Iron Ore", "Tantalum"],
  "base metals": ["Base Metals"],
  "copper": ["Copper"],
  "copper & related metals": ["Copper"],
  "iron": ["Iron Ore"],
  "iron ore mineral": ["Iron Ore"],
  "iron ore": ["Iron Ore"],
  "lithium, nickel": ["Lithium", "Nickel"],
  "beryllium ore, rare earth metals, tantalum/niobium ore": ["Beryllium", "Rare Earth Elements", "Tantalum", "Niobium"],
  "gemstone": ["Gemstones"],
  "gemstones (except diamonds)": ["Gemstones"],
  "marble, granite & basalt": ["Marble", "Granite", "Basalt"],
  "gypsum, limestone": ["Gypsum", "Limestone"],
  "gypsum, limestone, marl, silica sand(sand stone)": ["Gypsum", "Limestone", "Marl", "Silica Sand"],
  "coal": ["Coal"],
  "coal & coal briquettes": ["Coal"],
  "coal mining & processing": ["Coal"],
  "coal processing": ["Coal"],
  "salt mining and processing": ["Salt"],
  "kaolin (clay)": ["Kaolin"],
};

// New production items: [name, code, category, template item to copy units from]
const NEW_ITEMS = [
  ["Marl", "PROD-MARL", "Cement & Construction", "Limestone"],
  ["Silica Sand", "PROD-SILICA-SAND", "Cement & Construction", "Limestone"],
  ["Beryllium Ore", "PROD-BERYLLIUM-ORE", "Strategic Minerals", "Tantalum"],
  ["Rare Earth Elements", "PROD-RARE-EARTH-ELEMENTS", "Strategic Minerals", "Tantalum"],
  ["Niobium", "PROD-NIOBIUM", "Strategic Minerals", "Tantalum"],
  ["Pesticide", "PROD-PESTICIDE", "Chemical Minerals", "Industrial Chemicals & Caustic Soda"],
];

const RETIRE_ITEMS = [
  "Gold",
  "Gold and Base Metals",
  "Gold and Basemetals",
  "Base Metals, Gold",
  "gold and related mierals",
  "gold and related minerals",
  "Gold, Iron Ore Mineral, Tantalum",
  "Coal mining & processing",
  "Copper & Related Metals",
  "Iron",
  "Iron Ore Mineral",
  "Gypsum, Limestone",
  "Gypsum, Limestone, Marl, Silica Sand(sand stone)",
  "Gemstone",
  "Beryllium Ore, Rare Earth Metals, Tantalum/Niobium Ore",
  "Lithium, Nickel",
  "Gas",
];

// Production item -> minerals
const ITEM_LINKS = {
  "Primary Gold": ["Gold"],
  "Placer Gold": ["Gold"],
  "Refined Gold & Bullion": ["Gold"],
  "Base Metals": ["Base Metals"],
  "Copper": ["Copper"],
  "Iron Ore": ["Iron Ore"],
  "Nickel": ["Nickel"],
  "Chromite": ["Chromite"],
  "Lithium": ["Lithium"],
  "Tantalum": ["Tantalum"],
  "Niobium": ["Niobium"],
  "Beryllium Ore": ["Beryllium"],
  "Rare Earth Elements": ["Rare Earth Elements"],
  "Gemstones (Except Diamonds)": ["Gemstones"],
  "Marble": ["Marble"],
  "Granite": ["Granite"],
  "Basalt": ["Basalt"],
  "Marble, Granite & Basalt Slabs": ["Marble", "Granite", "Basalt"],
  "Limestone": ["Limestone"],
  "Gypsum": ["Gypsum"],
  "Marl": ["Marl"],
  "Silica Sand": ["Silica Sand"],
  "Coal": ["Coal"],
  "Processed Industrial Coal": ["Coal"],
  "Potash": ["Potash"],
  "Bromine": ["Bromine"],
  "Quartz": ["Quartz"],
  "Soda Ash": ["Soda Ash"],
  "Salt processing": ["Salt"],
  "Sulfur": ["Sulfur"],
  "Clay": ["Clay"],
  "Kaolin (Clay)": ["Kaolin"],
  "Portland Cement & Clinker": ["Cement & Clinker"],
  "Ceramic Products & Tiles": ["Ceramic Raw Materials & Products"],
  "Container & Sheet Glass": ["Glass & Silica Containers"],
  "Industrial Chemicals & Caustic Soda": ["Caustic Soda & Chemicals"],
  "Pesticide": ["Pesticide"],
};

const norm = (s) => String(s || "").toLowerCase().replace(/\s+/g, " ").trim();
const mineralCode = (name) => "MIN-" + name.toUpperCase().replace(/[^A-Z0-9]+/g, "-").replace(/^-|-$/g, "");

async function tableExists(q, table) {
  const rows = await q(
    `SELECT 1 FROM information_schema.tables WHERE table_schema = current_schema() AND table_name = :table`,
    { replacements: { table }, type: QueryTypes.SELECT }
  );
  return rows.length > 0;
}

async function columnsOf(q, table) {
  const rows = await q(
    `SELECT column_name FROM information_schema.columns WHERE table_schema = current_schema() AND table_name = :table`,
    { replacements: { table }, type: QueryTypes.SELECT }
  );
  return Object.fromEntries(rows.map((r) => [r.column_name, true]));
}

module.exports = {
  async up(queryInterface, Sequelize) {
    const t = await queryInterface.sequelize.transaction();
    const q = (sql, opts = {}) => queryInterface.sequelize.query(sql, { transaction: t, ...opts });
    const sel = (sql, replacements = {}) => q(sql, { replacements, type: QueryTypes.SELECT });
    try {
      // ---------- tables ----------
      if (!(await tableExists(q, "minerals"))) {
        await queryInterface.createTable(
          "minerals",
          {
            mineral_id: { type: Sequelize.UUID, primaryKey: true, allowNull: false },
            name: { type: Sequelize.STRING(150), allowNull: false },
            code: { type: Sequelize.STRING(60), allowNull: false },
            category: { type: Sequelize.STRING(100), allowNull: true },
            description: { type: Sequelize.TEXT, allowNull: true },
            is_active: { type: Sequelize.BOOLEAN, allowNull: false, defaultValue: true },
            created_by: { type: Sequelize.UUID, allowNull: true },
            created_at: { type: Sequelize.DATE, allowNull: false, defaultValue: Sequelize.literal("NOW()") },
            updated_at: { type: Sequelize.DATE, allowNull: false, defaultValue: Sequelize.literal("NOW()") },
          },
          { transaction: t }
        );
      }
      await q(`CREATE UNIQUE INDEX IF NOT EXISTS minerals_name_unique ON minerals (LOWER(name))`);
      await q(`CREATE UNIQUE INDEX IF NOT EXISTS minerals_code_unique ON minerals (UPPER(code))`);

      if (!(await tableExists(q, "license_minerals"))) {
        await queryInterface.createTable(
          "license_minerals",
          {
            license_id: {
              type: Sequelize.UUID,
              allowNull: false,
              primaryKey: true,
              references: { model: "company_licenses", key: "license_id" },
              onDelete: "CASCADE",
            },
            mineral_id: {
              type: Sequelize.UUID,
              allowNull: false,
              primaryKey: true,
              references: { model: "minerals", key: "mineral_id" },
              onDelete: "RESTRICT",
            },
            created_at: { type: Sequelize.DATE, allowNull: false, defaultValue: Sequelize.literal("NOW()") },
          },
          { transaction: t }
        );
        await q(`CREATE INDEX IF NOT EXISTS license_minerals_mineral_idx ON license_minerals (mineral_id)`);
      }

      if (!(await tableExists(q, "production_item_minerals"))) {
        await queryInterface.createTable(
          "production_item_minerals",
          {
            production_item_id: {
              type: Sequelize.UUID,
              allowNull: false,
              primaryKey: true,
              references: { model: "production_items", key: "production_item_id" },
              onDelete: "CASCADE",
            },
            mineral_id: {
              type: Sequelize.UUID,
              allowNull: false,
              primaryKey: true,
              references: { model: "minerals", key: "mineral_id" },
              onDelete: "CASCADE",
            },
            created_at: { type: Sequelize.DATE, allowNull: false, defaultValue: Sequelize.literal("NOW()") },
          },
          { transaction: t }
        );
        await q(`CREATE INDEX IF NOT EXISTS production_item_minerals_mineral_idx ON production_item_minerals (mineral_id)`);
      }

      const licCols = await columnsOf(q, "company_licenses");
      if (!licCols.mineral_type_original) {
        await queryInterface.addColumn(
          "company_licenses",
          "mineral_type_original",
          { type: Sequelize.TEXT, allowNull: true },
          { transaction: t }
        );
      }

      // ---------- minerals ----------
      const mineralId = {};
      for (const [category, names] of MINERALS) {
        for (const name of names) {
          const found = await sel(`SELECT mineral_id FROM minerals WHERE LOWER(name) = LOWER(:name)`, { name });
          if (found[0]) {
            mineralId[name] = found[0].mineral_id;
            continue;
          }
          const id = uuidv4();
          await q(
            `INSERT INTO minerals (mineral_id, name, code, category, is_active, created_at, updated_at)
             VALUES (:id, :name, :code, :category, true, NOW(), NOW())`,
            { replacements: { id, name, code: mineralCode(name), category } }
          );
          mineralId[name] = id;
        }
      }
      const byLowerName = Object.fromEntries(Object.entries(mineralId).map(([n, id]) => [n.toLowerCase(), n]));

      // ---------- licenses ----------
      const licenses = await sel(
        `SELECT license_id, mineral_type, mineral_type_original FROM company_licenses`
      );
      const unmapped = {};
      for (const lic of licenses) {
        const original = lic.mineral_type_original || lic.mineral_type;
        if (!original || !String(original).trim()) continue;
        const key = norm(original);
        let names = LICENSE_MAP[key];
        if (!names && byLowerName[key]) names = [byLowerName[key]];
        if (!names) {
          unmapped[original] = (unmapped[original] || 0) + 1;
          continue;
        }
        for (const name of names) {
          await q(
            `INSERT INTO license_minerals (license_id, mineral_id, created_at) VALUES (:lid, :mid, NOW())
             ON CONFLICT DO NOTHING`,
            { replacements: { lid: lic.license_id, mid: mineralId[name] } }
          );
        }
        await q(
          `UPDATE company_licenses SET mineral_type_original = :original, mineral_type = :display WHERE license_id = :lid`,
          { replacements: { original, display: names.join(", "), lid: lic.license_id } }
        );
      }
      if (Object.keys(unmapped).length) {
        console.log("[minerals] license mineral texts left unmapped:", JSON.stringify(unmapped));
      }

      // ---------- production items ----------
      const itemByName = async (name) =>
        (await sel(`SELECT * FROM production_items WHERE name = :name AND deleted_at IS NULL LIMIT 1`, { name }))[0];

      for (const [name, code, category, templateName] of NEW_ITEMS) {
        const exists = (
          await sel(
            `SELECT 1 FROM production_items WHERE (LOWER(name) = LOWER(:name) OR UPPER(code) = UPPER(:code)) AND deleted_at IS NULL`,
            { name, code }
          )
        ).length;
        if (exists) continue;
        const tpl = await itemByName(templateName);
        if (!tpl) {
          console.log(`[minerals] template item "${templateName}" not found; "${name}" not created`);
          continue;
        }
        const id = uuidv4();
        await q(
          `INSERT INTO production_items (production_item_id, name, code, description, category, base_unit_id,
             default_reporting_unit_id, is_active, created_at, updated_at)
           VALUES (:id, :name, :code, :description, :category, :base, :def, true, NOW(), NOW())`,
          {
            replacements: {
              id,
              name,
              code,
              description: `${name} production`,
              category,
              base: tpl.base_unit_id,
              def: tpl.default_reporting_unit_id,
            },
          }
        );
        const units = await sel(`SELECT * FROM production_item_units WHERE production_item_id = :pid`, {
          pid: tpl.production_item_id,
        });
        for (const u of units) {
          await q(
            `INSERT INTO production_item_units (item_unit_id, production_item_id, unit_id, conversion_factor_to_base,
               is_default, is_active, created_at, updated_at)
             VALUES (:uid, :pid, :unit, :factor, :isdef, :active, NOW(), NOW())`,
            {
              replacements: {
                uid: uuidv4(),
                pid: id,
                unit: u.unit_id,
                factor: u.conversion_factor_to_base,
                isdef: u.is_default,
                active: u.is_active,
              },
            }
          );
        }
      }

      for (const name of RETIRE_ITEMS) {
        const item = await itemByName(name);
        if (!item) continue;
        const used = await sel(
          `SELECT
             (SELECT COUNT(*) FROM company_production_assignments WHERE production_item_id = :pid)::int AS a,
             (SELECT COUNT(*) FROM company_production_reports WHERE production_item_id = :pid)::int AS r`,
          { pid: item.production_item_id }
        );
        if (used[0].a || used[0].r) {
          console.log(`[minerals] "${name}" is in use (${used[0].a} assignments, ${used[0].r} reports); kept active`);
          continue;
        }
        await q(`UPDATE production_items SET is_active = false, updated_at = NOW() WHERE production_item_id = :pid`, {
          replacements: { pid: item.production_item_id },
        });
      }

      for (const [itemName, mineralNames] of Object.entries(ITEM_LINKS)) {
        const item = await itemByName(itemName);
        if (!item) {
          console.log(`[minerals] production item "${itemName}" not found; not linked`);
          continue;
        }
        for (const m of mineralNames) {
          await q(
            `INSERT INTO production_item_minerals (production_item_id, mineral_id, created_at) VALUES (:pid, :mid, NOW())
             ON CONFLICT DO NOTHING`,
            { replacements: { pid: item.production_item_id, mid: mineralId[m] } }
          );
        }
      }

      await t.commit();
    } catch (error) {
      await t.rollback();
      throw error;
    }
  },

  async down() {
    // No-op: license minerals and retired items are user data from here on.
  },
};
