const {
  User,
  UserCompany,
  Role,
  UserRoles,
  sequelize,
  GovernmentStructure,
  InternalStructure,
  Region,
  RegionalStructure,
  PermissionGroup,
  Company,
  CompanyStructure,
  PurchasingCenter,
  GclProducer,
  GclStructure,
} = require("../../models");
const { v4: uuidv4, validate: isUuid } = require("uuid");
const { Op } = require("sequelize");
const bcrypt = require("bcrypt");
const { generateRandomPassword } = require("../../utils/password");
const { sendEmail } = require("../../utils/sendEmail");
const { normalizeEmail } = require("../../utils/emailUtils");
const logger = require("../../utils/logger");
const {
  AUDIT_MODULES,
  getClientIp,
  recordSystemAuditLog,
} = require("../../services/auditLogService");
const {
  isSuperAdminActor,
  isRegionalActor,
  isCompanyActor,
  isPurchasingCenterActor,
  isGclProducerActor,
  resolveManageableStructureId,
  resolveUserGovernmentStructureFilter,
  assertRoleAssignable,
  assertRegionalRoleAssignable,
  assertCompanyRoleAssignable,
  assertPurchasingCenterRoleAssignable,
  assertGclProducerRoleAssignable,
  assertUserInStructure,
  assertUserManageable,
  assertRegionAccessible,
  assertCompanyAccessible,
  assertPurchasingCenterAccessible,
  assertPurchasingCenterUserManageable,
  assertFederalAccessible,
  sendScopeError,
  canReadDescendantRegion,
} = require("../../utils/structureScopeUtils");

async function loadGovernmentStructureIndex() {
  return GovernmentStructure.findAll({
    attributes: ["government_structure_id", "parent_id"],
  });
}

// targetRegionId: region of the user receiving the roles (regional domain only).
async function validateRoleAssignments(role_ids, structureId, req, transaction, domain = "federal", targetRegionId = null) {
  if (!role_ids?.length) {
    return;
  }

  const roles = await Role.findAll({
    where: { role_id: role_ids, is_active: true },
    transaction,
  });

  if (roles.length !== role_ids.length) {
    const error = new Error("One or more provided role IDs are invalid.");
    error.status = 400;
    throw error;
  }

  for (const role of roles) {
    if (domain === "regional") {
      assertRegionalRoleAssignable(role, req, targetRegionId);
    } else if (domain === "company") {
      assertCompanyRoleAssignable(role, req);
    } else if (domain === "purchasing_center") {
      assertPurchasingCenterRoleAssignable(role, req);
    } else if (domain === "gcl_producer") {
      assertGclProducerRoleAssignable(role, req);
    } else {
      assertRoleAssignable(role, structureId, req);
    }
  }
}

const userDetailIncludes = [
  {
    model: Role,
    as: "roles",
    through: { attributes: [] },
  },
  {
    model: GovernmentStructure,
    as: "governmentStructure",
  },
  {
    model: InternalStructure,
    as: "internalStructure",
  },
  {
    model: Region,
    as: "region",
  },
  {
    model: RegionalStructure,
    as: "regionalStructure",
  },
  {
    model: Company,
    as: "company",
  },
  {
    model: CompanyStructure,
    as: "companyStructure",
  },
  {
    model: UserCompany,
    as: "companyMemberships",
    where: { is_active: true },
    required: false,
    include: [
      { model: Company, as: "company" },
      { model: CompanyStructure, as: "companyStructure" },
    ],
  },
  {
    model: PurchasingCenter,
    as: "purchasingCenter",
  },
  {
    model: GclProducer,
    as: "gclProducer",
  },
  {
    model: GclStructure,
    as: "gclStructure",
  },
  {
    model: PermissionGroup,
    as: "permissionGroups",
    through: { attributes: [] },
  },
];


