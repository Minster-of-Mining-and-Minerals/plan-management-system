"use strict";

const { Op } = require("sequelize");
const {
  User,
  Role,
  Company,
  UserCompany,
  UserRoles,
  UserPermissionGroup,
  UserSession,
  CompanyProductionReport,
  LicenseDocumentReport,
  CompanyProductionTarget,
  CompanyProductionTargetAmendment,
  CompanyProductionTargetApprovalHistory,
  CompanyProductionAssignment,
  CompanyProductionReportingAssignment,
  UserFavoriteCompanyAssignment,
  SystemAuditLog,
  sequelize,
} = require("../../models");
const { SUPER_ADMIN_ROLE_NAME } = require("../../constants/systemRoles");

function httpError(status, message) {
  const err = new Error(message);
  err.status = status;
  return err;
}

/**
 * Returns true only for pure company portal users (never Super Admin, Ministry staff,
 * regional, purchasing-center, or GCL accounts).
 */
function isEligibleCompanyUser(user) {
  if (!user) return false;
  const roles = Array.isArray(user.roles) ? user.roles : [];
  const isSuperAdmin = roles.some(
    (r) => String(r?.name || r).toLowerCase() === SUPER_ADMIN_ROLE_NAME.toLowerCase()
  );
  if (isSuperAdmin) return false;

  if (
    user.government_structure_id ||
    user.internal_structure_id ||
    user.region_id ||
    user.regional_structure_id ||
    user.purchasing_center_id ||
    user.gcl_producer_id ||
    user.gcl_structure_id
  ) {
    return false;
  }

  const hasCompanyId = Boolean(user.company_id);
  const hasMembership =
    Array.isArray(user.companyMemberships) && user.companyMemberships.length > 0;
  return hasCompanyId || hasMembership;
}

async function loadCompanyUserOrThrow(userId, transaction = null) {
  const user = await User.findByPk(userId, {
    include: [
      { model: Role, as: "roles", attributes: ["role_id", "name"], through: { attributes: [] } },
      { model: Company, as: "company", attributes: ["company_id", "name", "code"] },
      {
        model: UserCompany,
        as: "companyMemberships",
        include: [{ model: Company, as: "company", attributes: ["company_id", "name", "code"] }],
      },
    ],
    transaction,
  });

  if (!user) {
    throw httpError(404, "User not found.");
  }
  if (!isEligibleCompanyUser(user)) {
    throw httpError(
      403,
      "Only company portal accounts can be removed with this operation. Super Admin, Ministry staff, regional, purchasing-center, and GCL accounts are protected."
    );
  }
  return user;
}

function getAllUserCompanies(user) {
  const map = new Map();
  if (user.company_id) {
    map.set(user.company_id, {
      company_id: user.company_id,
      company_name: user.company?.name || "Company",
      company_code: user.company?.code || "",
      is_primary: true,
      is_active: true,
    });
  }
  for (const m of user.companyMemberships || []) {
    if (!m.company_id) continue;
    const existing = map.get(m.company_id);
    map.set(m.company_id, {
      company_id: m.company_id,
      company_name: m.company?.name || existing?.company_name || "Company",
      company_code: m.company?.code || existing?.company_code || "",
      is_primary: Boolean(m.is_primary) || Boolean(existing?.is_primary),
      is_active: m.is_active !== false,
    });
  }
  return Array.from(map.values());
}

async function safeCount(model, where, transaction = null) {
  if (!model) return 0;
  try {
    return await model.count({ where, transaction });
  } catch {
    return 0;
  }
}

async function countUserReferences(userId, transaction = null) {
  const [
    productionReports,
    documentReports,
    targets,
    amendments,
    approvalHistory,
    assignments,
  ] = await Promise.all([
    safeCount(
      CompanyProductionReport,
      { [Op.or]: [{ submitted_by: userId }, { reviewed_by: userId }] },
      transaction
    ),
    safeCount(
      LicenseDocumentReport,
      { [Op.or]: [{ submitted_by: userId }, { reviewed_by: userId }] },
      transaction
    ),
    safeCount(
      CompanyProductionTarget,
      { [Op.or]: [{ created_by: userId }, { submitted_by: userId }, { reviewed_by: userId }] },
      transaction
    ),
    safeCount(
      CompanyProductionTargetAmendment,
      { [Op.or]: [{ submitted_by: userId }, { reviewed_by: userId }] },
      transaction
    ),
    safeCount(
      CompanyProductionTargetApprovalHistory,
      { actor_user_id: userId },
      transaction
    ),
    safeCount(CompanyProductionAssignment, { created_by: userId }, transaction),
  ]);

  const total =
    productionReports +
    documentReports +
    targets +
    amendments +
    approvalHistory +
    assignments;

  return {
    production_reports: productionReports,
    document_reports: documentReports,
    targets,
    amendments,
    approval_history: approvalHistory,
    assignments,
    total,
  };
}

