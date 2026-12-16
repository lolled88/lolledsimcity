import { connection } from 'next/server';
import { getCurrentUser } from '@/lib/auth';
import { dbErrorMessage, hasDb } from '@/lib/db';


export async function GET() {
  await connection();
  if (!hasDb()) {
    return Response.json({ user: null, warning: 'Database not configured: set DATABASE_URL (free Vercel Marketplace Postgres, e.g. Neon).' });
  }
  try {
    const user = await getCurrentUser();
    return Response.json({ user });
  } catch (e) {
    console.error('me', e);
    return Response.json({ user: null, warning: dbErrorMessage(e) });
  }
}
