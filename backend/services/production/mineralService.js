"use strict";

const { Op } = require("sequelize");
const {
  Mineral,
  MineralCategory,
  MineralLicenseType,
  MineralUnit,
  GoldMeasurementUnit,
  UnitCategory,
  LicenseType,
  LicenseMineral,
  ProductionItem,
  ProductionItemUnit,
  ProductionItemMineral,
  CompanyLicense,
  sequelize,
} = require("../../models");

function httpError(status, message) {
  const err = new Error(message);
  err.status = status;
  return err;
}

const toCode = (name) => "MIN-" + String(name).toUpperCase().replace(/[^A-Z0-9]+/g, "-").replace(/^-|-$/g, "");

/** Rewrite company_licenses.mineral_type (display text) from the selected minerals. */
async function syncLicenseMineralText(licenseIds, transaction) {
  const ids = [...new Set((licenseIds || []).filter(Boolean))];
  if (!ids.length) return;
  const licenses = await CompanyLicense.findAll({
    where: { license_id: { [Op.in]: ids } },
    attributes: ["license_id"],
    include: [{ model: Mineral, as: "minerals", attributes: ["name", "category"], through: { attributes: [] } }],
    transaction,
  });
  for (const lic of licenses) {
    const names = (lic.minerals || []).map((m) => m.name).sort((a, b) => a.localeCompare(b));
    await CompanyLicense.update(
      { mineral_type: names.length ? names.join(", ") : null },
      { where: { license_id: lic.license_id }, transaction }
    );
  }
}

/**
 * Validate mineral ids (must exist and be active, unless already on the license)
 * and set them on the license. Returns the mineral names.
 */
async function setLicenseMinerals(licenseId, mineralIds, transaction, licenseTypeId = null) {
  const ids = [...new Set((Array.isArray(mineralIds) ? mineralIds : []).filter(Boolean))];
  const current = (
    await LicenseMineral.findAll({ where: { license_id: licenseId }, attributes: ["mineral_id"], transaction })
  ).map((r) => r.mineral_id);

  if (ids.length) {
    const minerals = await Mineral.findAll({
      where: { mineral_id: { [Op.in]: ids } },
      include: [
        {
          model: LicenseType,
          as: "licenseTypes",
          attributes: ["license_type_id"],
          through: { attributes: [] },
          required: false,
        },
      ],
      transaction,
    });
    if (minerals.length !== ids.length) throw httpError(400, "One or more selected minerals were not found.");
    const inactiveNew = minerals.filter((m) => !m.is_active && !current.includes(m.mineral_id));
    if (inactiveNew.length) {
      throw httpError(400, `Inactive minerals cannot be selected: ${inactiveNew.map((m) => m.name).join(", ")}.`);
    }
    if (licenseTypeId) {
      const mismatched = minerals.filter((m) => {
        if (current.includes(m.mineral_id)) return false;
        const allowedTypes = (m.licenseTypes || []).map((lt) => lt.license_type_id);
        return allowedTypes.length > 0 && !allowedTypes.includes(licenseTypeId);
      });
      if (mismatched.length) {
        throw httpError(
          400,
          `Selected mineral(s) are not valid for this license type: ${mismatched.map((m) => m.name).join(", ")}.`
        );
      }
    }
  }

  await LicenseMineral.destroy({ where: { license_id: licenseId, mineral_id: { [Op.notIn]: ids.length ? ids : [null] } }, transaction });
  const toAdd = ids.filter((id) => !current.includes(id));
  if (toAdd.length) {
    await LicenseMineral.bulkCreate(toAdd.map((mineral_id) => ({ license_id: licenseId, mineral_id })), { transaction });
  }
  await syncLicenseMineralText([licenseId], transaction);
}

