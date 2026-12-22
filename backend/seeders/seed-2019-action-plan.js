"use strict";

const path = require("path");
const { Op } = require("sequelize");
const {
  sequelize,
  ShortTermPlan,
  ShortTermPlanConfiguration,
  ShortTermKpi,
  ShortTermKpiAssignment,
  GovernmentStructure,
} = require("../models");
const { resolveCanonicalDateInput } = require("../utils/calendarUtils");
const {
  normalizeFrequency,
  normalizeEvaluationMode,
  generateShortTermDivisions,
} = require("../utils/shortTermPlanPeriodUtils");

const PLAN_TITLE = "2019 በጀት ዓመት የድርጊት መርሃ ግብር";
const EC_START_DATE = "2018-11-01"; // ሃምሌ 1, 2018 EC
const EC_END_DATE = "2019-10-30"; // ሰኔ 30, 2019 EC
const MOTHER_SECTOR_NAME = "Ministry of Mines";

// Amharic month keys in 2019_action_plan_kpis.json -> EC division order (Hamle..Sene)
const AMHARIC_MONTH_KEYS = [
  "ሃምሌ",
  "ነሐሴ", // includes merged Pagume
  "መስከረም",
  "ጥቅምት",
  "ህዳር",
  "ታህሳስ",
  "ጥር",
  "የካቲት",
  "መጋቢት",
  "ሚያዚያ",
  "ግንቦት",
  "ሰኔ",
];

function toNullableNumber(val) {
  if (val === null || val === undefined || val === "") return null;
  const num = Number(val);
  return Number.isFinite(num) ? num : null;
}

