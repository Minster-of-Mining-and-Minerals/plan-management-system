"use strict";

module.exports = {
  async up(queryInterface) {
    await queryInterface.sequelize.query(`
      ALTER TABLE public.user_sessions
        ADD COLUMN IF NOT EXISTS gcl_producer_id UUID NULL;
      CREATE INDEX IF NOT EXISTS idx_user_sessions_gcl_producer_id ON public.user_sessions (gcl_producer_id);

      ALTER TABLE public.user_device_restrictions
        ADD COLUMN IF NOT EXISTS gcl_producer_id UUID NULL;
      CREATE INDEX IF NOT EXISTS idx_user_device_restrictions_gcl_producer_id ON public.user_device_restrictions (gcl_producer_id);

      ALTER TABLE public.ip_restrictions
        ADD COLUMN IF NOT EXISTS gcl_producer_id UUID NULL;
      CREATE INDEX IF NOT EXISTS idx_ip_restrictions_gcl_producer_id ON public.ip_restrictions (gcl_producer_id);

      ALTER TABLE public.session_security_logs
        ADD COLUMN IF NOT EXISTS gcl_producer_id UUID NULL;
      CREATE INDEX IF NOT EXISTS idx_session_security_logs_gcl_producer_id ON public.session_security_logs (gcl_producer_id);
    `);
  },

  async down(queryInterface) {
    await queryInterface.sequelize.query(`
      DROP INDEX IF EXISTS idx_session_security_logs_gcl_producer_id;
      ALTER TABLE public.session_security_logs DROP COLUMN IF EXISTS gcl_producer_id;

      DROP INDEX IF EXISTS idx_ip_restrictions_gcl_producer_id;
      ALTER TABLE public.ip_restrictions DROP COLUMN IF EXISTS gcl_producer_id;

      DROP INDEX IF EXISTS idx_user_device_restrictions_gcl_producer_id;
      ALTER TABLE public.user_device_restrictions DROP COLUMN IF EXISTS gcl_producer_id;

      DROP INDEX IF EXISTS idx_user_sessions_gcl_producer_id;
      ALTER TABLE public.user_sessions DROP COLUMN IF EXISTS gcl_producer_id;
    `);
  },
};
