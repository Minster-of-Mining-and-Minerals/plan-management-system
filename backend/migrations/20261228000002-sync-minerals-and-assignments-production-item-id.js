"use strict";

const { v4: uuidv4 } = require("uuid");
const { QueryTypes } = require("sequelize");

module.exports = {
  async up(queryInterface) {
    const now = new Date();

    // 1. Ensure every mineral without legacy_production_item_id has a matching ProductionItem
    const unlinkedMinerals = await queryInterface.sequelize.query(
      `SELECT * FROM minerals WHERE legacy_production_item_id IS NULL`,
      { type: QueryTypes.SELECT }
    );

    for (const m of unlinkedMinerals) {
      const existingItem = await queryInterface.sequelize.query(
        `SELECT production_item_id FROM production_items WHERE LOWER(code) = LOWER(:code) OR LOWER(name) = LOWER(:name) LIMIT 1`,
        { replacements: { code: m.code, name: m.name }, type: QueryTypes.SELECT }
      );

      let itemId;
      if (existingItem && existingItem.length > 0) {
        itemId = existingItem[0].production_item_id;
      } else {
        itemId = uuidv4();
        await queryInterface.bulkInsert("production_items", [
          {
            production_item_id: itemId,
            name: m.name,
            code: m.code,
            category: m.category || "Mineral",
            unit_category_id: m.unit_category_id || null,
            base_unit_id: m.base_unit_id,
            default_reporting_unit_id: m.default_reporting_unit_id || m.base_unit_id,
            description: m.description || null,
            is_active: m.is_active !== false,
            created_by: m.created_by || null,
            created_at: now,
            updated_at: now,
          },
        ]);
      }

      await queryInterface.sequelize.query(
        `UPDATE minerals SET legacy_production_item_id = :itemId, updated_at = :now WHERE mineral_id = :mineralId`,
        { replacements: { itemId, now, mineralId: m.mineral_id } }
      );

      // Copy mineral_units -> production_item_units if missing
      const mUnits = await queryInterface.sequelize.query(
        `SELECT unit_id, is_default FROM mineral_units WHERE mineral_id = :mineralId`,
        { replacements: { mineralId: m.mineral_id }, type: QueryTypes.SELECT }
      );
      for (const mu of mUnits) {
        const hasPiu = await queryInterface.sequelize.query(
          `SELECT 1 FROM production_item_units WHERE production_item_id = :itemId AND unit_id = :unitId LIMIT 1`,
          { replacements: { itemId, unitId: mu.unit_id }, type: QueryTypes.SELECT }
        );
        if (!hasPiu || hasPiu.length === 0) {
          await queryInterface.bulkInsert("production_item_units", [
            {
              production_item_unit_id: uuidv4(),
              production_item_id: itemId,
              unit_id: mu.unit_id,
              is_default: Boolean(mu.is_default),
              created_at: now,
              updated_at: now,
            },
          ]);
        }
      }
    }

    // 2. Backfill company_production_assignments.production_item_id from minerals.legacy_production_item_id
    await queryInterface.sequelize.query(
      `UPDATE company_production_assignments a
       SET production_item_id = m.legacy_production_item_id,
           updated_at = :now
       FROM minerals m
       WHERE a.mineral_id = m.mineral_id
         AND a.production_item_id IS NULL
         AND m.legacy_production_item_id IS NOT NULL`,
      { replacements: { now } }
    );

    // 3. Backfill company_production_reports.production_item_id from minerals.legacy_production_item_id
    await queryInterface.sequelize.query(
      `UPDATE company_production_reports r
       SET production_item_id = m.legacy_production_item_id,
           updated_at = :now
       FROM minerals m
       WHERE r.mineral_id = m.mineral_id
         AND r.production_item_id IS NULL
         AND m.legacy_production_item_id IS NOT NULL`,
      { replacements: { now } }
    );
  },

  async down() {
    // Non-destructive backfill; no automatic rollback.
  },
};
