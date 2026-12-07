"use strict";

const bcrypt = require("bcryptjs");
const { v4: uuidv4 } = require("uuid");
const { QueryTypes } = require("sequelize");

const MOM_SECTOR_ID = "10000000-0000-4000-8000-000000000004";
const DEFAULT_USER_ROLE_ID = "10000000-0000-4000-8000-000000000010";

// Exact organogram department IDs seeded by 20261204000001-seed-mom-amharic-organogram.js
const DEPT = {
  MINISTER: "56c9bbf2-171f-55c9-8309-fe1bd80aad29",
  CHIEF_EXEC: "305b90c3-31f8-53ae-9ea5-86f758c2a8a2",
  PROCUREMENT_FINANCE: "4477e5d8-936e-543c-9d86-f83aa5b548ee",
  ICT: "a8d41a12-1b57-55fc-ae91-6ea59db7d7f0",
  BASIC_SERVICES: "fdc18b60-061f-5569-addf-c7f51725e857",
  WOMEN_SOCIAL: "19d12acf-b4ca-54ce-b0f7-30fce61c8e3b",
  HR_CAPACITY: "051bc07d-1528-54cb-9e35-0045bde584e9",
  INST_CHANGE: "9750eea8-6c99-591f-a3bf-20d80491a291",
  PLANNING_ME: "13a56737-e810-581e-a082-febc84e71b58",
  LEGAL: "df3140bb-62a5-55a2-981e-32e988a0188f",
  ETHICS: "671f91a3-824d-52d2-8a68-fec1ba04574c",
  PR_COMM: "93b76c7f-a9e4-55cb-b52c-37e27119e285",
  INTERNAL_AUDIT: "81d43056-73ca-5d5c-80f8-fa4ce5261674",
  MINING_STATE_MIN: "9bcbee3f-e1dc-56b1-bb8a-e87e01e5aeea",
  MINING_MEGA_LEAD: "49938e28-0273-5982-a6e9-af041f5cbede",
  MINING_MEGA_DESK: "f2e8454a-477e-513a-b5a3-87e9be253502",
  MINING_MEGA_M1: "45bcd8e1-ff1b-5ff3-b32c-635ec1576df7",
  MINING_LICENSING_LEAD: "77897e33-0d08-5e55-8fcb-385349e9322c",
  LICENSE_ADMIN_DESK: "67449872-07ac-55f0-a4ed-edc38b03ef74",
  MINING_TRADE_LEAD: "f5e1fe20-6283-5e34-a95d-bb0ffef77b16",
  MINING_TRADE_DESK: "0325556b-660d-54fb-ac9d-1ad2ba29fc84",
  ARTISANAL_DESK: "649c7985-d0ce-5534-8476-1b87fcf3985d",
  ENV_COMMUNITY_DESK: "c4548960-8f81-52d0-a473-3d0feb331696",
  PETROLEUM_STATE_MIN: "7cb1f850-ea2a-5819-9a51-e68ea0ab8c1b",
  PROMOTION_DESK: "a5ea772b-ee89-5776-bf82-98f4cb3d0646",
  PETROLEUM_MEGA_LEAD: "5a8f6f2c-a14e-5f4a-92d1-9e31dd23a178",
  PETROLEUM_MEGA_DESK: "9570edb9-3c3c-59f2-a712-5863007f0a2b",
};

function normalizePhone(raw) {
  if (raw === null || raw === undefined) return null;
  const digits = String(raw).replace(/[^0-9]/g, "");
  if (!digits) return null;
  if (digits.startsWith("251") && digits.length >= 12) return `+${digits}`;
  if (digits.startsWith("0") && digits.length >= 10) return `+251${digits.slice(1)}`;
  if (digits.startsWith("9") && digits.length === 9) return `+251${digits}`;
  return `+${digits}`;
}

