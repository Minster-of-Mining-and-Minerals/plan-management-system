"use strict";

module.exports = {
  async up(queryInterface) {
    await queryInterface.sequelize.query(`
      CREATE TABLE IF NOT EXISTS public.user_companies (
        user_company_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        user_id UUID NOT NULL REFERENCES public.users(user_id) ON DELETE CASCADE,
        company_id UUID NOT NULL REFERENCES public.companies(company_id) ON DELETE CASCADE,
        company_structure_id UUID NULL REFERENCES public.company_structures(company_structure_id) ON DELETE SET NULL,
        is_primary BOOLEAN NOT NULL DEFAULT false,
        is_active BOOLEAN NOT NULL DEFAULT true,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        CONSTRAINT uq_user_companies_user_company UNIQUE (user_id, company_id)
      );

      CREATE INDEX IF NOT EXISTS idx_user_companies_user_id ON public.user_companies (user_id) WHERE is_active = true;
      CREATE INDEX IF NOT EXISTS idx_user_companies_company_id ON public.user_companies (company_id) WHERE is_active = true;

      -- Non-disruptive backfill for all existing company users
      INSERT INTO public.user_companies (user_company_id, user_id, company_id, company_structure_id, is_primary, is_active, created_at, updated_at)
      SELECT gen_random_uuid(), u.user_id, u.company_id, u.company_structure_id, true, true, NOW(), NOW()
      FROM public.users u
      WHERE u.company_id IS NOT NULL
      ON CONFLICT (user_id, company_id) DO NOTHING;
    `);
  },

  async down(queryInterface) {
    await queryInterface.sequelize.query(`
      DROP TABLE IF EXISTS public.user_companies;
    `);
  },
};
