import { publishedPlacePhone } from "./prospect-places.ts";

export const ASK_ATLAS_TODAY_MAX_ITEMS = 3;
export const ASK_ATLAS_TODAY_RECORD_LIMIT = 200;
export const ASK_ATLAS_TODAY_CALL_STAGES = ["ready_for_follow_up", "follow_up_queued"] as const;
export const ASK_ATLAS_TODAY_CLOSED_STAGES = ["won", "lost", "archived"] as const;

export type AskAtlasTodayIntent = "calls" | "due" | "both";
export type AskAtlasTodayRecord = {
  id: string;
  name: string;
  stage: string;
  dueDate: string | null;
  phone: string | null;
};

const CALL_QUESTION = /^(?:(?:who (?:do|should|can) i|who to) call(?: first| today)?|who needs (?:a )?follow[- ]?up(?: today)?|who (?:do|should|can) i follow[- ]?up with(?: today)?|show (?:me )?(?:my )?calls(?: today| to make)?|a quien (?:puedo|debo) llamar(?: hoy)?|a quien llamo(?: hoy)?)$/;
const DUE_QUESTION = /^(?:whats (?:due(?: today)?|overdue)|what is (?:due(?: today)?|overdue)|what(?: follow[- ]?ups?)? (?:is|are) due today|que (?:toca|vence)(?: hoy)?|que tengo pendiente(?: hoy)?)$/;

/** Only routine questions use the free, deterministic path; mixed requests stay with normal routing. */
export function askAtlasTodayIntent(prompt: string): AskAtlasTodayIntent | null {
  const clauses = prompt.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase()
    .replace(/[‘’']/g, "").replace(/[¿¡]/g, "")
    .split(/[?!;,.]+|\s+(?:and|y)\s+/)
    .map((part) => part.trim().replace(/^please\s+|\s+please$/g, "").replace(/^(?:tell me|can you tell me)\s+/, "").replace(/\s+/g, " "))
    .filter((part) => part && part !== "why" && part !== "por que");
  let calls = false;
  let due = false;
  for (const clause of clauses) {
    if (CALL_QUESTION.test(clause)) calls = true;
    else if (DUE_QUESTION.test(clause)) due = true;
    else return null;
  }
  return calls && due ? "both" : calls ? "calls" : due ? "due" : null;
}

function responseRank(stage: string) {
  return stage === "responded" ? 0 : stage === "contacted" ? 1 : 2;
}

export function formatAskAtlasToday(input: {
  records: AskAtlasTodayRecord[];
  day: string;
  intent: AskAtlasTodayIntent;
  spanish?: boolean;
  limited?: boolean;
}) {
  const { day, spanish } = input;
  const records = [...new Map(input.records.map((row) => [row.id, row])).values()]
    .filter((row) => row.name.trim() && !(ASK_ATLAS_TODAY_CLOSED_STAGES as readonly string[]).includes(row.stage));
  const due = records.filter((row) => row.dueDate && row.dueDate <= day)
    .sort((a, b) => (a.dueDate ?? "").localeCompare(b.dueDate ?? "") ||
      responseRank(a.stage) - responseRank(b.stage) || a.name.localeCompare(b.name));
  const overdueCount = due.filter((row) => row.dueDate && row.dueDate < day).length;
  const todayCount = due.length - overdueCount;
  const call = records.filter((row) => !row.dueDate && publishedPlacePhone(row.phone) &&
    (ASK_ATLAS_TODAY_CALL_STAGES as readonly string[]).includes(row.stage))
    .sort((a, b) => a.name.localeCompare(b.name));
  const chosen = due.length ? due : input.intent === "due" ? [] : call;
  if (due.length === 0 && chosen.length === 0) {
    return spanish
      ? "No encontré seguimientos vencidos ni para hoy." + (input.intent === "due" ? "" : " Tampoco veo prospectos listos para llamar con número registrado.")
      : "I don’t see any follow-ups overdue or due today." + (input.intent === "due" ? "" : " I don’t see any ready-to-call prospects with a phone number either.");
  }

  const lead = due.length
    ? spanish
      ? `Encontré ${overdueCount} ${overdueCount === 1 ? "seguimiento vencido" : "seguimientos vencidos"} y ${todayCount} para hoy.`
      : `I found ${overdueCount} overdue ${overdueCount === 1 ? "follow-up" : "follow-ups"} and ${todayCount} due today.`
    : spanish
      ? "No hay seguimientos programados para hoy ni vencidos. Puedes empezar con estos prospectos:"
      : "Nothing is due or overdue. Here’s who I’d call first:";

  const lines = chosen.slice(0, ASK_ATLAS_TODAY_MAX_ITEMS).map((row, index) => {
    const name = row.name.replace(/\s+/g, " ").trim().slice(0, 115);
    const callable = publishedPlacePhone(row.phone);
    const action = !callable
      ? spanish ? "Revisa su seguimiento; no hay teléfono registrado." : "Review the follow-up; no phone number is on file."
      : row.stage === "responded"
        ? spanish ? "Ya respondió. Llama para acordar el siguiente paso." : "They already replied. Call to agree on a next step."
        : row.stage === "contacted"
          ? spanish ? "Llama para retomar la conversación." : "Call to pick up the last conversation."
          : spanish ? "Es buen momento para llamarle." : "Give them a call and confirm the next step.";
    return `${index + 1}. ${name}: ${action}`;
  });
  const showMore = input.limited || chosen.length > lines.length;
  const tail = showMore
    ? spanish ? "Abre el escritorio para ver el resto." : "Open the desk for the rest."
    : input.intent !== "due" && chosen.slice(0, ASK_ATLAS_TODAY_MAX_ITEMS).some((row) => publishedPlacePhone(row.phone))
      ? spanish ? "Puedo ayudarte a preparar cómo empezar la llamada." : "Want an opener? Ask “What should I say to [business name]?”"
      : null;
  return [lead, ...lines, tail].filter(Boolean).join("\n");
}