const createUser = async (req, res) => {
  const t = await sequelize.transaction();
  try {
    const {
      full_name,
      role_ids,
      phone_number,
      government_structure_id,
      internal_structure_id,
      region_id,
      regional_structure_id,
      company_id,
      company_ids,
      company_structure_id,
      purchasing_center_id,
      gcl_producer_id,
      gcl_structure_id,
    } = req.body;
    const email = normalizeEmail(req.body.email);

    const hasFederal = Boolean(government_structure_id || internal_structure_id);
    const hasRegional = Boolean(region_id || regional_structure_id);
    const hasCompany = Boolean(
      company_id ||
        company_structure_id ||
        (Array.isArray(company_ids) && company_ids.length > 0)
    );
    const hasPurchasingCenter = Boolean(purchasing_center_id);
    const hasGclProducer = Boolean(gcl_producer_id || gcl_structure_id);

    // Enforce mutual exclusivity of domain assignments (at most 1 domain)
    const domainCount = [hasFederal, hasRegional, hasCompany, hasPurchasingCenter, hasGclProducer].filter(Boolean).length;
    if (domainCount > 1) {
      await t.rollback();
      return res.status(400).json({
        success: false,
        message: "An account cannot be assigned to multiple domains simultaneously.",
      });
    }

    if (req.user?.is_gcl_producer && (hasRegional || hasFederal || hasCompany || hasPurchasingCenter)) {
      await t.rollback();
      return res.status(403).json({
        success: false,
        message: "GCL producer users cannot create accounts outside their GCL producer domain.",
      });
    }

    // Purchasing center user cannot create accounts outside their purchasing center
    if (req.user?.is_purchasing_center && (hasRegional || hasFederal || hasCompany || hasGclProducer)) {
      await t.rollback();
      return res.status(403).json({
        success: false,
        message: "Purchasing center users cannot create accounts outside their purchasing center domain.",
      });
    }

    // Company user cannot create accounts outside their company
    if (req.user?.is_company && (hasRegional || hasFederal || hasPurchasingCenter)) {
      await t.rollback();
      return res.status(403).json({
        success: false,
        message: "Company users cannot create accounts outside their company domain.",
      });
    }

    // Regional user cannot create accounts outside their region
    if (req.user?.is_regional && (hasCompany || hasFederal || hasPurchasingCenter)) {
      await t.rollback();
      return res.status(403).json({
        success: false,
        message: "Regional users cannot create company, purchasing center, or federal accounts.",
      });
    }

    // Company account creation path
    if (hasCompany || req.user?.is_company) {
      let requestedCompanyIds = Array.from(
        new Set(
          [
            ...(Array.isArray(company_ids) ? company_ids : []),
            ...(company_id ? [company_id] : []),
          ].filter(Boolean)
        )
      );

      let targetCompanyId = requestedCompanyIds[0] || company_id;
      if (req.user?.is_company) {
        if (
          requestedCompanyIds.some((cid) => cid !== req.user.company_id)
        ) {
          await t.rollback();
          return res.status(403).json({
            success: false,
            message: "Company users cannot create accounts for other companies.",
          });
        }
        targetCompanyId = req.user.company_id;
        requestedCompanyIds = [req.user.company_id];

        const actorPerms = (req.user.permissions || []).map((p) => String(p).toLowerCase());
        const hasCompanyCreatePerm =
          actorPerms.includes("company_users:create") ||
          actorPerms.includes("company_users:manage") ||
          isSuperAdminActor(req);

        if (!hasCompanyCreatePerm) {
          await t.rollback();
          return res.status(403).json({
            success: false,
            message: "Access denied: missing company user creation permission.",
          });
        }
      } else {
        const actorPerms = (req.user?.permissions || []).map((p) => String(p).toLowerCase());
        const hasFederalCompanyCreate =
          actorPerms.includes("company_users:create") ||
          actorPerms.includes("company_users:manage") ||
          actorPerms.includes("companies:manage") ||
          isSuperAdminActor(req);

        if (!hasFederalCompanyCreate) {
          await t.rollback();
          return res.status(403).json({
            success: false,
            message: "Access denied: federal account lacks company user creation permission.",
          });
        }
      }

      if (!targetCompanyId || requestedCompanyIds.length === 0) {
        await t.rollback();
        return res.status(400).json({
          success: false,
          message: "company_id is required for company accounts.",
        });
      }

      const targetCompanies = await Company.findAll({
        where: { company_id: { [Op.in]: requestedCompanyIds } },
        transaction: t,
      });
      if (targetCompanies.length !== requestedCompanyIds.length) {
        await t.rollback();
        return res.status(400).json({
          success: false,
          message: "One or more target companies not found.",
        });
      }
      if (targetCompanies.some((c) => !c.is_active)) {
        await t.rollback();
        return res.status(400).json({
          success: false,
          message: "Cannot create accounts in a deactivated company.",
        });
      }
      const targetCompany =
        targetCompanies.find((c) => c.company_id === targetCompanyId) || targetCompanies[0];

      if (company_structure_id) {
        const compStruct = await CompanyStructure.findByPk(company_structure_id, { transaction: t });
        if (!compStruct) {
          await t.rollback();
          return res.status(400).json({
            success: false,
            message: "Target company department not found.",
          });
        }
        if (compStruct.company_id !== targetCompanyId) {
          await t.rollback();
          return res.status(400).json({
            success: false,
            message: "Company department must belong to the user's assigned company.",
          });
        }
        if (!compStruct.is_active) {
          await t.rollback();
          return res.status(400).json({
            success: false,
            message: "Cannot assign user to an inactive company department.",
          });
        }
      }

      const existingUser = await User.findOne({
        where: { email: { [Op.iLike]: email } },
        transaction: t,
      });
      if (existingUser) {
        if (req.user?.is_company) {
          await t.rollback();
          return res.status(403).json({
            success: false,
            message: "Company accounts cannot add existing users or assign users across multiple companies.",
          });
        }
        if (
          !existingUser.company_id ||
          existingUser.region_id ||
          existingUser.government_structure_id ||
          existingUser.purchasing_center_id ||
          existingUser.gcl_producer_id
        ) {
          await t.rollback();
          return res.status(400).json({
            success: false,
            message: "User already exists in another domain and cannot be added to a company.",
          });
        }

        const existingMemberships = await UserCompany.findAll({
          where: { user_id: existingUser.user_id },
          transaction: t,
        });
        const existingMap = new Map(existingMemberships.map((m) => [m.company_id, m]));
        let addedAny = false;

        if (!existingMap.has(existingUser.company_id)) {
          await UserCompany.create(
            {
              user_company_id: uuidv4(),
              user_id: existingUser.user_id,
              company_id: existingUser.company_id,
              company_structure_id: existingUser.company_structure_id || null,
              is_primary: true,
              is_active: true,
            },
            { transaction: t }
          );
        }

        for (const cid of requestedCompanyIds) {
          const found = existingMap.get(cid);
          if (!found && cid !== existingUser.company_id) {
            await UserCompany.create(
              {
                user_company_id: uuidv4(),
                user_id: existingUser.user_id,
                company_id: cid,
                company_structure_id: cid === targetCompanyId ? company_structure_id || null : null,
                is_primary: false,
                is_active: true,
              },
              { transaction: t }
            );
            addedAny = true;
          } else if (found && !found.is_active) {
            await found.update(
              {
                is_active: true,
                company_structure_id:
                  cid === targetCompanyId
                    ? company_structure_id || found.company_structure_id
                    : found.company_structure_id,
              },
              { transaction: t }
            );
            addedAny = true;
          }
        }

        if (!addedAny) {
          await t.rollback();
          return res.status(400).json({
            success: false,
            message: "User already exists in the selected company.",
          });
        }

        await t.commit();
        const updatedWithIncludes = await User.findByPk(existingUser.user_id, {
          include: userDetailIncludes,
        });
        return res.status(200).json({
          success: true,
          message: "Existing company user assigned to additional company successfully.",
          data: updatedWithIncludes || existingUser,
        });
      }

      const password = "12345678";
      const hashedPassword = await bcrypt.hash(password, 10);

      const user = await User.create(
        {
          user_id: uuidv4(),
          full_name,
          email,
          password: hashedPassword,
          phone_number,
          is_first_logged_in: true,
          is_active: true,
          government_structure_id: null,
          internal_structure_id: null,
          region_id: null,
          regional_structure_id: null,
          company_id: targetCompanyId,
          company_structure_id: company_structure_id || null,
          purchasing_center_id: null,
          created_at: new Date(),
          updated_at: new Date(),
        },
        { transaction: t }
      );

      await UserCompany.bulkCreate(
        requestedCompanyIds.map((cid) => ({
          user_company_id: uuidv4(),
          user_id: user.user_id,
          company_id: cid,
          company_structure_id: cid === targetCompanyId ? company_structure_id || null : null,
          is_primary: cid === targetCompanyId,
          is_active: true,
        })),
        { transaction: t }
      );

      if (role_ids && Array.isArray(role_ids) && role_ids.length > 0) {
        try {
          await validateRoleAssignments(role_ids, null, req, t, "company");
        } catch (error) {
          await t.rollback();
          return sendScopeError(res, error);
        }

        const roleAssignments = role_ids.map((rid) => ({
          user_role_id: uuidv4(),
          user_id: user.user_id,
          role_id: rid,
          assigned_by: req.user?.user_id || null,
          assigned_at: new Date(),
          is_active: true,
        }));
        await UserRoles.bulkCreate(roleAssignments, { transaction: t });
      }

      await recordSystemAuditLog(
        {
          module: AUDIT_MODULES.USERS,
          action: "create",
          entityId: user.user_id,
          entityLabel: user.full_name,
          newValues: {
            user_id: user.user_id,
            full_name: user.full_name,
            email: user.email,
            phone_number: user.phone_number,
            company_id: user.company_id,
            company_structure_id: user.company_structure_id,
            is_active: user.is_active,
          },
          changedBy: req.user.user_id,
          ipAddress: getClientIp(req),
        },
        t
      );

      await t.commit();

      let emailSent = true;
      try {
        const emailResult = await sendEmail(
          email,
          `Welcome to ${process.env.APP_NAME || "Ministry of Mines"}!`,
          `Dear ${full_name},\nYour company account for ${targetCompany.name} has been created.\nEmail: ${email}\nTemporary Password: ${password}\nPlease change your password after first login.`
        );
        if (emailResult && emailResult.success === false) {
          emailSent = false;
        }
      } catch (emailError) {
        emailSent = false;
        logger.warn(`Company user created, but email notification failed: ${emailError.message}`);
      }

      const createdWithIncludes = await User.findByPk(user.user_id, {
        include: userDetailIncludes,
      });

      return res.status(201).json({
        success: true,
        message: emailSent
          ? "Company user created successfully."
          : "Company user created successfully (email notification could not be delivered).",
        data: createdWithIncludes || user,
      });
    }

    // Regional account creation path
    if (hasRegional || req.user?.is_regional) {
      let targetRegionId = region_id;
      if (req.user?.is_regional) {
        // A region/zone may create accounts for itself or any descendant unit in its subtree
        let isChildUnitAccount = false;
        if (region_id && region_id !== req.user.region_id) {
          const childUnit = await Region.findByPk(region_id, { transaction: t });
          const perms = req.user.permissions || [];
          const inSubtree =
            Boolean(childUnit) &&
            (childUnit.parent_region_id === req.user.region_id ||
              (Array.isArray(req.user.descendant_region_ids) &&
                req.user.descendant_region_ids.includes(region_id)));
          isChildUnitAccount =
            inSubtree &&
            (perms.includes("regional_external_structure:create") ||
              perms.includes("regional_external_structure:manage") ||
              perms.includes("regional_users:create") ||
              perms.includes("regional_users:manage") ||
              perms.includes("zone_users:create") ||
              perms.includes("zone_users:manage") ||
              perms.includes("woreda_users:create") ||
              perms.includes("woreda_users:manage"));
          if (!isChildUnitAccount) {
            await t.rollback();
            return res.status(403).json({
              success: false,
              message: "Regional users cannot create accounts for other regions.",
            });
          }
        }
        targetRegionId = isChildUnitAccount ? region_id : req.user.region_id;

        const permsLower = (req.user.permissions || []).map((p) => String(p).toLowerCase());
        const hasRegionalCreatePerm =
          isChildUnitAccount ||
          permsLower.includes("regional_users:create") ||
          permsLower.includes("regional_users:manage") ||
          permsLower.includes("zone_users:create") ||
          permsLower.includes("zone_users:manage") ||
          permsLower.includes("woreda_users:create") ||
          permsLower.includes("woreda_users:manage") ||
          isSuperAdminActor(req);

        if (!hasRegionalCreatePerm) {
          await t.rollback();
          return res.status(403).json({
            success: false,
            message: "Access denied: missing regional user creation permission.",
          });
        }
      } else {
        const actorPerms = (req.user?.permissions || []).map((p) => String(p).toLowerCase());
        const hasFederalRegionalCreate =
          actorPerms.includes("regional_users:create") ||
          actorPerms.includes("regional_users:manage") ||
          actorPerms.includes("users:create") ||
          actorPerms.includes("users:manage") ||
          actorPerms.includes("regions:manage") ||
          isSuperAdminActor(req);

        if (!hasFederalRegionalCreate) {
          await t.rollback();
          return res.status(403).json({
            success: false,
            message: "Access denied: federal account lacks regional user creation permission.",
          });
        }
      }

      if (!targetRegionId) {
        await t.rollback();
        return res.status(400).json({
          success: false,
          message: "region_id is required for regional accounts.",
        });
      }

      const targetRegion = await Region.findByPk(targetRegionId, { transaction: t });
      if (!targetRegion) {
        await t.rollback();
        return res.status(400).json({
          success: false,
          message: "Target region not found.",
        });
      }
      if (!targetRegion.is_active) {
        await t.rollback();
        return res.status(400).json({
          success: false,
          message: "Cannot create accounts in a deactivated region.",
        });
      }

      if (regional_structure_id) {
        const regStruct = await RegionalStructure.findByPk(regional_structure_id, { transaction: t });
        if (!regStruct) {
          await t.rollback();
          return res.status(400).json({
            success: false,
            message: "Target regional department not found.",
          });
        }
        if (regStruct.region_id !== targetRegionId) {
          await t.rollback();
          return res.status(400).json({
            success: false,
            message: "Regional department must belong to the user's assigned region.",
          });
        }
        if (!regStruct.is_active) {
          await t.rollback();
          return res.status(400).json({
            success: false,
            message: "Cannot assign user to an inactive regional department.",
          });
        }
      }

      const existingUser = await User.findOne({
        where: { email: { [Op.iLike]: email } },
        transaction: t,
      });
      if (existingUser) {
        await t.rollback();
        return res.status(400).json({ success: false, message: "User already exists." });
      }

      // const password = generateRandomPassword();
      const password = "12345678";
      const hashedPassword = await bcrypt.hash(password, 10);

      const user = await User.create(
        {
          user_id: uuidv4(),
          full_name,
          email,
          password: hashedPassword,
          phone_number,
          is_first_logged_in: true,
          is_active: true,
          government_structure_id: null,
          internal_structure_id: null,
          region_id: targetRegionId,
          regional_structure_id: regional_structure_id || null,
          company_id: null,
          company_structure_id: null,
          purchasing_center_id: null,
          created_at: new Date(),
          updated_at: new Date(),
        },
        { transaction: t }
      );

      if (role_ids && Array.isArray(role_ids) && role_ids.length > 0) {
        try {
          await validateRoleAssignments(role_ids, null, req, t, "regional", targetRegionId);
        } catch (error) {
          await t.rollback();
          return sendScopeError(res, error);
        }

        const roleAssignments = role_ids.map((rid) => ({
          user_role_id: uuidv4(),
          user_id: user.user_id,
          role_id: rid,
          assigned_by: req.user?.user_id || null,
          assigned_at: new Date(),
          is_active: true,
        }));
        await UserRoles.bulkCreate(roleAssignments, { transaction: t });
      }

      await recordSystemAuditLog(
        {
          module: AUDIT_MODULES.USERS,
          action: "create",
          entityId: user.user_id,
          entityLabel: user.full_name,
          newValues: {
            user_id: user.user_id,
            full_name: user.full_name,
            email: user.email,
            phone_number: user.phone_number,
            region_id: user.region_id,
            regional_structure_id: user.regional_structure_id,
            is_active: user.is_active,
          },
          changedBy: req.user.user_id,
          ipAddress: getClientIp(req),
        },
        t
      );

      await t.commit();

      let emailSent = true;
      try {
        const emailResult = await sendEmail(
          email,
          `Welcome to ${process.env.APP_NAME || "Ministry of Mines"}!`,
          `Dear ${full_name},\nYour regional account for ${targetRegion.name} has been created.\nEmail: ${email}\nTemporary Password: ${password}\nPlease change your password after first login.`
        );
        if (emailResult && emailResult.success === false) {
          emailSent = false;
        }
      } catch (emailError) {
        emailSent = false;
        logger.warn(`Regional user created, but email notification failed: ${emailError.message}`);
      }

      const createdWithIncludes = await User.findByPk(user.user_id, {
        include: userDetailIncludes,
      });

      return res.status(201).json({
        success: true,
        message: emailSent
          ? "Regional user created successfully."
          : "Regional user created successfully (email notification could not be delivered).",
        data: createdWithIncludes || user,
      });
    }

    // GCL Producer account creation path
    if (hasGclProducer || req.user?.is_gcl_producer) {
      let targetGclProducerId = gcl_producer_id;
      if (req.user?.is_gcl_producer) {
        if (gcl_producer_id && gcl_producer_id !== req.user.gcl_producer_id) {
          await t.rollback();
          return res.status(403).json({
            success: false,
            message: "GCL producer users cannot create accounts for other GCL producers.",
          });
        }
        targetGclProducerId = req.user.gcl_producer_id;
        const actorPerms = (req.user.permissions || []).map((p) => String(p).toLowerCase());
        const hasGclCreatePerm =
          actorPerms.includes("gcl_users:create") ||
          actorPerms.includes("gcl_users:manage") ||
          isSuperAdminActor(req);
        if (!hasGclCreatePerm) {
          await t.rollback();
          return res.status(403).json({
            success: false,
            message: "Access denied: missing GCL user creation permission.",
          });
        }
      } else {
        const actorPerms = (req.user?.permissions || []).map((p) => String(p).toLowerCase());
        const hasFederalGclCreate =
          actorPerms.includes("gcl_users:create") ||
          actorPerms.includes("gcl_users:manage") ||
          actorPerms.includes("gcl_producers:manage") ||
          actorPerms.includes("gcl_producers:create") ||
          actorPerms.includes("users:create") ||
          actorPerms.includes("users:manage") ||
          isSuperAdminActor(req);
        if (!hasFederalGclCreate) {
          await t.rollback();
          return res.status(403).json({
            success: false,
            message: "Access denied: federal account lacks GCL producer user creation permission.",
          });
        }
      }

      if (!targetGclProducerId) {
        await t.rollback();
        return res.status(400).json({
          success: false,
          message: "gcl_producer_id is required for GCL producer accounts.",
        });
      }

      const targetGclProducer = await GclProducer.findByPk(targetGclProducerId, { transaction: t });
      if (!targetGclProducer) {
        await t.rollback();
        return res.status(400).json({
          success: false,
          message: "Target GCL producer not found.",
        });
      }
      if (!targetGclProducer.is_active) {
        await t.rollback();
        return res.status(400).json({
          success: false,
          message: "Cannot create accounts in a deactivated GCL producer.",
        });
      }

      if (gcl_structure_id) {
        const gclDept = await GclStructure.findByPk(gcl_structure_id, { transaction: t });
        if (!gclDept || gclDept.gcl_producer_id !== targetGclProducerId) {
          await t.rollback();
          return res.status(400).json({
            success: false,
            message: "Target GCL department does not belong to the selected GCL producer.",
          });
        }
      }

      const existingUser = await User.findOne({
        where: { email: { [Op.iLike]: email } },
        transaction: t,
      });
      if (existingUser) {
        await t.rollback();
        return res.status(400).json({ success: false, message: "User already exists." });
      }

      const password = "12345678";
      const hashedPassword = await bcrypt.hash(password, 10);

      const user = await User.create(
        {
          user_id: uuidv4(),
          full_name,
          email,
          password: hashedPassword,
          phone_number,
          is_first_logged_in: true,
          is_active: true,
          government_structure_id: null,
          internal_structure_id: null,
          region_id: null,
          regional_structure_id: null,
          company_id: null,
          company_structure_id: null,
          purchasing_center_id: null,
          gcl_producer_id: targetGclProducerId,
          gcl_structure_id: gcl_structure_id || null,
          created_at: new Date(),
          updated_at: new Date(),
        },
        { transaction: t }
      );

      if (role_ids && Array.isArray(role_ids) && role_ids.length > 0) {
        try {
          await validateRoleAssignments(role_ids, null, req, t, "gcl_producer");
        } catch (error) {
          await t.rollback();
          return sendScopeError(res, error);
        }

        const roleAssignments = role_ids.map((rid) => ({
          user_role_id: uuidv4(),
          user_id: user.user_id,
          role_id: rid,
          assigned_by: req.user?.user_id || null,
          assigned_at: new Date(),
          is_active: true,
        }));
        await UserRoles.bulkCreate(roleAssignments, { transaction: t });
      }

      await recordSystemAuditLog(
        {
          module: AUDIT_MODULES.USERS,
          action: "create",
          entityId: user.user_id,
          entityLabel: user.full_name,
          newValues: {
            user_id: user.user_id,
            full_name: user.full_name,
            email: user.email,
            phone_number: user.phone_number,
            gcl_producer_id: user.gcl_producer_id,
            gcl_structure_id: user.gcl_structure_id,
            is_active: user.is_active,
          },
          changedBy: req.user.user_id,
          ipAddress: getClientIp(req),
        },
        t
      );

      await t.commit();
      return res.status(201).json({
        success: true,
        message: "GCL producer user created successfully",
        data: {
          user_id: user.user_id,
          full_name: user.full_name,
          email: user.email,
          phone_number: user.phone_number,
          gcl_producer_id: user.gcl_producer_id,
          gcl_structure_id: user.gcl_structure_id,
          is_active: user.is_active,
        },
      });
    }

    // Purchasing Center account creation path
    if (hasPurchasingCenter || req.user?.is_purchasing_center) {
      if (
        government_structure_id ||
        internal_structure_id ||
        regional_structure_id ||
        company_structure_id
      ) {
        await t.rollback();
        return res.status(400).json({
          success: false,
          message:
            "Purchasing center accounts cannot be assigned to departments or organizational structures.",
        });
      }

      let targetPurchasingCenterId = purchasing_center_id;
      if (req.user?.is_purchasing_center) {
        if (purchasing_center_id && purchasing_center_id !== req.user.purchasing_center_id) {
          await t.rollback();
          return res.status(403).json({
            success: false,
            message: "Purchasing center users cannot create accounts for other purchasing centers.",
          });
        }
        targetPurchasingCenterId = req.user.purchasing_center_id;

        const actorPerms = (req.user.permissions || []).map((p) => String(p).toLowerCase());
        const hasPCCreatePerm =
          actorPerms.includes("purchasing_center_users:create") ||
          actorPerms.includes("purchasing_center_users:manage") ||
          actorPerms.includes("purchasing_centers:manage") ||
          isSuperAdminActor(req);

        if (!hasPCCreatePerm) {
          await t.rollback();
          return res.status(403).json({
            success: false,
            message: "Access denied: missing purchasing center user creation permission.",
          });
        }
      } else {
        const actorPerms = (req.user?.permissions || []).map((p) => String(p).toLowerCase());
        const hasFederalPCCreate =
          actorPerms.includes("purchasing_center_users:create") ||
          actorPerms.includes("purchasing_center_users:manage") ||
          actorPerms.includes("purchasing_centers:manage") ||
          actorPerms.includes("users:create") ||
          actorPerms.includes("users:manage") ||
          isSuperAdminActor(req);

        if (!hasFederalPCCreate) {
          await t.rollback();
          return res.status(403).json({
            success: false,
            message: "Access denied: federal account lacks purchasing center user creation permission.",
          });
        }
      }

      if (!targetPurchasingCenterId) {
        await t.rollback();
        return res.status(400).json({
          success: false,
          message: "purchasing_center_id is required for purchasing center accounts.",
        });
      }

      const targetPC = await PurchasingCenter.findByPk(targetPurchasingCenterId, { transaction: t });
      if (!targetPC) {
        await t.rollback();
        return res.status(400).json({
          success: false,
          message: "Target purchasing center not found.",
        });
      }
      if (!targetPC.is_active) {
        await t.rollback();
        return res.status(400).json({
          success: false,
          message: "Cannot create accounts in a deactivated purchasing center.",
        });
      }

      const existingUser = await User.findOne({
        where: { email: { [Op.iLike]: email } },
        transaction: t,
      });
      if (existingUser) {
        await t.rollback();
        return res.status(400).json({ success: false, message: "User already exists." });
      }

      const password = "12345678";
      const hashedPassword = await bcrypt.hash(password, 10);

      const user = await User.create(
        {
          user_id: uuidv4(),
          full_name,
          email,
          password: hashedPassword,
          phone_number,
          is_first_logged_in: true,
          is_active: true,
          government_structure_id: null,
          internal_structure_id: null,
          region_id: null,
          regional_structure_id: null,
          company_id: null,
          company_structure_id: null,
          purchasing_center_id: targetPurchasingCenterId,
          created_at: new Date(),
          updated_at: new Date(),
        },
        { transaction: t }
      );

      if (role_ids && Array.isArray(role_ids) && role_ids.length > 0) {
        try {
          await validateRoleAssignments(role_ids, null, req, t, "purchasing_center");
        } catch (error) {
          await t.rollback();
          return sendScopeError(res, error);
        }

        const roleAssignments = role_ids.map((rid) => ({
          user_role_id: uuidv4(),
          user_id: user.user_id,
          role_id: rid,
          assigned_by: req.user?.user_id || null,
          assigned_at: new Date(),
          is_active: true,
        }));
        await UserRoles.bulkCreate(roleAssignments, { transaction: t });
      }

      await recordSystemAuditLog(
        {
          module: AUDIT_MODULES.USERS,
          action: "create",
          entityId: user.user_id,
          entityLabel: user.full_name,
          newValues: {
            user_id: user.user_id,
            full_name: user.full_name,
            email: user.email,
            phone_number: user.phone_number,
            purchasing_center_id: user.purchasing_center_id,
            is_active: user.is_active,
          },
          changedBy: req.user.user_id,
          ipAddress: getClientIp(req),
        },
        t
      );

      await t.commit();

      let emailSent = true;
      try {
        const emailResult = await sendEmail(
          email,
          `Welcome to ${process.env.APP_NAME || "Ministry of Mines"}!`,
          `Dear ${full_name},\nYour account for ${targetPC.name} has been created.\nEmail: ${email}\nTemporary Password: ${password}\nPlease change your password after first login.`
        );
        if (emailResult && emailResult.success === false) {
          emailSent = false;
        }
      } catch (emailError) {
        emailSent = false;
        logger.warn(`Purchasing center user created, but email notification failed: ${emailError.message}`);
      }

      const createdWithIncludes = await User.findByPk(user.user_id, {
        include: userDetailIncludes,
      });

      return res.status(201).json({
        success: true,
        message: emailSent
          ? "Purchasing center user created successfully."
          : "Purchasing center user created successfully (email notification could not be delivered).",
        data: createdWithIncludes || user,
      });
    }

    // Federal account creation path:
    if (req.user?.is_regional || req.user?.is_company || req.user?.is_purchasing_center) {
      await t.rollback();
      return res.status(403).json({
        success: false,
        message: "Regional, company, or purchasing center users cannot create federal accounts.",
      });
    }

    let structureId;
    try {
      const structureIndex = await loadGovernmentStructureIndex();
      structureId = resolveManageableStructureId(
        req,
        government_structure_id,
        structureIndex
      );
    } catch (error) {
      await t.rollback();
      return sendScopeError(res, error);
    }

    if (!structureId && !isSuperAdminActor(req)) {
      await t.rollback();
      return res.status(400).json({
        success: false,
        message: "government_structure_id is required.",
      });
    }

    if (role_ids && Array.isArray(role_ids) && role_ids.length > 0) {
      try {
        await validateRoleAssignments(role_ids, structureId, req, t);
      } catch (error) {
        await t.rollback();
        return sendScopeError(res, error);
      }
    }

    // ====== Check existing email ======
    const existingUser = await User.findOne({
      where: { email: { [Op.iLike]: email } },
      transaction: t,
    });
    if (existingUser) {
      await t.rollback();
      return res
        .status(400)
        .json({ success: false, message: "User already exists." });
    }

    const resolvedStructureId = structureId || government_structure_id || null;
    const password = generateRandomPassword();
    const hashedPassword = await bcrypt.hash(password, 10);

    // ====== Create User ======
    const user = await User.create(
      {
        user_id: uuidv4(),
        full_name,
        email,
        password: hashedPassword,
        phone_number,
        is_first_logged_in: true,
        is_active: true,
        government_structure_id: resolvedStructureId,
        internal_structure_id,
        region_id: null,
        regional_structure_id: null,
        company_id: null,
        company_structure_id: null,
        purchasing_center_id: null,
        created_at: new Date(),
        updated_at: new Date(),
      },
      { transaction: t }
    );

    // =======================================================
    // 🔵 MULTIPLE ROLE ASSIGNMENT
    // =======================================================
    if (role_ids && Array.isArray(role_ids) && role_ids.length > 0) {
      const roleAssignments = role_ids.map((rid) => ({
        user_role_id: uuidv4(),
        user_id: user.user_id,
        role_id: rid,
        assigned_by: req.user?.user_id || null,
        assigned_at: new Date(),
        is_active: true,
      }));

      await UserRoles.bulkCreate(roleAssignments, { transaction: t });
    }

    await recordSystemAuditLog(
      {
        module: AUDIT_MODULES.USERS,
        action: "create",
        entityId: user.user_id,
        entityLabel: user.full_name,
        newValues: {
          user_id: user.user_id,
          full_name: user.full_name,
          email: user.email,
          phone_number: user.phone_number,
          is_active: user.is_active,
        },
        changedBy: req.user.user_id,
        ipAddress: getClientIp(req),
      },
      t
    );

    await t.commit();

    // ====== Send welcome email ======
    let emailSent = true;
    try {
      const emailResult = await sendEmail(
        email,
        `Welcome to ${process.env.APP_NAME || "Ministry of Mines"}!`,
        `
        Dear ${full_name},
        Your account has been successfully created.
        Email: ${email}
        Temporary Password: ${password}
        Please change your password after first login.
      `
      );
      if (emailResult && emailResult.success === false) {
        emailSent = false;
      }
    } catch (emailError) {
      emailSent = false;
      logger.warn(`Federal user created, but email notification failed: ${emailError.message}`);
    }

    return res.status(201).json({
      success: true,
      message: emailSent
        ? (role_ids && role_ids.length > 0
            ? "User registered successfully."
            : "User registered globally (no roles assigned yet)")
        : "User registered successfully (email notification could not be delivered).",
      data: user,
    });
  } catch (error) {
    if (!t.finished) await t.rollback();
    console.error("Error creating user:", error);
    return res.status(500).json({ success: false, message: error.message });
  }
};

