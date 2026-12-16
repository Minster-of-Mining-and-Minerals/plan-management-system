"use strict";

const express = require("express");
const router = express.Router();

const { authenticateToken } = require("../../middlewares/authMiddleware");
const { hasCompanySupport, isSuperAdminReq } = require("../../utils/companyManagers");
const {
  listCompanyManagers,
  searchCandidates,
  addCompanyManagers,
  removeCompanyManager,
  listSupportActivity,
} = require("../../controllers/user/companyManagerController");

router.use(authenticateToken);

const requireSupportRead = (req, res, next) =>
  hasCompanySupport(req, "read")
    ? next()
    : res.status(403).json({ success: false, message: "Access denied: company managers only." });

const requireSuperAdmin = (req, res, next) =>
  isSuperAdminReq(req)
    ? next()
    : res.status(403).json({ success: false, message: "Only Super Admin can add or remove company managers." });

router.get("/", requireSupportRead, listCompanyManagers);
router.get("/activity", requireSupportRead, listSupportActivity);
router.get("/candidates", requireSuperAdmin, searchCandidates);
router.post("/", requireSuperAdmin, addCompanyManagers);
router.delete("/:userId", requireSuperAdmin, removeCompanyManager);

module.exports = router;
