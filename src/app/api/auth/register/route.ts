import { randomUUID } from 'node:crypto';
import { query, dbErrorMessage, hasDb } from '@/lib/db';
import { hashPassword, startSession, validEmail } from '@/lib/auth';
import type { AuthUser } from '@/lib/apiTypes';


export async function POST(request: Request) {
  if (!hasDb()) return Response.json({ error: 'Database not configured (DATABASE_URL missing).' }, { status: 503 });
  try {
    const body = (await request.json().catch(() => null)) as { name?: unknown; email?: unknown; password?: unknown } | null;
    const name = typeof body?.name === 'string' ? body.name.trim() : '';
    const email = typeof body?.email === 'string' ? body.email.trim().toLowerCase() : '';
    const password = typeof body?.password === 'string' ? body.password : '';
    if (name.length < 2 || name.length > 40) return Response.json({ error: 'Enter a name (2-40 characters).' }, { status: 400 });
    if (!validEmail(email)) return Response.json({ error: 'Inserisci un\'email valida.' }, { status: 400 });
    if (password.length < 8 || password.length > 200) return Response.json({ error: 'Password must be at least 8 characters.' }, { status: 400 });
    const id = randomUUID();
    try {
      await query('INSERT INTO users (id, email, name, password_hash) VALUES ($1, $2, $3, $4)', [id, email, name, hashPassword(password)]);
    } catch (e) {
      if ((e as { code?: string }).code === '23505') return Response.json({ error: 'An account with this email already exists.' }, { status: 409 });
      throw e;
    }
    await startSession(id);
    const user: AuthUser = { id, email, name };
    return Response.json({ user });
  } catch (e) {
    console.error('register', e);
    return Response.json({ error: dbErrorMessage(e) }, { status: 500 });
  }
}