// =============== Update user ===============
const updateUser = async (req, res) => {
  const t = await sequelize.transaction();
  try {
    const { id: user_id } = req.params;
    const {
      full_name,
      phone_number,
      is_active,
      is_first_logged_in,
      role_ids,
      government_structure_id,
      internal_structure_id,
      region_id,
      regional_structure_id,
      company_id,
      company_ids,
      company_structure_id,
      purchasing_center_id,
      profile_image,
    } = req.body;
    const email = req.body.email != null ? normalizeEmail(req.body.email) : undefined;

    // ====== Find user ======
    const user = await User.findByPk(user_id, { transaction: t });
    if (!user) {
      await t.rollback();
      return res.status(404).json({
        success: false,
        message: "User not found.",
      });
    }

    try {
      const structureIndex = await loadGovernmentStructureIndex();
      assertUserManageable(user, req, structureIndex);
    } catch (error) {
      await t.rollback();
      return sendScopeError(res, error);
    }

    let targetStructureId = user.government_structure_id;
    let targetInternalStructureId = user.internal_structure_id;
    let targetRegionalStructureId = user.regional_structure_id;
    let targetCompanyId = user.company_id;
    let targetCompanyStructureId = user.company_structure_id;

    // Strict account-domain boundary check:
    if (user.company_id) {
      // User is in Company domain
      if (
        government_structure_id ||
        internal_structure_id ||
        region_id ||
        regional_structure_id ||
        purchasing_center_id
      ) {
        await t.rollback();
        return res.status(400).json({
          success: false,
          message:
            "Cannot assign federal, regional, or purchasing center structures to a company account. Accounts cannot cross domains.",
        });
      }

      if (Array.isArray(company_ids)) {
        const cleanCompanyIds = Array.from(new Set(company_ids.filter(Boolean)));
        if (cleanCompanyIds.length === 0) {
          await t.rollback();
          return res.status(400).json({
            success: false,
            message: "A company user must belong to at least one company.",
          });
        }
        if (req.user?.is_company && (cleanCompanyIds.length > 1 || cleanCompanyIds[0] !== req.user.company_id)) {
          await t.rollback();
          return res.status(403).json({
            success: false,
            message: "Company users cannot reassign users across other companies.",
          });
        }
        const validCompanies = await Company.findAll({
          where: { company_id: { [Op.in]: cleanCompanyIds }, is_active: true },
          transaction: t,
        });
        if (validCompanies.length !== cleanCompanyIds.length) {
          await t.rollback();
          return res.status(400).json({
            success: false,
            message: "One or more selected companies are invalid or inactive.",
          });
        }

        if (!cleanCompanyIds.includes(targetCompanyId)) {
          targetCompanyId = cleanCompanyIds[0];
          targetCompanyStructureId = null;
        }

        const existingMemberships = await UserCompany.findAll({
          where: { user_id: user.user_id },
          transaction: t,
        });
        const existingMap = new Map(existingMemberships.map((m) => [m.company_id, m]));

        for (const m of existingMemberships) {
          const keep = cleanCompanyIds.includes(m.company_id);
          await m.update(
            {
              is_active: keep,
              is_primary: m.company_id === targetCompanyId,
            },
            { transaction: t }
          );
        }
        for (const cid of cleanCompanyIds) {
          if (!existingMap.has(cid)) {
            await UserCompany.create(
              {
                user_company_id: uuidv4(),
                user_id: user.user_id,
                company_id: cid,
                company_structure_id: null,
                is_primary: cid === targetCompanyId,
                is_active: true,
              },
              { transaction: t }
            );
          }
        }
      } else if (company_id && company_id !== user.company_id) {
        await t.rollback();
        return res.status(400).json({
          success: false,
          message:
            "Cannot transfer a user across companies. Accounts must remain strictly within their assigned company.",
        });
      }

      if (company_structure_id !== undefined) {
        if (company_structure_id) {
          const compStruct = await CompanyStructure.findByPk(company_structure_id, {
            transaction: t,
          });
          if (!compStruct || compStruct.company_id !== user.company_id) {
            await t.rollback();
            return res.status(400).json({
              success: false,
              message:
                "Target company department does not exist or belongs to another company.",
            });
          }
          if (!compStruct.is_active) {
            await t.rollback();
            return res.status(400).json({
              success: false,
              message: "Cannot assign user to an inactive company department.",
            });
          }
          targetCompanyStructureId = company_structure_id;
        } else {
          targetCompanyStructureId = null;
        }
      }
    } else if (user.region_id) {
      // User is in Regional domain
      if (
        government_structure_id ||
        internal_structure_id ||
        company_id ||
        company_structure_id ||
        purchasing_center_id
      ) {
        await t.rollback();
        return res.status(400).json({
          success: false,
          message:
            "Cannot assign federal, company, or purchasing center structures to a regional account. Accounts cannot cross domains.",
        });
      }

      if (region_id && region_id !== user.region_id) {
        await t.rollback();
        return res.status(400).json({
          success: false,
          message:
            "Cannot transfer a user across regions. Accounts must remain strictly within their assigned region.",
        });
      }

      if (regional_structure_id !== undefined) {
        if (regional_structure_id) {
          const regStruct = await RegionalStructure.findByPk(regional_structure_id, {
            transaction: t,
          });
          if (!regStruct || regStruct.region_id !== user.region_id) {
            await t.rollback();
            return res.status(400).json({
              success: false,
              message:
                "Target regional department does not exist or belongs to another region.",
            });
          }
          if (!regStruct.is_active) {
            await t.rollback();
            return res.status(400).json({
              success: false,
              message: "Cannot assign user to an inactive regional department.",
            });
          }
          targetRegionalStructureId = regional_structure_id;
        } else {
          targetRegionalStructureId = null;
        }
      }
    } else if (user.purchasing_center_id) {
      // User is in Purchasing Center domain
      if (
        government_structure_id ||
        internal_structure_id ||
        region_id ||
        regional_structure_id ||
        company_id ||
        company_structure_id
      ) {
        await t.rollback();
        return res.status(400).json({
          success: false,
          message:
            "Cannot assign federal, regional, or company structures to a purchasing center account. Accounts cannot cross domains or have departments.",
        });
      }

      if (purchasing_center_id && purchasing_center_id !== user.purchasing_center_id) {
        await t.rollback();
        return res.status(400).json({
          success: false,
          message:
            "Cannot transfer a user across purchasing centers. Accounts must remain strictly within their assigned purchasing center.",
        });
      }
    } else {
      // User is in Federal domain
      if (
        region_id ||
        regional_structure_id ||
        company_id ||
        company_structure_id ||
        purchasing_center_id
      ) {
        await t.rollback();
        return res.status(400).json({
          success: false,
          message:
            "Cannot assign regional, company, or purchasing center structures to a federal account. Accounts cannot cross domains.",
        });
      }

      if (government_structure_id !== undefined) {
        try {
          const structureIndex = await loadGovernmentStructureIndex();
          targetStructureId = resolveManageableStructureId(
            req,
            government_structure_id,
            structureIndex
          );
        } catch (error) {
          await t.rollback();
          return sendScopeError(res, error);
        }
      }

      if (internal_structure_id !== undefined) {
        targetInternalStructureId = internal_structure_id;
      }
    }

    const previousValues = {
      user_id: user.user_id,
      full_name: user.full_name,
      email: user.email,
      phone_number: user.phone_number,
      is_active: user.is_active,
      is_first_logged_in: user.is_first_logged_in,
      government_structure_id: user.government_structure_id,
      internal_structure_id: user.internal_structure_id,
      region_id: user.region_id,
      regional_structure_id: user.regional_structure_id,
      company_id: user.company_id,
      company_structure_id: user.company_structure_id,
      purchasing_center_id: user.purchasing_center_id,
    };

    // ====== Check for email duplication ======
    if (email && email !== user.email.toLowerCase()) {
      const existingEmail = await User.findOne({
        where: {
          email: { [Op.iLike]: email },
          user_id: { [Op.ne]: user.user_id },
        },
        transaction: t,
      });
      if (existingEmail) {
        await t.rollback();
        return res.status(400).json({
          success: false,
          message: "Email is already in use by another user.",
        });
      }
    }

    // ====== Update user ======
    await user.update(
      {
        full_name: full_name ?? user.full_name,
        email: email ?? user.email,
        phone_number: phone_number ?? user.phone_number,
        is_active: is_active ?? user.is_active,
        is_first_logged_in:
          is_first_logged_in !== undefined ? is_first_logged_in : user.is_first_logged_in,
        government_structure_id: targetStructureId,
        internal_structure_id: targetInternalStructureId,
        regional_structure_id: targetRegionalStructureId,
        company_id: targetCompanyId,
        company_structure_id: targetCompanyStructureId,
        profile_image: profile_image !== undefined ? profile_image : user.profile_image,
        updated_at: new Date(),
      },
      { transaction: t }
    );

    // ====== Update roles if provided ======
    if (role_ids && Array.isArray(role_ids)) {
      const targetDomain = user.purchasing_center_id
        ? "purchasing_center"
        : user.company_id
        ? "company"
        : user.region_id
        ? "regional"
        : "federal";
      try {
        await validateRoleAssignments(
          role_ids,
          targetStructureId,
          req,
          t,
          targetDomain,
          user.region_id || null
        );
      } catch (error) {
        await t.rollback();
        return sendScopeError(res, error);
      }

      await UserRoles.destroy({
        where: { user_id },
        transaction: t,
      });

      const roleAssignments = role_ids.map((rid) => ({
        user_role_id: uuidv4(),
        user_id,
        role_id: rid,
        assigned_by: req.user?.user_id || null,
        assigned_at: new Date(),
        is_active: true,
      }));
      await UserRoles.bulkCreate(roleAssignments, { transaction: t });
    }

    await recordSystemAuditLog(
      {
        module: AUDIT_MODULES.USERS,
        action: "update",
        entityId: user.user_id,
        entityLabel: user.full_name,
        previousValues,
        newValues: {
          user_id: user.user_id,
          full_name: user.full_name,
          email: user.email,
          phone_number: user.phone_number,
          is_active: user.is_active,
          is_first_logged_in: user.is_first_logged_in,
          government_structure_id: user.government_structure_id,
          internal_structure_id: user.internal_structure_id,
          region_id: user.region_id,
          regional_structure_id: user.regional_structure_id,
          company_id: user.company_id,
          company_structure_id: user.company_structure_id,
          role_ids: role_ids ?? undefined,
        },
        changedBy: req.user.user_id,
        ipAddress: getClientIp(req),
      },
      t
    );

    await t.commit();

    try {
      const { reconcilePendingReports } = require("../../services/shortTermReportApprovalService");
      reconcilePendingReports({ sectorId: user.government_structure_id || null }).catch((err) =>
        console.error("Short-term gate reconciliation after updateUser failed:", err.message)
      );
    } catch (_) {}

    const updatedWithIncludes = await User.findByPk(user.user_id, {
      include: userDetailIncludes,
    });

    return res.status(200).json({
      success: true,
      message: "User updated successfully.",
      data: updatedWithIncludes || user,
    });
  } catch (error) {
    if (!t.finished) await t.rollback();
    console.error("Error updating user:", error);
    return res.status(500).json({ success: false, message: error.message });
  }
};

