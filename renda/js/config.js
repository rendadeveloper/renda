/* ==========================================================================
   config.js - the ONLY file you edit to switch cloud sync on.

   Leave both values empty and Renda works exactly as before: a guest app
   that keeps everything in your browser, with no network requests.

   To turn accounts and sync on, follow SETUP-SUPABASE.md, then paste:
     supabaseUrl      your project URL, like "https://abcdxyz.supabase.co"
     supabaseAnonKey  your project's "anon" (public) key

   SAFE TO PUT HERE: the anon key is designed to be visible in a browser.
   Your data is protected by the row-level security rules in
   supabase/schema.sql, which let each account read and write only its own row.

   NEVER PUT HERE: the "service_role" key. It bypasses all protection.
   ========================================================================== */

Renda.config = {
  supabaseUrl: "",
  supabaseAnonKey: ""
};
