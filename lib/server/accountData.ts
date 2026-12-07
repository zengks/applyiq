import type { SupabaseClient } from '@supabase/supabase-js';

/** Every user-owned table, its owner column, and a unique key for stable paging. Keep in step with migrations. */
export const EXPORT_TABLES = [
  ['profiles', 'id', 'id'],
  ['applications', 'user_id', 'id'],
  ['resumes', 'user_id', 'id'],
  ['application_materials', 'user_id', 'id'],
  ['application_submissions', 'user_id', 'id'],
  ['application_status_events', 'user_id', 'id'],
  ['application_contacts', 'user_id', 'id'],
  ['application_interviews', 'user_id', 'id'],
  ['application_follow_up_drafts', 'user_id', 'id'],
  ['subscriptions', 'user_id', 'user_id'],
  ['api_usage', 'user_id', 'id'],
] as const;

const PAGE = 1000;
const RESUME_BUCKET = 'resumes';

/** Reads all rows a user owns, page by page; PostgREST caps a single response. */
async function readAll(client: SupabaseClient, table: string, ownerColumn: string, key: string, userId: string) {
  const rows: Record<string, unknown>[] = [];
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await client.from(table).select('*').eq(ownerColumn, userId)
      .order(key).range(from, from + PAGE - 1);
    if (error) throw new Error(`Export failed reading ${table}: ${error.message}`);
    rows.push(...(data ?? []));
    if (!data || data.length < PAGE) return rows;
  }
}

/** Lists every stored résumé file path in the user's folder. */
export async function listUserFiles(client: SupabaseClient, userId: string): Promise<string[]> {
  const paths: string[] = [];
  for (let offset = 0; ; offset += PAGE) {
    const { data, error } = await client.storage.from(RESUME_BUCKET).list(userId, { limit: PAGE, offset, sortBy: { column: 'name', order: 'asc' } });
    if (error) throw new Error(`Could not list stored files: ${error.message}`);
    paths.push(...(data ?? []).map(file => `${userId}/${file.name}`));
    if (!data || data.length < PAGE) return paths;
  }
}

export async function buildAccountExport(client: SupabaseClient, user: { id: string; email?: string | null; created_at?: string }) {
  const tables: Record<string, Record<string, unknown>[]> = {};
  for (const [table, owner, key] of EXPORT_TABLES) tables[table] = await readAll(client, table, owner, key, user.id);
  return {
    exportedAt: new Date().toISOString(),
    account: { id: user.id, email: user.email ?? null, createdAt: user.created_at ?? null },
    // Original uploads are listed by path; download them from Resume Vault.
    files: await listUserFiles(client, user.id),
    tables,
  };
}

/** Removes the user's stored files. Safe to repeat: an empty folder lists nothing. */
export async function removeUserFiles(admin: SupabaseClient, userId: string) {
  // Re-list after each batch: removing shifts later pages.
  for (;;) {
    const paths = await listUserFiles(admin, userId);
    if (!paths.length) return;
    const { error } = await admin.storage.from(RESUME_BUCKET).remove(paths.slice(0, PAGE));
    if (error) throw new Error(`Could not remove stored files: ${error.message}`);
  }
}

const OPEN_SUBSCRIPTION = new Set(['active', 'trialing', 'past_due', 'unpaid']);

/** True when a Stripe subscription would keep billing after the account is gone. */
export function blocksDeletion(subscription: { status: string | null; cancel_at_period_end: boolean | null } | null) {
  return !!subscription?.status && OPEN_SUBSCRIPTION.has(subscription.status) && !subscription.cancel_at_period_end;
}
