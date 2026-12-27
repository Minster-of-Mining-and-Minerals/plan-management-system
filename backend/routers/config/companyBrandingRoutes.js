"use strict";

const express = require("express");
const router = express.Router();
const companyBrandingController = require("../../controllers/config/companyBrandingController");
const { authenticateToken, checkAnyPermission } = require("../../middlewares/authMiddleware");

// Public route to get company branding by company_id or code
router.get("/public", companyBrandingController.getPublicCompanyBranding);

router.use(authenticateToken);

router.get("/resolve", companyBrandingController.getCompanyBranding);

router.get(
  "/",
  checkAnyPermission([
    { resource: "COMPANY_BRANDING", action: "READ" },
    { resource: "COMPANY_BRANDING", action: "MANAGE" },
    { resource: "COMPANIES", action: "READ" },
    { resource: "COMPANIES", action: "MANAGE" },
    { resource: "SETTINGS", action: "READ" },
  ]),
  companyBrandingController.getCompanyBranding
);

router.put(
  "/",
  checkAnyPermission([
    { resource: "COMPANY_BRANDING", action: "UPDATE" },
    { resource: "COMPANY_BRANDING", action: "MANAGE" },
    { resource: "COMPANIES", action: "MANAGE" },
    { resource: "SETTINGS", action: "UPDATE" },
  ]),
  companyBrandingController.updateCompanyBranding
);

module.exports = router;