// ============Get all users=====================
const getUsers = async (req, res) => {
  try {
    const {
      is_active,
      search,
      government_structure_id,
      internal_structure_id,
      region_id,
      regional_structure_id,
      company_id,
      company_ids,
      company_structure_id,
      purchasing_center_id,
      gcl_producer_id,
      gcl_structure_id,
      domain,
    } = req.query;

    const whereClause = {};

    if (is_active !== undefined) whereClause.is_active = is_active === "true";

    // Domain, region, company, gcl_producer, and purchasing center filtering
    if (req.user?.is_gcl_producer) {
      if (gcl_producer_id && gcl_producer_id !== req.user.gcl_producer_id) {
        return res.status(403).json({
          success: false,
          message: "Access denied: cannot access users of another GCL producer.",
        });
      }

      const actorPerms = (req.user.permissions || []).map((p) => String(p).toLowerCase());
      const hasGclUserRead =
        actorPerms.includes("gcl_users:read") ||
        actorPerms.includes("gcl_users:manage") ||
        isSuperAdminActor(req);

      if (!hasGclUserRead) {
        return res.status(403).json({
          success: false,
          message: "Access denied: missing GCL user read permission.",
        });
      }

      whereClause.gcl_producer_id = req.user.gcl_producer_id;
      if (gcl_structure_id || internal_structure_id) {
        whereClause.gcl_structure_id = gcl_structure_id || internal_structure_id;
      }
    } else if (req.user?.is_purchasing_center) {
      if (purchasing_center_id && purchasing_center_id !== req.user.purchasing_center_id) {
        return res.status(403).json({
          success: false,
          message: "Access denied: cannot access users of another purchasing center.",
        });
      }

      const actorPerms = (req.user.permissions || []).map((p) => String(p).toLowerCase());
      const hasPCUserRead =
        actorPerms.includes("purchasing_center_users:read") ||
        actorPerms.includes("purchasing_center_users:manage") ||
        actorPerms.includes("purchasing_centers:manage") ||
        isSuperAdminActor(req);

      if (!hasPCUserRead) {
        return res.status(403).json({
          success: false,
          message: "Access denied: missing purchasing center user read permission.",
        });
      }

      whereClause.purchasing_center_id = req.user.purchasing_center_id;
    } else if (req.user?.is_company) {
      if (company_id && company_id !== req.user.company_id) {
        return res.status(403).json({
          success: false,
          message: "Access denied: cannot access users of another company.",
        });
      }

      const actorPerms = (req.user.permissions || []).map((p) => String(p).toLowerCase());
      const hasCompanyUserRead =
        actorPerms.includes("company_users:read") ||
        actorPerms.includes("company_users:manage") ||
        isSuperAdminActor(req);

      if (!hasCompanyUserRead) {
        return res.status(403).json({
          success: false,
          message: "Access denied: missing company user read permission.",
        });
      }

      const companyFilterId = req.user.company_id;
      const memberRows = await UserCompany.findAll({
        where: { company_id: companyFilterId, is_active: true },
        attributes: ["user_id"],
      });
      const memberIds = memberRows.map((m) => m.user_id);
      whereClause[Op.or] = [
        { company_id: companyFilterId },
        ...(memberIds.length > 0 ? [{ user_id: { [Op.in]: memberIds } }] : []),
      ];
      if (company_structure_id || internal_structure_id) {
        whereClause.company_structure_id = company_structure_id || internal_structure_id;
      }
    } else if (req.user?.is_regional) {
      const isUnitDrillDown =
        region_id && region_id !== req.user.region_id && canReadDescendantRegion(req, region_id);
      if (region_id && region_id !== req.user.region_id && !isUnitDrillDown) {
        return res.status(403).json({
          success: false,
          message: "Access denied: cannot access users of another region.",
        });
      }
      // Regional users can view their own unit and any descendant unit in their subtree
      const actorPerms = (req.user.permissions || []).map((p) => String(p).toLowerCase());
      const hasRegionalUserRead =
        actorPerms.includes("regional_users:read") ||
        actorPerms.includes("regional_users:manage") ||
        actorPerms.includes("zone_users:read") ||
        actorPerms.includes("zone_users:manage") ||
        actorPerms.includes("woreda_users:read") ||
        actorPerms.includes("woreda_users:manage") ||
        (isUnitDrillDown &&
          (actorPerms.includes("regional_external_structure:read") ||
            actorPerms.includes("regional_external_structure:manage"))) ||
        isSuperAdminActor(req);

      if (!hasRegionalUserRead) {
        return res.status(403).json({
          success: false,
          message: "Access denied: missing regional user read permission.",
        });
      }

      whereClause.region_id = isUnitDrillDown ? region_id : req.user.region_id;
      if (regional_structure_id || internal_structure_id) {
        whereClause.regional_structure_id = regional_structure_id || internal_structure_id;
      }
    } else {
      // Federal caller
      const isTargetingPC = Boolean(purchasing_center_id || domain === "purchasing_center");
      const isTargetingGcl = Boolean(gcl_producer_id || domain === "gcl_producer");
      const isTargetingCompany = Boolean(company_id || domain === "company");
      const isTargetingRegional = Boolean(region_id || domain === "regional");

      if (isTargetingGcl) {
        const actorPerms = (req.user?.permissions || []).map((p) => String(p).toLowerCase());
        const hasFederalGclUserRead =
          actorPerms.includes("gcl_users:read") ||
          actorPerms.includes("gcl_users:manage") ||
          actorPerms.includes("gcl_producers:read") ||
          actorPerms.includes("gcl_producers:manage") ||
          isSuperAdminActor(req);

        if (!hasFederalGclUserRead) {
          return res.status(403).json({
            success: false,
            message: "Access denied: federal account lacks GCL producer user management permission.",
          });
        }

        if (gcl_producer_id) {
          whereClause.gcl_producer_id = gcl_producer_id;
        } else {
          whereClause.gcl_producer_id = { [Op.ne]: null };
        }
        whereClause.company_id = null;
        whereClause.region_id = null;
        whereClause.government_structure_id = null;
        whereClause.purchasing_center_id = null;
        if (gcl_structure_id || internal_structure_id) {
          whereClause.gcl_structure_id = gcl_structure_id || internal_structure_id;
        }
      } else if (isTargetingPC) {
        const actorPerms = (req.user?.permissions || []).map((p) => String(p).toLowerCase());
        const hasFederalPCUserRead =
          actorPerms.includes("purchasing_center_users:read") ||
          actorPerms.includes("purchasing_center_users:manage") ||
          actorPerms.includes("purchasing_centers:read") ||
          actorPerms.includes("purchasing_centers:manage") ||
          isSuperAdminActor(req);

        if (!hasFederalPCUserRead) {
          return res.status(403).json({
            success: false,
            message: "Access denied: federal account lacks purchasing center user management permission.",
          });
        }

        if (purchasing_center_id) {
          whereClause.purchasing_center_id = purchasing_center_id;
        } else {
          whereClause.purchasing_center_id = { [Op.ne]: null };
        }
        whereClause.company_id = null;
        whereClause.region_id = null;
        whereClause.government_structure_id = null;
      } else if (isTargetingCompany) {
        const actorPerms = (req.user?.permissions || []).map((p) => String(p).toLowerCase());
        const hasFederalCompanyUserRead =
          actorPerms.includes("company_users:read") ||
          actorPerms.includes("company_users:manage") ||
          actorPerms.includes("companies:read") ||
          actorPerms.includes("companies:manage") ||
          isSuperAdminActor(req);

        if (!hasFederalCompanyUserRead) {
          return res.status(403).json({
            success: false,
            message: "Access denied: federal account lacks company user management permission.",
          });
        }

        if (company_id) {
          const memberRows = await UserCompany.findAll({
            where: { company_id, is_active: true },
            attributes: ["user_id"],
          });
          const memberIds = memberRows.map((m) => m.user_id);
          whereClause[Op.or] = [
            { company_id },
            ...(memberIds.length > 0 ? [{ user_id: { [Op.in]: memberIds } }] : []),
          ];
        } else {
          whereClause.company_id = { [Op.ne]: null };
        }
        whereClause.region_id = null;
        whereClause.government_structure_id = null;
        whereClause.purchasing_center_id = null;

        if (company_structure_id || internal_structure_id) {
          whereClause.company_structure_id = company_structure_id || internal_structure_id;
        }
      } else if (isTargetingRegional) {
        const hasFederalRegionalUserRead =
          req.user.permissions?.includes("regional_users:read") ||
          req.user.permissions?.includes("regional_users:manage") ||
          req.user.permissions?.includes("regions:read") ||
          req.user.permissions?.includes("regions:manage") ||
          isSuperAdminActor(req);

        if (!hasFederalRegionalUserRead) {
          return res.status(403).json({
            success: false,
            message: "Access denied: federal account lacks regional user management permission.",
          });
        }

        if (region_id) {
          whereClause.region_id = region_id;
        } else {
          whereClause.region_id = { [Op.ne]: null };
        }
        whereClause.company_id = null;
        whereClause.government_structure_id = null;
        whereClause.purchasing_center_id = null;

        if (regional_structure_id || internal_structure_id) {
          whereClause.regional_structure_id = regional_structure_id || internal_structure_id;
        }
      } else {
        whereClause.region_id = null;
        whereClause.company_id = null;
        whereClause.purchasing_center_id = null;

        if (internal_structure_id) {
          whereClause.internal_structure_id = internal_structure_id;
        }

        const structureIndex = await loadGovernmentStructureIndex();
        let structureIds;
        try {
          structureIds = resolveUserGovernmentStructureFilter(
            req,
            government_structure_id,
            structureIndex,
            { selfOnly: req.query.sector_scope === "self" }
          );
        } catch (error) {
          return sendScopeError(res, error);
        }

        if (structureIds) {
          whereClause.government_structure_id = { [Op.in]: structureIds };
        }
      }
    }

    if (search) {
      whereClause[Op.or] = [
        { full_name: { [Op.iLike]: `%${search}%` } },
        { email: { [Op.iLike]: `%${search}%` } },
        { phone_number: { [Op.iLike]: `%${search}%` } },
      ];
    }

    // ====== Fetch users with associations ======
    const users = await User.findAll({
      where: whereClause,
      include: userDetailIncludes,
      order: [["created_at", "DESC"]],
    });

    return res.status(200).json({
      success: true,
      message: "Users fetched successfully.",
      data: users,
    });
  } catch (error) {
    console.error("Error fetching users:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to fetch users.",
      error: error.message,
    });
  }
};

