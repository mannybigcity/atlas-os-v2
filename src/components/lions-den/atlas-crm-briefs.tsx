import { createClient } from "@/lib/supabase/server";

const labels = {
  overdue: ["Overdue", "Vencidos"],
  due_today: ["Due today", "Para hoy"],
  estimate_pending: ["Open estimates", "Cotizaciones pendientes"],
  needs_first_contact: ["Need first contact", "Sin primer contacto"],
} as const;

type Category = keyof typeof labels;
type Brief = {
  local_date: string;
  slot: "morning" | "evening";
  counts: Record<Category, number>;
  items: { id: string; name: string; category: Category; due_date: string | null }[];
};

function draft(category: Category, spanish: boolean) {
  if (category === "needs_first_contact") return spanish
    ? "Hola, soy [tu nombre] de [tu empresa]. Quería presentarme y saber si podemos ayudarle. ¿Le viene bien una llamada breve?"
    : "Hi, this is [your name] from [your company]. I wanted to introduce myself and see if we can help. Is there a good time for a quick call?";
  if (category === "estimate_pending") return spanish
    ? "Hola, quería dar seguimiento a la cotización que le envié. ¿Tiene preguntas o quiere hablar de los próximos pasos?"
    : "Hi, I wanted to follow up on the estimate I sent. Any questions, or would you like to talk through the next steps?";
  return spanish
    ? "Hola, quería dar seguimiento a su proyecto. ¿Le viene bien que hablemos esta semana?"
    : "Hi, I wanted to follow up about your project. Is there a good time to talk this week?";
}

export async function AtlasCrmBriefs({ organizationId, spanish }: { organizationId: string; spanish: boolean }) {
  // Use the signed-in client so database membership checks apply. Never fall back to the service key.
  const db = await createClient();
  const { data, error } = await db.from("ask_atlas_crm_briefs")
    .select("local_date, slot, counts, items")
    .eq("organization_id", organizationId)
    .order("generated_at", { ascending: false })
    .limit(2);
  if (error || !data?.length) return null;
  const briefs = data as Brief[];
  const language = spanish ? 1 : 0;
  return (
    <section className="mb-4 space-y-3 rounded-2xl border border-indigo-200 bg-white p-5 text-slate-900">
      <h2 className="font-semibold">{spanish ? "Resumen de Ask Atlas" : "Ask Atlas CRM briefs"}</h2>
      <p className="text-sm">{spanish ? "Borradores para revisar. No se envió ningún mensaje." : "Drafts for review. No messages were sent."}</p>
      {briefs.map((brief, index) => (
        <details key={`${brief.local_date}-${brief.slot}`} open={index === 0} className="rounded-xl border p-3">
          <summary className="cursor-pointer font-medium">
            {brief.slot === "morning" ? (spanish ? "Mañana" : "Morning") : (spanish ? "Tarde" : "Evening")}
            {" · "}{brief.local_date}
          </summary>
          <dl className="my-3 flex flex-wrap gap-4 text-sm">
            {(Object.keys(labels) as Category[]).map((category) => (
              <div key={category}><dt>{labels[category][language]}</dt><dd className="font-semibold">{brief.counts[category] ?? 0}</dd></div>
            ))}
          </dl>
          {brief.items.length ? (
            <ul className="space-y-3 text-sm">
              {brief.items.map((item) => (
                <li key={item.id}>
                  <p className="font-medium">{item.name} · {labels[item.category][language]}{item.due_date ? ` · ${item.due_date}` : ""}</p>
                  <p>{draft(item.category, spanish)}</p>
                </li>
              ))}
            </ul>
          ) : <p className="text-sm">{spanish ? "No hay prioridades registradas." : "No CRM priorities were recorded for this check."}</p>}
        </details>
      ))}
    </section>
  );
}
