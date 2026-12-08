import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { buildAccountExport } from '@/lib/server/accountData';

/** Downloads everything the caller owns as JSON. Reads run under the caller's own row-level security. */
export async function GET() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: 'Not authenticated.' }, { status: 401 });

  try {
    const data = await buildAccountExport(supabase, user);
    const day = data.exportedAt.slice(0, 10);
    return new NextResponse(JSON.stringify(data, null, 2), {
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        'Content-Disposition': `attachment; filename="applyiq-export-${day}.json"`,
        'Cache-Control': 'no-store',
      },
    });
  } catch (error) {
    console.error('Account export failed:', error);
    return NextResponse.json({ error: 'Could not build your export. Try again.' }, { status: 500 });
  }
}
