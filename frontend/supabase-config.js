/* Cliente público do Supabase. A publishable key pode ficar no navegador;
   permissões de dados são protegidas pelas políticas RLS do banco. */
(function () {
  const SUPABASE_URL = "https://gzvkfxjrvxioclgxrldq.supabase.co";
  const SUPABASE_PUBLISHABLE_KEY = "sb_publishable_qHEC5OIWCYnZuLxqQocA7w_2oQrglXN";

  if (!window.supabase || !window.supabase.createClient) {
    throw new Error("Biblioteca do Supabase não foi carregada.");
  }

  window.supabaseClient = window.supabase.createClient(
    SUPABASE_URL,
    SUPABASE_PUBLISHABLE_KEY,
    {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true
      }
    }
  );
})();
