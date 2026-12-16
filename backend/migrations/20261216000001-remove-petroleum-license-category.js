"use strict";

/**
 * Remove the national reporting category
 * "የነዳጅና የነዳጅ ውጤቶች የብቃት ማረጋግጫ ፈቃድ 100% ማስተዳደር (ክብደት 2)"
 * (code am_cat_02 on production, cat_petroleum_license in older seeds)
 * together with its KPIs (requirements), their regional assignments,
 * the reported/published records and the notifications about them.
 *
 * Irreversible: take a database backup first; down() does nothing.
 */
const LABEL = "የነዳጅና የነዳጅ ውጤቶች የብቃት ማረጋግጫ ፈቃድ 100% ማስተዳደር (ክብደት 2)";
const CODES = ["am_cat_02", "cat_petroleum_license"];

module.exports = {
  up: async (queryInterface) => {
    const sq = queryInterface.sequelize;
    await sq.transaction(async (transaction) => {
      const q = (sql, replacements = {}) => sq.query(sql, { replacements, transaction, type: sq.QueryTypes.SELECT });
      const run = async (sql, replacements = {}) => (await sq.query(sql, { replacements, transaction }))[1]?.rowCount ?? 0;

      const cats = await q(
        `SELECT category_id, code FROM national_reporting_custom_categories WHERE code IN (:codes) OR label = :label`,
        { codes: CODES, label: LABEL }
      );
      if (!cats.length) {
        console.log("[remove-petroleum-category] category not found, nothing to do");
        return;
      }
      const catCodes = cats.map((c) => c.code);
      const catIds = cats.map((c) => c.category_id);

      const reqs = await q(
        `SELECT requirement_id, title FROM national_reporting_requirements WHERE category IN (:catCodes) OR category IN (:catIds)`,
        { catCodes, catIds }
      );
      const reqIds = reqs.map((r) => r.requirement_id);
      const titles = reqs.map((r) => r.title);

      let asgIds = [];
      let pubIds = [];
      if (reqIds.length) {
        asgIds = (await q(`SELECT assignment_id FROM national_reporting_assignments WHERE requirement_id IN (:reqIds)`, { reqIds })).map((r) => r.assignment_id);
        pubIds = (
          await q(
            `SELECT published_record_id FROM national_published_records WHERE requirement_id IN (:reqIds)${asgIds.length ? " OR assignment_id IN (:asgIds)" : ""}`,
            { reqIds, asgIds }
          )
        ).map((r) => r.published_record_id);
      }

      // Notifications that point to these KPIs / reports (by id in metadata, or by the quoted KPI title in the message)
      const ids = [...reqIds, ...asgIds, ...pubIds];
      let notif = 0;
      if (ids.length) {
        notif += await run(`DELETE FROM notifications WHERE metadata::text ~ :re`, { re: ids.join("|") });
      }
      for (const t of titles) {
        notif += await run(`DELETE FROM notifications WHERE strpos(message, :t) > 0`, { t: `'${t}'` });
      }

      const pub = pubIds.length ? await run(`DELETE FROM national_published_records WHERE published_record_id IN (:pubIds)`, { pubIds }) : 0;
      const map = asgIds.length ? await run(`DELETE FROM regional_requirement_mappings WHERE assignment_id IN (:asgIds)`, { asgIds }) : 0;
      const asg = asgIds.length ? await run(`DELETE FROM national_reporting_assignments WHERE assignment_id IN (:asgIds)`, { asgIds }) : 0;
      const req = reqIds.length ? await run(`DELETE FROM national_reporting_requirements WHERE requirement_id IN (:reqIds)`, { reqIds }) : 0;
      const cat = await run(`DELETE FROM national_reporting_custom_categories WHERE category_id IN (:catIds)`, { catIds });

      console.log(
        `[remove-petroleum-category] removed: categories=${cat} kpis=${req} assignments=${asg} regional_mappings=${map} published_records=${pub} notifications=${notif}`
      );
    });
  },

  down: async () => {
    // Irreversible data removal: restore from the backup taken before running this migration.
  },
};
