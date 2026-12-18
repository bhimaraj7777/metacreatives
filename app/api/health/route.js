export const dynamic = "force-dynamic";
export async function GET() {
  const headers = { "Cache-Control": "no-store" };
  const base = process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (!base)
    return Response.json({ frontend: true, mode: "standalone" }, { headers });
  try {
    const r = await fetch(base + "/functions/v1/operations", {
      signal: AbortSignal.timeout(7000),
      cache: "no-store",
    });
    const { database, worker, workerErrors } = await r.json();
    const ok =
      r.ok && database === true && worker === true && workerErrors === 0;
    return Response.json(
      {
        frontend: true,
        database: database === true,
        worker: worker === true,
        workerErrors,
      },
      { status: ok ? 200 : 503, headers },
    );
  } catch {
    return Response.json(
      { frontend: true, backend: false },
      { status: 503, headers },
    );
  }
}
