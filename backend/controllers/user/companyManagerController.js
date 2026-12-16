"use strict";

/**
 * Company Managers: members of the built-in "Company Managers" permission group.
 * Everyone with company_support:read sees the members; only Super Admin adds or
 * removes them. Also serves the company support activity log.
 */

const { Op } = require("sequelize");
const { v4: uuidv4 } = require("uuid");
const {
  User,
  UserPermissionGroup,
  GovernmentStructure,
  SystemAuditLog,
  Company,
} = require("../../models");
const {
  getCompanyManagersGroup,
  isFederalAccount,
  isSuperAdminReq,
} = require("../../utils/companyManagers");
const { recordSystemAuditLog, getClientIp } = require("../../services/auditLogService");

const USER_ATTRS = ["user_id", "full_name", "email", "is_active", "government_structure_id"];
const STRUCTURE_INCLUDE = {
  model: GovernmentStructure,
  as: "governmentStructure",
  attributes: ["government_structure_id", "name"],
  required: false,
};

function fail(res, status, message) {
  return res.status(status).json({ success: false, message });
}

async function loadGroupOr404(res) {
  const group = await getCompanyManagersGroup({
    attributes: ["permission_group_id", "name", "description", "is_active"],
  });
  if (!group) {
    fail(res, 404, "The Company Managers group has not been set up yet.");
    return null;
  }
  return group;
}

function toMember(u) {
  return {
    user_id: u.user_id,
    full_name: u.full_name,
    email: u.email,
    is_active: u.is_active,
    government_structure: u.governmentStructure
      ? { government_structure_id: u.governmentStructure.government_structure_id, name: u.governmentStructure.name }
      : null,
  };
}

const listCompanyManagers = async (req, res) => {
  try {
    const group = await loadGroupOr404(res);
    if (!group) return;
    const links = await UserPermissionGroup.findAll({
      where: { permission_group_id: group.permission_group_id },
      attributes: ["user_id"],
    });
    const users = links.length
      ? await User.findAll({
          where: { user_id: { [Op.in]: links.map((l) => l.user_id) } },
          attributes: USER_ATTRS,
          include: [STRUCTURE_INCLUDE],
          order: [["full_name", "ASC"]],
        })
      : [];
    return res.json({
      success: true,
      data: {
        group: group.toJSON(),
        members: users.map(toMember),
        can_manage_members: isSuperAdminReq(req),
      },
    });
  } catch (error) {
    console.error("listCompanyManagers error:", error);
    return fail(res, 500, error.message);
  }
};

const searchCandidates = async (req, res) => {
  try {
    const group = await loadGroupOr404(res);
    if (!group) return;
    const search = String(req.query.search || "").trim();
    const memberIds = (
      await UserPermissionGroup.findAll({
        where: { permission_group_id: group.permission_group_id },
        attributes: ["user_id"],
      })
    ).map((l) => l.user_id);

    const where = {
      company_id: null,
      region_id: null,
      purchasing_center_id: null,
      is_active: true,
      ...(memberIds.length ? { user_id: { [Op.notIn]: memberIds } } : {}),
    };
    if (search) {
      where[Op.or] = [
        { full_name: { [Op.iLike]: `%${search}%` } },
        { email: { [Op.iLike]: `%${search}%` } },
      ];
    }
    const users = await User.findAll({
      where,
      attributes: USER_ATTRS,
      include: [STRUCTURE_INCLUDE],
      order: [["full_name", "ASC"]],
      limit: 25,
    });
    return res.json({ success: true, data: users.map(toMember) });
  } catch (error) {
    console.error("searchCandidates error:", error);
    return fail(res, 500, error.message);
  }
};