const getUserById = async (req, res) => {
  try {
    const { id: user_id } = req.params;

    // ====== Find user with relations ======
    const user = await User.findByPk(user_id, {
      include: userDetailIncludes,
    });

    if (!user) {
      return res.status(404).json({
        success: false,
        message: "User not found.",
      });
    }

    try {
      const structureIndex = await loadGovernmentStructureIndex();
      assertUserManageable(user, req, structureIndex, "read");
    } catch (error) {
      return sendScopeError(res, error);
    }

    return res.status(200).json({
      success: true,
      message: "User fetched successfully.",
      data: user,
    });
  } catch (error) {
    console.error("Error fetching user:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to fetch user.",
      error: error.message,
    });
  }
};

const deleteUser = async (req, res) => {
  const t = await sequelize.transaction();
  try {
    const { id } = req.params;

    if (!isUuid(id)) {
      await t.rollback();
      return res.status(400).json({
        success: false,
        message: "Invalid user ID format.",
      });
    }

    const user = await User.findByPk(id, { transaction: t });
    if (!user) {
      await t.rollback();
      return res.status(404).json({
        success: false,
        message: "User not found.",
      });
    }

    try {
      const structureIndex = await loadGovernmentStructureIndex();
      assertUserManageable(user, req, structureIndex, "delete");
    } catch (error) {
      await t.rollback();
      return sendScopeError(res, error);
    }

    // Soft delete (deactivate)
    await user.update(
      { is_active: false, updated_at: new Date() },
      { transaction: t }
    );
    await t.commit();

    try {
      const { reconcilePendingReports } = require("../../services/shortTermReportApprovalService");
      reconcilePendingReports({ sectorId: user.government_structure_id || null }).catch((err) =>
        console.error("Short-term gate reconciliation after toggleUserActiveStatus failed:", err.message)
      );
    } catch (_) {}

    return res.status(200).json({
      success: true,
      message: "User deactivated successfully.",
    });
  } catch (error) {
    await t.rollback();
    return res.status(500).json({
      success: false,
      message: "Error deactivating user",
      error: error.message,
    });
  }
};
const toggleUserActiveStatus = async (req, res) => {
  const t = await sequelize.transaction();
  try {
    const { id } = req.params;
    const { is_active } = req.body; // expect boolean true/false

    if (!isUuid(id)) {
      await t.rollback();
      return res.status(400).json({
        success: false,
        message: "Invalid user ID format.",
      });
    }

    if (typeof is_active !== "boolean") {
      await t.rollback();
      return res.status(400).json({
        success: false,
        message: "is_active must be a boolean value.",
      });
    }

    const user = await User.findByPk(id, { transaction: t });
    if (!user) {
      await t.rollback();
      return res.status(404).json({
        success: false,
        message: "User not found.",
      });
    }

    try {
      const structureIndex = await loadGovernmentStructureIndex();
      assertUserManageable(user, req, structureIndex);
    } catch (error) {
      await t.rollback();
      return sendScopeError(res, error);
    }

    await user.update(
      { is_active, updated_at: new Date() },
      { transaction: t }
    );
    await t.commit();

    try {
      const { reconcilePendingReports } = require("../../services/shortTermReportApprovalService");
      reconcilePendingReports({ sectorId: user.government_structure_id || null }).catch((err) =>
        console.error("Short-term gate reconciliation after toggleUserActiveStatus failed:", err.message)
      );
    } catch (_) {}

    return res.status(200).json({
      success: true,
      message: `User ${is_active ? "activated" : "deactivated"} successfully.`,
      data: { user_id: id, is_active },
    });
  } catch (error) {
    await t.rollback();
    return res.status(500).json({
      success: false,
      message: "Error toggling user status",
      error: error.message,
    });
  }
};

