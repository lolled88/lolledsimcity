import { query, dbErrorMessage, hasDb } from '@/lib/db';
import { startSession, verifyPassword } from '@/lib/auth';
import type { AuthUser } from '@/lib/apiTypes';


export async function POST(request: Request) {
  if (!hasDb()) return Response.json({ error: 'Database non configurato (DATABASE_URL mancante).' }, { status: 503 });
  try {
    const body = (await request.json().catch(() => null)) as { email?: unknown; password?: unknown } | null;
    const email = typeof body?.email === 'string' ? body.email.trim().toLowerCase() : '';
    const password = typeof body?.password === 'string' ? body.password : '';
    if (!email || !password) return Response.json({ error: 'Inserisci email e password.' }, { status: 400 });
    const r = await query<AuthUser & { password_hash: string }>(
      'SELECT id, email, name, password_hash FROM users WHERE email = $1',
      [email],
    );
    const row = r.rows[0];
    if (!row || !verifyPassword(password, row.password_hash)) {
      return Response.json({ error: 'Email o password errati.' }, { status: 401 });
    }
    await startSession(row.id);
    const user: AuthUser = { id: row.id, email: row.email, name: row.name };
    return Response.json({ user });
  } catch (e) {
    console.error('login', e);
    return Response.json({ error: dbErrorMessage(e) }, { status: 500 });
  }
}