/** Production items allowed for a license = items linked to the license's minerals. */
async function getAllowedProductionItemIdsForLicense(licenseId) {
  const mineralIds = (
    await LicenseMineral.findAll({ where: { license_id: licenseId }, attributes: ["mineral_id"] })
  ).map((r) => r.mineral_id);
  if (!mineralIds.length) return [];
  const links = await ProductionItemMineral.findAll({
    where: { mineral_id: { [Op.in]: mineralIds } },
    attributes: ["production_item_id"],
  });
  return [...new Set(links.map((l) => l.production_item_id))];
}

async function listMinerals(query = {}) {
  const where = {};
  if (query.is_active !== undefined && query.is_active !== "") {
    where.is_active = query.is_active === true || query.is_active === "true";
  }
  if (query.license_id) {
    const links = await LicenseMineral.findAll({
      where: { license_id: query.license_id },
      attributes: ["mineral_id"],
      raw: true,
    });
    const ids = links.map((l) => l.mineral_id);
    if (!ids.length) return [];
    where.mineral_id = { [Op.in]: ids };
  }
  if (query.search) {
    const s = `%${String(query.search).trim()}%`;
    where[Op.or] = [{ name: { [Op.iLike]: s } }, { code: { [Op.iLike]: s } }, { category: { [Op.iLike]: s } }];
  }
  const minerals = await Mineral.findAll({
    where,
    include: [
      {
        model: MineralCategory,
        as: "mineralCategory",
        attributes: ["mineral_category_id", "name", "code", "is_active"],
        required: false,
      },
      {
        model: UnitCategory,
        as: "unitCategory",
        attributes: ["unit_category_id", "name", "code", "is_system_default"],
        required: false,
      },
      {
        model: GoldMeasurementUnit,
        as: "baseUnit",
        attributes: ["unit_id", "name", "code", "symbol"],
        required: false,
      },
      {
        model: GoldMeasurementUnit,
        as: "defaultReportingUnit",
        attributes: ["unit_id", "name", "code", "symbol"],
        required: false,
      },
      {
        model: MineralUnit,
        as: "supportedUnits",
        include: [{ model: GoldMeasurementUnit, as: "unit", attributes: ["unit_id", "name", "code", "symbol"] }],
        required: false,
      },
      {
        model: LicenseType,
        as: "licenseTypes",
        attributes: ["license_type_id", "name", "code", "is_active"],
        through: { attributes: [] },
        ...(query.license_type_id
          ? { where: { license_type_id: query.license_type_id }, required: true }
          : { required: false }),
      },
    ],
    order: [["category", "ASC"], ["name", "ASC"]],
  });
  const counts = await LicenseMineral.findAll({
    attributes: ["mineral_id", [sequelize.fn("COUNT", sequelize.col("license_id")), "count"]],
    group: ["mineral_id"],
    raw: true,
  });
  const licenseCount = Object.fromEntries(counts.map((c) => [c.mineral_id, Number(c.count)]));
  return minerals.map((m) => ({ ...m.toJSON(), license_count: licenseCount[m.mineral_id] || 0 }));
}

async function setMineralUnits(mineralId, supportedUnitsInput, baseUnitId, defaultUnitId, transaction) {
  const requestedIds = new Set();
  const explicitFactors = new Map();
  if (Array.isArray(supportedUnitsInput)) {
    for (const item of supportedUnitsInput) {
      if (typeof item === "string") {
        if (item) requestedIds.add(item);
      } else if (item?.unit_id) {
        requestedIds.add(item.unit_id);
        if (item.conversion_factor_to_base !== undefined) {
          explicitFactors.set(item.unit_id, Number(item.conversion_factor_to_base) || 1);
        }
      }
    }
  }
  if (baseUnitId) requestedIds.add(baseUnitId);
  if (defaultUnitId) requestedIds.add(defaultUnitId);

  const ids = [...requestedIds];
  const globalUnits = ids.length
    ? await GoldMeasurementUnit.findAll({
        where: { unit_id: { [Op.in]: ids } },
        attributes: ["unit_id", "conversion_factor"],
        transaction,
      })
    : [];
  const globalFactorMap = new Map(
    globalUnits.map((u) => [u.unit_id, Number(u.conversion_factor) || 1])
  );

  const rows = ids.map((unitId) => ({
    mineral_id: mineralId,
    unit_id: unitId,
    conversion_factor_to_base:
      unitId === baseUnitId
        ? 1
        : explicitFactors.get(unitId) ?? globalFactorMap.get(unitId) ?? 1,
    is_default_reporting_unit: unitId === defaultUnitId,
    is_active: true,
  }));

  await MineralUnit.destroy({ where: { mineral_id: mineralId }, transaction });
  if (rows.length) {
    await MineralUnit.bulkCreate(rows, { transaction });
  }
}

