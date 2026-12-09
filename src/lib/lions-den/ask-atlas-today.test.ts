import assert from "node:assert/strict";
import test from "node:test";
import { askAtlasTodayIntent, formatAskAtlasToday, type AskAtlasTodayRecord } from "./ask-atlas-today.ts";

const day = "2026-12-09";
function record(id: string, stage: string, dueDate: string | null, phone: string | null = "281-555-0147"): AskAtlasTodayRecord {
  return { id, name: id, stage, dueDate, phone };
}

test("routine calls and due questions match without intercepting drafting or unrelated work", () => {
  assert.equal(askAtlasTodayIntent("who can i call today? whats due?"), "both");
  assert.equal(askAtlasTodayIntent("Who should I call today, and why?"), "calls");
  assert.equal(askAtlasTodayIntent("Please tell me what’s due?"), "due");
  assert.equal(askAtlasTodayIntent("What’s due today?"), "due");
  assert.equal(askAtlasTodayIntent("¿A quién puedo llamar hoy y qué tengo pendiente?"), "both");
  assert.equal(askAtlasTodayIntent("Who should I call today and what should I say?"), null);
  assert.equal(askAtlasTodayIntent("What’s due Friday?"), null);
  assert.equal(askAtlasTodayIntent("Who should I call today? Send email to all of them."), null);
});

test("prioritizes oldest due dates and replies, limits output, and does not repeat records", () => {
  const answer = formatAskAtlasToday({
    day, intent:"both", records:[
      record("Overdue A", "contacted", "2026-12-04"),
      record("Overdue B", "responded", "2026-12-04"),
      record("Overdue B", "responded", "2026-12-04"),
      record("Today missing phone", "contacted", day, null),
      record("Today also", "contacted", day),
      record("Future", "contacted", "2026-12-10"),
      record("Closed", "lost", "2026-12-01"),
      record("Cold", "ready_for_follow_up", null),
    ],
  });
  assert.match(answer, /^I found 2 overdue follow-ups and 2 due today\./);
  assert.match(answer, /1\. Overdue B: They already replied\./);
  assert.match(answer, /2\. Overdue A: Call to pick up/);
  assert.equal(answer.split("\n").filter((line) => /^\d\. /.test(line)).length, 3);
  assert.doesNotMatch(answer, /Future|Closed|Cold|281-555|ready_for_follow_up/);
  assert.match(answer, /Open the desk for the rest\./);
});

test("no due work suggests only callable records; a missing phone or Spanish reply stays honest", () => {
  const cold = [record("Can call", "ready_for_follow_up", null), record("No phone", "ready_for_follow_up", null, null)];
  assert.match(formatAskAtlasToday({ day,intent:"calls",records:cold }), /1\. Can call:/);
  assert.doesNotMatch(formatAskAtlasToday({ day,intent:"calls",records:cold }), /No phone/);
  assert.doesNotMatch(formatAskAtlasToday({ day,intent:"due",records:cold }), /Can call/);
  const es = formatAskAtlasToday({day,intent:"both",spanish:true,records:[record("QA Local","contacted",day,null)]});
  assert.match(es, /para hoy/);
  assert.match(es, /no hay teléfono registrado/);
  assert.doesNotMatch(es, /Llama/);
});
