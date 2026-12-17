type PreviewInput = { requestId: string; company: string; contact: string; email: string; phone: string; service: string; details: string };
export const PREVIEW_COMPANY: string;
export function matchesSecret(actual: string | null, expected: string | undefined): boolean;
export function parsePreview(value: unknown): PreviewInput | null;
export function processPreview(value: unknown, deps: {
  save(input: PreviewInput): Promise<{ lead_id: string; created: boolean; notified: boolean } | undefined>;
  notify(input: PreviewInput): Promise<{sent: boolean}>;
  markNotified(input: PreviewInput): Promise<void>;
}): Promise<{status: number; body: Record<string, unknown>}>;
