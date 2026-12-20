import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";
import { createServiceClient } from "@/lib/supabase/service";
import { sendSisBookingNotification } from "@/server/notifications/resend";
import { matchesSecret, processPreview } from "@/server/sis-booking/booking-preview.mjs";

export const runtime = "nodejs";
function respond(body: object, status: number) {
  return NextResponse.json(body, { status, headers: { "Cache-Control": "no-store" } });
}
export async function POST(req: NextRequest) {
  if (process.env.VERCEL_ENV === "production" || process.env.CONTEXT === "production" ||
      process.env.SIS_BOOKING_PREVIEW_ENABLED !== "true" ||
      !matchesSecret(req.headers.get("authorization"), `Bearer ${process.env.SIS_BOOKING_PREVIEW_SHARED_SECRET ?? ""}`) ||
      (process.env.SIS_BOOKING_PREVIEW_SHARED_SECRET?.length ?? 0) < 32) {
    return respond({ ok: false, error: "not_found" }, 404);
  }
  if (!req.headers.get("content-type")?.includes("application/json")) return respond({ ok:false },415);
  let payload;
  try { const raw = await req.text(); if (raw.length > 4096) return respond({ ok:false },413); payload = JSON.parse(raw); }
  catch { return respond({ ok:false },400); }
  try {
    const supabase = createServiceClient();
    const result = await processPreview(payload, {
      save: async (input: { requestId: string; company: string; contact: string; email: string; service: string; details: string }) => {
        const { data, error } = await supabase.rpc("capture_sis_booking_preview", {
          p_request_id: input.requestId, p_company: input.company,
          p_contact: input.contact, p_email: input.email, p_service: input.service,
          p_details: input.details,
        });
        if (error) throw new Error("sis_save_failed");
        return data?.[0];
      },
      notify: sendSisBookingNotification,
      markNotified: async (input: {requestId: string}) => {
        const { error } = await supabase.rpc("mark_sis_booking_preview_notified", { p_request_id: input.requestId });
        if (error) throw new Error("sis_notification_marker_failed");
      },
    });
    return respond(result.body, result.status);
  } catch { return respond({ ok: false, error: "unavailable" }, 503); }
}
