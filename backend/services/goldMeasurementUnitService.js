"use strict";

const { Op } = require("sequelize");
const { GoldMeasurementUnit, UnitCategory, GoldPurchase, SystemAuditLog, sequelize } = require("../models");

const toSlug = (str) =>
  String(str || "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_|_$/g, "");

const VALID_OPERATIONS = ["gcl_operation", "gold_operation", "production"];

function normalizeAssignedOperations(input) {
  if (!Array.isArray(input)) return [];
  const seen = new Set();
  for (const raw of input) {
    const val = String(raw || "").trim().toLowerCase();
    if (!val) continue;
    if (!VALID_OPERATIONS.includes(val)) {
      const error = new Error(
        `Invalid operation '${val}'. Must be one of: ${VALID_OPERATIONS.join(", ")}.`
      );
      error.status = 400;
      throw error;
    }
    seen.add(val);
  }
  return Array.from(seen);
}

/**
 * List all unit categories along with their units and unit_count.
 */
async function listCategories(query = {}) {
  const where = {};
  if (query.is_active !== undefined && query.is_active !== "") {
    where.is_active = query.is_active === "true" || query.is_active === true;
  }
  if (query.operation) {
    const op = String(query.operation).trim().toLowerCase();
    if (VALID_OPERATIONS.includes(op)) {
      where.assigned_operations = { [Op.contains]: [op] };
    }
  }
  const categories = await UnitCategory.findAll({
    where,
    include: [
      {
        model: GoldMeasurementUnit,
        as: "units",
        required: false,
      },
    ],
    order: [
      ["is_system_default", "DESC"],
      ["name", "ASC"],
    ],
  });

  return categories.map((cat) => {
    const plain = cat.toJSON();
    plain.unit_count = Array.isArray(plain.units) ? plain.units.length : 0;
    plain.assigned_operations = Array.isArray(plain.assigned_operations)
      ? plain.assigned_operations
      : [];
    return plain;
  });
}

/**
 * Create a new custom unit category along with its canonical base unit.
 */
async function createCategory(data, userId) {
  const name = String(data.name || "").trim();
  if (!name) {
    const error = new Error("Category name is required.");
    error.status = 400;
    throw error;
  }
  const code = toSlug(data.code || name);
  if (!code) {
    const error = new Error("Category code is required.");
    error.status = 400;
    throw error;
  }
  const baseUnitName = String(data.base_unit_name || "").trim();
  const baseUnitSymbol = String(data.base_unit_symbol || "").trim();
  const baseUnitCode = toSlug(data.base_unit_code || baseUnitName);
  if (!baseUnitName || !baseUnitSymbol || !baseUnitCode) {
    const error = new Error("Base unit name, code, and symbol are required for a new unit category.");
    error.status = 400;
    throw error;
  }

  const dupCat = await UnitCategory.findOne({
    where: {
      [Op.or]: [
        sequelize.where(sequelize.fn("LOWER", sequelize.col("name")), name.toLowerCase()),
        sequelize.where(sequelize.fn("LOWER", sequelize.col("code")), code),
      ],
    },
  });
  if (dupCat) {
    const error = new Error(
      dupCat.code.toLowerCase() === code
        ? `Unit category code '${code}' already exists.`
        : `Unit category '${name}' already exists.`
    );
    error.status = 409;
    throw error;
  }

  const dupUnit = await GoldMeasurementUnit.findOne({
    where: {
      [Op.or]: [
        { code: baseUnitCode },
        sequelize.where(sequelize.fn("LOWER", sequelize.col("name")), baseUnitName.toLowerCase()),
      ],
    },
  });
  if (dupUnit) {
    const error = new Error(`Base unit '${dupUnit.name}' (${dupUnit.code}) already exists.`);
    error.status = 409;
    throw error;
  }

  const assignedOperations =
    data.assigned_operations !== undefined
      ? normalizeAssignedOperations(data.assigned_operations)
      : [];

  return await sequelize.transaction(async (transaction) => {
    const category = await UnitCategory.create(
      {
        name,
        code,
        description: data.description ? String(data.description).trim() : null,
        is_system_default: false,
        assigned_operations: assignedOperations,
        is_active: true,
      },
      { transaction }
    );

    const baseUnit = await GoldMeasurementUnit.create(
      {
        name: baseUnitName,
        code: baseUnitCode,
        symbol: baseUnitSymbol,
        description: data.base_unit_description
          ? String(data.base_unit_description).trim()
          : `Canonical base unit for ${name}`,
        conversion_factor: 1.0,
        is_canonical_base: true,
        unit_category_id: category.unit_category_id,
        is_active: true,
      },
      { transaction }
    );

    if (userId) {
      await SystemAuditLog.create({
        module: "GOLD_UNITS",
        action: "CREATE",
        entity_id: category.unit_category_id,
        entity_label: `${category.name} (${category.code})`,
        summary: `Created unit category ${category.name} with base unit ${baseUnit.name} (${baseUnit.symbol})`,
        new_values: { category: category.toJSON(), baseUnit: baseUnit.toJSON() },
        changed_by: userId,
      }).catch((err) => console.error("Audit log error:", err.message));
    }

    return await UnitCategory.findByPk(category.unit_category_id, {
      include: [{ model: GoldMeasurementUnit, as: "units" }],
      transaction,
    });
  });
}

async function updateCategory(categoryId, data) {
  const category = await UnitCategory.findByPk(categoryId);
  if (!category) {
    const error = new Error("Unit category not found.");
    error.status = 404;
    throw error;
  }
  if (data.name !== undefined) {
    const name = String(data.name).trim();
    if (!name) {
      const error = new Error("Category name cannot be empty.");
      error.status = 400;
      throw error;
    }
    const dup = await UnitCategory.findOne({
      where: {
        unit_category_id: { [Op.ne]: categoryId },
        [Op.or]: [sequelize.where(sequelize.fn("LOWER", sequelize.col("name")), name.toLowerCase())],
      },
    });
    if (dup) {
      const error = new Error(`Unit category '${name}' already exists.`);
      error.status = 409;
      throw error;
    }
    category.name = name;
  }
  if (data.description !== undefined) {
    category.description = data.description ? String(data.description).trim() : null;
  }
  if (data.assigned_operations !== undefined) {
    category.assigned_operations = normalizeAssignedOperations(data.assigned_operations);
  }
  if (data.is_active !== undefined) {
    category.is_active = Boolean(data.is_active);
  }
  await category.save();
  const updated = await UnitCategory.findByPk(category.unit_category_id, {
    include: [{ model: GoldMeasurementUnit, as: "units", required: false }],
  });
  const plain = updated.toJSON();
  plain.unit_count = Array.isArray(plain.units) ? plain.units.length : 0;
  plain.assigned_operations = Array.isArray(plain.assigned_operations)
    ? plain.assigned_operations
    : [];
  return plain;
}

/**
 * List all measurement units.
 * @param {Object} query - Filter options (is_active, search, unit_category_id, category_code, operation)
 */
async function listUnits(query = {}) {
  const where = {};
  if (query.is_active !== undefined) {
    where.is_active = query.is_active === "true" || query.is_active === true;
  }
  if (query.unit_category_id) {
    where.unit_category_id = query.unit_category_id;
  }
  if (query.search) {
    const s = `%${query.search.trim()}%`;
    where[Op.or] = [
      { name: { [Op.iLike]: s } },
      { code: { [Op.iLike]: s } },
      { symbol: { [Op.iLike]: s } },
    ];
  }

  const categoryWhere = {};
  let requireCategory = false;
  if (query.category_code) {
    categoryWhere.code = String(query.category_code).trim().toLowerCase();
    requireCategory = true;
  }
  if (query.operation) {
    const op = String(query.operation).trim().toLowerCase();
    if (VALID_OPERATIONS.includes(op)) {
      categoryWhere.assigned_operations = { [Op.contains]: [op] };
      categoryWhere.is_active = true;
      requireCategory = true;
    }
  }

  return await GoldMeasurementUnit.findAll({
    where,
    include: [
      {
        model: UnitCategory,
        as: "unitCategory",
        attributes: [
          "unit_category_id",
          "name",
          "code",
          "is_system_default",
          "assigned_operations",
          "is_active",
        ],
        ...(requireCategory ? { where: categoryWhere, required: true } : { required: false }),
      },
    ],
    order: [
      ["is_canonical_base", "DESC"],
      ["name", "ASC"],
    ],
  });
}

/**
 * Get a measurement unit by ID.
 * @param {string} unitId
 */
async function getUnitById(unitId) {
  const unit = await GoldMeasurementUnit.findByPk(unitId);
  if (!unit) {
    const error = new Error("Gold measurement unit not found.");
    error.status = 404;
    throw error;
  }
  return createdWithCategory || unit;
}

/**
 * Create a new gold measurement unit.
 * @param {Object} data
 * @param {string} userId - Actor user ID for audit
 */
async function createUnit(data, userId) {
  const { name, code, symbol, description, conversion_factor, is_canonical_base, unit_category_id } = data;

  if (!name || !name.trim()) {
    const error = new Error("Unit name is required.");
    error.status = 400;
    throw error;
  }
  if (!code || !code.trim()) {
    const error = new Error("Unit code is required.");
    error.status = 400;
    throw error;
  }
  if (!symbol || !symbol.trim()) {
    const error = new Error("Unit symbol is required.");
    error.status = 400;
    throw error;
  }

  const factor = parseFloat(conversion_factor);
  if (isNaN(factor) || factor <= 0) {
    const error = new Error("Conversion factor must be a positive decimal number.");
    error.status = 400;
    throw error;
  }

  // Check unique name and code
  const existing = await GoldMeasurementUnit.findOne({
    where: {
      [Op.or]: [
        { code: code.trim().toLowerCase() },
        { name: name.trim() },
      ],
    },
  });
  if (existing) {
    const error = new Error(
      existing.code.toLowerCase() === code.trim().toLowerCase()
        ? `Unit code '${code}' is already registered.`
        : `Unit name '${name}' is already registered.`
    );
    error.status = 409;
    throw error;
  }

  // Resolve category (defaults to Mass if omitted)
  let resolvedCategoryId = unit_category_id || null;
  if (resolvedCategoryId) {
    const cat = await UnitCategory.findByPk(resolvedCategoryId);
    if (!cat) {
      const error = new Error("Selected unit category was not found.");
      error.status = 404;
      throw error;
    }
  } else {
    const massCat = await UnitCategory.findOne({ where: { code: "mass" } });
    resolvedCategoryId = massCat ? massCat.unit_category_id : null;
  }

  // If is_canonical_base is requested, check if one already exists in this category
  if (is_canonical_base) {
    const currentBase = await GoldMeasurementUnit.findOne({
      where: {
        is_canonical_base: true,
        ...(resolvedCategoryId ? { unit_category_id: resolvedCategoryId } : {}),
      },
    });
    if (currentBase) {
      const error = new Error(`Unit '${currentBase.name}' (${currentBase.code}) is already designated as the canonical base unit for this category.`);
      error.status = 400;
      throw error;
    }
  }

  const unit = await GoldMeasurementUnit.create({
    name: name.trim(),
    code: code.trim().toLowerCase(),
    symbol: symbol.trim(),
    description: description ? description.trim() : null,
    conversion_factor: factor,
    is_canonical_base: Boolean(is_canonical_base),
    unit_category_id: resolvedCategoryId,
    is_active: true,
  });

  const createdWithCategory = await GoldMeasurementUnit.findByPk(unit.unit_id, {
    include: [{ model: UnitCategory, as: "unitCategory", attributes: ["unit_category_id", "name", "code", "is_system_default"] }],
  });

  if (userId) {
    await SystemAuditLog.create({
      module: "GOLD_UNITS",
      action: "CREATE",
      entity_id: unit.unit_id,
      entity_label: `${unit.name} (${unit.code})`,
      summary: `Created gold measurement unit ${unit.name} with conversion factor ${factor}`,
      new_values: unit.toJSON(),
      changed_by: userId,
    }).catch((err) => console.error("Audit log error:", err.message));
  }

  return createdWithCategory || unit;
}

/**
 * Update an existing measurement unit.
 * @param {string} unitId
 * @param {Object} data
 * @param {string} userId - Actor user ID for audit
 */
async function updateUnit(unitId, data, userId) {
  const unit = await getUnitById(unitId);

  // Check if unit is already used in historical gold purchases
  const purchaseCount = await GoldPurchase.count({
    where: { measurement_unit_id: unitId },
  });

  if (data.code && data.code.trim().toLowerCase() !== unit.code.toLowerCase()) {
    if (purchaseCount > 0) {
      const error = new Error("Cannot change unit code for a unit with recorded purchase history.");
      error.status = 400;
      throw error;
    }
    const duplicate = await GoldMeasurementUnit.findOne({
      where: {
        code: data.code.trim().toLowerCase(),
        unit_id: { [Op.ne]: unitId },
      },
    });
    if (duplicate) {
      const error = new Error(`Unit code '${data.code}' is already registered.`);
      error.status = 409;
      throw error;
    }
    unit.code = data.code.trim().toLowerCase();
  }

  if (data.conversion_factor !== undefined) {
    const factor = parseFloat(data.conversion_factor);
    if (isNaN(factor) || factor <= 0) {
      const error = new Error("Conversion factor must be a positive decimal number.");
      error.status = 400;
      throw error;
    }
    // Prevent unsafe modification of conversion factor if unit has recorded transactions
    if (purchaseCount > 0 && Math.abs(parseFloat(unit.conversion_factor) - factor) > 0.000001) {
      const error = new Error("Cannot change conversion factor for a measurement unit with recorded gold purchases.");
      error.status = 400;
      throw error;
    }
    unit.conversion_factor = factor;
  }

  if (data.name) {
    const duplicate = await GoldMeasurementUnit.findOne({
      where: {
        name: data.name.trim(),
        unit_id: { [Op.ne]: unitId },
      },
    });
    if (duplicate) {
      const error = new Error(`Unit name '${data.name}' is already in use.`);
      error.status = 409;
      throw error;
    }
    unit.name = data.name.trim();
  }

  if (data.symbol) unit.symbol = data.symbol.trim();
  if (data.description !== undefined) unit.description = data.description ? data.description.trim() : null;

  const previousValues = unit.toJSON();
  await unit.save();

  if (userId) {
    await SystemAuditLog.create({
      module: "GOLD_UNITS",
      action: "UPDATE",
      entity_id: unit.unit_id,
      entity_label: `${unit.name} (${unit.code})`,
      summary: `Updated gold measurement unit ${unit.name}`,
      previous_values: previousValues,
      new_values: unit.toJSON(),
      changed_by: userId,
    }).catch((err) => console.error("Audit log error:", err.message));
  }

  return createdWithCategory || unit;
}

/**
 * Toggle unit active status (activate / deactivate).
 * @param {string} unitId
 * @param {boolean} isActive
 * @param {string} userId
 */
async function toggleUnitStatus(unitId, isActive, userId) {
  const unit = await getUnitById(unitId);

  if (unit.is_canonical_base && !isActive) {
    const error = new Error("The canonical base unit cannot be deactivated.");
    error.status = 400;
    throw error;
  }

  const previousValues = unit.toJSON();
  unit.is_active = isActive;
  await unit.save();

  if (userId) {
    await SystemAuditLog.create({
      module: "GOLD_UNITS",
      action: isActive ? "ACTIVATE" : "DEACTIVATE",
      entity_id: unit.unit_id,
      entity_label: `${unit.name} (${unit.code})`,
      summary: `${isActive ? "Activated" : "Deactivated"} gold measurement unit ${unit.name}`,
      previous_values: previousValues,
      new_values: unit.toJSON(),
      changed_by: userId,
    }).catch((err) => console.error("Audit log error:", err.message));
  }

  return createdWithCategory || unit;
}

module.exports = {
  listCategories,
  createCategory,
  updateCategory,
  listUnits,
  getUnitById,
  createUnit,
  updateUnit,
  toggleUnitStatus,
};
