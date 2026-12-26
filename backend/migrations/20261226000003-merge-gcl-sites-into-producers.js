"use strict";

const { v4: uuidv4 } = require("uuid");
const { QueryTypes } = require("sequelize");

module.exports = {
  async up(queryInterface) {
    // 1. Add region_id & location_details to gcl_producers
    await queryInterface.sequelize.query(`
      ALTER TABLE public.gcl_producers
        ADD COLUMN IF NOT EXISTS region_id UUID NULL REFERENCES public.regions(region_id) ON DELETE SET NULL,
        ADD COLUMN IF NOT EXISTS location_details TEXT NULL;

      CREATE INDEX IF NOT EXISTS idx_gcl_producers_region_id ON public.gcl_producers (region_id);

      -- Allow gcl_facilities.site_id and gcl_daily_reports.site_id to be nullable
      ALTER TABLE public.gcl_facilities ALTER COLUMN site_id DROP NOT NULL;
      ALTER TABLE public.gcl_daily_reports ALTER COLUMN site_id DROP NOT NULL;
    `);

    // 2. Migrate existing gcl_sites into gcl_producers and link their gcl_facilities & gcl_daily_reports
    const sites = await queryInterface.sequelize.query(
      `SELECT site_id, gcl_producer_id, name, code, region, description, is_active FROM public.gcl_sites WHERE deleted_at IS NULL`,
      { type: QueryTypes.SELECT }
    );

    const regions = await queryInterface.sequelize.query(
      `SELECT region_id, name FROM public.regions WHERE deleted_at IS NULL`,
      { type: QueryTypes.SELECT }
    );

    const resolveRegionId = (regionName) => {
      if (!regionName) return null;
      const needle = String(regionName).trim().toLowerCase();
      const match = regions.find(
        (r) =>
          String(r.name || "").trim().toLowerCase() === needle ||
          String(r.name || "").trim().toLowerCase().includes(needle)
      );
      return match ? match.region_id : null;
    };

    for (const site of sites) {
      let producerId = site.gcl_producer_id;
      if (!producerId) {
        const existingProducer = await queryInterface.sequelize.query(
          `SELECT producer_id FROM public.gcl_producers WHERE LOWER(code) = LOWER(:code) OR LOWER(name) = LOWER(:name) LIMIT 1`,
          { replacements: { code: site.code, name: site.name }, type: QueryTypes.SELECT }
        );
        if (existingProducer.length > 0) {
          producerId = existingProducer[0].producer_id;
        } else {
          producerId = uuidv4();
          const regionId = resolveRegionId(site.region);
          await queryInterface.sequelize.query(
            `
            INSERT INTO public.gcl_producers (
              producer_id, name, code, region_id, location_details, description, is_active, created_at, updated_at
            )
            VALUES (
              :producerId, :name, :code, :regionId, :locationDetails, :description, :isActive, NOW(), NOW()
            )
            ON CONFLICT (code) DO NOTHING
            `,
            {
              replacements: {
                producerId,
                name: site.name,
                code: site.code,
                regionId,
                locationDetails: site.region ? `${site.region} Region` : null,
                description: site.description || null,
                isActive: site.is_active !== false,
              },
            }
          );
        }
      }

      // Link gcl_facilities under this site directly to gcl_producer_id
      await queryInterface.sequelize.query(
        `
        UPDATE public.gcl_facilities
        SET gcl_producer_id = :producerId
        WHERE site_id = :siteId AND gcl_producer_id IS NULL
        `,
        { replacements: { producerId, siteId: site.site_id } }
      );

      // Link gcl_daily_reports under this site directly to gcl_producer_id
      await queryInterface.sequelize.query(
        `
        UPDATE public.gcl_daily_reports
        SET gcl_producer_id = :producerId
        WHERE site_id = :siteId AND gcl_producer_id IS NULL
        `,
        { replacements: { producerId, siteId: site.site_id } }
      );
    }

    // Add producer-scoped daily report uniqueness index
    await queryInterface.sequelize.query(`
      CREATE UNIQUE INDEX IF NOT EXISTS uq_gcl_daily_report_producer_facility_date
      ON public.gcl_daily_reports (
        COALESCE(gcl_producer_id, '00000000-0000-0000-0000-000000000000'::uuid),
        COALESCE(facility_id, '00000000-0000-0000-0000-000000000000'::uuid),
        report_date
      )
      WHERE deleted_at IS NULL AND gcl_producer_id IS NOT NULL;
    `);
  },

  async down(queryInterface) {
    await queryInterface.sequelize.query(`
      DROP INDEX IF EXISTS uq_gcl_daily_report_producer_facility_date;
      DROP INDEX IF EXISTS idx_gcl_producers_region_id;
      ALTER TABLE public.gcl_producers DROP COLUMN IF EXISTS location_details;
      ALTER TABLE public.gcl_producers DROP COLUMN IF EXISTS region_id;
    `);
  },
};
