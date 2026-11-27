/**
 * Supabase adapter placeholder.
 *
 * This New Project workspace has no access to the production Supabase project.
 * When secrets are bound (NEXT_PUBLIC_SUPABASE_URL + SUPABASE_SERVICE_ROLE_KEY on server),
 * swap sql() calls in adapters or point DATABASE_URL at the Supabase Postgres connection.
 *
 * Never expose the service role key to the browser.
 */

export function isSupabaseConfigured() {
  return Boolean(
    process.env.NEXT_PUBLIC_SUPABASE_URL &&
      (process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.DATABASE_URL),
  );
}

export function getSupabasePublicConfig() {
  return {
    url: process.env.NEXT_PUBLIC_SUPABASE_URL || null,
    anonKeyConfigured: Boolean(process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY),
  };
}
