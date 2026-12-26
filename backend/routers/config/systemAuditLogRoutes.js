const express = require("express");
const router = express.Router();

const {
  getSystemAuditLogs,
  getSystemAuditLogById,
} = require("../../controllers/config/systemAuditLogController");

const {
  validateListSystemAuditLogs,
  validateIdParam,
} = require("../../validators/config/systemAuditLogValidator");

const { authenticateToken, checkAnyPermission } = require("../../middlewares/authMiddleware");

const AUDIT_READ_PERMS = [
  ["SYSTEM_AUDIT_LOGS", "READ"],
  ["REGIONAL_AUDIT_LOGS", "READ"],
  ["COMPANY_AUDIT_LOGS", "READ"],
  ["PURCHASING_CENTER_AUDIT_LOGS", "READ"],
  ["GCL_AUDIT_LOGS", "READ"],
];

router.use(authenticateToken);

router.get(
  "/",
  checkAnyPermission(AUDIT_READ_PERMS),
  validateListSystemAuditLogs,
  getSystemAuditLogs
);

router.get(
  "/:id",
  checkAnyPermission(AUDIT_READ_PERMS),
  validateIdParam,
  getSystemAuditLogById
);

module.exports = router;
