import assert from "node:assert/strict";
import { existsSync, readFileSync, statSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";
import { atlasPublicPricingPlans, ATLAS_QUICKSTART_AFTER_TRIAL } from "../lib/pricing.ts";

const root = join(dirname(fileURLToPath(import.meta.url)), "../..");
const homepage = readFileSync(join(root, "src/components/atlas-homepage.tsx"), "utf8");
const header = readFileSync(join(root, "src/components/site-header.tsx"), "utf8");
const footer = readFileSync(join(root, "src/components/site-footer.tsx"), "utf8");
const hero = homepage.slice(homepage.indexOf("atlas-hero-copy"), homepage.indexOf("atlas-home-plans atlas-wrap"));
const plans = homepage.slice(homepage.indexOf("atlas-home-plans atlas-wrap"), homepage.indexOf("atlas-principles"));
const bottomBar = homepage.slice(homepage.indexOf("atlas-bottom-bar"));

test("AFE homepage catalyst hero speaks cash and follow-up in English and Spanish", () => {
  assert.match(homepage, /Stop losing good leads between the call, the quote, and the follow-up/);
  assert.match(homepage, /Keep prospects, callbacks, and next actions in one desk/);
  assert.match(homepage, /You approve every customer message/);
  assert.match(homepage, /New HVAC inquiry → reminder to call → you approve the follow-up → marked booked/);
  assert.match(homepage, /Deja de perder buenos clientes entre la llamada, la cotización y el seguimiento/);
  assert.match(homepage, /Mantén prospectos, devoluciones de llamada y próximos pasos en un solo escritorio/);
  assert.match(homepage, /Nueva consulta de HVAC → recordatorio para llamar → tú apruebas el seguimiento → marcado como reservado/);
  assert.doesNotMatch(homepage, /YOU CARRY THE FAMILY|ATLAS CARRIES THE BUSINESS|TÚ CARGAS CON LA FAMILIA/);
  assert.doesNotMatch(homepage, /agentic/i);
});

test("AFE homepage gives the free trial priority and keeps payment and assessment below the demo", () => {
  assert.match(hero, /atlas-button gold/);
  assert.match(homepage, /trial:\s*"Start 7-day free trial"/);
  assert.match(hero, /\{t\.trial\}/);
  assert.match(hero, /\/start-trial/);
  assert.equal([...hero.matchAll(/atlas-button/g)].length, 1);
  assert.match(hero, /atlas-hero-path/);
  assert.match(hero, /\{t\.trialNote\}/);
  assert.match(homepage, /trialNote: "No card required\."/);
  assert.match(homepage, /trialNote: "No se requiere tarjeta\."/);
  assert.match(plans, /\{t\.afterTrial\}/);
  assert.doesNotMatch(hero, /planPaymentLinks|atlasSetupFeeNote|\{t\.afterTrial\}|\/assessment/);
  assert.match(homepage, /ATLAS_QUICKSTART_AFTER_TRIAL\.en/);
  assert.match(homepage, /ATLAS_QUICKSTART_AFTER_TRIAL\.es/);
  assert.equal(
    ATLAS_QUICKSTART_AFTER_TRIAL.en,
    "Start with a free 7-day QuickStart trial. If you stay, we charge your plan's one-time setup fee and your first month, and Debbie completes your full setup.",
  );
  assert.match(ATLAS_QUICKSTART_AFTER_TRIAL.es, /QuickStart/);
  assert.doesNotMatch(homepage, /\$500|2 weeks free|2 semanas gratis/);
  assert.match(plans, /atlas-hero-optional/);
  assert.match(plans, /\/assessment/);
  assert.match(homepage, /Not sure yet\?/);
  assert.match(homepage, /Take the optional business assessment/);
  assert.match(homepage, /¿Aún no estás seguro\?/);
  assert.match(homepage, /Haz la evaluación opcional del negocio/);
  assert.doesNotMatch(hero, /atlas-hero-call|tel:|Create account|Call today/);
  assert.doesNotMatch(hero, /atlas-button outline/);
  assert.doesNotMatch(hero, /Deleana|346-544-8697|SIS Custom Creations/);
  assert.doesNotMatch(homepage, /2 months|two months|dos meses/i);
});

test("AFE homepage shows the bilingual Hunter example before pricing", () => {
  assert.match(hero, /href="#hunter-preview"/);
  assert.match(hero, /id="hunter-preview"/);
  assert.match(hero, /src="\/marketing\/desk-stills\/hunter-review-pile\.webp"/);
  assert.match(hero, /\{t\.demoSteps\.map/);
  assert.match(homepage, /demoLink: "See how it works"/);
  assert.match(homepage, /demoLink: "Mira cómo funciona"/);
  assert.match(homepage, /demoSteps: \["Find a business", "Save the prospect", "Set a follow-up"\]/);
  assert.match(homepage, /demoSteps: \["Encuentra un negocio", "Guarda el prospecto", "Programa un seguimiento"\]/);
  assert.ok(homepage.indexOf('id="hunter-preview"') < homepage.indexOf('id="atlas-home-plans-title"'));
});

test("AFE homepage plans use the unchanged public pricing and checkout links", () => {
  const basic = atlasPublicPricingPlans.find((plan) => plan.slug === "basic");
  const grow = atlasPublicPricingPlans.find((plan) => plan.slug === "grow");
  const pro = atlasPublicPricingPlans.find((plan) => plan.slug === "unlimited");
  const elite = atlasPublicPricingPlans.find((plan) => plan.slug === "elite");

  assert.equal(atlasPublicPricingPlans.length, 4);
  assert.equal(basic?.name, "Starter");
  assert.equal(grow?.name, "Growth");
  assert.equal(pro?.name, "Pro");
  assert.equal(elite?.name, "Elite");
  assert.equal(basic?.monthlyPrice, 99);
  assert.equal(grow?.monthlyPrice, 249);
  assert.equal(pro?.monthlyPrice, 499);
  assert.equal(elite?.monthlyPrice, 749);
  assert.equal(basic?.setupFee, 149);
  assert.equal(grow?.setupFee, 299);
  assert.equal(pro?.setupFee, 499);
  assert.equal(elite?.setupFee, 749);
  assert.equal(grow?.featured, true);
  assert.equal(elite?.cta, "Choose Elite");
  assert.match(plans, /planPaymentLinks\[plan\.slug\]/);
  assert.match(plans, /t\.choose/);
  assert.match(plans, /atlasPublicPricingPlans\.map/);
  assert.match(plans, /atlas-home-plan-grid/);
  assert.match(plans, /\$\{plan\.monthlyPrice\}/);
  assert.match(plans, /atlasSetupFeeNote/);
  assert.match(plans, /plan\.featured/);
  assert.doesNotMatch(
    atlasPublicPricingPlans.map((plan) => `${plan.name} ${plan.features.join(" ")} ${plan.usageAllowance}`).join("\n"),
    /\bUnlimited\b/,
  );
});

test("AFE homepage does not publish Phone AI / Front Desk later-and-not-live disclaimers", () => {
  assert.doesNotMatch(homepage, /Phone AI \/ Front Desk is later and not live/);
  assert.doesNotMatch(homepage, /La IA telefónica \/ Front Desk llega después y no está activa/);
  assert.doesNotMatch(homepage, /honestDesk|atlas-hero-honest/);
  assert.doesNotMatch(homepage, /later and not live|llega después y no está activa/i);
  assert.match(homepage, /AMANDA[\s\S]*inbound drafts you approve/);
  assert.match(homepage, /HUNTER[\s\S]*businesses that can send work/);
  assert.match(homepage, /weekly content drafts/);
  assert.doesNotMatch(homepage, /Phone AI is live|live Phone AI|Front Desk is live/i);
  assert.doesNotMatch(homepage, /\bFloor\b/);
});

test("AFE homepage states the one-sentence outcome above the how-it-works feature grid", () => {
  const workflow = homepage.slice(homepage.indexOf("atlas-workflow-section"), homepage.indexOf("atlas-den-section"));

  assert.match(
    homepage,
    /Atlas finds the next conversation, drafts the follow-up, and parks it for one-tap approval\. You wake up to a brief\. Nothing sends without you\./,
  );
  assert.match(
    homepage,
    /Atlas encuentra la próxima conversación, redacta el seguimiento y lo deja listo para aprobarlo de un toque\. Te despiertas con un resumen\. Nada se envía sin ti\./,
  );
  assert.match(workflow, /atlas-workflow-lede/);
  assert.match(workflow, /\{t\.howOutcome\}/);
  assert.ok(
    workflow.indexOf("atlas-workflow-lede") < workflow.indexOf("atlas-workflow-grid"),
    "outcome lede must sit above the feature grid",
  );
  assert.doesNotMatch(homepage, /howOutcome:[\s\S]{0,80}Front Desk|howOutcome:[\s\S]{0,80}Phone AI/);
});

test("AFE homepage keeps CLIENT PANEL and does not sell SIS chrome", () => {
  assert.match(homepage, /denTitle:\s*"CLIENT PANEL"/);
  assert.match(homepage, /denCta:\s*"Sign in — existing clients"/);
  assert.match(homepage, /denCta:\s*"Iniciar sesión — clientes actuales"/);
  assert.match(homepage, /Real client login for people who already have an account\. Not a public demo\./);
  assert.match(homepage, /Acceso real para quien ya tiene cuenta\. No es una demostración pública\./);
  assert.match(homepage, /href=\{withSiteLanguage\("\/login", language\)\}/);
  assert.doesNotMatch(homepage, /ENTER THE CLIENT PANEL|ENTRAR AL CLIENT PANEL/);
  assert.doesNotMatch(homepage, /PANEL DE CLIENTES|Panel de clientes/);
  assert.doesNotMatch(homepage, /sis-homepage|SisHeader|sis-real|SIS Custom Creations/);
});

test("AFE homepage #den shows a real Lion’s Den Summary still, not the empty workspace mock", () => {
  const den = homepage.slice(homepage.indexOf("atlas-den-section"), homepage.indexOf("atlas-stills-section"));
  const summaryStill = join(root, "public/marketing/desk-stills/lions-den-summary.webp");

  assert.match(den, /DeskSummaryStill/);
  assert.match(homepage, /lions-den-summary\.webp/);
  assert.match(homepage, /Desk menu/);
  assert.match(homepage, /Summary, Prospects, Clients, Follow-up, Calendar, Notes, HUNTER, MICAH/);
  assert.match(homepage, /Massive Action Maintenance/);
  assert.match(homepage, /packed Prospects, HUNTER, Follow-up, and MICAH counts/);
  assert.doesNotMatch(homepage, /Your workspace|Tu espacio de trabajo/);
  assert.doesNotMatch(homepage, /No recent activity|No hay actividad reciente/);
  assert.doesNotMatch(homepage, /"Dashboard"|"Leads"|"Conversations"|"Opportunities"/);
  assert.doesNotMatch(den, /SAMPLE|#SampleDraft|sis-real|SIS Custom Creations|Floor/);
  assert.equal(existsSync(summaryStill), true, "lions-den-summary.webp is missing");
  assert.ok(statSync(summaryStill).size > 8_000, "lions-den-summary.webp should be a real still, not an empty placeholder");
});

test("AFE homepage specialized desks show Amanda, Hunter, and Micah without live phone or live send", () => {
  const stills = homepage.slice(homepage.indexOf("atlas-stills-section"), homepage.indexOf("atlas-family-section"));
  const stillFiles = [
    "public/marketing/desk-stills/hunter-review-pile.webp",
    "public/marketing/desk-stills/follow-up-drafts.webp",
    "public/marketing/desk-stills/micah-gallery.webp",
  ];
  const micahStill = join(root, "public/marketing/desk-stills/micah-gallery.webp");

  assert.match(homepage, /id="desk-stills"/);
  assert.match(homepage, /One workflow\. Specialized desks\./);
  assert.match(
    homepage,
    /Atlas commands the desk\. Hunter finds businesses\. Micah drafts content\. David keeps the CRM\. Amanda writes the inbound drafts you approve\./,
  );
  assert.match(homepage, /Un flujo\. Escritorios especializados\./);
  assert.match(
    homepage,
    /Atlas manda el escritorio\. Hunter encuentra negocios\. Micah redacta contenido\. David lleva el CRM\. Amanda escribe los borradores de entrada que tú apruebas\./,
  );
  assert.match(homepage, /Atlas commands/);
  assert.match(homepage, /Chief of Staff/);
  assert.match(homepage, /David keeps the CRM/);
  assert.match(homepage, /Client Closer/);
  assert.match(homepage, /Jefe de Gabinete/);
  assert.match(homepage, /David lleva el CRM/);
  assert.match(homepage, /stillsWorkflow: \["Receive", "Find", "Review", "Accept", "Follow-up"\]/);
  assert.match(homepage, /Amanda receives/);
  assert.match(homepage, /Inbound email \(and text when live\) lands on the desk/);
  assert.match(homepage, /Hunter finds businesses that can send work/);
  assert.match(homepage, /review pile until you accept them into Prospects/);
  assert.match(homepage, /Micah turns ideas into weekly content/);
  assert.match(homepage, /Never a live post/);
  assert.match(homepage, /Nothing sends or posts without you/);
  assert.match(stills, /\{still\.name\} — \{still\.label\}/);
  assert.match(stills, /atlas-desks-chip/);
  assert.match(stills, /atlas-desks-lede/);
  assert.match(homepage, /AMANDA[\s\S]*inbound drafts you approve/);
  assert.match(homepage, /Approve · Edit · Delete\. Nothing sends without you/);
  assert.match(homepage, /HUNTER[\s\S]*businesses that can send work/);
  assert.match(homepage, /Review pile before Prospects/);
  assert.match(homepage, /weekly content drafts/);
  assert.match(homepage, /Day-cards · Copy\/Download — never a live post/);
  assert.match(homepage, /social gallery flyers with captions and Copy caption \/ Download/);
  assert.match(homepage, /hunter-review-pile\.webp/);
  assert.match(homepage, /follow-up-drafts\.webp/);
  assert.match(homepage, /micah-gallery\.webp/);
  assert.ok(
    homepage.indexOf("follow-up-drafts.webp") < homepage.indexOf("hunter-review-pile.webp"),
    "Amanda still should lead the specialized desks trio",
  );
  assert.doesNotMatch(homepage, /See the desk before the trial/);
  assert.doesNotMatch(homepage, /Teasers only\. The working sample stays behind the 7-day trial/);
  assert.doesNotMatch(homepage, /Solo adelantos\. La muestra real queda detrás de la prueba de 7 días/);
  assert.doesNotMatch(homepage, /stillsCopy|atlas-stills-lede/);
  assert.doesNotMatch(homepage, /Teasers only|working sample stays behind|Solo adelantos/i);
  assert.doesNotMatch(homepage, /answers phone|picks up the phone|Amanda answers/i);
  assert.doesNotMatch(homepage, /Phone AI is live|live Phone AI|Front Desk is live/i);
  assert.doesNotMatch(stills, /auto-send|auto-call|live Front Desk|live social|Twilio|dialer/i);
  assert.doesNotMatch(stills, /SAMPLE|#SampleDraft|sis-real|SIS Custom Creations|Floor/);
  assert.doesNotMatch(stills, /HUNTER 7|7 leads|ten finds/i);
  assert.doesNotMatch(stills, /atlas-button gold/);
  assert.doesNotMatch(homepage, /Monday Motivation|Tip Tuesday|Brand Setup empty|empty blue day-cards/i);
  assert.doesNotMatch(homepage, /THE FOLLOW-UP THAT BOOKS|JOBS DIE IN THE INBOX/);

  for (const file of stillFiles) {
    const path = join(root, file);
    assert.equal(existsSync(path), true, `${file} is missing`);
    assert.ok(statSync(path).size > 8_000, `${file} should be an optimized still, not an empty placeholder`);
  }
  assert.ok(
    statSync(micahStill).size > 80_000,
    "micah-gallery.webp must be a packed gallery still with finished drafts, not Brand Setup empty navy day-cards",
  );
});

test("AFE header keeps the official pasted logo and trial as the gold nav CTA", () => {
  assert.match(header, /src="\/brand\/atlas-logo\.png"/);
  assert.match(header, /Start 7-day free trial/);
  assert.match(header, /href=\{withSiteLanguage\("\/start-trial", language\)\}/);
  assert.match(header, /href: "\/assessment"/);
  assert.match(header, /AFE_CALL_TODAY_EN/);
  assert.match(header, /tel:\$\{AFE_MANNY_PHONE_TEL\}/);
  assert.match(header, /whitespace-nowrap[\s\S]*AFE_CALL_TODAY_EN/);
  assert.doesNotMatch(header, /Deleana|346-544-8697|SIS Custom Creations/);
});

test("AFE public header is one desktop row with quiet equal-weight nav", () => {
  assert.match(header, /whitespace-nowrap px-1\.5 py-1 text-sm font-medium/);
  assert.match(header, /Client Login/);
  assert.match(header, /whitespace-nowrap[\s\S]*bg-\[#f5b932\][\s\S]*Start 7-day free trial/);
  assert.doesNotMatch(header, /Create account|Crear cuenta/);
  assert.match(header, /max-w-\[1250px\][\s\S]*items-center justify-between/);
  assert.match(header, /hidden shrink-0 items-center gap-x-2\.5 xl:flex/);
  assert.match(header, /hidden shrink-0 items-center gap-2\.5 xl:flex/);
  assert.match(header, /LanguageSwitcher compact/);
  assert.match(header, /underline decoration-\[#f5b932\]/);
  assert.match(header, /Open menu/);
  assert.doesNotMatch(header, /bg-\[#1246a0\] !text-white/);
  assert.doesNotMatch(header, /SIS Custom Creations|sis-homepage|SisHeader/);
});

test("AFE footer strip CTA matches the hero trial door and keeps trust legal contact", () => {
  assert.match(bottomBar, /atlas-bottom-bar/);
  assert.match(bottomBar, /\/start-trial/);
  assert.match(bottomBar, /\{t\.bottomCta\}/);
  assert.match(homepage, /bottomCta:\s*"Start 7-day free trial"/);
  assert.doesNotMatch(bottomBar, /\/assessment/);
  assert.match(footer, /Built for trust:/);
  assert.match(footer, /Responsible AI/);
  assert.match(footer, /Privacy policy/);
  assert.match(footer, /Terms of use/);
  assert.match(footer, /Accessibility/);
  assert.match(footer, /atlasforentrepreneurs@gmail.com/);
  assert.match(footer, /All rights reserved/);
});
