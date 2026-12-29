"use strict";

/**
 * Safe, reviewable clean-up script for test company user accounts.
 *
 * Dry run (default, changes nothing):
 *   node scripts/cleanupTestCompanyUsers.js [--emails=a@x,b@y]
 *
 * Apply (only processes users still present in the reviewed CSV):
 *   node scripts/cleanupTestCompanyUsers.js --apply --confirm-file=test-users-cleanup-YYYY-MM-DD.csv
 */

const fs = require("fs");
const path = require("path");
const { Op } = require("sequelize");
const {
  User,
  Role,
  Company,
  UserCompany,
  sequelize,
} = require("../models");
const {
  isEligibleCompanyUser,
  getAllUserCompanies,
  countUserReferences,
  findCompaniesLeftWithoutActiveUsers,
  deleteCompanyUserAccount,
} = require("../services/user/companyUserRemovalService");

function parseArgs(argv) {
  const args = {
    apply: false,
    confirmFile: null,
    emails: [],
  };
  for (const raw of argv) {
    if (raw === "--apply") {
      args.apply = true;
    } else if (raw.startsWith("--confirm-file=")) {
      args.confirmFile = raw.slice("--confirm-file=".length).trim();
    } else if (raw.startsWith("--emails=")) {
      args.emails = raw
        .slice("--emails=".length)
        .split(",")
        .map((e) => e.trim().toLowerCase())
        .filter(Boolean);
    }
  }
  return args;
}

function isTestEmailOrName(user, explicitEmails) {
  const email = String(user.email || "").trim().toLowerCase();
  const fullName = String(user.full_name || "").trim().toLowerCase();
  const username = String(user.username || "").trim().toLowerCase();

  if (explicitEmails.includes(email)) return true;
  if (email.includes("test")) return true;
  if (
    email.endsWith("@example.com") ||
    email.endsWith("@example.org") ||
    email.endsWith("@test.com") ||
    email.endsWith(".invalid")
  ) {
    return true;
  }
  if (fullName.includes("test") || username.includes("test")) return true;
  return false;
}

