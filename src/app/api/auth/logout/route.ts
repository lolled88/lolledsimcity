import { endSession } from '@/lib/auth';


export async function POST() {
  try {
    await endSession();
  } catch (e) {
    console.error('logout', e);
  }
  return Response.json({ ok: true });
}