async function seed2019ActionPlan() {
  const kpisPath = path.resolve(__dirname, "../kpi/2019_action_plan_kpis.json");
  const rawKpis = require(kpisPath);
  if (!Array.isArray(rawKpis) || rawKpis.length === 0) {
    throw new Error("2019_action_plan_kpis.json is empty or invalid");
  }

  const startRes = resolveCanonicalDateInput(EC_START_DATE, "EC");
  const endRes = resolveCanonicalDateInput(EC_END_DATE, "EC");
  if (!startRes.valid || !endRes.valid) {
    throw new Error("Failed to resolve EC dates for 2019 action plan");
  }

  const startDateGc = startRes.canonicalDate; // 2026-07-08
  const endDateGc = endRes.canonicalDate; // 2027-07-07

  // Verify monthly divisions (12 EC months with Pagume merged into Nehase)
  const monthlyDivisions = generateShortTermDivisions(
    startDateGc,
    endDateGc,
    "monthly",
    "EC"
  );
  if (monthlyDivisions.length !== 12) {
    throw new Error(
      `Expected 12 monthly EC divisions, got ${monthlyDivisions.length}`
    );
  }

  return sequelize.transaction(async (transaction) => {
    // 1. Resolve Mother Sector (Ministry of Mines) without modifying existing structures
    const allStructures = await GovernmentStructure.findAll({
      attributes: ["government_structure_id", "name"],
      transaction,
    });
    const structureByLowerName = new Map();
    for (const st of allStructures) {
      if (st.name) {
        structureByLowerName.set(st.name.trim().toLowerCase(), st);
      }
    }

    const motherSector =
      structureByLowerName.get(MOTHER_SECTOR_NAME.toLowerCase()) ||
      allStructures.find((s) =>
        String(s.name || "").toLowerCase().includes("ministry of mines")
      );

    if (!motherSector) {
      throw new Error(
        `Mother sector "${MOTHER_SECTOR_NAME}" not found in government_structures`
      );
    }

    // 2. Resolve default ShortTermPlanConfiguration (sector-specific first, then global)
    const defaultConfig =
      (await ShortTermPlanConfiguration.findOne({
        where: {
          is_default: true,
          is_active: true,
          government_structure_id: motherSector.government_structure_id,
        },
        transaction,
      })) ||
      (await ShortTermPlanConfiguration.findOne({
        where: {
          is_default: true,
          is_active: true,
          government_structure_id: { [Op.is]: null },
        },
        transaction,
      }));

    // 3. Find or create the ShortTermPlan (never touch existing plans)
    let plan = await ShortTermPlan.findOne({
      where: { title: PLAN_TITLE },
      transaction,
    });

    let planCreated = false;
    if (!plan) {
      plan = await ShortTermPlan.create(
        {
          title: PLAN_TITLE,
          description:
            "2019 በጀት ዓመት የድርጊት መርሃ ግብር (EC: ሃምሌ 1, 2018 - ሰኔ 30, 2019)",
          configuration_id: defaultConfig
            ? defaultConfig.configuration_id
            : null,
          government_structure_id: motherSector.government_structure_id,
          calendar_system: "EC",
          start_date: startDateGc,
          end_date: endDateGc,
          duration_days: 365,
          duration_months: 12,
          default_frequency: normalizeFrequency("monthly"),
          status: "active",
        },
        { transaction }
      );
      planCreated = true;
    }

    let kpisCreated = 0;
    let kpisSkipped = 0;
    let assignmentsCreated = 0;
    let assignmentsSkipped = 0;

    // 4. Create KPIs and sector-level assignments (without department assignment)
    for (let i = 0; i < rawKpis.length; i++) {
      const item = rawKpis[i];
      const code = String(item.code || "").trim();
      const title = String(item.name || "").trim();
      if (!code || !title) {
        throw new Error(`Missing code or name at index ${i}`);
      }

      const amharicUnit = String(
        item.original_unit || item.unit || "በቁጥር"
      ).trim();
      const annualTarget = toNullableNumber(item.targets?.annual);
      const evalMode = normalizeEvaluationMode(item.evaluation_mode || "number");

      let kpi = await ShortTermKpi.findOne({
        where: {
          short_term_plan_id: plan.short_term_plan_id,
          code,
        },
        transaction,
      });

      if (!kpi) {
        kpi = await ShortTermKpi.create(
          {
            short_term_plan_id: plan.short_term_plan_id,
            code,
            title,
            unit: amharicUnit,
            total_target: annualTarget,
            evaluation_mode: evalMode,
            target_mode: "cumulative",
            reporting_frequency: "monthly",
            requires_numeric: true,
            requires_narrative: true,
            allow_narrative_only_updates: true,
            order_index: i + 1,
          },
          { transaction }
        );
        kpisCreated += 1;
      } else {
        kpisSkipped += 1;
      }

      // Resolve sector structure (fallback to mother sector Ministry of Mines)
      const itemSectorName = String(item.sector || "").trim().toLowerCase();
      const targetSector =
        structureByLowerName.get(itemSectorName) || motherSector;

      const existingAssignment = await ShortTermKpiAssignment.findOne({
        where: {
          short_term_kpi_id: kpi.short_term_kpi_id,
          government_structure_id: targetSector.government_structure_id,
        },
        transaction,
      });

      if (!existingAssignment) {
        const periodTargets = {};
        AMHARIC_MONTH_KEYS.forEach((amKey, monthIdx) => {
          const val = toNullableNumber(item.targets?.[amKey]);
          if (val !== null) {
            const divLabel = monthlyDivisions[monthIdx].period_label;
            periodTargets[divLabel] = val;
          }
        });

        await ShortTermKpiAssignment.create(
          {
            short_term_kpi_id: kpi.short_term_kpi_id,
            government_structure_id: targetSector.government_structure_id,
            internal_structure_id: null,
            internal_structure_ids: [],
            assigned_user_id: null,
            assigned_user_ids: [],
            assignee_label: null,
            allocated_target: annualTarget,
            evaluation_mode_override: null,
            period_targets: periodTargets,
            reporting_frequency_override: "monthly",
            status: "active",
          },
          { transaction }
        );
        assignmentsCreated += 1;
      } else {
        assignmentsSkipped += 1;
      }
    }

    return {
      planId: plan.short_term_plan_id,
      planTitle: plan.title,
      planCreated,
      motherSector: motherSector.name,
      startDateGc,
      endDateGc,
      divisions: monthlyDivisions.map((d) => d.period_label),
      kpisCreated,
      kpisSkipped,
      assignmentsCreated,
      assignmentsSkipped,
    };
  });
}

if (require.main === module) {
  seed2019ActionPlan()
    .then((result) => {
      console.log("2019 Action Plan Seed Result:", JSON.stringify(result, null, 2));
      process.exit(0);
    })
    .catch((err) => {
      console.error("Seed failed:", err);
      process.exit(1);
    });
}

module.exports = { seed2019ActionPlan };
