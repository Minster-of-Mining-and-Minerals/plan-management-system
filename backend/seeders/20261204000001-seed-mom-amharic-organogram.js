"use strict";

const crypto = require("crypto");

const MOM_SECTOR_ID = "10000000-0000-4000-8000-000000000004";

const MOM_ORGANOGRAM_TREE = {
  id: 1,
  name: "ሚኒስትር",
  level: 0,
  parentId: null,
  children: [
    {
      id: 32,
      name: "ዋና ሥራ አስፈፃሚ",
      level: 1,
      parentId: 1,
      children: [
        { id: 33, name: "ግዥና ፋይናንስ ሥራ አስፈፃሚ", level: 2, parentId: 32, children: [] },
        { id: 34, name: "የኢንፎርሜሽን ኮሚዩኒኬሽን ቴክኖሎጂ ሥራ አስፈፃሚ", level: 2, parentId: 32, children: [] },
        { id: 35, name: "መሰረታዊ አገልግሎት ሥራ አስፈፃሚ", level: 2, parentId: 32, children: [] },
        { id: 36, name: "የሴቶችና ማሕበራዊ ጉዳዮች አካቶ ትግበራ ሥራ አስፈፃሚ", level: 2, parentId: 32, children: [] },
        { id: 37, name: "የብቃትና የሰው ሃብት ልማት ሥራ አስፈፃሚ", level: 2, parentId: 32, children: [] },
        { id: 38, name: "ተቋማዊ ለውጥ ሥራ አስፈፃሚ", level: 2, parentId: 32, children: [] },
        { id: 39, name: "የዕቅድ ዝግጅት፣ ክትትል እና ግምገማ ሥራ አስፈፃሚ", level: 2, parentId: 32, children: [] },
      ],
    },
    { id: 25, name: "የሚኒስቴር አማካሪዎች", level: 1, parentId: 1, children: [] },
    {
      id: 27,
      name: "ሚኒስትር ጽ/ቤት",
      level: 1,
      parentId: 1,
      children: [
        { id: 28, name: "የሕግ ጉዳዮች ሥራ አስፈፃሚ", level: 2, parentId: 27, children: [] },
        { id: 29, name: "የሥነ-ምግባርና የፀረ ሙስና ሥራ አስፈፃሚ", level: 2, parentId: 27, children: [] },
        { id: 30, name: "የሕዝብ ግንኙነትና ኮሚዩኒኬሽን ሥራ አስፈፃሚ", level: 2, parentId: 27, children: [] },
        { id: 31, name: "የውስጥ ኦዲት ሥራ አስፈፃሚ", level: 2, parentId: 27, children: [] },
      ],
    },
    {
      id: 2,
      name: "የማዕድን ሃብት ልማት ዘርፍ ሚኒስቴር ዴኤታ",
      level: 1,
      parentId: 1,
      children: [
        { id: 6, name: "የሚኒስቴር ዲኤታ አማካሪ", level: 2, parentId: 2, children: [] },
        {
          id: 7,
          name: "የማዕድን ሜጋ ፕሮጀክቶች መሪ ሥራ አስፈፃሚ",
          level: 2,
          parentId: 2,
          children: [
            { id: 8, name: "የሜጋ ፕሮጀክቶች ዴስክ ኃላፊ", level: 3, parentId: 7, children: [] },
            { id: 9, name: "የሜጋ ፕሮጀክት ክትትልና ድጋፍ ዴስክ ኃላፊ-1", level: 3, parentId: 7, children: [] },
            { id: 10, name: "የሜጋ ፕሮጀክት ክትትልና ድጋፍ ዴስክ ኃላፊ-2", level: 3, parentId: 7, children: [] },
          ],
        },
        {
          id: 11,
          name: "የማዕድን ሥራዎች እና ፕሮሰሲንግ ፈቃድና አስተዳደር መሪ ሥራ አስፈፃሚ",
          level: 2,
          parentId: 2,
          children: [
            { id: 12, name: "የማዕድን ፈቃድ ሥራዎች ዴስክ", level: 3, parentId: 11, children: [] },
            { id: 13, name: "የፈቃድ ሥራዎች አስተዳደር ዴስክ", level: 3, parentId: 11, children: [] },
          ],
        },
        {
          id: 3,
          name: "የማዕድን ግብይትና አርቲዚናል የማዕድን ሥራዎች መሪ ሥራ አስፈፃሚ",
          level: 2,
          parentId: 2,
          children: [
            { id: 4, name: "የማዕድን ግብይት ሥራዎች ዴስክ", level: 3, parentId: 3, children: [] },
            { id: 5, name: "አርቲዚናል የማዕድን ሥራዎች ዴስክ", level: 3, parentId: 3, children: [] },
          ],
        },
        { id: 14, name: "የአካባቢና ማህበረሰብ ልማት ዴስክ", level: 2, parentId: 2, children: [] },
      ],
    },
    {
      id: 16,
      name: "የነዳጅና የጂኦተርማል ሃብት ዘርፍ ሚኒስቴር ዴኤታ",
      level: 1,
      parentId: 1,
      children: [
        { id: 18, name: "የሚኒስቴር ዲኤታ አማካሪ", level: 2, parentId: 16, children: [] },
        { id: 17, name: "የነዳጅ ፈቃድና አስተዳደር ሥራ አስፈፃሚ", level: 2, parentId: 16, children: [] },
        { id: 24, name: "የጂኦተርማል ፈቃድና አስተዳደር ሥራ አስፈፃሚ", level: 2, parentId: 16, children: [] },
        { id: 23, name: "የፕሮሞሽን ዴስክ ኃላፊ", level: 2, parentId: 16, children: [] },
        {
          id: 19,
          name: "የነዳጅ ሜጋ ፕሮጀክቶች መሪ ሥራ አስፈፃሚ",
          level: 2,
          parentId: 16,
          children: [
            { id: 22, name: "የሜጋ ፕሮጀክቶች ዴስክ ኃላፊ", level: 3, parentId: 19, children: [] },
            { id: 20, name: "የሜጋ ፕሮጀክት ክትትልና ድጋፍ ዴስክ ኃላፊ-1", level: 3, parentId: 19, children: [] },
            { id: 21, name: "የሜጋ ፕሮጀክት ክትትልና ድጋፍ ዴስክ ኃላፊ-2", level: 3, parentId: 19, children: [] },
          ],
        },
      ],
    },
    // Dashed nodes (15: MIDI, 26: GIE) are child government_structures, not internal departments of MoM
    { id: 15, name: "የማዕድን ኢንደስትሪ ልማት ኢንስቲትዩት", level: 1, parentId: 1, children: [], relationship: "dashed" },
    { id: 26, name: "የኢትዮጵያ ጂኦሎጂካል ኢንስቲትዩት", level: 1, parentId: 1, children: [], relationship: "dashed" },
  ],
};