async function resolveUnitCategoryAndBase(data, existingMineral, transaction) {
  let unitCategoryId =
    data.unit_category_id !== undefined
      ? data.unit_category_id || null
      : existingMineral?.unit_category_id || null;
  let baseUnitId =
    data.base_unit_id !== undefined
      ? data.base_unit_id || null
      : existingMineral?.base_unit_id || null;

  if (unitCategoryId && !baseUnitId) {
    const baseUnit = await GoldMeasurementUnit.findOne({
      where: { unit_category_id: unitCategoryId, is_canonical_base: true },
      transaction,
    });
    if (baseUnit) baseUnitId = baseUnit.unit_id;
  } else if (!unitCategoryId && baseUnitId) {
    const unit = await GoldMeasurementUnit.findByPk(baseUnitId, {
      attributes: ["unit_category_id"],
      transaction,
    });
    if (unit?.unit_category_id) unitCategoryId = unit.unit_category_id;
  }

  const defaultUnitId =
    data.default_reporting_unit_id !== undefined
      ? data.default_reporting_unit_id || baseUnitId || null
      : existingMineral?.default_reporting_unit_id || baseUnitId || null;

  return { unitCategoryId, baseUnitId, defaultUnitId };
}

async function setMineralLicenseTypes(mineralId, licenseTypeIds, transaction) {
  const ids = [...new Set((Array.isArray(licenseTypeIds) ? licenseTypeIds : []).filter(Boolean))];
  if (ids.length) {
    const found = await LicenseType.count({ where: { license_type_id: { [Op.in]: ids } }, transaction });
    if (found !== ids.length) throw httpError(400, "One or more selected license types were not found.");
  }
  await MineralLicenseType.destroy({
    where: { mineral_id: mineralId, license_type_id: { [Op.notIn]: ids.length ? ids : [null] } },
    transaction,
  });
  const current = (
    await MineralLicenseType.findAll({ where: { mineral_id: mineralId }, attributes: ["license_type_id"], transaction })
  ).map((r) => r.license_type_id);
  const toAdd = ids.filter((id) => !current.includes(id));
  if (toAdd.length) {
    await MineralLicenseType.bulkCreate(
      toAdd.map((license_type_id) => ({ license_type_id, mineral_id: mineralId })),
      { transaction }
    );
  }
}

async function resolveCategoryFields(data, existingMineral = null, transaction = null) {
  if (data.mineral_category_id !== undefined) {
    if (!data.mineral_category_id) {
      return { mineral_category_id: null, category: null };
    }
    const cat = await MineralCategory.findByPk(data.mineral_category_id, { transaction });
    if (!cat) throw httpError(400, "Selected mineral category was not found.");
    return { mineral_category_id: cat.mineral_category_id, category: cat.name };
  }
  if (data.category !== undefined) {
    const catName = data.category ? String(data.category).trim() : null;
    if (!catName) return { mineral_category_id: null, category: null };
    const cat = await MineralCategory.findOne({
      where: sequelize.where(sequelize.fn("LOWER", sequelize.fn("TRIM", sequelize.col("name"))), catName.toLowerCase()),
      transaction,
    });
    return { mineral_category_id: cat ? cat.mineral_category_id : null, category: cat ? cat.name : catName };
  }
  return {
    mineral_category_id: existingMineral ? existingMineral.mineral_category_id : null,
    category: existingMineral ? existingMineral.category : null,
  };
}

