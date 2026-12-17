import { timingSafeEqual } from "node:crypto";
const respond = (data, status) => Response.json(data, { status, headers: { "Cache-Control": "no-store" } });
export function makePreviewGateway(env, dispatch = fetch) {
  return async function handler(request) {
    const staff = env.SIS_BOOKING_PREVIEW_STAFF_CODE;
    const shared = env.SIS_BOOKING_PREVIEW_SHARED_SECRET;
    if (env.CONTEXT === "production" || env.SIS_BOOKING_PREVIEW_ENABLED !== "true" ||
        !staff || staff.length < 32 || !shared || shared.length < 32 || staff === shared) return respond({ok:false},404);
    if (request.method !== "POST") return respond({ok:false},405);
    // Browser submits only to this same Netlify origin. The Atlas secret never leaves the server.
    if (request.headers.get("origin") !== new URL(request.url).origin) return respond({ok:false},403);
    const candidate = Buffer.from(request.headers.get("x-sis-preview-code") ?? "");
    const expected = Buffer.from(staff);
    if (candidate.length !== expected.length || !timingSafeEqual(candidate, expected)) return respond({ok:false},403);
    if (!request.headers.get("content-type")?.includes("application/json")) return respond({ok:false},415);
    let destination, raw;
    try {
      destination = new URL("/api/sis/booking-preview", env.SIS_BOOKING_PREVIEW_ATLAS_ORIGIN);
      if (destination.protocol !== "https:" || destination.username || destination.password ||
          ["atlasforentrepreneurs.com","www.atlasforentrepreneurs.com"].includes(destination.hostname)) return respond({ok:false},503);
      raw = await request.text();
      if (raw.length > 4096) return respond({ok:false},413);
      JSON.parse(raw);
    } catch { return respond({ok:false},400); }
    try {
      const result = await dispatch(destination, {
        method:"POST", redirect:"error", signal:AbortSignal.timeout(12000),
        headers:{"Content-Type":"application/json",Authorization:`Bearer ${shared}`}, body:raw
      });
      const reply = await result.json();
      return respond({ok:reply.ok === true, saved:reply.saved === true, notified:reply.notified === true,
        requestId:typeof reply.requestId === "string" ? reply.requestId : undefined},result.status);
    } catch { return respond({ok:false},503); }
  };
}
export default makePreviewGateway(process.env);
