const db = require("../../models");
const { User, UserCompany, Role, RolePermission, Permission, PermissionGroup, GovernmentStructure, InternalStructure, Region, RegionalStructure, Company, CompanyStructure, PurchasingCenter, GclProducer, GclStructure } = db;
const bcrypt = require("bcrypt");
const jwt = require("jsonwebtoken");
const { normalizeEmail } = require("../../utils/emailUtils");
const { collectUserPermissionKeysUpper } = require("../../utils/userPermissionsUtils");
const { loadDepartmentPermissionGroups } = require("../../utils/specialPermissionGroupUtils");
const { loadUserAccessGraphs, clearUserAccessCache } = require("../../utils/userAccessGraphLoader");
const { Op } = require("sequelize");
const { createSession, terminateSession } = require("../../services/sessionSecurityService");
const { hashToken } = require("../../utils/deviceDetector");
const { recordSystemAuditLog, getClientIp, AUDIT_MODULES } = require("../../services/auditLogService");

async function resolveUserCompanies(user) {
  const memberships = await UserCompany.findAll({
    where: { user_id: user.user_id, is_active: true },
    include: [
      { model: Company, as: "company", where: { is_active: true }, required: true },
      { model: CompanyStructure, as: "companyStructure", required: false },
    ],
    order: [["is_primary", "DESC"], ["created_at", "ASC"]],
  });

  const companies = memberships.map((m) => ({
    company_id: m.company_id,
    company_structure_id: m.company_structure_id || null,
    is_primary: !!m.is_primary,
    company: m.company,
    company_structure: m.companyStructure || null,
  }));

  if (companies.length === 0 && user.company_id && user.company && user.company.is_active) {
    companies.push({
      company_id: user.company_id,
      company_structure_id: user.company_structure_id || null,
      is_primary: true,
      company: user.company,
      company_structure: user.companyStructure || null,
    });
  }
  return companies;
}