async function assertUnique(name, code, exceptId) {
  const clash = await Mineral.findOne({
    where: {
      [Op.and]: [
        exceptId ? { mineral_id: { [Op.ne]: exceptId } } : {},
        {
          [Op.or]: [
            sequelize.where(sequelize.fn("LOWER", sequelize.col("name")), name.toLowerCase()),
            sequelize.where(sequelize.fn("UPPER", sequelize.col("code")), code.toUpperCase()),
          ],
        },
      ],
    },
  });
  if (clash) {
    throw httpError(
      409,
      clash.name.toLowerCase() === name.toLowerCase()
        ? `A mineral named "${clash.name}" already exists.`
        : `The code "${code}" is already used by "${clash.name}".`
    );
  }
}

async function createMineral(data, userId) {
  const name = String(data.name || "").trim();
  if (!name) throw httpError(400, "Mineral name is required.");
  const code = String(data.code || "").trim() || toCode(name);
  await assertUnique(name, code);
  return sequelize.transaction(async (transaction) => {
    const { mineral_category_id, category } = await resolveCategoryFields(data, null, transaction);
    const { unitCategoryId, baseUnitId, defaultUnitId } = await resolveUnitCategoryAndBase(data, null, transaction);
    const mineral = await Mineral.create(
      {
        name,
        code: code.toUpperCase(),
        mineral_category_id,
        category,
        unit_category_id: unitCategoryId,
        base_unit_id: baseUnitId,
        default_reporting_unit_id: defaultUnitId,
        description: data.description ? String(data.description).trim() : null,
        is_active: data.is_active === undefined ? true : Boolean(data.is_active),
        created_by: userId || null,
      },
      { transaction }
    );
    if (Array.isArray(data.license_type_ids)) {
      await setMineralLicenseTypes(mineral.mineral_id, data.license_type_ids, transaction);
    }
    const unitsInput = Array.isArray(data.supported_unit_ids)
      ? data.supported_unit_ids
      : Array.isArray(data.supported_units)
      ? data.supported_units
      : null;
    if (unitsInput || baseUnitId || defaultUnitId) {
      await setMineralUnits(mineral.mineral_id, unitsInput || [], baseUnitId, defaultUnitId, transaction);
    }
    await syncLinkedProductionItem(mineral, transaction);
    return mineral;
  });
}

/**
 * Ensures every Mineral in Minerals & Production Item Configuration has a 1:1
 * linked ProductionItem row (and ProductionItemUnit rows) so production_item_id
 * is never null on assignments or reports.
 */
async function syncLinkedProductionItem(mineral, transaction = null) {
  if (!mineral) return null;
  let item = null;

  const baseUnitId = mineral.base_unit_id || mineral.default_reporting_unit_id;
  if (!baseUnitId) return null;

  const itemCode = String(mineral.code || mineral.name || "ITEM").slice(0, 50);

  if (mineral.legacy_production_item_id) {
    item = await ProductionItem.findByPk(mineral.legacy_production_item_id, { transaction });
  }
  if (!item) {
    item = await ProductionItem.findOne({
      where: {
        [Op.or]: [
          { code: { [Op.iLike]: itemCode } },
          { name: { [Op.iLike]: mineral.name } },
        ],
      },
      transaction,
    });
  }

  const itemFields = {
    name: mineral.name,
    code: itemCode,
    category: mineral.category || "Mineral",
    base_unit_id: baseUnitId,
    default_reporting_unit_id: mineral.default_reporting_unit_id || baseUnitId,
    description: mineral.description || null,
    is_active: mineral.is_active !== false,
  };

  if (item) {
    await item.update(itemFields, { transaction });
  } else {
    item = await ProductionItem.create(itemFields, { transaction });
  }

  if (mineral.legacy_production_item_id !== item.production_item_id) {
    await mineral.update({ legacy_production_item_id: item.production_item_id }, { transaction });
  }

  // Sync supported units from MineralUnit -> ProductionItemUnit
  const mineralUnits = await MineralUnit.findAll({
    where: { mineral_id: mineral.mineral_id },
    transaction,
  });
  for (const mu of mineralUnits) {
    const existingPiu = await ProductionItemUnit.findOne({
      where: { production_item_id: item.production_item_id, unit_id: mu.unit_id },
      transaction,
    });
    if (!existingPiu) {
      await ProductionItemUnit.create(
        {
          production_item_id: item.production_item_id,
          unit_id: mu.unit_id,
          conversion_factor_to_base: mu.conversion_factor_to_base ?? 1.0,
          is_default: Boolean(mu.is_default_reporting_unit),
          is_active: mu.is_active !== false,
        },
        { transaction }
      );
    } else if (existingPiu.is_default !== Boolean(mu.is_default_reporting_unit)) {
      await existingPiu.update({ is_default: Boolean(mu.is_default_reporting_unit) }, { transaction });
    }
  }

  return item;
}

