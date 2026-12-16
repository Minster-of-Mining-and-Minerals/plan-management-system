"use strict";

const express = require("express");
const router = express.Router();

const { authenticateToken } = require("../../middlewares/authMiddleware");

const {
    validateCreatePermissionGroup,
    validateUpdatePermissionGroup,
    validateAddPermissions,
    validateRemovePermission,
    validateAddUsers,
    validateRemoveUser,
    validateAddStructures,
    validateRemoveStructure,
    validateAddDepartments,
    validateRemoveDepartment,
} = require("../../validators/user/permissionGroupValidator");

const {
    createPermissionGroup,
    getPermissionGroups,
    getPermissionGroupById,
    updatePermissionGroup,
    deletePermissionGroup,
    addPermissionsToGroup,
    removePermissionFromGroup,
    addUsersToGroup,
    removeUserFromGroup,
    addStructuresToGroup,
    removeStructureFromGroup,
    addDepartmentsToGroup,
    removeDepartmentFromGroup,
} = require("../../controllers/user/permissionGroupController");

const { assertSystemGroupChangeAllowed, isFederalAccount } = require("../../utils/companyManagers");

router.use(authenticateToken);

/**
 * Built-in groups (Company Managers): only Super Admin may change them, nobody may
 * delete them, and only federal accounts can be members.
 */
function guardSystemGroup(operation) {
    return async (req, res, next) => {
        try {
            const groupId = req.params.id || req.body?.permission_group_id;
            const group = await assertSystemGroupChangeAllowed(groupId, req, operation);
            if (group?.system_key && operation === "addUsers") {
                const { User } = require("../../models");
                const ids = Array.isArray(req.body?.user_ids) ? req.body.user_ids : [];
                const users = await User.findAll({
                    where: { user_id: ids },
                    attributes: ["user_id", "full_name", "company_id", "region_id", "purchasing_center_id"],
                });
                const notFederal = users.filter((u) => !isFederalAccount(u));
                if (notFederal.length) {
                    return res.status(400).json({
                        success: false,
                        message: `Only federal accounts can be added to "${group.name}": ${notFederal
                            .map((u) => u.full_name)
                            .join(", ")}.`,
                    });
                }
            }
            return next();
        } catch (error) {
            return res.status(error.status || 500).json({ success: false, message: error.message });
        }
    };
}

/**
 * @swagger
 * tags:
 *   name: PermissionGroups
 *   description: Manage permission groups and assignments
 */

/**
 * =================== CRUD ===================
 */
router.post("/", validateCreatePermissionGroup, createPermissionGroup);

router.get("/", getPermissionGroups);

router.get("/:id", getPermissionGroupById);

router.put("/:id", validateUpdatePermissionGroup, guardSystemGroup("update"), updatePermissionGroup);

router.delete("/:id", guardSystemGroup("delete"), deletePermissionGroup);

/**
 * =================== PERMISSIONS ===================
 */
router.post(
    "/add-permissions",
    validateAddPermissions,
    guardSystemGroup("addPermissions"),
    addPermissionsToGroup
);

router.post(
    "/remove-permission",
    validateRemovePermission,
    guardSystemGroup("removePermission"),
    removePermissionFromGroup
);

/**
 * =================== USERS ===================
 */
router.post("/add-users", validateAddUsers, guardSystemGroup("addUsers"), addUsersToGroup);

router.post("/remove-user", validateRemoveUser, guardSystemGroup("removeUser"), removeUserFromGroup);

/**
 * =================== GOVERNMENT STRUCTURES ===================
 */
router.post(
    "/add-structures",
    validateAddStructures,
    guardSystemGroup("addStructures"),
    addStructuresToGroup
);

router.post(
    "/remove-structure",
    validateRemoveStructure,
    guardSystemGroup("removeStructure"),
    removeStructureFromGroup
);

/**
 * =================== DEPARTMENTS (special groups only) ===================
 */
router.post(
    "/add-departments",
    validateAddDepartments,
    guardSystemGroup("addDepartments"),
    addDepartmentsToGroup
);

router.post(
    "/remove-department",
    validateRemoveDepartment,
    guardSystemGroup("removeDepartment"),
    removeDepartmentFromGroup
);

module.exports = router;