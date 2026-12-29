

/* =========================================
   U-MEAL PRO V1
   CONFIGURATION SUPABASE
   Version 2.2.0
   ========================================= */

(() => {
  'use strict';

  const SUPABASE_URL =
    'https://zuaalgnjwdimftdeudws.supabase.co';

  const SUPABASE_ANON_KEY =
    'sb_publishable_meaaEyj1xrffChoJJzfArw_Mc6hyyG1';

  window.UM_CONFIG = Object.freeze({
    supabaseUrl: SUPABASE_URL,
    supabaseAnonKey: SUPABASE_ANON_KEY,
    SUPABASE_URL,
    SUPABASE_ANON_KEY,
    SUPABASE_PUBLISHABLE_KEY: SUPABASE_ANON_KEY
  });

  // Compatibilité avec les anciens modules
  window.UMEAL_CONFIG = window.UM_CONFIG;

})();
