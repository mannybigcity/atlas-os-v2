import type { AmandaDeskInfo } from "./amanda-outreach.ts";
import type { NextMessageResult } from "./next-message-engine.ts";
import { deskDateOnly, deskDayKey, deskTimeZone, shiftDateOnly } from "../desk-time.ts";

export type DeskFollowUpDraftControls = {
  opportunityId: string;
  organizationId: string;
  contactEmail: string | null;
  contactPhone?: string | null;
  contactName: string | null;
  draftBody: string;
  savedDraftBody?: string | null;
  /** Present when Amanda can write to this prospect (a business with an email, not an inbound homeowner). */
  amanda?: AmandaDeskInfo;
  /** Recommended message for the in-desk compose box (AFE and SIS). */
  engine?: NextMessageResult | null;
  fromEmail?: string;
  previewOrgSlug?: string;
  workspaceSlug?: string;
};

export type DeskFollowUpItem = {
  id: string;
  title: string;
  detail: string | null;
  dueAt: string;
  href?: string;
  draftControls?: DeskFollowUpDraftControls;
  /** True for records Atlas seeded into a trial desk as examples. */
  sample?: boolean;
};

export type DeskFollowUpQueues = {
  overdue: DeskFollowUpItem[];
  today: DeskFollowUpItem[];
  tomorrow: DeskFollowUpItem[];
  later: DeskFollowUpItem[];
};

export function parseDeskDate(value: string | null | undefined): Date | null {
  const raw = String(value ?? "").trim();
  if (!raw) return null;

  const dateOnly = /^(\d{4})-(\d{2})-(\d{2})$/.exec(raw);
  if (dateOnly) {
    return new Date(Number(dateOnly[1]), Number(dateOnly[2]) - 1, Number(dateOnly[3]));
  }

  const parsed = new Date(raw);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

export function startOfLocalDay(date = new Date()) {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

export function addLocalDays(date: Date, amount: number) {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() + amount);
}

export function isSameLocalDay(left: Date, right: Date) {
  return (
    left.getFullYear() === right.getFullYear() &&
    left.getMonth() === right.getMonth() &&
    left.getDate() === right.getDate()
  );
}

/**
 * Buckets by the owner's calendar day (DESK_TIMEZONE), not the server's. A
 * check-in due Tuesday must not show under Today at 8pm Monday in Texas just
 * because UTC already rolled over.
 */
export function bucketFollowUpQueues(
  items: DeskFollowUpItem[],
  now = new Date(),
  timeZone = deskTimeZone(),
): DeskFollowUpQueues {
  const today = deskDateOnly(now, timeZone);
  const tomorrow = shiftDateOnly(today, 1);
  const queues: DeskFollowUpQueues = {
    overdue: [],
    today: [],
    tomorrow: [],
    later: [],
  };

  for (const item of items) {
    const dueDay = deskDayKey(item.dueAt, timeZone);
    if (!dueDay) continue;

    if (dueDay < today) {
      queues.overdue.push(item);
    } else if (dueDay === today) {
      queues.today.push(item);
    } else if (dueDay === tomorrow) {
      queues.tomorrow.push(item);
    } else {
      queues.later.push(item);
    }
  }

  const byDue = (left: DeskFollowUpItem, right: DeskFollowUpItem) =>
    (deskDayKey(left.dueAt, timeZone) ?? "").localeCompare(deskDayKey(right.dueAt, timeZone) ?? "");

  queues.overdue.sort(byDue);
  queues.today.sort(byDue);
  queues.tomorrow.sort(byDue);
  queues.later.sort(byDue);
  return queues;
}