const addCompanyManagers = async (req, res) => {
  try {
    const group = await loadGroupOr404(res);
    if (!group) return;
    const ids = [...new Set((Array.isArray(req.body?.user_ids) ? req.body.user_ids : []).filter(Boolean))];
    if (!ids.length) return fail(res, 400, "Select at least one user.");

    const users = await User.findAll({
      where: { user_id: { [Op.in]: ids } },
      attributes: ["user_id", "full_name", "company_id", "region_id", "purchasing_center_id"],
    });
    if (users.length !== ids.length) return fail(res, 404, "One or more users were not found.");
    const notFederal = users.filter((u) => !isFederalAccount(u));
    if (notFederal.length) {
      return fail(
        res,
        400,
        `Only federal accounts can be company managers: ${notFederal.map((u) => u.full_name).join(", ")}.`
      );
    }

    const existing = new Set(
      (
        await UserPermissionGroup.findAll({
          where: { permission_group_id: group.permission_group_id, user_id: { [Op.in]: ids } },
          attributes: ["user_id"],
        })
      ).map((l) => l.user_id)
    );
    const toAdd = users.filter((u) => !existing.has(u.user_id));
    if (toAdd.length) {
      await UserPermissionGroup.bulkCreate(
        toAdd.map((u) => ({ id: uuidv4(), user_id: u.user_id, permission_group_id: group.permission_group_id }))
      );
      for (const u of toAdd) {
        await recordSystemAuditLog({
          module: "permission_groups",
          action: "update",
          entityId: group.permission_group_id,
          entityLabel: group.name,
          summary: `Added ${u.full_name} to Company Managers`,
          newValues: { user_id: u.user_id },
          changedBy: req.user.user_id,
          ipAddress: getClientIp(req),
        }).catch(() => {});
      }
    }
    return res.status(201).json({ success: true, message: `${toAdd.length} manager(s) added.`, data: { added: toAdd.length } });
  } catch (error) {
    console.error("addCompanyManagers error:", error);
    return fail(res, 500, error.message);
  }
};

const removeCompanyManager = async (req, res) => {
  try {
    const group = await loadGroupOr404(res);
    if (!group) return;
    const { userId } = req.params;
    const user = await User.findByPk(userId, { attributes: ["user_id", "full_name"] });
    const removed = await UserPermissionGroup.destroy({
      where: { permission_group_id: group.permission_group_id, user_id: userId },
    });
    if (!removed) return fail(res, 404, "This user is not a company manager.");
    await recordSystemAuditLog({
      module: "permission_groups",
      action: "update",
      entityId: group.permission_group_id,
      entityLabel: group.name,
      summary: `Removed ${user ? user.full_name : userId} from Company Managers`,
      previousValues: { user_id: userId },
      changedBy: req.user.user_id,
      ipAddress: getClientIp(req),
    }).catch(() => {});
    return res.json({ success: true, message: "Manager removed." });
  } catch (error) {
    console.error("removeCompanyManager error:", error);
    return fail(res, 500, error.message);
  }
};

const listSupportActivity = async (req, res) => {
  try {
    const page = Math.max(1, parseInt(req.query.page, 10) || 1);
    const limit = Math.min(100, Math.max(1, parseInt(req.query.limit, 10) || 20));
    const where = { module: "company_support" };
    if (req.query.company_id) where.entity_id = req.query.company_id;
    if (req.query.user_id) where.changed_by = req.query.user_id;

    const { rows, count } = await SystemAuditLog.findAndCountAll({
      where,
      include: [{ model: User, as: "changedByUser", attributes: ["user_id", "full_name", "email"], required: false }],
      order: [["created_at", "DESC"]],
      limit,
      offset: (page - 1) * limit,
    });
    const companyIds = [...new Set(rows.map((r) => r.entity_id).filter(Boolean))];
    const companies = companyIds.length
      ? await Company.findAll({ where: { company_id: { [Op.in]: companyIds } }, attributes: ["company_id", "name"], paranoid: false })
      : [];
    const names = new Map(companies.map((c) => [c.company_id, c.name]));
    return res.json({
      success: true,
      data: rows.map((r) => {
        const plain = r.toJSON();
        return {
          id: plain.system_audit_log_id,
          company_id: plain.entity_id,
          company_name: names.get(plain.entity_id) || plain.entity_label || null,
          action: plain.action,
          summary: plain.summary,
          details: plain.new_values,
          ip_address: plain.ip_address,
          created_at: plain.created_at,
          user: plain.changedByUser || null,
        };
      }),
      pagination: { page, limit, total: count, totalPages: Math.ceil(count / limit) },
    });
  } catch (error) {
    console.error("listSupportActivity error:", error);
    return fail(res, 500, error.message);
  }
};

module.exports = {
  listCompanyManagers,
  searchCandidates,
  addCompanyManagers,
  removeCompanyManager,
  listSupportActivity,
};