const resetUserPassword = async (req, res) => {
  const t = await sequelize.transaction();
  try {
    const { id } = req.params;

    if (!isUuid(id)) {
      await t.rollback();
      return res.status(400).json({
        success: false,
        message: "Invalid user ID format.",
      });
    }

    const user = await User.findByPk(id, { transaction: t });
    if (!user) {
      await t.rollback();
      return res.status(404).json({
        success: false,
        message: "User not found.",
      });
    }

    try {
      const structureIndex = await loadGovernmentStructureIndex();
      assertUserManageable(user, req, structureIndex);
    } catch (error) {
      await t.rollback();
      return sendScopeError(res, error);
    }

    // const newPassword = generateRandomPassword();
    const newPassword = "12345678";
    const hashedPassword = await bcrypt.hash(newPassword, 10);

    await user.update(
      {
        password: hashedPassword,
        is_first_logged_in: true,
        updated_at: new Date(),
      },
      { transaction: t }
    );

    await recordSystemAuditLog(
      {
        module: AUDIT_MODULES.USERS,
        action: "reset_password",
        entityId: user.user_id,
        entityLabel: user.full_name,
        changedBy: req.user.user_id,
        ipAddress: getClientIp(req),
      },
      t
    );

    await t.commit();

    let emailSent = true;
    try {
      const emailResult = await sendEmail(
        user.email,
        `Password Reset - ${process.env.APP_NAME || "Ministry of Mines"}`,
        `
        Dear ${user.full_name},
        Your password has been reset by an administrator.
        Email: ${user.email}
        New Temporary Password: ${newPassword}
        You will be required to change your password after logging in.
        `
      );
      if (emailResult && emailResult.success === false) {
        emailSent = false;
      }
    } catch (emailError) {
      emailSent = false;
      logger.warn(`Password reset successfully, but email notification failed: ${emailError.message}`);
    }

    return res.status(200).json({
      success: true,
      message: emailSent
        ? "Password reset successfully. The new password has been sent via email."
        : `Password reset successfully. New temporary password: ${newPassword} (email notification could not be delivered).`,
      ...(emailSent ? {} : { temporary_password: newPassword }),
    });
  } catch (error) {
    await t.rollback();
    return res.status(500).json({
      success: false,
      message: "Error resetting user password",
      error: error.message,
    });
  }
};

