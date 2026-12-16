"use strict";

const express = require("express");
const router = express.Router();
const regionController = require("../../controllers/structure/regionController");
const { authenticateToken, checkPermission } = require("../../middlewares/authMiddleware");

// Public listing of active regions (useful for login/branding discovery if needed)
router.get("/public", async (req, res) => {
  try {
    const regionService = require("../../services/regionService");
    const regions = await regionService.listRegions({ is_active: true });
    return res.status(200).json({
      success: true,
      data: regions.map((r) => ({
        region_id: r.region_id,
        name: r.name,
        code: r.code,
        logo_path: r.logo_path,
      })),
    });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
});

const { isSuperAdminActor } = require("../../utils/structureScopeUtils");
const externalStructureController = require("../../controllers/structure/externalStructureController");

// Authorization middleware: regional users can access their assigned region; federal users require REGIONS:READ
const authorizeRegionRead = (req, res, next) => {
  if (isSuperAdminActor(req)) {
    return next();
  }

  if (req.user?.is_regional) {
    if (req.user.region_id && req.user.region_id === req.params.id) {
      return next();
    }
    // Read-only drill-down into zones / woredas below the user's unit
    if ((req.user.descendant_region_ids || []).includes(req.params.id)) {
      return next();
    }
    return res.status(403).json({
      success: false,
      message: "Access denied. Cannot access a different region's details.",
    });
  }

  if (req.user?.is_company || req.user?.is_purchasing_center) {
    return res.status(403).json({
      success: false,
      message: "Access denied: non-regional domain users cannot access regional resources.",
    });
  }

  return checkPermission("REGIONS", "READ")(req, res, next);
};

// Authorization middleware: regional users can list regions (scoped to own region by controller); federal users require REGIONS:READ
const authorizeRegionList = (req, res, next) => {
  if (isSuperAdminActor(req)) {
    return next();
  }

  if (req.user?.is_regional) {
    return next();
  }

  if (req.user?.is_company || req.user?.is_purchasing_center) {
    return res.status(403).json({
      success: false,
      message: "Access denied: non-regional domain users cannot access regional resources.",
    });
  }

  return checkPermission("REGIONS", "READ")(req, res, next);
};

router.use(authenticateToken);

router.get(
  "/",
  authorizeRegionList,
  regionController.listRegions
);

// Federal: merged tree of every region with its zones and woredas (read-only)
router.get(
  "/external-structure/federal-tree",
  externalStructureController.getFederalTree
);

router.get(
  "/:id",
  authorizeRegionRead,
  regionController.getRegionById
);

// External structure (zones / woredas) of a unit
router.get(
  "/:id/external-structure",
  authorizeRegionRead,
  externalStructureController.getTree
);
router.put(
  "/:id/structure-preferences",
  externalStructureController.updateStructurePreferences
);
router.post(
  "/:id/external-structure",
  externalStructureController.createChildUnit
);
router.put(
  "/:id/external-structure/:unitId",
  externalStructureController.updateChildUnit
);
router.patch(
  "/:id/external-structure/:unitId/status",
  externalStructureController.setChildUnitStatus
);
router.delete(
  "/:id/external-structure/:unitId",
  externalStructureController.deleteChildUnit
);

router.post(
  "/",
  checkPermission("REGIONS", "CREATE"),
  regionController.createRegion
);

router.put(
  "/:id",
  checkPermission("REGIONS", "UPDATE"),
  regionController.updateRegion
);

router.patch(
  "/:id/status",
  checkPermission("REGIONS", "UPDATE"),
  regionController.toggleRegionActiveStatus
);

router.delete(
  "/:id",
  checkPermission("REGIONS", "DELETE"),
  regionController.deleteRegion
);

module.exports = router;
