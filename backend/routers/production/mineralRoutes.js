"use strict";

const express = require("express");
const router = express.Router();
const { authenticateToken, checkAnyPermission } = require("../../middlewares/authMiddleware");
const mineralService = require("../../services/production/mineralService");

const readAccess = checkAnyPermission([
  { resource: "minerals", action: "read" },
  { resource: "minerals", action: "manage" },
  { resource: "company_licenses", action: "read" },
  { resource: "company_licenses", action: "manage" },
  { resource: "companies", action: "read" },
  { resource: "companies", action: "manage" },
  { resource: "company_production", action: "read" },
]);
const writeAccess = checkAnyPermission([
  { resource: "minerals", action: "create" },
  { resource: "minerals", action: "update" },
  { resource: "minerals", action: "delete" },
  { resource: "minerals", action: "manage" },
  { resource: "company_licenses", action: "manage" },
  { resource: "license_types", action: "manage" },
]);

const handle = (fn) => async (req, res) => {
  try {
    const result = await fn(req);
    return res.status(result?.status || 200).json({ success: true, ...(result?.body || {}) });
  } catch (error) {
    if (!error.status) console.error("minerals error:", error);
    return res.status(error.status || 500).json({ success: false, message: error.message });
  }
};

router.use(authenticateToken);

router.get(
  "/",
  readAccess,
  handle(async (req) => ({ body: { data: await mineralService.listMinerals(req.query) } }))
);
router.post(
  "/",
  writeAccess,
  handle(async (req) => ({
    status: 201,
    body: { message: "Mineral created.", data: await mineralService.createMineral(req.body, req.user?.user_id) },
  }))
);
router.put(
  "/:id",
  writeAccess,
  handle(async (req) => ({
    body: { message: "Mineral updated.", data: await mineralService.updateMineral(req.params.id, req.body) },
  }))
);
router.delete(
  "/:id",
  writeAccess,
  handle(async (req) => {
    await mineralService.deleteMineral(req.params.id);
    return { body: { message: "Mineral deleted." } };
  })
);

module.exports = router;
