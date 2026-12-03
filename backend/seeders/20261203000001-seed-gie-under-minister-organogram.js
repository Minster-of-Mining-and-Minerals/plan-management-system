"use strict";

const crypto = require("crypto");
const path = require("path");

const FALLBACK_GIE_SECTOR_ID = "b050fbed-67e6-46a7-9ddc-a87f4e5ec558";

function deterministicUuid(key) {
  const hash = crypto.createHash("sha1").update(`gie-under-minister:${key}`).digest();
  hash[6] = (hash[6] & 0x0f) | 0x50;
  hash[8] = (hash[8] & 0x3f) | 0x80;
  const hex = hash.toString("hex").slice(0, 32);
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20, 32)}`;
}

function buildRowsFromGieTree(gieSectorId) {
  const gieData = require(path.join(
    __dirname,
    "../minster-office-organogram/gie_organogram.json"
  ));
  const now = new Date();
  const rows = [];

  function walk(node, parentUuid, level) {
    const name = String(node.title_en).trim();
    const id = deterministicUuid(node.id);
    rows.push({
      internal_structure_id: id,
      government_structure_id: gieSectorId,
      parent_id: parentUuid,
      name,
      level,
      is_active: true,
      created_at: now,
      updated_at: now,
    });
    for (const child of node.children || []) {
      walk(child, id, level + 1);
    }
  }

  walk(gieData.tree, null, 1);
  return rows;
}

module.exports = {
  async up(queryInterface) {
    const [sectors] = await queryInterface.sequelize.query(
      `SELECT government_structure_id FROM government_structures
       WHERE name ILIKE '%Geological Institute of Ethiopia%' OR name ILIKE '%(GIE)%'
       ORDER BY created_at DESC LIMIT 1`
    );
    const gieSectorId = sectors?.[0]?.government_structure_id || FALLBACK_GIE_SECTOR_ID;
    const rows = buildRowsFromGieTree(gieSectorId);

    for (const row of rows) {
      await queryInterface.sequelize.query(
        `INSERT INTO internal_structures (
           internal_structure_id, government_structure_id, parent_id, name, level, is_active, created_at, updated_at
         ) VALUES (
           :internal_structure_id, :government_structure_id, :parent_id, :name, :level, :is_active, :created_at, :updated_at
         )
         ON CONFLICT (internal_structure_id) DO UPDATE SET
           government_structure_id = EXCLUDED.government_structure_id,
           parent_id = EXCLUDED.parent_id,
           name = EXCLUDED.name,
           level = EXCLUDED.level,
           is_active = EXCLUDED.is_active,
           updated_at = EXCLUDED.updated_at`,
        { replacements: row }
      );
    }
  },

  async down(queryInterface) {
    const rows = buildRowsFromGieTree(FALLBACK_GIE_SECTOR_ID);
    const ids = rows.map((r) => r.internal_structure_id);
    await queryInterface.sequelize.query(
      `UPDATE internal_structures SET parent_id = NULL WHERE internal_structure_id IN (:ids)`,
      { replacements: { ids } }
    );
    await queryInterface.sequelize.query(
      `DELETE FROM internal_structures WHERE internal_structure_id IN (:ids)`,
      { replacements: { ids } }
    );
  },
};