async function findCompaniesLeftWithoutActiveUsers(userId, companyIds, transaction = null) {
  const warnings = [];
  for (const cid of companyIds) {
    // Count other active users belonging to this company (via users.company_id or active user_companies)
    const directCount = await User.count({
      where: {
        user_id: { [Op.ne]: userId },
        company_id: cid,
        is_active: true,
        deleted_at: null,
      },
      transaction,
    });
    const membershipCount = await UserCompany.count({
      where: {
        user_id: { [Op.ne]: userId },
        company_id: cid,
        is_active: true,
      },
      include: [
        {
          model: User,
          as: "user",
          required: true,
          where: { is_active: true, deleted_at: null },
          attributes: [],
        },
      ],
      transaction,
    });
    if (directCount + membershipCount === 0) {
      const comp = await Company.findByPk(cid, {
        attributes: ["company_id", "name", "code"],
        transaction,
      });
      warnings.push({
        company_id: cid,
        company_name: comp?.name || "Company",
        company_code: comp?.code || "",
      });
    }
  }
  return warnings;
}

/**
 * Preview removal/deletion summary for a company user.
 */
async function getCompanyUserRemovalSummary(userId, companyId = null) {
  const user = await loadCompanyUserOrThrow(userId);
  const companies = getAllUserCompanies(user);
  const referenceCounts = await countUserReferences(userId);
  const plannedOutcome = referenceCounts.total === 0 ? "hard_deleted" : "removed_kept_history";

  const targetCompanyIds = companyId
    ? [companyId]
    : companies.map((c) => c.company_id);

  const lastUserWarnings = await findCompaniesLeftWithoutActiveUsers(
    userId,
    targetCompanyIds
  );
  const allCompaniesLastUserWarnings = companyId
    ? await findCompaniesLeftWithoutActiveUsers(
        userId,
        companies.map((c) => c.company_id)
      )
    : lastUserWarnings;

  const otherCompanies = companyId
    ? companies.filter((c) => c.company_id !== companyId)
    : companies;

  return {
    user: {
      user_id: user.user_id,
      full_name: user.full_name,
      email: user.email,
      phone_number: user.phone_number,
      is_active: user.is_active,
      last_login_at: user.last_login_at,
      primary_company_id: user.company_id,
    },
    companies,
    other_companies: otherCompanies,
    is_multi_company: companies.length > 1,
    reference_counts: referenceCounts,
    planned_outcome: plannedOutcome,
    last_user_warnings: lastUserWarnings,
    account_delete_last_user_warnings: allCompaniesLastUserWarnings,
  };
}

/**
 * Remove a user from a single company membership.
 * If they belong to another company, their primary users.company_id switches to it.
 */
async function removeUserFromCompany(userId, companyId, actorUserId, reason = "Removed from company") {
  if (!companyId) {
    throw httpError(400, "company_id is required.");
  }
  if (actorUserId && String(userId) === String(actorUserId)) {
    throw httpError(400, "You cannot remove your own account.");
  }

  return await sequelize.transaction(async (transaction) => {
    const user = await loadCompanyUserOrThrow(userId, transaction);
    const companies = getAllUserCompanies(user);
    const belongsToCompany = companies.some((c) => c.company_id === companyId);
    if (!belongsToCompany) {
      throw httpError(404, "User does not belong to the specified company.");
    }

    const removedCompany = companies.find((c) => c.company_id === companyId);

    // Delete UserCompany row for this company
    await UserCompany.destroy({
      where: { user_id: userId, company_id: companyId },
      transaction,
    });

    const remaining = companies.filter((c) => c.company_id !== companyId);
    let nextPrimaryCompanyId = user.company_id;

    if (user.company_id === companyId) {
      if (remaining.length > 0) {
        nextPrimaryCompanyId = remaining[0].company_id;
        await UserCompany.update(
          { is_primary: true },
          {
            where: { user_id: userId, company_id: nextPrimaryCompanyId },
            transaction,
          }
        );
        await user.update(
          {
            company_id: nextPrimaryCompanyId,
            company_structure_id: null,
          },
          { transaction }
        );
      } else {
        nextPrimaryCompanyId = null;
        await user.update(
          {
            company_id: null,
            company_structure_id: null,
            is_active: false,
          },
          { transaction }
        );
      }
    }

    await SystemAuditLog.create(
      {
        module: "COMPANY_USERS",
        action: "REMOVE_FROM_COMPANY",
        entity_id: userId,
        entity_label: `${user.full_name} (${user.email})`,
        summary: `Removed user ${user.email} from company ${removedCompany?.company_name || companyId}. Reason: ${reason}`,
        old_values: { company_id: companyId },
        new_values: {
          remaining_companies: remaining.map((c) => c.company_id),
          next_primary_company_id: nextPrimaryCompanyId,
          reason,
        },
        changed_by: actorUserId || null,
      },
      { transaction }
    ).catch((err) => console.error("Audit log error:", err.message));

    return {
      user_id: userId,
      removed_company_id: companyId,
      remaining_companies: remaining,
      next_primary_company_id: nextPrimaryCompanyId,
    };
  });
}

