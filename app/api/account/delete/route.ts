import { NextResponse } from 'next/server';
import { createClient as createSupabaseClient } from '@supabase/supabase-js';
import { createAdminClient, createClient } from '@/lib/supabase/server';
import { blocksDeletion, removeUserFiles } from '@/lib/server/accountData';
import { readJsonBody } from '@/lib/server/requestBody';

/**
 * Permanently deletes the caller's account. The password is re-checked so a
 * left-open session cannot erase someone's data. Database rows cascade from
 * auth.users; stored files are removed first because storage does not cascade.
 */
export async function POST(request: Request) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user?.email) return NextResponse.json({ error: 'Not authenticated.' }, { status: 401 });

  let password: unknown;
  try { ({ password } = await readJsonBody(request, 2048) as { password?: unknown }); }
  catch { return NextResponse.json({ error: 'Invalid request body.' }, { status: 400 }); }
  if (typeof password !== 'string' || !password) return NextResponse.json({ error: 'Enter your password.' }, { status: 400 });

  // A throwaway client so the check never touches the browser's session cookies.
  const verifier = createSupabaseClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
  const { data: check, error: checkError } = await verifier.auth.signInWithPassword({ email: user.email, password });
  if (checkError || check.user?.id !== user.id) return NextResponse.json({ error: 'Password is incorrect.' }, { status: 403 });
  // Revoke only the verification session; the browser's own session stays until deletion succeeds.
  await verifier.auth.signOut({ scope: 'local' });

  const admin = createAdminClient();
  const { data: subscription, error: subError } = await admin.from('subscriptions')
    .select('status, cancel_at_period_end').eq('user_id', user.id).maybeSingle();
  if (subError) {
    console.error('Account deletion: subscription lookup failed:', subError);
    return NextResponse.json({ error: 'Could not delete your account. Try again.' }, { status: 500 });
  }
  if (blocksDeletion(subscription)) {
    return NextResponse.json({ error: 'Cancel your subscription from Billing before deleting your account.' }, { status: 409 });
  }

  try {
    await removeUserFiles(admin, user.id);
  } catch (error) {
    console.error('Account deletion: file removal failed:', error);
    return NextResponse.json({ error: 'Could not delete your account. Try again.' }, { status: 500 });
  }
  const { error: deleteError } = await admin.auth.admin.deleteUser(user.id);
  if (deleteError) {
    console.error('Account deletion: auth user delete failed:', deleteError);
    return NextResponse.json({ error: 'Your files were removed but the account could not be deleted. Try again.' }, { status: 500 });
  }

  // The user no longer exists server-side; clear this browser's session cookies.
  await supabase.auth.signOut({ scope: 'local' });
  return NextResponse.json({ deleted: true });
}