const login = async (req, res) => {
  try {
    const { email, password } = req.body;
    const normalizedEmail = normalizeEmail(email);

    const user = await User.unscoped().findOne({
      where: {
        email: { [Op.iLike]: normalizedEmail },
      },
      include: [
        { model: GovernmentStructure, as: "governmentStructure" },
        { model: InternalStructure, as: "internalStructure" },
        { model: Region, as: "region" },
        { model: RegionalStructure, as: "regionalStructure" },
        { model: Company, as: "company" },
        { model: CompanyStructure, as: "companyStructure" },
        { model: PurchasingCenter, as: "purchasingCenter" },
        { model: GclProducer, as: "gclProducer" },
        { model: GclStructure, as: "gclStructure" },
      ],
    });

    if (!user)
      return res.status(401).json({ message: "Invalid email or password" });
    if (!user.is_active) {
      return res.status(403).json({
        success: false,
        message: "User is inactive",
      });
    }

    // Regional account domain check: if user belongs to a region, region must be active
    if (user.region_id) {
      if (!user.region || !user.region.is_active) {
        return res.status(403).json({
          success: false,
          message: "Assigned region is inactive or deleted. Access denied.",
        });
      }
      // Zones / woredas: every unit above must be active too
      const { getAncestors } = require("../../utils/unitHierarchy");
      const ancestors = await getAncestors(user.region_id);
      if (ancestors.some((a) => !a.is_active)) {
        return res.status(403).json({
          success: false,
          message: "The unit above your account is inactive. Access denied.",
        });
      }
    }

    // Company account domain check: user must have at least one active company
    let userCompanies = [];
    if (user.company_id) {
      userCompanies = await resolveUserCompanies(user);
      if (userCompanies.length === 0) {
        return res.status(403).json({
          success: false,
          message: "Assigned company is inactive or deleted. Access denied.",
        });
      }
    }

    // GCL Producer account domain check
    if (user.gcl_producer_id) {
      if (!user.gclProducer || !user.gclProducer.is_active) {
        return res.status(403).json({
          success: false,
          message: "Assigned GCL producer is inactive or deleted. Access denied.",
        });
      }
    }

    // Purchasing center account domain check: if user belongs to a purchasing center, center must be active
    if (user.purchasing_center_id) {
      if (!user.purchasingCenter || !user.purchasingCenter.is_active) {
        return res.status(403).json({
          success: false,
          message: "Assigned purchasing center is inactive or deleted. Access denied.",
        });
      }
    }

    // Compare password
    const isMatch = await bcrypt.compare(password, user.password);
    if (!isMatch)
      return res.status(401).json({ message: "Invalid email or password" });

    // Fresh login: always resolve current roles/permissions.
    clearUserAccessCache(user.user_id);

    // ===== Create User Session & check restrictions =====
    let sessionResult;
    try {
      sessionResult = await createSession({
        user,
        req,
        clientData: req.body.client_data || {},
      });
    } catch (sessionErr) {
      if (sessionErr.code === "IP_RESTRICTED" || sessionErr.code === "DEVICE_RESTRICTED") {
        return res.status(sessionErr.status || 403).json({
          success: false,
          code: sessionErr.code,
          message: sessionErr.message,
        });
      }
      throw sessionErr;
    }

    const requiresCompanySelection = user.company_id ? userCompanies.length > 1 : false;
    const activeCompanyEntry =
      user.company_id && !requiresCompanySelection && userCompanies.length === 1
        ? userCompanies[0]
        : null;

    // ===== Generate JWT Token (lean - includes session_id) =====
    const token = jwt.sign(
      {
        user_id: user.user_id,
        email: user.email,
        session_id: sessionResult ? sessionResult.sessionId : null,
        is_first_logged_in: user.is_first_logged_in,
        ...(activeCompanyEntry ? { active_company_id: activeCompanyEntry.company_id } : {}),
      },
      process.env.JWT_SECRET,
      { expiresIn: process.env.JWT_EXPIRES_IN || "7d" }
    );

    if (sessionResult && sessionResult.session) {
      await sessionResult.session.update({
        session_token_hash: hashToken(token),
      });
    }

    // Update last login
    await User.update(
      { last_login_at: new Date() },
      { where: { user_id: user.user_id } }
    );

    recordSystemAuditLog({
      module: AUDIT_MODULES.USERS,
      action: "login",
      entityId: user.user_id,
      entityLabel: user.full_name || user.email,
      summary: `User signed in: ${user.full_name || user.email}`,
      changedBy: user.user_id,
      ipAddress: getClientIp(req),
    }).catch((err) => {
      console.warn("[WARN] Login audit log failed:", err.message);
    });

    return res.status(200).json({
      success: true,
      message: "Login successful",
      token,
      session_id: sessionResult ? sessionResult.sessionId : null,
      requires_company_selection: requiresCompanySelection,
      companies: userCompanies,
      data: {
        user: {
          user_id: user.user_id,
          full_name: user.full_name,
          email: user.email,
          phone_number: user.phone_number,
          profile_image: user.profile_image,
          is_first_logged_in: user.is_first_logged_in,
          domain: user.purchasing_center_id
            ? "purchasing_center"
            : user.gcl_producer_id
            ? "gcl_producer"
            : user.company_id
            ? "company"
            : user.region_id
            ? "regional"
            : "federal",
          region_id: user.region_id || null,
          regional_structure_id: user.regional_structure_id || null,
          region: user.region || null,
          regional_structure: user.regionalStructure || null,
          company_id: activeCompanyEntry ? activeCompanyEntry.company_id : user.company_id || null,
          company_structure_id: activeCompanyEntry
            ? activeCompanyEntry.company_structure_id
            : user.company_structure_id || null,
          company: activeCompanyEntry ? activeCompanyEntry.company : user.company || null,
          company_structure: activeCompanyEntry
            ? activeCompanyEntry.company_structure
            : user.companyStructure || null,
          companies: userCompanies,
          requires_company_selection: requiresCompanySelection,
          purchasing_center_id: user.purchasing_center_id || null,
          purchasing_center: user.purchasingCenter || null,
          gcl_producer_id: user.gcl_producer_id || null,
          gcl_structure_id: user.gcl_structure_id || null,
          gcl_producer: user.gclProducer || null,
          gcl_structure: user.gclStructure || null,
          government_structure: user.governmentStructure ? user.governmentStructure : [],
          internal_structure: user.internalStructure ? user.internalStructure : [],
        },
      },
    });
  } catch (error) {
    console.error(error);
    res
      .status(500)
      .json({ message: "Internal server error", error: error.message });
  }
};