const getProfile = async (req, res) => {
  try {
    const userId = req.user.user_id;

    const user = await User.findOne({
      where: { user_id: userId },
      include: userDetailIncludes,
    });

    if (!user) {
      return res.status(404).json({ success: false, message: "User not found" });
    }

    return res.status(200).json({ success: true, data: user });
  } catch (error) {
    console.error(error);
    res.status(500).json({
      success: false,
      message: "Internal server error",
      error: error.message,
    });
  }
};

const updateProfile = async (req, res) => {
  const t = await sequelize.transaction();
  try {
    const userId = req.user.user_id;
    const { full_name, phone_number, profile_image } = req.body;

    const user = await User.findByPk(userId, { transaction: t });
    if (!user) {
      await t.rollback();
      return res.status(404).json({ success: false, message: "User not found." });
    }

    await user.update(
      {
        full_name: full_name ?? user.full_name,
        phone_number:
          phone_number !== undefined
            ? phone_number || null
            : user.phone_number,
        profile_image:
          profile_image !== undefined ? profile_image || null : user.profile_image,
        updated_at: new Date(),
      },
      { transaction: t }
    );

    await t.commit();

    const updatedUser = await User.findByPk(userId, {
      include: userDetailIncludes,
    });

    return res.status(200).json({
      success: true,
      message: "Profile updated successfully.",
      data: updatedUser,
    });
  } catch (error) {
    if (!t.finished) await t.rollback();
    console.error("Error updating profile:", error);
    return res.status(500).json({ success: false, message: error.message });
  }
};

