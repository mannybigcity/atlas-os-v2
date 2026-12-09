export const FOLLOW_UP_DRAFT_EDIT_SUMMARY =
  "Owner edited the follow-up draft. Atlas did not email, call, or text anyone.";

type FollowUpDraftEvent = { eventType?: string; actorRole?: string; summary: string; body: string | null };

type FollowUpDraftRecord = {
  nextAction?: string | null;
  events?: FollowUpDraftEvent[];
};

export function isOwnerFollowUpDraftEdit(event: FollowUpDraftEvent) {
  return event.eventType === "next_action_set" &&
    event.actorRole === "client" &&
    event.summary === FOLLOW_UP_DRAFT_EDIT_SUMMARY;
}

/** Only a saved edit of the current next action takes precedence over generated copy. */
export function savedFollowUpDraftBody(item: FollowUpDraftRecord) {
  const body = item.nextAction?.trim();
  if (!body) return null;
  return item.events?.some((event) =>
    isOwnerFollowUpDraftEdit(event) &&
    event.body?.trim() === body,
  ) ? body : null;
}