/**
 * Delete a company user account (Outcome A: hard delete if 0 references; Outcome B: anonymize & soft-delete if history exists).
 */
async function deleteCompanyUserAccount(
  userId,
  { also_remove_other_companies = false, actorUserId = null, reason = "Deleted company user account" } = {},
  externalTransaction = null
) {
  if (actorUserId && String(userId) === String(actorUserId)) {
    throw httpError(400, "You cannot delete your own account.");
  }

  const runWork = async (transaction) => {
    const user = await loadCompanyUserOrThrow(userId, transaction);
    const companies = getAllUserCompanies(user);

    if (companies.length > 1 && !also_remove_other_companies) {
      const names = companies.map((c) => c.company_name).join(", ");
      throw httpError(
        409,
        `User belongs to multiple companies (${names}). Confirm also_remove_other_companies=true to delete the account across all companies.`
      );
    }

    const refCounts = await countUserReferences(userId, transaction);
    const originalEmail = user.email;
    const originalName = user.full_name;
    const originalPhone = user.phone_number;

    // Remove all company memberships and non-historical links
    await UserCompany.destroy({ where: { user_id: userId }, transaction });
    await CompanyProductionReportingAssignment.destroy({
      where: { user_id: userId },
      transaction,
    }).catch(() => {});
    await UserFavoriteCompanyAssignment.destroy({
      where: { user_id: userId },
      transaction,
    }).catch(() => {});
    await UserSession.destroy({ where: { user_id: userId }, transaction }).catch(() => {});

    let outcome;
    if (refCounts.total === 0) {
      // Outcome A: Hard delete completely so email and phone are freed
      await UserRoles.destroy({ where: { user_id: userId }, transaction });
      await UserPermissionGroup.destroy({ where: { user_id: userId }, transaction });
      await User.destroy({ where: { user_id: userId }, force: true, transaction });
      outcome = "hard_deleted";
    } else {
      // Outcome B: Keep row for historical report attribution, anonymize email/phone & deactivate
      const anonymizedEmail = `removed+${userId}@removed.invalid`;
      await user.update(
        {
          is_active: false,
          deleted_at: new Date(),
          email: anonymizedEmail,
          phone_number: null,
          company_id: null,
          company_structure_id: null,
        },
        { transaction }
      );
      outcome = "removed_kept_history";
    }

    await SystemAuditLog.create(
      {
        module: "COMPANY_USERS",
        action: "DELETE_COMPANY_ACCOUNT",
        entity_id: userId,
        entity_label: `${originalName} (${originalEmail})`,
        summary: `Company user account ${originalEmail} processed (${outcome}). Reason: ${reason}`,
        old_values: {
          email: originalEmail,
          phone_number: originalPhone,
          companies: companies.map((c) => c.company_id),
        },
        new_values: {
          outcome,
          reference_counts: refCounts,
          reason,
        },
        changed_by: actorUserId || null,
      },
      { transaction }
    ).catch((err) => console.error("Audit log error:", err.message));

    return {
      user_id: userId,
      original_email: originalEmail,
      full_name: originalName,
      outcome,
      reference_counts: refCounts,
      removed_companies: companies,
    };
  };

  if (externalTransaction) {
    return await runWork(externalTransaction);
  }
  return await sequelize.transaction(runWork);
}

module.exports = {
  isEligibleCompanyUser,
  getAllUserCompanies,
  countUserReferences,
  findCompaniesLeftWithoutActiveUsers,
  getCompanyUserRemovalSummary,
  removeUserFromCompany,
  deleteCompanyUserAccount,
};
