"use strict";

const express = require("express");
const router = express.Router();
const {
  getSessionMetrics,
  getSessions,
  terminateSessionAdmin,
  terminateUserSessionsAdmin,
  getDeviceRestrictions,
  createDeviceRestriction,
  deleteDeviceRestriction,
  getIpRestrictions,
  createIpRestriction,
  deleteIpRestriction,
  getSessionSecurityLogs,
} = require("../../controllers/admin/sessionAdminController");
const {
  authenticateToken,
  checkPermission,
} = require("../../middlewares/authMiddleware");

const { hasCompanySupport, isSuperAdminReq } = require("../../utils/companyManagers");

router.use(authenticateToken);

/**
 * Company managers (company_support) may list one company's sessions
 * (?company_id=...) and end sessions of company users, without the general
 * user_session permissions.
 */
function companySupportList(fallback) {
  return (req, res, next) => {
    if (req.query.company_id && !isSuperAdminReq(req) && hasCompanySupport(req, "read")) {
      req.user.company_support_company_id = String(req.query.company_id);
      return next();
    }
    return fallback(req, res, next);
  };
}

function companySupportTerminate(fallback) {
  return async (req, res, next) => {
    try {
      if (!isSuperAdminReq(req) && hasCompanySupport(req, "manage")) {
        const { UserSession } = require("../../models");
        const session = await UserSession.findByPk(req.params.sessionId, { attributes: ["session_id", "domain"] });
        if (session && session.domain === "company") {
          req.user.company_support_session = true;
          return next();
        }
      }
      return fallback(req, res, next);
    } catch (error) {
      return res.status(500).json({ success: false, message: error.message });
    }
  };
}

// Session metrics
router.get("/metrics", companySupportList(checkPermission("USER_SESSION", "VIEW")), getSessionMetrics);

// Sessions table
router.get("/", companySupportList(checkPermission("USER_SESSION", "VIEW")), getSessions);

// Terminate individual session
router.post(
  "/:sessionId/terminate",
  companySupportTerminate(checkPermission("USER_SESSION", "TERMINATE")),
  terminateSessionAdmin
);

// Terminate all sessions for a user
router.post(
  "/user/:userId/terminate-all",
  checkPermission("USER_SESSION", "TERMINATE_ALL"),
  terminateUserSessionsAdmin
);

// Device restrictions
router.get(
  "/devices",
  companySupportList(checkPermission("USER_SESSION", "VIEW")),
  getDeviceRestrictions
);
router.post(
  "/devices",
  checkPermission("USER_SESSION", "RESTRICT_DEVICE"),
  createDeviceRestriction
);
router.delete(
  "/devices/:restrictionId",
  checkPermission("USER_SESSION", "UNRESTRICT_DEVICE"),
  deleteDeviceRestriction
);

// IP restrictions
router.get(
  "/ips",
  companySupportList(checkPermission("USER_SESSION", "VIEW")),
  getIpRestrictions
);
router.post(
  "/ips",
  checkPermission("USER_SESSION", "RESTRICT_IP"),
  createIpRestriction
);
router.delete(
  "/ips/:restrictionId",
  checkPermission("USER_SESSION", "UNRESTRICT_IP"),
  deleteIpRestriction
);

// Security audit logs
router.get(
  "/logs",
  companySupportList(checkPermission("USER_SESSION", "VIEW_AUDIT")),
  getSessionSecurityLogs
);

module.exports = router;

