import { timingSafeEqual } from 'node:crypto';

export const PREVIEW_COMPANY = "Pewter's Preschool Academy";
const PREVIEW_EMAIL = "party-test@example.invalid";
const PREVIEW_ID = "sis-booking-preview-pewters-preschool-v1";
export function matchesSecret(actual, expected) {
  if (typeof actual !== "string" || typeof expected !== "string" || expected.length < 32) return false;
  const a = Buffer.from(actual), b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}
export function parsePreview(value) {
  if (!value || typeof value !== "object" || Array.isArray(value) ||
    value.company !== PREVIEW_COMPANY || value.consent !== true) return null;
  const service = value.service;
  if (!["Splatter Paint Party", "Paint Your Own Sign"].includes(service)) return null;
  if (typeof value.details !== "string" || value.details.trim().length < 2 || value.details.length > 1500) return null;
  return {
    requestId: PREVIEW_ID, company: PREVIEW_COMPANY, contact: "SIS QA",
    email: PREVIEW_EMAIL, phone: "", service,
    details: "[TEST ONLY] " + value.details.trim(),
  };
}
export async function processPreview(value, { save, notify, markNotified }) {
  const input = parsePreview(value);
  if (!input) return { status: 400, body: { ok: false, error: "invalid_test_request" } };
  const row = await save(input);
  if (!row?.lead_id) throw Error("no_sis_lead");
  if (row.notified) return { status: 200, body: { ok: true, created: false, notified: true, requestId: input.requestId } };
  const notification = await notify(input);
  if (!notification.sent) return { status: 502, body: { ok: false, saved: true, notified: false, error: "notification_pending", requestId: input.requestId } };
  await markNotified(input);
  return { status: 201, body: { ok: true, created: Boolean(row.created), notified: true, requestId: input.requestId } };
}