// Logout
const logout = async (req, res) => {
  try {
    if (req.sessionId && req.user) {
      await terminateSession({
        sessionId: req.sessionId,
        actorUser: req.user,
        reason: "user_logout",
        req,
      }).catch((err) => {
        console.warn("Session logout termination warning:", err.message);
      });
    }
    if (req.user?.user_id) {
      recordSystemAuditLog({
        module: AUDIT_MODULES.USERS,
        action: "logout",
        entityId: req.user.user_id,
        entityLabel: req.user.full_name || req.user.email,
        summary: `User signed out: ${req.user.full_name || req.user.email}`,
        changedBy: req.user.user_id,
        ipAddress: getClientIp(req),
      }).catch((err) => {
        console.warn("[WARN] Logout audit log failed:", err.message);
      });
    }
    res.status(200).json({ success: true, message: "Logout successful" });
  } catch (error) {
    res
      .status(500)
      .json({ message: "Internal server error", error: error.message });
  }
};

// Get current user profile (lean)
const getMe = async (req, res) => {
  try {
    const user = await User.unscoped().findOne({
      where: { user_id: req.user.user_id },
      attributes: [
        "user_id",
        "full_name",
        "email",
        "phone_number",
        "profile_image",
        "is_first_logged_in",
        "government_structure_id",
        "internal_structure_id",
        "region_id",
        "regional_structure_id",
        "company_id",
        "company_structure_id",
        "purchasing_center_id",
        "gcl_producer_id",
        "gcl_structure_id",
      ],
      include: [
        { model: GovernmentStructure, as: "governmentStructure" },
        { model: InternalStructure, as: "internalStructure" },
        { model: Region, as: "region" },
        { model: RegionalStructure, as: "regionalStructure" },
        { model: Company, as: "company" },
        { model: CompanyStructure, as: "companyStructure" },
        { model: PurchasingCenter, as: "purchasingCenter" },
        { model: GclProducer, as: "gclProducer" },
        { model: GclStructure, as: "gclStructure" },
      ],
    });

    if (!user) {
      return res
        .status(404)
        .json({ success: false, message: "User not found" });
    }

    const activeCompanyId = req.user?.company_id || user.company_id || null;
    const userCompanies = user.company_id ? await resolveUserCompanies(user) : [];
    const activeEntry = userCompanies.find((c) => c.company_id === activeCompanyId);

    return res.status(200).json({
      success: true,
      data: {
        user: {
          user_id: user.user_id,
          full_name: user.full_name,
          email: user.email,
          phone_number: user.phone_number,
          profile_image: user.profile_image,
          is_first_logged_in: user.is_first_logged_in,
          domain: user.purchasing_center_id
            ? "purchasing_center"
            : user.gcl_producer_id
            ? "gcl_producer"
            : user.company_id
            ? "company"
            : user.region_id
            ? "regional"
            : "federal",
          region_id: user.region_id || null,
          regional_structure_id: user.regional_structure_id || null,
          region: user.region || null,
          regional_structure: user.regionalStructure || null,
          company_id: activeCompanyId,
          company_structure_id:
            req.user?.company_structure_id ?? activeEntry?.company_structure_id ?? user.company_structure_id ?? null,
          company: activeEntry?.company || user.company || null,
          company_structure: activeEntry?.company_structure || user.companyStructure || null,
          companies: userCompanies,
          purchasing_center_id: user.purchasing_center_id || null,
          purchasing_center: user.purchasingCenter || null,
          gcl_producer_id: user.gcl_producer_id || null,
          gcl_structure_id: user.gcl_structure_id || null,
          gcl_producer: user.gclProducer || null,
          gcl_structure: user.gclStructure || null,
          government_structure: user.governmentStructure ? user.governmentStructure : [],
          internal_structure: user.internalStructure ? user.internalStructure : [],
        },
      },
    });
  } catch (error) {
    console.error(error);
    res
      .status(500)
      .json({ message: "Internal server error", error: error.message });
  }
};