function csvEscape(val) {
  const str = String(val ?? "");
  if (str.includes(",") || str.includes('"') || str.includes("\n")) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function parseCsvLine(line) {
  const result = [];
  let current = "";
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (inQuotes) {
      if (ch === '"' && line[i + 1] === '"') {
        current += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        current += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ",") {
      result.push(current);
      current = "";
    } else {
      current += ch;
    }
  }
  result.push(current);
  return result;
}

function readCsvUserIds(filePath) {
  const raw = fs.readFileSync(filePath, "utf8");
  const lines = raw.split(/\r?\n/).filter((l) => l.trim().length > 0);
  if (lines.length < 2) return [];
  const headers = parseCsvLine(lines[0]).map((h) => h.trim().toLowerCase());
  const idIdx = headers.indexOf("user_id");
  const emailIdx = headers.indexOf("email");
  const entries = [];
  for (let i = 1; i < lines.length; i++) {
    const cols = parseCsvLine(lines[i]);
    const userId = idIdx >= 0 ? (cols[idIdx] || "").trim() : "";
    const email = emailIdx >= 0 ? (cols[emailIdx] || "").trim().toLowerCase() : "";
    if (userId || email) {
      entries.push({ user_id: userId, email });
    }
  }
  return entries;
}

async function runDryRun(args) {
  const users = await User.findAll({
    where: {
      deleted_at: null,
    },
    include: [
      { model: Role, as: "roles", attributes: ["role_id", "name"], through: { attributes: [] } },
      { model: Company, as: "company", attributes: ["company_id", "name", "code"] },
      {
        model: UserCompany,
        as: "companyMemberships",
        include: [{ model: Company, as: "company", attributes: ["company_id", "name", "code"] }],
      },
    ],
    order: [["email", "ASC"]],
  });

  const candidates = [];
  for (const u of users) {
    if (!isEligibleCompanyUser(u)) continue;
    if (!isTestEmailOrName(u, args.emails)) continue;
    const companies = getAllUserCompanies(u);
    const refCounts = await countUserReferences(u.user_id);
    const plannedOutcome = refCounts.total === 0 ? "hard_deleted" : "removed_kept_history";
    const lastUserWarnings = await findCompaniesLeftWithoutActiveUsers(
      u.user_id,
      companies.map((c) => c.company_id)
    );
    candidates.push({
      user_id: u.user_id,
      email: u.email,
      name: u.full_name,
      companies: companies.map((c) => c.company_name).join("; "),
      last_login: u.last_login_at ? new Date(u.last_login_at).toISOString().slice(0, 10) : "Never",
      reference_counts: refCounts.total,
      planned_outcome: plannedOutcome,
      last_user_warnings: lastUserWarnings,
    });
  }

  console.log("\n=== TEST COMPANY USERS CLEAN-UP (DRY RUN — NO CHANGES MADE) ===");
  if (candidates.length === 0) {
    console.log("No matching test company users found.");
  } else {
    console.table(
      candidates.map((c) => ({
        email: c.email,
        name: c.name,
        companies: c.companies,
        last_login: c.last_login,
        references: c.reference_counts,
        planned_outcome: c.planned_outcome,
      }))
    );
  }

  // Print warnings for companies left with no active user
  const warningCompanyMap = new Map();
  for (const c of candidates) {
    for (const w of c.last_user_warnings) {
      warningCompanyMap.set(w.company_id, w);
    }
  }
  if (warningCompanyMap.size > 0) {
    console.log("\nWARNING: The following companies would be left with NO active user:");
    for (const w of warningCompanyMap.values()) {
      console.log(`  - ${w.company_name} (${w.company_code || w.company_id})`);
    }
  }

  // Informational list of test/demo companies (not deleted)
  const testCompanies = await Company.findAll({
    where: {
      [Op.or]: [
        { name: { [Op.iLike]: "%test%" } },
        { name: { [Op.iLike]: "%demo%" } },
        { code: { [Op.iLike]: "%test%" } },
        { code: { [Op.iLike]: "%demo%" } },
      ],
    },
    attributes: ["company_id", "name", "code", "is_active"],
    order: [["name", "ASC"]],
  });
  if (testCompanies.length > 0) {
    console.log("\nINFO: Test/Demo companies found (NOT deleted by this script):");
    for (const tc of testCompanies) {
      console.log(`  - ${tc.name} [${tc.code}] (active: ${tc.is_active})`);
    }
  }

  // Write CSV for review
  const today = new Date().toISOString().slice(0, 10);
  const csvPath = path.resolve(process.cwd(), `test-users-cleanup-${today}.csv`);
  const csvHeader = [
    "user_id",
    "email",
    "name",
    "companies",
    "last_login",
    "reference_counts",
    "planned_outcome",
  ].join(",");
  const csvRows = candidates.map((c) =>
    [
      csvEscape(c.user_id),
      csvEscape(c.email),
      csvEscape(c.name),
      csvEscape(c.companies),
      csvEscape(c.last_login),
      csvEscape(c.reference_counts),
      csvEscape(c.planned_outcome),
    ].join(",")
  );
  fs.writeFileSync(csvPath, [csvHeader, ...csvRows].join("\n"), "utf8");
  console.log(`\nReview CSV written to: ${csvPath}`);
  console.log("Remove any rows you want to KEEP, then apply with:");
  console.log(`  node scripts/cleanupTestCompanyUsers.js --apply --confirm-file=${path.basename(csvPath)}\n`);
}

async function runApply(args) {
  if (!args.confirmFile) {
    console.error("ERROR: --apply requires --confirm-file=<reviewed csv>");
    process.exit(1);
  }
  const resolvedPath = path.resolve(process.cwd(), args.confirmFile);
  if (!fs.existsSync(resolvedPath)) {
    console.error(`ERROR: Confirm file not found: ${resolvedPath}`);
    process.exit(1);
  }

  const entries = readCsvUserIds(resolvedPath);
  if (entries.length === 0) {
    console.log("Reviewed CSV has no user rows to process. Exiting.");
    return;
  }

  let hardDeleted = 0;
  let keptHistory = 0;
  let failed = 0;

  for (const entry of entries) {
    try {
      const targetUser = entry.user_id
        ? await User.findByPk(entry.user_id, { attributes: ["user_id", "email"] })
        : await User.findOne({
            where: { email: entry.email },
            attributes: ["user_id", "email"],
          });

      if (!targetUser) {
        console.warn(`SKIP: User not found (${entry.user_id || entry.email})`);
        continue;
      }

      const result = await sequelize.transaction(async (transaction) => {
        return await deleteCompanyUserAccount(
          targetUser.user_id,
          {
            also_remove_other_companies: true,
            actorUserId: null,
            reason: "Test account clean-up",
          },
          transaction
        );
      });

      if (result.outcome === "hard_deleted") {
        hardDeleted += 1;
      } else {
        keptHistory += 1;
      }
      console.log(`OK [${result.outcome}]: ${result.original_email} (${result.user_id})`);
    } catch (err) {
      failed += 1;
      console.error(`FAILED (${entry.email || entry.user_id}): ${err.message}`);
    }
  }

  console.log("\n=== CLEAN-UP SUMMARY ===");
  console.log(`Total in CSV: ${entries.length}`);
  console.log(`Hard deleted: ${hardDeleted}`);
  console.log(`Removed (kept history): ${keptHistory}`);
  console.log(`Failed: ${failed}\n`);
}

(async () => {
  const args = parseArgs(process.argv.slice(2));
  try {
    if (args.apply) {
      await runApply(args);
    } else {
      await runDryRun(args);
    }
    await sequelize.close();
    process.exit(0);
  } catch (err) {
    console.error("Script error:", err);
    await sequelize.close().catch(() => {});
    process.exit(1);
  }
})();
