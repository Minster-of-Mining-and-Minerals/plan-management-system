"use strict";

const express = require("express");
const router = express.Router();
const { authenticateToken, checkAnyPermission } = require("../../middlewares/authMiddleware");
const mineralCategoryService = require("../../services/production/mineralCategoryService");

const readAccess = checkAnyPermission([
  { resource: "mineral_categories", action: "read" },
  { resource: "mineral_categories", action: "manage" },
  { resource: "minerals", action: "read" },
  { resource: "minerals", action: "manage" },
  { resource: "company_licenses", action: "read" },
  { resource: "company_licenses", action: "manage" },
  { resource: "companies", action: "read" },
  { resource: "companies", action: "manage" },
]);

const createAccess = checkAnyPermission([
  { resource: "mineral_categories", action: "create" },
  { resource: "mineral_categories", action: "manage" },
]);

const updateAccess = checkAnyPermission([
  { resource: "mineral_categories", action: "update" },
  { resource: "mineral_categories", action: "manage" },
]);

const deleteAccess = checkAnyPermission([
  { resource: "mineral_categories", action: "delete" },
  { resource: "mineral_categories", action: "manage" },
]);

const handle = (fn) => async (req, res) => {
  try {
    const result = await fn(req);
    return res.status(result?.status || 200).json({ success: true, ...(result?.body || {}) });
  } catch (error) {
    if (!error.status) console.error("mineral-categories error:", error);
    return res.status(error.status || 500).json({ success: false, message: error.message });
  }
};

router.use(authenticateToken);

router.get(
  "/",
  readAccess,
  handle(async (req) => ({ body: { data: await mineralCategoryService.listCategories(req.query) } }))
);
router.post(
  "/",
  createAccess,
  handle(async (req) => ({
    status: 201,
    body: {
      message: "Mineral category created.",
      data: await mineralCategoryService.createCategory(req.body, req.user?.user_id),
    },
  }))
);
router.put(
  "/:id",
  updateAccess,
  handle(async (req) => ({
    body: {
      message: "Mineral category updated.",
      data: await mineralCategoryService.updateCategory(req.params.id, req.body),
    },
  }))
);
router.delete(
  "/:id",
  deleteAccess,
  handle(async (req) => {
    await mineralCategoryService.deleteCategory(req.params.id);
    return { body: { message: "Mineral category deleted." } };
  })
);

module.exports = router;
