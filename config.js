

/* =========================================
   U-MEAL PRO V1
   CONFIGURATION SUPABASE
   Version 2.3.1
   ========================================= */

(() => {
  'use strict';

  const SUPABASE_URL =
    'https://zuaalgnjwdimftdeudws.supabase.co';

  const SUPABASE_ANON_KEY =
    'sb_publishable_meaaEyj1xrffChoJJzfArw_Mc6hyyG1';

  try {
    if (!SUPABASE_URL || !SUPABASE_ANON_KEY) {
      throw new Error('URL Supabase ou clé publique absente.');
    }

    const parsedUrl = new URL(SUPABASE_URL);

    if (
      parsedUrl.protocol !== 'https:' ||
      !parsedUrl.hostname.endsWith('.supabase.co')
    ) {
      throw new Error('URL Supabase invalide.');
    }

    if (
      !SUPABASE_ANON_KEY.startsWith('sb_publishable_') &&
      !SUPABASE_ANON_KEY.startsWith('eyJ')
    ) {
      throw new Error('Format de clé publique Supabase non reconnu.');
    }

    const config = Object.freeze({
      version: '2.3.1',

      supabaseUrl: SUPABASE_URL,
      supabaseAnonKey: SUPABASE_ANON_KEY,

      SUPABASE_URL,
      SUPABASE_ANON_KEY,
      SUPABASE_PUBLISHABLE_KEY: SUPABASE_ANON_KEY
    });

    window.UM_CONFIG = config;
    window.UMEAL_CONFIG = config;

    console.info(
      '[U-MEAL PRO] Configuration Supabase chargée.',
      config.version
    );

  } catch (error) {
    window.UM_CONFIG = null;
    window.UMEAL_CONFIG = null;

    console.error(
      '[U-MEAL PRO] Erreur de configuration Supabase :',
      error.message
    );
  }
})();
