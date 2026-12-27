"use strict";

const express = require("express");
const router = express.Router();
const regionalBrandingController = require("../../controllers/config/regionalBrandingController");
const { authenticateToken, checkAnyPermission } = require("../../middlewares/authMiddleware");

// Public route to get regional branding by region_id or code
router.get("/public", regionalBrandingController.getPublicRegionalBranding);

router.use(authenticateToken);

router.get(
  "/",
  checkAnyPermission([
    { resource: "REGIONAL_BRANDING", action: "READ" },
    { resource: "REGIONAL_BRANDING", action: "MANAGE" },
    { resource: "REGIONS", action: "READ" },
    { resource: "REGIONS", action: "MANAGE" },
    { resource: "SETTINGS", action: "READ" },
  ]),
  regionalBrandingController.getRegionalBranding
);

router.put(
  "/",
  checkAnyPermission([
    { resource: "REGIONAL_BRANDING", action: "UPDATE" },
    { resource: "REGIONAL_BRANDING", action: "MANAGE" },
    { resource: "REGIONS", action: "MANAGE" },
    { resource: "SETTINGS", action: "UPDATE" },
  ]),
  regionalBrandingController.updateRegionalBranding
);

module.exports = router;