const getUserDisplayNames = async (req, res) => {
  try {
    const userIds = Array.isArray(req.body?.user_ids) ? req.body.user_ids : [];
    const uniqueIds = [...new Set(userIds.filter((id) => isUuid(id)))].slice(0, 100);

    if (!uniqueIds.length) {
      return res.status(200).json({ success: true, data: {} });
    }

    if (req.user?.is_purchasing_center) {
      const users = await User.findAll({
        where: { user_id: { [Op.in]: uniqueIds }, purchasing_center_id: req.user.purchasing_center_id },
        attributes: ["user_id", "full_name", "email"],
      });
      const data = {};
      for (const u of users) {
        data[u.user_id] = { full_name: u.full_name, email: u.email };
      }
      return res.status(200).json({ success: true, data });
    }

    if (req.user?.is_company) {
      const users = await User.findAll({
        where: { user_id: { [Op.in]: uniqueIds }, company_id: req.user.company_id },
        attributes: ["user_id", "full_name", "email"],
      });
      const data = {};
      for (const u of users) {
        data[u.user_id] = { full_name: u.full_name, email: u.email };
      }
      return res.status(200).json({ success: true, data });
    }

    if (req.user?.is_regional) {
      const users = await User.findAll({
        where: { user_id: { [Op.in]: uniqueIds }, region_id: req.user.region_id },
        attributes: ["user_id", "full_name", "email"],
      });
      const data = {};
      for (const u of users) {
        data[u.user_id] = { full_name: u.full_name, email: u.email };
      }
      return res.status(200).json({ success: true, data });
    }

    const users = await User.findAll({
      where: { user_id: { [Op.in]: uniqueIds } },
      attributes: ["user_id", "full_name", "email", "government_structure_id"],
    });

    const structureIndex = await loadGovernmentStructureIndex();
    let visibleStructureIds;
    try {
      visibleStructureIds = resolveUserGovernmentStructureFilter(
        req,
        null,
        structureIndex
      );
    } catch (error) {
      return sendScopeError(res, error);
    }

    const visibleSet = visibleStructureIds
      ? new Set(visibleStructureIds)
      : null;

    const data = {};
    for (const user of users) {
      if (
        visibleSet &&
        user.government_structure_id &&
        !visibleSet.has(user.government_structure_id)
      ) {
        continue;
      }
      data[user.user_id] = {
        full_name: user.full_name,
        email: user.email,
      };
    }

    return res.status(200).json({
      success: true,
      data,
    });
  } catch (error) {
    console.error("Error resolving user display names:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to resolve user display names.",
      error: error.message,
    });
  }
};

const getCompanyUserRemovalSummaryHandler = async (req, res) => {
  try {
    if (!isSuperAdminActor(req)) {
      return res.status(403).json({
        success: false,
        message: "Forbidden: Only Super Admin can inspect company user removal.",
      });
    }
    const companyUserRemovalService = require("../../services/user/companyUserRemovalService");
    const data = await companyUserRemovalService.getCompanyUserRemovalSummary(
      req.params.id,
      req.query.company_id || null
    );
    return res.status(200).json({ success: true, data });
  } catch (error) {
    return res.status(error.status || 500).json({
      success: false,
      message: error.message || "Failed to inspect company user removal.",
    });
  }
};

const removeUserFromCompanyHandler = async (req, res) => {
  try {
    if (!isSuperAdminActor(req)) {
      return res.status(403).json({
        success: false,
        message: "Forbidden: Only Super Admin can remove users from companies.",
      });
    }
    const companyUserRemovalService = require("../../services/user/companyUserRemovalService");
    const data = await companyUserRemovalService.removeUserFromCompany(
      req.params.id,
      req.body?.company_id,
      req.user?.user_id,
      req.body?.reason || "Removed from company by Super Admin"
    );
    return res.status(200).json({
      success: true,
      message: "User removed from company successfully.",
      data,
    });
  } catch (error) {
    return res.status(error.status || 500).json({
      success: false,
      message: error.message || "Failed to remove user from company.",
    });
  }
};

const deleteCompanyUserAccountHandler = async (req, res) => {
  try {
    if (!isSuperAdminActor(req)) {
      return res.status(403).json({
        success: false,
        message: "Forbidden: Only Super Admin can delete company user accounts.",
      });
    }
    const companyUserRemovalService = require("../../services/user/companyUserRemovalService");
    const data = await companyUserRemovalService.deleteCompanyUserAccount(req.params.id, {
      also_remove_other_companies: Boolean(req.body?.also_remove_other_companies),
      actorUserId: req.user?.user_id,
      reason: req.body?.reason || "Deleted company user account by Super Admin",
    });
    return res.status(200).json({
      success: true,
      message:
        data.outcome === "hard_deleted"
          ? "Company user account permanently deleted."
          : "Company user account removed and anonymized (historical reports preserved).",
      data,
    });
  } catch (error) {
    return res.status(error.status || 500).json({
      success: false,
      message: error.message || "Failed to delete company user account.",
    });
  }
};

module.exports = {
  createUser,
  getUsers,
  getUserById,
  getUserDisplayNames,
  updateUser,
  deleteUser,
  toggleUserActiveStatus,
  resetUserPassword,
  getProfile,
  updateProfile,
  getCompanyUserRemovalSummaryHandler,
  removeUserFromCompanyHandler,
  deleteCompanyUserAccountHandler,
};
