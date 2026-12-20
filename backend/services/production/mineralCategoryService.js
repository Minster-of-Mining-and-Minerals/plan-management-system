"use strict";

const { Op } = require("sequelize");
const { MineralCategory, Mineral, sequelize } = require("../../models");

function httpError(status, message) {
  const err = new Error(message);
  err.status = status;
  return err;
}

const toCode = (name) =>
  "MCAT-" +
  String(name)
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, "-")
    .replace(/^-|-$/g, "");

async function listCategories(query = {}) {
  const where = {};
  if (query.is_active !== undefined && query.is_active !== "") {
    where.is_active = query.is_active === true || query.is_active === "true";
  }
  if (query.search) {
    const s = `%${String(query.search).trim()}%`;
    where[Op.or] = [{ name: { [Op.iLike]: s } }, { code: { [Op.iLike]: s } }];
  }
  const categories = await MineralCategory.findAll({
    where,
    order: [["name", "ASC"]],
  });
  const counts = await Mineral.findAll({
    attributes: ["mineral_category_id", [sequelize.fn("COUNT", sequelize.col("mineral_id")), "count"]],
    where: { mineral_category_id: { [Op.ne]: null } },
    group: ["mineral_category_id"],
    raw: true,
  });
  const countMap = Object.fromEntries(counts.map((c) => [c.mineral_category_id, Number(c.count)]));
  return categories.map((c) => ({ ...c.toJSON(), mineral_count: countMap[c.mineral_category_id] || 0 }));
}

async function assertUnique(name, code, exceptId) {
  const clash = await MineralCategory.findOne({
    where: {
      [Op.and]: [
        exceptId ? { mineral_category_id: { [Op.ne]: exceptId } } : {},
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
        ? `A mineral category named "${clash.name}" already exists.`
        : `The code "${code}" is already used by "${clash.name}".`
    );
  }
}

async function createCategory(data, userId) {
  const name = String(data.name || "").trim();
  if (!name) throw httpError(400, "Category name is required.");
  const code = (String(data.code || "").trim() || toCode(name)).toUpperCase();
  await assertUnique(name, code);
  return MineralCategory.create({
    name,
    code,
    description: data.description ? String(data.description).trim() : null,
    is_active: data.is_active === undefined ? true : Boolean(data.is_active),
    created_by: userId || null,
  });
}

async function updateCategory(categoryId, data) {
  const cat = await MineralCategory.findByPk(categoryId);
  if (!cat) throw httpError(404, "Mineral category not found.");
  const name = data.name !== undefined ? String(data.name).trim() : cat.name;
  const code = (data.code !== undefined && String(data.code).trim() ? String(data.code).trim() : cat.code).toUpperCase();
  if (!name) throw httpError(400, "Category name is required.");
  await assertUnique(name, code, categoryId);

  return sequelize.transaction(async (transaction) => {
    const renamed = name !== cat.name;
    await cat.update(
      {
        name,
        code,
        description:
          data.description !== undefined ? (data.description ? String(data.description).trim() : null) : cat.description,
        is_active: data.is_active !== undefined ? Boolean(data.is_active) : cat.is_active,
      },
      { transaction }
    );
    if (renamed) {
      await Mineral.update({ category: name }, { where: { mineral_category_id: categoryId }, transaction });
    }
    return cat;
  });
}

async function deleteCategory(categoryId) {
  const cat = await MineralCategory.findByPk(categoryId);
  if (!cat) throw httpError(404, "Mineral category not found.");
  const used = await Mineral.count({ where: { mineral_category_id: categoryId } });
  if (used) {
    throw httpError(400, `"${cat.name}" is used by ${used} mineral(s). Deactivate it instead.`);
  }
  await cat.destroy();
}

module.exports = {
  listCategories,
  createCategory,
  updateCategory,
  deleteCategory,
};
