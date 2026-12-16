import { connection } from 'next/server';
import { getCurrentUser } from '@/lib/auth';
import { dbErrorMessage, hasDb } from '@/lib/db';


export async function GET() {
  await connection();
  if (!hasDb()) {
    return Response.json({ user: null, warning: 'Database non configurato: imposta DATABASE_URL (Postgres gratuito del Marketplace Vercel, es. Neon).' });
  }
  try {
    const user = await getCurrentUser();
    return Response.json({ user });
  } catch (e) {
    console.error('me', e);
    return Response.json({ user: null, warning: dbErrorMessage(e) });
  }
}
