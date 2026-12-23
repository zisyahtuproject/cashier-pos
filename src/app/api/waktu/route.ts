// Jam server Next, sumber yang sama dengan initialBoot.fetchedAt. Tidak di-cache service worker (/api/).
export const dynamic = 'force-dynamic';

export function GET() {
  return Response.json({ now: new Date().toISOString() });
}
