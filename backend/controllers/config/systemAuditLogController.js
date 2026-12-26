"use strict";

const { Op } = require("sequelize");
const { SystemAuditLog, User } = require("../../models");
const { MODULE_LABELS } = require("../../services/auditLogService");
const {
  isSuperAdminActor,
  loadGovernmentStructureIndex,
  buildVisibleGovernmentStructureIdSet,
} = require("../../utils/structureScopeUtils");

async function resolveAuditLogUserWhere(req, query = {}) {
  if (isSuperAdminActor(req)) {
    const portal = query.portal;
    const entityId = query.entity_id;
    if (portal === "federal") {
      return { region_id: null, company_id: null, purchasing_center_id: null, gcl_producer_id: null };
    }
    if (portal === "company") {
      return { company_id: entityId || { [Op.ne]: null } };
    }
    if (portal === "regional" || portal === "zone" || portal === "woreda") {
      return { region_id: entityId || { [Op.ne]: null } };
    }
    if (portal === "purchasing_center") {
      return { purchasing_center_id: entityId || { [Op.ne]: null } };
    }
    if (portal === "gcl_producer") {
      return { gcl_producer_id: entityId || { [Op.ne]: null } };
    }
    return null;
  }
  if (req.user?.is_regional && req.user?.region_id) {
    // Strict exact unit isolation: Region sees only Region, Zone sees only Zone, Woreda sees only Woreda
    return { region_id: req.user.region_id };
  }
  if (req.user?.is_company && req.user?.company_id) {
    return { company_id: req.user.company_id };
  }
  if (req.user?.is_purchasing_center && req.user?.purchasing_center_id) {
    return { purchasing_center_id: req.user.purchasing_center_id };
  }
  if (req.user?.is_gcl_producer && req.user?.gcl_producer_id) {
    return { gcl_producer_id: req.user.gcl_producer_id };
  }
  const perms = new Set(
    (req.user?.permissions || []).map((p) => String(p).toUpperCase())
  );
  if (
    query.portal === "company" &&
    query.entity_id &&
    (perms.has("COMPANY_AUDIT_LOGS:READ") || perms.has("COMPANY_SUPPORT:READ"))
  ) {
    return { company_id: query.entity_id };
  }
  if (req.user?.government_structure_id) {
    const structureIndex = await loadGovernmentStructureIndex();
    const visibleIds = [
      ...buildVisibleGovernmentStructureIdSet(
        structureIndex,
        req.user.government_structure_id
      ),
    ];
    return {
      government_structure_id: { [Op.in]: visibleIds },
      region_id: null,
      company_id: null,
      purchasing_center_id: null,
      gcl_producer_id: null,
    };
  }
  return { user_id: req.user?.user_id || null };
}

const getSystemAuditLogs = async (req, res) => {
  try {
    const query = req.validatedQuery ?? req.query;
    const page = Math.max(parseInt(query.page, 10) || 1, 1);
    const limit = Math.min(Math.max(parseInt(query.limit, 10) || 10, 1), 100);
    const offset = (page - 1) * limit;
    const { module, action, search } = query;

    const where = {};

    if (module) where.module = module;
    if (action) where.action = action;

    const scopedUserWhere = await resolveAuditLogUserWhere(req, query);
    const include = [
      {
        model: User,
        as: "changedByUser",
        attributes: ["user_id", "full_name", "email", "government_structure_id"],
        required: Boolean(scopedUserWhere),
        ...(scopedUserWhere ? { where: scopedUserWhere } : {}),
      },
    ];

    if (search) {
      where[Op.or] = [
        { summary: { [Op.iLike]: `%${search}%` } },
        { entity_label: { [Op.iLike]: `%${search}%` } },
        { module: { [Op.iLike]: `%${search}%` } },
        { "$changedByUser.full_name$": { [Op.iLike]: `%${search}%` } },
        { "$changedByUser.email$": { [Op.iLike]: `%${search}%` } },
      ];
    }

    const { count, rows } = await SystemAuditLog.findAndCountAll({
      where,
      include,
      order: [["created_at", "DESC"]],
      limit,
      offset,
      distinct: true,
    });

    const data = rows.map((row) => {
      const plain = row.get({ plain: true });
      return {
        ...plain,
        module_label: MODULE_LABELS[plain.module] || plain.module,
      };
    });

    return res.json({
      success: true,
      data,
      meta: {
        page,
        limit,
        total: count,
        totalPages: Math.ceil(count / limit) || 1,
      },
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

const getSystemAuditLogById = async (req, res) => {
  try {
    const log = await SystemAuditLog.findByPk(req.params.id, {
      include: [
        {
          model: User,
          as: "changedByUser",
          attributes: ["user_id", "full_name", "email", "government_structure_id", "region_id", "company_id", "purchasing_center_id", "gcl_producer_id"],
        },
      ],
    });

    if (!log) {
      return res.status(404).json({ success: false, message: "Audit log not found" });
    }

    if (!isSuperAdminActor(req)) {
      const actor = log.changedByUser;
      let allowed = false;
      if (req.user?.government_structure_id && actor?.government_structure_id) {
        const structureIndex = await loadGovernmentStructureIndex();
        const visibleIds = buildVisibleGovernmentStructureIdSet(
          structureIndex,
          req.user.government_structure_id
        );
        allowed = visibleIds.has(actor.government_structure_id);
      } else if (req.user?.region_id && actor?.region_id) {
        allowed = actor.region_id === req.user.region_id;
      } else if (req.user?.company_id && actor?.company_id === req.user.company_id) {
        allowed = true;
      } else if (
        req.user?.purchasing_center_id &&
        actor?.purchasing_center_id === req.user.purchasing_center_id
      ) {
        allowed = true;
      } else if (
        req.user?.gcl_producer_id &&
        actor?.gcl_producer_id === req.user.gcl_producer_id
      ) {
        allowed = true;
      } else if (actor?.user_id && actor.user_id === req.user?.user_id) {
        allowed = true;
      }
      if (!allowed) {
        return res.status(403).json({
          success: false,
          message: "Access denied: audit log is outside your scope.",
        });
      }
    }

    const plain = log.get({ plain: true });

    return res.json({
      success: true,
      data: {
        ...plain,
        module_label: MODULE_LABELS[plain.module] || plain.module,
      },
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

module.exports = {
  getSystemAuditLogs,
  getSystemAuditLogById,
};