async function updateMineral(mineralId, data) {
  const mineral = await Mineral.findByPk(mineralId);
  if (!mineral) throw httpError(404, "Mineral not found.");
  const name = data.name !== undefined ? String(data.name).trim() : mineral.name;
  const code = data.code !== undefined && String(data.code).trim() ? String(data.code).trim() : mineral.code;
  if (!name) throw httpError(400, "Mineral name is required.");
  await assertUnique(name, code, mineralId);
  return sequelize.transaction(async (transaction) => {
    const renamed = name !== mineral.name;
    const { mineral_category_id, category } = await resolveCategoryFields(data, mineral, transaction);
    const { unitCategoryId, baseUnitId, defaultUnitId } = await resolveUnitCategoryAndBase(data, mineral, transaction);
    await mineral.update(
      {
        name,
        code: code.toUpperCase(),
        mineral_category_id,
        category,
        unit_category_id: unitCategoryId,
        base_unit_id: baseUnitId,
        default_reporting_unit_id: defaultUnitId,
        description:
          data.description !== undefined ? (data.description ? String(data.description).trim() : null) : mineral.description,
        is_active: data.is_active !== undefined ? Boolean(data.is_active) : mineral.is_active,
      },
      { transaction }
    );
    if (Array.isArray(data.license_type_ids)) {
      await setMineralLicenseTypes(mineralId, data.license_type_ids, transaction);
    }
    const unitsInput = Array.isArray(data.supported_unit_ids)
      ? data.supported_unit_ids
      : Array.isArray(data.supported_units)
      ? data.supported_units
      : null;
    if (unitsInput || data.unit_category_id !== undefined || data.base_unit_id !== undefined || data.default_reporting_unit_id !== undefined) {
      await setMineralUnits(mineralId, unitsInput || [], baseUnitId, defaultUnitId, transaction);
    }
    if (renamed) {
      const licenseIds = (
        await LicenseMineral.findAll({ where: { mineral_id: mineralId }, attributes: ["license_id"], transaction })
      ).map((r) => r.license_id);
      await syncLicenseMineralText(licenseIds, transaction);
    }
    await syncLinkedProductionItem(mineral, transaction);
    return mineral;
  });
}

async function deleteMineral(mineralId) {
  const mineral = await Mineral.findByPk(mineralId);
  if (!mineral) throw httpError(404, "Mineral not found.");
  const used = await LicenseMineral.count({ where: { mineral_id: mineralId } });
  if (used) {
    throw httpError(400, `"${mineral.name}" is used by ${used} license(s). Deactivate it instead.`);
  }
  await sequelize.transaction(async (transaction) => {
    await MineralLicenseType.destroy({ where: { mineral_id: mineralId }, transaction });
    await mineral.destroy({ transaction });
  });
}

module.exports = {
  listMinerals,
  createMineral,
  updateMineral,
  deleteMineral,
  setLicenseMinerals,
  syncLicenseMineralText,
  syncLinkedProductionItem,
  getAllowedProductionItemIdsForLicense,
};
