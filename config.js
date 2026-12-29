
/* =========================================
   U-MEAL PRO V1
   CONFIGURATION SUPABASE
   Version 2.3.0
   ========================================= */

(() => {
  'use strict';

  const SUPABASE_URL =
    'https://zuaalgnjwdimftdeudws.supabase.co';

  const SUPABASE_ANON_KEY =
    'sb_publishable_meaaEyj1xrffChoJJzfArw_Mc6hyyG1';

  if (!SUPABASE_URL || !SUPABASE_ANON_KEY) {
    console.error('[U-MEAL PRO] Configuration Supabase absente.');
    return;
  }

  const config = Object.freeze({
    supabaseUrl: SUPABASE_URL,
    supabaseAnonKey: SUPABASE_ANON_KEY,

    SUPABASE_URL,
    SUPABASE_ANON_KEY,
    SUPABASE_PUBLISHABLE_KEY: SUPABASE_ANON_KEY
  });

  window.UM_CONFIG = config;
  window.UMEAL_CONFIG = config;

  console.info('[U-MEAL PRO] Configuration Supabase chargée.');
})();


