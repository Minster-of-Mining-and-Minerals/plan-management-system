

const { User, Role, UserRoles, GovernmentStructure } = require("../../models");
const { v4: uuidv4 } = require("uuid");
const {
  assertRoleAssignable,
  assertRegionalRoleAssignable,
  assertUserInStructure,
  assertRegionalUserManageable,
  sendScopeError,
} = require("../../utils/structureScopeUtils");

async function loadGovernmentStructureIndex() {
  return GovernmentStructure.findAll({
    attributes: ["government_structure_id", "parent_id"],
  });
}

const assignRolesToUser = async (req, res) => {
  try {
    const { user_id, role_ids, assigned_by } = req.body;

    const user = await User.findByPk(user_id);
    if (!user) {
      return res.status(404).json({ message: "User not found." });
    }

    const roles = await Role.findAll({ where: { role_id: role_ids, is_active: true } });
    if (roles.length !== role_ids.length) {
      return res.status(400).json({
        message: "Some of the provided role IDs are invalid.",
      });
    }

    if (user.region_id) {
      try {
        assertRegionalUserManageable(user, req, "assign_role");
      } catch (error) {
        return sendScopeError(res, error);
      }

      for (const role of roles) {
        try {
          assertRegionalRoleAssignable(role, req, user.region_id);
        } catch (error) {
          return sendScopeError(res, error);
        }
      }
    } else {
      try {
        const structureIndex = await loadGovernmentStructureIndex();
        assertUserInStructure(user, user.government_structure_id, req, structureIndex);
      } catch (error) {
        return sendScopeError(res, error);
      }

      for (const role of roles) {
        try {
          assertRoleAssignable(role, user.government_structure_id, req);
        } catch (error) {
          return sendScopeError(res, error);
        }
      }
    }

    const assignments = roles.map((role) =>
      UserRoles.create({
        user_role_id: uuidv4(),
        user_id: user.user_id,
        role_id: role.role_id,
        assigned_by: assigned_by || req.user?.user_id || null,
        assigned_at: new Date(),
        is_active: true,
      })
    );

    await Promise.all(assignments);

    const userWithRoles = await User.findOne({
      where: { user_id: user.user_id },
      include: {
        model: Role,
        as: "roles",
        through: { attributes: ["assigned_at", "assigned_by", "is_active"] },
      },
    });

    try {
      const { reconcilePendingReports } = require("../../services/shortTermReportApprovalService");
      reconcilePendingReports({ sectorId: user.government_structure_id || null }).catch((err) =>
        console.error("Short-term gate reconciliation after assignRolesToUser failed:", err.message)
      );
    } catch (_) {}

    return res.status(200).json({
      message: "Roles assigned successfully.",
      data: userWithRoles,
    });
  } catch (error) {
    console.error(error);
    return res.status(500).json({
      message: "Internal server error.",
      error: error.message,
    });
  }
};

const removeRoleFromUser = async (req, res) => {
  try {
    const { user_id, role_id } = req.body;

    const user = await User.findByPk(user_id);
    if (!user) {
      return res.status(404).json({ message: "User not found." });
    }

    if (user.region_id) {
      try {
        assertRegionalUserManageable(user, req, "assign_role");
      } catch (error) {
        return sendScopeError(res, error);
      }
    } else {
      try {
        const structureIndex = await loadGovernmentStructureIndex();
        assertUserInStructure(user, user.government_structure_id, req, structureIndex);
      } catch (error) {
        return sendScopeError(res, error);
      }
    }

    const assignment = await UserRoles.findOne({
      where: { user_id, role_id, is_active: true },
    });

    if (!assignment) {
      return res.status(404).json({ message: "Role not assigned to user." });
    }

    assignment.is_active = false;
    await assignment.save();

    try {
      const { reconcilePendingReports } = require("../../services/shortTermReportApprovalService");
      reconcilePendingReports({ sectorId: user.government_structure_id || null }).catch((err) =>
        console.error("Short-term gate reconciliation after removeRoleFromUser failed:", err.message)
      );
    } catch (_) {}

    return res.status(200).json({ message: "Role removed from user successfully." });
  } catch (error) {
    console.error(error);
    return res.status(500).json({ message: "Internal server error.", error: error.message });
  }
};

module.exports = {
  assignRolesToUser,
  removeRoleFromUser,
};
