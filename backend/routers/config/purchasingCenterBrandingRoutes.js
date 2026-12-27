"use strict";

const express = require("express");
const router = express.Router();
const purchasingCenterBrandingController = require("../../controllers/config/purchasingCenterBrandingController");
const { authenticateToken, checkAnyPermission } = require("../../middlewares/authMiddleware");

// Public route to get purchasing center branding by purchasing_center_id or code
router.get("/public", purchasingCenterBrandingController.getPublicPurchasingCenterBranding);

router.use(authenticateToken);

router.get(
  "/",
  checkAnyPermission([
    { resource: "PURCHASING_CENTER_BRANDING", action: "READ" },
    { resource: "PURCHASING_CENTER_BRANDING", action: "MANAGE" },
    { resource: "PURCHASING_CENTERS", action: "READ" },
    { resource: "PURCHASING_CENTERS", action: "MANAGE" },
    { resource: "SETTINGS", action: "READ" },
  ]),
  purchasingCenterBrandingController.getPurchasingCenterBranding
);

router.put(
  "/",
  checkAnyPermission([
    { resource: "PURCHASING_CENTER_BRANDING", action: "UPDATE" },
    { resource: "PURCHASING_CENTER_BRANDING", action: "MANAGE" },
    { resource: "PURCHASING_CENTERS", action: "MANAGE" },
    { resource: "SETTINGS", action: "UPDATE" },
  ]),
  purchasingCenterBrandingController.updatePurchasingCenterBranding
);

module.exports = router;
