export const ATLAS_STAFF_MIN_WIDTH = 272;
export const ATLAS_STAFF_MAX_WIDTH = 704;
const WIDTH_STEP = 24;

export function atlasStaffMaxWidth(viewportWidth: number) {
  return Math.max(ATLAS_STAFF_MIN_WIDTH, Math.min(ATLAS_STAFF_MAX_WIDTH, Math.floor(viewportWidth * 0.4)));
}

export function clampAtlasStaffWidth(width: number, maxWidth = ATLAS_STAFF_MAX_WIDTH) {
  if (!Number.isFinite(width)) return ATLAS_STAFF_MIN_WIDTH;
  return Math.min(maxWidth, Math.max(ATLAS_STAFF_MIN_WIDTH, Math.round(width)));
}

export function atlasStaffWidthKey(organizationId: string) {
  return `lions-den-atlas-staff-width:${organizationId || "desk"}`;
}

export function atlasStaffWidthFromKey(key: string, width: number, maxWidth: number) {
  if (key === "Home") return ATLAS_STAFF_MIN_WIDTH;
  if (key === "End") return maxWidth;
  if (key === "ArrowLeft") return clampAtlasStaffWidth(width + WIDTH_STEP, maxWidth);
  if (key === "ArrowRight") return clampAtlasStaffWidth(width - WIDTH_STEP, maxWidth);
  return null;
}
