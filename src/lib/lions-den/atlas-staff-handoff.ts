export type AtlasStaffRole = "atlas" | "hunter" | "micah" | "david" | "amanda";

export function staffHandoffLine(role: AtlasStaffRole | null, spanish = false) {
  if (role === "hunter") return "Handed to HUNTER.";
  if (role === "micah") return "Handed to MICAH.";
  if (role === "david") return spanish ? "Consulté con David." : "I checked with David.";
  return null;
}

/** Remove stored prefixes so old and new chats display one handoff line. */
export function stripStaffHandoff(role: AtlasStaffRole | null, answer: string) {
  const lines = [staffHandoffLine(role), staffHandoffLine(role, true)];
  if (role === "david") lines.push("Handed to DAVID.");
  const prefix = lines.find((line) => line && answer.startsWith(line));
  return prefix ? answer.slice(prefix.length).trim() : answer;
}

export function withStaffHandoff(role: AtlasStaffRole | null, answer: string) {
  const line = staffHandoffLine(role);
  if (!line || !answer) return answer;
  const body = stripStaffHandoff(role, answer);
  return body ? `${line} ${body}`.slice(0, 1600) : line;
}