// Get current user's roles and aggregated permissions
const getMyPermissions = async (req, res) => {
  try {
    // Flat, cached loader (avoids the roles x permission-groups join explosion).
    const user = (await loadUserAccessGraphs([req.user.user_id])).get(req.user.user_id);

    if (!user) {
      return res
        .status(404)
        .json({ success: false, message: "User not found" });
    }

    const permissionsSet = new Set(collectUserPermissionKeysUpper(user));

    const isSuperAdmin = user.roles?.some(
      (r) => String(r.name).toLowerCase() === "super admin"
    );

    let allPermissionKeys = Array.from(permissionsSet);
    if (isSuperAdmin) {
      const allSystemPerms = await Permission.findAll({
        attributes: ["resource", "action"],
      });
      const fullSet = new Set(allPermissionKeys);
      for (const p of allSystemPerms) {
        if (p.resource && p.action) {
          fullSet.add(
            `${String(p.resource).trim()}:${String(p.action).trim()}`.toUpperCase()
          );
        }
      }
      allPermissionKeys = Array.from(fullSet);
    }

    return res.status(200).json({
      success: true,
      data: {
        permissions: allPermissionKeys,
        roles: user.roles?.map((r) => r.name) || [],
      },
    });
  } catch (error) {
    console.error(error);
    res
      .status(500)
      .json({ message: "Internal server error", error: error.message });
  }
};

// Switch / select active company workspace for multi-company users
const selectCompany = async (req, res) => {
  try {
    const { company_id } = req.body || {};
    if (!company_id) {
      return res.status(400).json({
        success: false,
        message: "company_id is required.",
      });
    }

    const user = await User.unscoped().findByPk(req.user.user_id, {
      include: [
        { model: Company, as: "company" },
        { model: CompanyStructure, as: "companyStructure" },
      ],
    });

    if (!user || !user.is_active) {
      return res.status(403).json({
        success: false,
        message: "User not found or inactive.",
      });
    }

    if (
      !user.company_id ||
      user.region_id ||
      user.government_structure_id ||
      user.purchasing_center_id ||
      user.gcl_producer_id
    ) {
      return res.status(403).json({
        success: false,
        message: "Company workspace selection is only available for company-domain users.",
      });
    }

    const companies = await resolveUserCompanies(user);
    const selected = companies.find((c) => c.company_id === company_id);
    if (!selected) {
      return res.status(403).json({
        success: false,
        message: "You do not have active access to the selected company.",
      });
    }

    const token = jwt.sign(
      {
        user_id: user.user_id,
        email: user.email,
        session_id: req.sessionId || null,
        is_first_logged_in: user.is_first_logged_in,
        active_company_id: selected.company_id,
      },
      process.env.JWT_SECRET,
      { expiresIn: process.env.JWT_EXPIRES_IN || "7d" }
    );

    if (req.session) {
      await req.session.update({
        session_token_hash: hashToken(token),
      });
    }

    return res.status(200).json({
      success: true,
      message: "Company workspace selected",
      token,
      data: {
        company_id: selected.company_id,
        company_structure_id: selected.company_structure_id,
        company: selected.company,
        company_structure: selected.company_structure,
        companies,
      },
    });
  } catch (error) {
    console.error(error);
    return res.status(500).json({
      success: false,
      message: "Internal server error",
      error: error.message,
    });
  }
};

module.exports = { login, logout, getMe, getMyPermissions, selectCompany };