function deterministicUuid(key) {
  const hash = crypto.createHash("sha1").update(`mom-amharic-organogram:${key}`).digest();
  hash[6] = (hash[6] & 0x0f) | 0x50;
  hash[8] = (hash[8] & 0x3f) | 0x80;
  const hex = hash.toString("hex").slice(0, 32);
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20, 32)}`;
}

function buildRows() {
  const now = new Date();
  const rows = [];

  function walk(node, parentUuid, level) {
    if (node.relationship === "dashed") return;
    const id = deterministicUuid(node.id);
    rows.push({
      internal_structure_id: id,
      government_structure_id: MOM_SECTOR_ID,
      parent_id: parentUuid,
      name: String(node.name).trim(),
      level,
      is_active: true,
      created_at: now,
      updated_at: now,
    });
    for (const child of node.children || []) {
      walk(child, id, level + 1);
    }
  }

  walk(MOM_ORGANOGRAM_TREE, null, 1);
  return rows;
}

module.exports = {
  async up(queryInterface) {
    const sequelize = queryInterface.sequelize;
    const rows = buildRows();
    const newIds = rows.map((r) => r.internal_structure_id);

    const legacyNameToNodeId = {
      "ሚኒስቴር": 1,
      "Minister": 1,
      "Information Communication Technology Executive Officer": 34,
      "Planning, Monitoring and Evaluation Executive Officer": 39,
    };

    await sequelize.transaction(async (transaction) => {
      // 1. Upsert all new MoM organogram nodes
      for (const r of rows) {
        await sequelize.query(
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
            deleted_at = NULL,
            updated_at = EXCLUDED.updated_at`,
          { replacements: r, transaction }
        );
      }

      // 2. Find old MoM internal structures that are not in the new set
      const [oldDepts] = await sequelize.query(
        `SELECT internal_structure_id, name FROM internal_structures
         WHERE government_structure_id = :momId
           AND internal_structure_id NOT IN (:newIds)`,
        { replacements: { momId: MOM_SECTOR_ID, newIds }, transaction }
      );

      if (oldDepts.length > 0) {
        const oldIds = oldDepts.map((d) => d.internal_structure_id);

        // 3. Remap known legacy departments to their matching new Amharic departments
        for (const old of oldDepts) {
          const targetNodeId = legacyNameToNodeId[String(old.name || "").trim()];
          if (targetNodeId) {
            const targetUuid = deterministicUuid(targetNodeId);
            await sequelize.query(
              `UPDATE users SET internal_structure_id = :targetUuid WHERE internal_structure_id = :oldId`,
              { replacements: { targetUuid, oldId: old.internal_structure_id }, transaction }
            );
            await sequelize.query(
              `UPDATE short_term_kpi_assignments SET internal_structure_id = :targetUuid WHERE internal_structure_id = :oldId`,
              { replacements: { targetUuid, oldId: old.internal_structure_id }, transaction }
            );
            await sequelize.query(
              `UPDATE short_term_period_reports SET approver_structure_id = :targetUuid WHERE approver_structure_id = :oldId`,
              { replacements: { targetUuid, oldId: old.internal_structure_id }, transaction }
            );
          }
        }

        // 4. Detach any remaining references to old MoM departments
        await sequelize.query(
          `UPDATE users SET internal_structure_id = NULL WHERE internal_structure_id IN (:oldIds)`,
          { replacements: { oldIds }, transaction }
        );
        await sequelize.query(
          `UPDATE short_term_kpi_assignments SET internal_structure_id = NULL WHERE internal_structure_id IN (:oldIds)`,
          { replacements: { oldIds }, transaction }
        );
        await sequelize.query(
          `UPDATE short_term_period_reports SET approver_structure_id = NULL WHERE approver_structure_id IN (:oldIds)`,
          { replacements: { oldIds }, transaction }
        );
        await sequelize.query(
          `DELETE FROM internal_assignments WHERE internal_structure_id IN (:oldIds)`,
          { replacements: { oldIds }, transaction }
        );
        await sequelize.query(
          `DELETE FROM internal_structure_permission_groups WHERE internal_structure_id IN (:oldIds)`,
          { replacements: { oldIds }, transaction }
        );

        // 5. Remove old MoM internal_structures
        await sequelize.query(
          `UPDATE internal_structures SET parent_id = NULL WHERE internal_structure_id IN (:oldIds)`,
          { replacements: { oldIds }, transaction }
        );
        await sequelize.query(
          `DELETE FROM internal_structures WHERE internal_structure_id IN (:oldIds)`,
          { replacements: { oldIds }, transaction }
        );
      }
    });
  },

  async down() {
    // Non-destructive down
  },
};
