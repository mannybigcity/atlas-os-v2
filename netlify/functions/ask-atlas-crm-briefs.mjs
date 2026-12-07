// Intentionally disabled by default; the database also requires explicit workspace opt-in.
export const config = { schedule: "*/15 * * * *" };

export async function runAtlasCrmBriefs(env = process.env, fetcher = fetch) {
  if (env.ASK_ATLAS_CRM_BRIEFS_ENABLED !== "true") return new Response(null, { status: 204 });

  const base = env.NEXT_PUBLIC_SUPABASE_URL?.replace(/\/$/, "");
  const key = env.SUPABASE_SERVICE_ROLE_KEY;
  if (!base || !key) return new Response("Ask Atlas briefs are not configured", { status: 503 });

  try {
    const result = await fetcher(`${base}/rest/v1/rpc/generate_ask_atlas_crm_briefs`, {
      method: "POST",
      headers: { apikey: key, authorization: `Bearer ${key}`, "content-type": "application/json" },
      body: "{}",
      signal: AbortSignal.timeout(15_000),
    });
    if (result.ok) return new Response(null, { status: 204 });
    console.error("Ask Atlas brief RPC failed", result.status);
  } catch {
    console.error("Ask Atlas brief RPC unavailable");
  }
  return new Response("Ask Atlas brief generation failed", { status: 502 });
}

export default async function handler() {
  return runAtlasCrmBriefs();
}