// Reconciled active users from Excel (rows 4..39, skipping departed/transferred rows 29 & 38)
const EXCEL_USERS = [
  { email: "alemstsehay.pawlos@mom.gov.et", full_name: "ክብርት አለምፀሐይ ጳውሎስ", dept: DEPT.MINISTER, phone: null },
  { email: "birhane.yadessa@mom.gov.et", full_name: "አቶ ብርሃኔ ያዴሳ ገመቹ", dept: DEPT.MINING_STATE_MIN, phone: null },
  { email: "hana.adnew@mom.gov.et", full_name: "ሀና አድነው ብርሃኑ", dept: DEPT.PETROLEUM_STATE_MIN, phone: "251912769098" },
  { email: "tsehay.mulugeta@mom.gov.et", full_name: "አቶ ፀሐይ ሙሉጌታ ወረዳ", dept: DEPT.LEGAL, phone: "251913212520" },
  { email: "tizita.mekonen@mom.gov.et", full_name: "ወ/ሮ ትዝታ መኮንን ክበር", dept: DEPT.WOMEN_SOCIAL, phone: "251931707104" },
  { email: "kidist.endeshaw@mom.gov.et", full_name: "ወ/ሮ ቅድስት እንደሻው ሕፃኑ", dept: DEPT.INTERNAL_AUDIT, phone: "0911-05-22-43" },
  { email: "mohamed.yimer@mom.gov.et", full_name: "አቶ ሙሐመድ ይመር ሺበሺ", dept: DEPT.CHIEF_EXEC, phone: "0913-27-72-06" },
  { email: "meseret.niguse@mom.gov.et", full_name: "ወ/ሮ መሠረት ንጉሴ በዛብህ", dept: DEPT.PLANNING_ME, phone: null },
  { email: "helen.legese@mom.gov.et", full_name: "ወ/ት ሄለን ለገሰ ሀይሉ", dept: DEPT.PLANNING_ME, phone: null },
  { email: "adamtachew.abat@mom.gov.et", full_name: "አቶ አዳምጣቸው አባት ወንድም", dept: DEPT.ETHICS, phone: "0911-58-89-16" },
  { email: "seyda.said@mom.gov.et", full_name: "ወ/ሮ ሰይዳ ሰይድ አልቃድር", dept: DEPT.INST_CHANGE, phone: null },
  { email: "moges.sibhat@mom.gov.et", full_name: "አቶ ሞገስ ስብሀት አለቤ", dept: DEPT.PR_COMM, phone: "0921-25-05-20" },
  { email: "genet.pawlos@mom.gov.et", full_name: "ወ/ሮ ገነት ጳውሎስ ሊረንሶ", dept: DEPT.PROCUREMENT_FINANCE, phone: "0911-07-76-73" },
  { email: "tadese.yesgat@mom.gov.et", full_name: "አቶ ታደሰ የስጋት ሙኔ", dept: DEPT.PROCUREMENT_FINANCE, phone: "0913-65-13-79" },
  { email: "simret.bekuretsion@mom.gov.et", full_name: "ወ/ሮ ስምረት በኩረፅዮን አስፋው", dept: DEPT.PROCUREMENT_FINANCE, phone: "0910-64-32-16" },
  { email: "meaza.gebreyesus@mom.gov.et", full_name: "ወ/ሮ መዓዛ ገ/እየሱስ መለሰ", dept: DEPT.HR_CAPACITY, phone: null },
  { email: "marta.damtew@mom.gov.et", full_name: "ወ/ሮ ማርታ ዳምጠው ምህረቱ", dept: DEPT.HR_CAPACITY, phone: null },
  { email: "milion.sisay@mom.gov.et", full_name: "አቶ ሚሊዮን ሲሣይ ወልደሰንበት", dept: DEPT.HR_CAPACITY, phone: null },
  { email: "abraham.haile@mom.gov.et", full_name: "አቶ አብርሃም ኃይሌ ታደሰ", dept: DEPT.ICT, phone: "911946435" },
  { email: "mizan.tadese@mom.gov.et", full_name: "ወ/ሮ ሚዛን ታደሰ ፀሐዬ", dept: DEPT.BASIC_SERVICES, phone: null },
  { email: "tsehay.tsegaye@mom.gov.et", full_name: "ወ/ት ፀሐይ ፀጋዬ ሠልፊቆ", dept: DEPT.BASIC_SERVICES, phone: "0913-59-80-23" },
  { email: "melkamu.mulugeta@mom.gov.et", full_name: "አቶ መልካሙ ሙሉጌታ ካሣ", dept: DEPT.BASIC_SERVICES, phone: "0910-27-12-80" },
  { email: "sori.chelchisa@mom.gov.et", full_name: "አቶ ሶሪ ጨልቺሣ ዲባባ", dept: DEPT.ENV_COMMUNITY_DESK, phone: "0912-83-09-33" },
  { email: "sofia.abdulkadir@mom.gov.et", full_name: "ሶፍያ አብዱልቃድር አያኖ (ዶ/ር)", dept: DEPT.MINING_LICENSING_LEAD, phone: "0953-93-91-88" },
  { email: "eskedar.taye@mom.gov.et", full_name: "ወ/ት እስከዳር ታዬ በኩረ", dept: DEPT.LICENSE_ADMIN_DESK, phone: null },
  { email: "hika.wachila@mom.gov.et", full_name: "አቶ ሂካ ዋጭላ አቶምሳ", dept: DEPT.MINING_MEGA_DESK, phone: null },
  { email: "kedir.shikur@mom.gov.et", full_name: "አቶ ከድር ሽኩር ሱልቤቶ", dept: DEPT.LICENSE_ADMIN_DESK, phone: null },
  { email: "ephrem.nisra@mom.gov.et", full_name: "አቶ ኤፍሬም ንስራ ፈረጃ", dept: DEPT.MINING_MEGA_M1, phone: "0913-71-77-68" },
  { email: "eyob.bekele@mom.gov.et", full_name: "እዮብ በቀለ ጁሀር (ዶ/ር)", dept: DEPT.MINING_TRADE_LEAD, phone: "987309390" },
  { email: "jiksa.kidane@mom.gov.et", full_name: "አቶ ጂክሣ ኪዳኔ ዘውገ", dept: DEPT.MINING_TRADE_DESK, phone: null },
  { email: "hailu.sori@mom.gov.et", full_name: "አቶ ኃይሉ ሶሪ ጉተማ", dept: DEPT.ARTISANAL_DESK, phone: "0911-93-33-26" },
  { email: "tefera.alemu@mom.gov.et", full_name: "አቶ ተፈራ አለሙ ዘመድአገኘሁ", dept: DEPT.PETROLEUM_MEGA_LEAD, phone: "0911-88-92-30" },
  { email: "zenebe.taese@mom.gov.et", full_name: "አቶ ዘነበ ታደሰ ተፈራ", dept: DEPT.PETROLEUM_MEGA_DESK, phone: "0973-16-61-30" },
  { email: "engidasew.temere@mom.gov.et", full_name: "አቶ እንግዳሰው ጠመረ ታዬ", dept: DEPT.PROMOTION_DESK, phone: "0912-77-34-64" },
];

// Existing non-Excel MoM users whose English names should be translated to Amharic
const LEGACY_NAME_RENAMES = {
  "abseramihret@gmail.com": { full_name: "አብሰራ ተስፋዬ", dept: DEPT.PLANNING_ME },
  "kt.mulat@yahoo.com": { full_name: "ቆንጂት ተሾመ", dept: DEPT.PLANNING_ME },
  "mesistat16@gmail.com": { full_name: "መሠረት ንጉሴ", dept: DEPT.PLANNING_ME },
  "mom_sector_user@gmail.com": { full_name: "የማዕድን ሚኒስቴር ዘርፍ ተጠቃሚ", dept: null },
};

module.exports = {
  async up(queryInterface) {
    const sequelize = queryInterface.sequelize;
    const now = new Date();
    const passwordHash = await bcrypt.hash("12345678", 10);

    await sequelize.transaction(async (transaction) => {
      const usedPhones = new Set();
      const existingPhones = await sequelize.query(
        `SELECT phone_number FROM users WHERE phone_number IS NOT NULL AND phone_number <> ''`,
        { type: QueryTypes.SELECT, transaction }
      );
      for (const row of existingPhones) {
        usedPhones.add(String(row.phone_number).trim());
      }

      let tempSeq = 1;
      function nextTempPhone() {
        while (true) {
          const candidate = `+25190000${String(tempSeq).padStart(4, "0")}`;
          tempSeq += 1;
          if (!usedPhones.has(candidate)) {
            usedPhones.add(candidate);
            return candidate;
          }
        }
      }

      let createdCount = 0;
      let updatedCount = 0;

      for (const item of EXCEL_USERS) {
        const emailLower = item.email.trim().toLowerCase();
        const found = await sequelize.query(
          `SELECT user_id, phone_number FROM users WHERE LOWER(email) = :email LIMIT 1`,
          { replacements: { email: emailLower }, type: QueryTypes.SELECT, transaction }
        );

        const normalizedExcelPhone = normalizePhone(item.phone);

        if (found.length > 0) {
          const existing = found[0];
          const existingPhone = existing.phone_number && String(existing.phone_number).trim()
            ? String(existing.phone_number).trim()
            : null;
          const finalPhone = existingPhone || normalizedExcelPhone || nextTempPhone();

          await sequelize.query(
            `UPDATE users
             SET full_name = :full_name,
                 government_structure_id = :sectorId,
                 internal_structure_id = :dept,
                 phone_number = :phone,
                 updated_at = :now
             WHERE user_id = :userId`,
            {
              replacements: {
                full_name: item.full_name,
                sectorId: MOM_SECTOR_ID,
                dept: item.dept,
                phone: finalPhone,
                now,
                userId: existing.user_id,
              },
              transaction,
            }
          );
          updatedCount += 1;
        } else {
          const newUserId = uuidv4();
          const finalPhone = normalizedExcelPhone || nextTempPhone();

          await sequelize.query(
            `INSERT INTO users (
              user_id, full_name, email, phone_number, password,
              government_structure_id, internal_structure_id,
              is_active, is_first_logged_in, created_at, updated_at
            ) VALUES (
              :user_id, :full_name, :email, :phone_number, :password,
              :sectorId, :dept,
              true, false, :now, :now
            )`,
            {
              replacements: {
                user_id: newUserId,
                full_name: item.full_name,
                email: emailLower,
                phone_number: finalPhone,
                password: passwordHash,
                sectorId: MOM_SECTOR_ID,
                dept: item.dept,
                now,
              },
              transaction,
            }
          );

          await sequelize.query(
            `INSERT INTO user_roles (user_role_id, user_id, role_id, created_at, updated_at)
             VALUES (:id, :userId, :roleId, :now, :now)`,
            {
              replacements: {
                id: uuidv4(),
                userId: newUserId,
                roleId: DEFAULT_USER_ROLE_ID,
                now,
              },
              transaction,
            }
          );
          createdCount += 1;
        }
      }

      // Rename legacy English MoM users to Amharic and fill temporary phone if missing
      for (const [legacyEmail, info] of Object.entries(LEGACY_NAME_RENAMES)) {
        const found = await sequelize.query(
          `SELECT user_id, phone_number, internal_structure_id FROM users WHERE LOWER(email) = :email LIMIT 1`,
          { replacements: { email: legacyEmail.toLowerCase() }, type: QueryTypes.SELECT, transaction }
        );
        if (found.length > 0) {
          const existing = found[0];
          const existingPhone = existing.phone_number && String(existing.phone_number).trim()
            ? String(existing.phone_number).trim()
            : null;
          const finalPhone = existingPhone || nextTempPhone();
          const finalDept = info.dept || existing.internal_structure_id || null;

          await sequelize.query(
            `UPDATE users
             SET full_name = :full_name,
                 internal_structure_id = :dept,
                 phone_number = :phone,
                 updated_at = :now
             WHERE user_id = :userId`,
            {
              replacements: {
                full_name: info.full_name,
                dept: finalDept,
                phone: finalPhone,
                now,
                userId: existing.user_id,
              },
              transaction,
            }
          );
          updatedCount += 1;
        }
      }

      // Ensure any remaining MoM user with empty phone gets a temporary phone number
      const missingPhones = await sequelize.query(
        `SELECT user_id FROM users WHERE government_structure_id = :sectorId AND (phone_number IS NULL OR phone_number = '')`,
        { replacements: { sectorId: MOM_SECTOR_ID }, type: QueryTypes.SELECT, transaction }
      );
      for (const row of missingPhones) {
        await sequelize.query(
          `UPDATE users SET phone_number = :phone, updated_at = :now WHERE user_id = :userId`,
          { replacements: { phone: nextTempPhone(), now, userId: row.user_id }, transaction }
        );
      }

      console.log(`MoM organogram users reconciled: created=${createdCount}, updated=${updatedCount}`);
    });
  },

  async down() {
    // Non-destructive down
  },
};
