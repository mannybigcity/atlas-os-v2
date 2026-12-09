import assert from "node:assert/strict";
import test from "node:test";
import {
  IntegrationConfigurationError,
  IntegrationRequestError,
} from "../integrations/errors.ts";
import { AI_NOT_ENABLED_MESSAGE } from "../integrations/openai-gateway.ts";
import {
  atlasAskUsageFromCounts,
} from "../../lib/lions-den/atlas-quota.ts";
import { ATLAS_OFF_TOPIC_REPLY } from "../../lib/lions-den/atlas-job-scope.ts";
import { PHONE_NOT_PUBLISHED_EN } from "../../lib/lions-den/ask-atlas-crm-snapshot.ts";
import {
  ATLAS_INCOMPLETE_RESPONSE_MESSAGE,
  clientAiUserFacingError,
  createSubmitClientAiRequest,
  parseClientAiResponse,
  resolveClientAiDailyUsage,
  type ClientAiRequestDeps,
} from "./execute-request.ts";
import { initialClientAiActionState } from "./types.ts";
import type { ClientAiDailyUsage } from "./queries.ts";
import { MAX_OPENAI_OUTPUT_TOKENS } from "../integrations/openai-responses.ts";

import { SAMPLE_DESK_LOGIN_EMAIL } from "../../lib/client-portal/identity.ts";

const DEMO_ORG_ID = "org-afe-crm-demo";
const DEMO_ORG = {
  id: DEMO_ORG_ID,
  name: "Sample desk",
  slug: "afe-crm-demo",
};

const DEMO_MEMBERSHIPS: ClientAiRequestDeps["getUserMemberships"] = async () => ({
  data: [{ organization: DEMO_ORG }],
  setupRequired: false,
  error: null,
});

const IN_SCOPE_FOLLOW_UP =
  "What follow-up is due for ABC Plumbing on this desk?";
const OFF_TOPIC_WEATHER = "What's the weather this weekend?";
const IN_SCOPE_COMPANIES =
  "Who are the companies on this desk: ABC Plumbing, 123 Catering, XYZ Electric?";

const DESK_ANSWER =
  "ABC Plumbing is due today. 123 Catering is tomorrow and XYZ Electric is later. Atlas has not contacted them.";

function emptyDashboard() {
  const missing = { data: null, setupRequired: true as const, error: "unavailable" };
  return {
    businessProfile: missing,
    pilot: missing,
    contentStudio: missing,
    opportunityPipeline: missing,
    activity: { data: [], setupRequired: true as const, error: "unavailable" },
    notes: { data: [], setupRequired: true as const, error: "unavailable" },
    aiRequests: { data: [], setupRequired: true as const, error: "unavailable" },
  };
}

function dashboardWithProspects() {
  const empty = emptyDashboard();
  return {
    ...empty,
    opportunityPipeline: {
      setupRequired: false,
      error: null,
      data: {
        opportunities: [
          {
            name: "ABC Plumbing",
            stage: "ready_for_follow_up",
            fitScore: 80,
            nextAction: "Call Jordan about the referral.",
            nextActionDue: "2026-09-13",
            researchSummary: "Plumbing shop that asked about hats.",
            sourceLabel: "HUNTER",
            contactName: "Jordan Hale",
            contactPhone: "(555) 010-0101",
          },
          {
            name: "Bayou HVAC",
            stage: "contacted",
            fitScore: 70,
            nextAction: "Check in after three days.",
            nextActionDue: "2020-01-01",
            researchSummary: "No public number on the listing.",
            sourceLabel: "HUNTER",
            contactName: "Casey Nguyen",
            contactPhone: "Google did not publish a phone number.",
          },
        ],
      },
    },
    notes: {
      setupRequired: false,
      error: null,
      data: [
        {
          attentionRequested: false,
          title: "ABC Plumbing",
          body: "Jordan prefers a morning call.",
          updatedAt: "2026-09-12T00:00:00.000Z",
        },
      ],
    },
  };
}

function askForm(prompt: string, organizationId = DEMO_ORG_ID) {
  const form = new FormData();
  form.set("organizationId", organizationId);
  form.set("role", "atlas");
  form.set("scopeMode", "business_only");
  form.set("prompt", prompt);
  return form;
}

function createHarness(options: {
  used?: number;
  plan?: ClientAiDailyUsage["plan"];
  setupRequired?: boolean;
  isSuperAdmin?: boolean;
  email?: string;
  memberships?: ClientAiRequestDeps["getUserMemberships"];
  generate?: ClientAiRequestDeps["generateStructuredText"];
  todayRecords?: ClientAiRequestDeps["getAskAtlasTodayRecords"];
  generateError?: unknown;
  dashboard?: Awaited<ReturnType<ClientAiRequestDeps["getClientDashboardData"]>>;
  runHunterChatSearch?: ClientAiRequestDeps["runHunterChatSearch"];
  createMicahGalleryDraft?: ClientAiRequestDeps["createMicahGalleryDraft"];
  readMicahDemeanor?: ClientAiRequestDeps["readMicahDemeanor"];
  getOrganizationIdentity?: ClientAiRequestDeps["getOrganizationIdentity"];
  runAtlasFileQueue?: ClientAiRequestDeps["runAtlasFileQueue"];
  useDefaultAtlasBridge?: boolean;
}) {
  let used = options.used ?? 0;
  let generateCalls = 0;
  let reserveCalls = 0;
  const tokenCaps: number[] = [];
  const schemaNames: string[] = [];
  const markdownRoles: string[] = [];
  const generateInputs: string[] = [];
  const generateInstructions: string[] = [];
  const loggedResponses: string[] = [];
  const plan = options.plan ?? "basic";

  const generate: ClientAiRequestDeps["generateStructuredText"] =
    options.generate ??
    (async (request) => {
      generateCalls += 1;
      tokenCaps.push(request.maxOutputTokens ?? -1);
      schemaNames.push(request.schemaName);
      generateInputs.push(request.input);
      generateInstructions.push(request.instructions ?? "");
      if (options.generateError) throw options.generateError;
      return {
        value: request.parse({
          answer: DESK_ANSWER,
          nextStep: "Work the next follow-up on this desk.",
          missingInputs: [],
        }),
        model: "gpt-5-mini",
        responseId: `resp_${generateCalls}`,
        usage: {
          inputTokens: 10,
          cachedInputTokens: 0,
          outputTokens: 20,
          reasoningTokens: 0,
          totalTokens: 30,
        },
      };
    });

  const deps: ClientAiRequestDeps = {
    requireUser: async () => ({
      id: "founder",
      email: options.email ?? SAMPLE_DESK_LOGIN_EMAIL,
    }),
    isSuperAdminEmail: () => options.isSuperAdmin ?? true,
    getUserMemberships:
      options.memberships ?? DEMO_MEMBERSHIPS,
    configuredDemoLoginEmail: SAMPLE_DESK_LOGIN_EMAIL,
    getOrganizationIdentity:
      options.getOrganizationIdentity ??
      (async (organizationId) => (organizationId === DEMO_ORG_ID ? DEMO_ORG : null)),
    getClientAiDailyUsage: async () => ({
      data: atlasAskUsageFromCounts(used, plan),
      setupRequired: options.setupRequired ?? false,
      error: options.setupRequired ? "missing rpc" : null,
    }),
    reserveClientAiQuestion: async () => {
      reserveCalls += 1;
      used += 1;
      return {
        error: null,
        allowed: true,
        usage: atlasAskUsageFromCounts(used, plan),
      };
    },
    generateStructuredText: generate,
    getClientDashboardData: async () => options.dashboard ?? emptyDashboard(),
    getAskAtlasTodayRecords: options.todayRecords ?? (async () => []),
    loadRoleMarkdown: async (role) => {
      markdownRoles.push(role);
      return `# ${role}\n`;
    },
    logClientAiRequest: async (input) => {
      loggedResponses.push(input.response);
      return {
        id: `req-${generateCalls + reserveCalls + 1}`,
        createdAt: "2026-09-01T00:00:00.000Z",
      };
    },
    runHunterChatSearch: options.runHunterChatSearch,
    createMicahGalleryDraft: options.createMicahGalleryDraft,
    readMicahDemeanor: options.readMicahDemeanor,
  };

  if (!options.useDefaultAtlasBridge) {
    deps.runAtlasFileQueue = options.runAtlasFileQueue ?? (async () => ({ action: "skip" }));
  }

  return {
    submit: createSubmitClientAiRequest(deps),
    stats: () => ({
      used,
      generateCalls,
      reserveCalls,
      tokenCaps,
      schemaNames,
      markdownRoles,
      generateInputs,
      generateInstructions,
      loggedResponses,
    }),
  };
}

test("usage RPC setupRequired fail-opens to BASIC 0/5", () => {
  const usage = resolveClientAiDailyUsage({
    data: atlasAskUsageFromCounts(0, "basic"),
    setupRequired: true,
    error: "missing rpc",
  });
  assert.equal(usage.plan, "basic");
  assert.equal(usage.used, 0);
  assert.equal(usage.limit, 5);
});

test("IntegrationConfigurationError maps to AI is not enabled on this site", () => {
  assert.equal(
    clientAiUserFacingError(new IntegrationConfigurationError("openai", "OPENAI_API_KEY")),
    AI_NOT_ENABLED_MESSAGE,
  );
  assert.doesNotMatch(
    clientAiUserFacingError(new IntegrationConfigurationError("openai", "OPENAI_API_KEY")),
    /credits/i,
  );
  assert.match(
    clientAiUserFacingError(new IntegrationRequestError("openai", "provider_error")),
    /OpenAI request failed \(provider_error\)/,
  );
  assert.equal(
    clientAiUserFacingError(new IntegrationRequestError("openai", "incomplete_response")),
    ATLAS_INCOMPLETE_RESPONSE_MESSAGE,
  );
});

test("parseClientAiResponse requires a 20-character answer, nextStep, and missingInputs", () => {
  const value = parseClientAiResponse({
    answer: DESK_ANSWER,
    nextStep: "Call the salesman-owned follow-up.",
    missingInputs: [],
  });
  assert.ok(value.answer.length >= 20);
  assert.throws(() =>
    parseClientAiResponse({ answer: "too short", nextStep: "Next", missingInputs: [] }),
  );
});

test("founder DEMO desk asks: in-scope 0→1, off-topic stays 1, in-scope 1→2", async () => {
  const { submit, stats } = createHarness({ isSuperAdmin: true });

  const first = await submit(initialClientAiActionState, askForm(IN_SCOPE_FOLLOW_UP));
  assert.equal(first.status, "success");
  assert.equal(first.error, null);
  assert.equal(first.routedTo, "david");
  assert.match(String(first.answer), /^I checked with David\./);
  assert.match(String(first.answer), /ABC Plumbing/);
  assert.doesNotMatch(String(first.answer), /belongs with the coordinator/);
  assert.deepEqual(stats().markdownRoles, ["david"]);
  assert.deepEqual(stats().schemaNames, ["client_david_response"]);
  assert.equal(first.dailyUsage?.used, 1);
  assert.equal(first.dailyUsage?.limit, 5);
  assert.equal(stats().generateCalls, 1);
  assert.equal(stats().reserveCalls, 1);
  assert.equal(stats().used, 1);
  assert.deepEqual(stats().tokenCaps, [MAX_OPENAI_OUTPUT_TOKENS]);

  const offTopic = await submit(initialClientAiActionState, askForm(OFF_TOPIC_WEATHER));
  assert.equal(offTopic.status, "blocked");
  assert.equal(offTopic.scopeStatus, "declined");
  assert.equal(offTopic.answer, ATLAS_OFF_TOPIC_REPLY);
  assert.doesNotMatch(String(offTopic.answer), /I only work this desk/);
  assert.match(String(offTopic.answer), /who to call today/);
  assert.equal(stats().generateCalls, 1);
  assert.equal(stats().reserveCalls, 1);
  assert.equal(stats().used, 1);

  const second = await submit(initialClientAiActionState, askForm(IN_SCOPE_COMPANIES));
  assert.equal(second.status, "success");
  assert.match(String(second.answer), /123 Catering/);
  assert.match(String(second.answer), /XYZ Electric/);
  assert.equal(second.dailyUsage?.used, 2);
  assert.equal(stats().generateCalls, 2);
  assert.equal(stats().reserveCalls, 2);
  assert.equal(stats().used, 2);
});

test("super-admin preview of afe-crm-demo cannot hijack without the sample login", async () => {
  const { submit, stats } = createHarness({
    isSuperAdmin: true,
    email: "founder@example.com",
    memberships: async () => ({ data: [], setupRequired: false, error: null }),
  });
  const result = await submit(initialClientAiActionState, askForm(IN_SCOPE_FOLLOW_UP));
  assert.equal(result.status, "blocked");
  assert.match(String(result.error), /not assigned/);
  assert.equal(stats().used, 0);
});

test("sample desk login can ask on afe-crm-demo", async () => {
  const { submit, stats } = createHarness({
    isSuperAdmin: false,
    email: SAMPLE_DESK_LOGIN_EMAIL,
    memberships: DEMO_MEMBERSHIPS,
  });
  const result = await submit(initialClientAiActionState, askForm(IN_SCOPE_FOLLOW_UP));
  assert.equal(result.status, "success");
  assert.equal(stats().used, 1);
});

test("member-less non-admin cannot ask on DEMO", async () => {
  const { submit, stats } = createHarness({
    email: "founder@example.com",
    memberships: async () => ({ data: [], setupRequired: false, error: null }),
  });
  const result = await submit(initialClientAiActionState, askForm(IN_SCOPE_FOLLOW_UP));
  assert.equal(result.status, "blocked");
  assert.match(String(result.error), /not assigned/);
  assert.equal(stats().generateCalls, 0);
  assert.equal(stats().used, 0);
});

test("missing usage RPC fail-opens and still lets an in-scope ask succeed", async () => {
  const { submit, stats } = createHarness({ setupRequired: true, isSuperAdmin: true });
  const result = await submit(initialClientAiActionState, askForm(IN_SCOPE_FOLLOW_UP));
  assert.equal(result.status, "success");
  assert.notEqual(result.error, "Workspace question usage could not be verified. Try again shortly.");
  assert.equal(result.dailyUsage?.used, 1);
  assert.equal(result.dailyUsage?.plan, "basic");
  assert.equal(stats().used, 1);
});

test("failed OpenAI calls do not burn a credit and surface the error", async () => {
  const { submit, stats } = createHarness({
    isSuperAdmin: true,
    generateError: new IntegrationRequestError("openai", "provider_error", {
      status: 401,
      retryable: false,
    }),
  });
  const result = await submit(initialClientAiActionState, askForm(IN_SCOPE_COMPANIES));
  assert.equal(result.status, "failed");
  assert.equal(result.error, "OpenAI request failed (provider_error).");
  assert.equal(result.answer, result.error);
  assert.equal(result.dailyUsage?.used, 0);
  assert.equal(stats().reserveCalls, 0);
  assert.equal(stats().used, 0);
});

test("incomplete_response does not burn a credit and asks for a shorter desk question", async () => {
  const { submit, stats } = createHarness({
    isSuperAdmin: true,
    generateError: new IntegrationRequestError("openai", "incomplete_response"),
  });
  const result = await submit(initialClientAiActionState, askForm(IN_SCOPE_COMPANIES));
  assert.equal(result.status, "failed");
  assert.equal(result.error, ATLAS_INCOMPLETE_RESPONSE_MESSAGE);
  assert.equal(result.answer, ATLAS_INCOMPLETE_RESPONSE_MESSAGE);
  assert.doesNotMatch(String(result.error), /incomplete_response/);
  assert.equal(result.dailyUsage?.used, 0);
  assert.equal(stats().reserveCalls, 0);
  assert.equal(stats().used, 0);
  assert.deepEqual(stats().tokenCaps, [MAX_OPENAI_OUTPUT_TOKENS]);
});

test("AI not enabled is a visible error and does not count", async () => {
  const { submit, stats } = createHarness({
    isSuperAdmin: true,
    generateError: new IntegrationConfigurationError("openai", "OPENAI_API_KEY"),
  });
  const result = await submit(initialClientAiActionState, askForm(IN_SCOPE_FOLLOW_UP));
  assert.equal(result.status, "blocked");
  assert.equal(result.error, AI_NOT_ENABLED_MESSAGE);
  assert.equal(result.answer, AI_NOT_ENABLED_MESSAGE);
  assert.equal(stats().used, 0);
});

test("BASIC hard-stops at 5/5 without calling the gateway", async () => {
  const { submit, stats } = createHarness({ used: 5, plan: "basic", isSuperAdmin: true });
  const result = await submit(initialClientAiActionState, askForm(IN_SCOPE_FOLLOW_UP));
  assert.equal(result.status, "blocked");
  assert.match(String(result.error), /5\/5/);
  assert.equal(stats().generateCalls, 0);
  assert.equal(stats().reserveCalls, 0);
});

test("GROW hard-stops at 10/10", async () => {
  const { submit, stats } = createHarness({ used: 10, plan: "grow", isSuperAdmin: true });
  const result = await submit(initialClientAiActionState, askForm(IN_SCOPE_FOLLOW_UP));
  assert.equal(result.status, "blocked");
  assert.match(String(result.error), /10\/10/);
  assert.equal(stats().generateCalls, 0);
});

test("UNLIMITED never blocks a successful ask", async () => {
  const { submit, stats } = createHarness({ used: 40, plan: "unlimited", isSuperAdmin: true });
  const result = await submit(initialClientAiActionState, askForm(IN_SCOPE_FOLLOW_UP));
  assert.equal(result.status, "success");
  assert.equal(result.dailyUsage?.limit, null);
  assert.equal(result.dailyUsage?.used, 41);
  assert.equal(stats().used, 41);
});

test("DAVID CRM asks invoke the david role from workspace context, not a coordinator bounce", async () => {
  const { submit, stats } = createHarness({ isSuperAdmin: true });
  const result = await submit(
    initialClientAiActionState,
    askForm("How is client satisfaction and the next step to a sale on this pipeline?"),
  );
  assert.equal(result.status, "success");
  assert.equal(result.routedTo, "david");
  assert.deepEqual(stats().markdownRoles, ["david"]);
  assert.deepEqual(stats().schemaNames, ["client_david_response"]);
  assert.match(String(result.answer), /^I checked with David\./);
  assert.doesNotMatch(String(result.answer), /belongs with the coordinator|Switch to the coordinator/);
});

test("DAVID still answers from workspace context if the model call fails", async () => {
  const { submit, stats } = createHarness({
    isSuperAdmin: true,
    generateError: new IntegrationRequestError("openai", "incomplete_response"),
  });
  const result = await submit(initialClientAiActionState, askForm(IN_SCOPE_FOLLOW_UP));
  assert.equal(result.status, "success");
  assert.equal(result.routedTo, "david");
  assert.match(String(result.answer), /^I checked with David\./);
  assert.match(String(result.answer), /did not invent contacts|no open pipeline/i);
  assert.equal(stats().used, 1);
});

test("MICAH asks for a week voice once when demeanor is unset", async () => {
  let drafted = 0;
  const { submit, stats } = createHarness({
    isSuperAdmin: true,
    generateError: new IntegrationRequestError("openai", "output_validation_failed"),
    createMicahGalleryDraft: async () => {
      drafted += 1;
      return {
        status: "success",
        draftId: "draft-1",
        draftIds: ["draft-1"],
        title: "Day 1",
        headline: "Labor Day",
        caption: "Draft only.",
        count: 7,
        message: "saved a 7-day week pack",
      };
    },
  });
  const result = await submit(
    initialClientAiActionState,
    askForm("Make a Facebook post and a flyer image for Labor Day"),
  );
  assert.equal(result.status, "blocked");
  assert.equal(result.scopeStatus, "needs_input");
  assert.equal(result.routedTo, "micah");
  assert.equal(drafted, 0);
  assert.equal(stats().generateCalls, 0);
  assert.equal(stats().used, 0);
  assert.match(String(result.answer), /Pick a voice/);
  assert.match(String(result.answer), /Handed to MICAH/);
  assert.doesNotMatch(String(result.answer), /Faith is not used on this desk/);
});

test("one MICAH action saves a 7-day week pack after Friendly/local is chosen", async () => {
  const drafts: Array<{ demeanor: string; demoDesk?: boolean; prompt: string }> = [];
  const { submit, stats } = createHarness({
    isSuperAdmin: true,
    generateError: new IntegrationRequestError("openai", "output_validation_failed"),
    createMicahGalleryDraft: async (input) => {
      drafts.push({
        demeanor: input.demeanor,
        demoDesk: input.demoDesk,
        prompt: input.prompt,
      });
      return {
        status: "success",
        draftId: "draft-1",
        draftIds: ["d1", "d2", "d3", "d4", "d5", "d6", "d7"],
        title: "Day 1 · Monday · Labor Day",
        headline: "Labor Day",
        caption: "Draft only. Download this file and post it yourself.",
        count: 7,
        message:
          "MICAH saved a 7-day week pack in the gallery (7 downloadable cards). Nothing was posted to Facebook or Instagram. Copy captions and download the files from the gallery.",
      };
    },
  });
  const result = await submit(
    initialClientAiActionState,
    askForm("Make a week of Facebook posts and flyer images for Labor Day. Friendly/local."),
  );
  assert.equal(result.status, "success");
  assert.equal(result.routedTo, "micah");
  assert.equal(result.error, null);
  assert.equal(drafts.length, 1);
  assert.equal(drafts[0]?.demeanor, "friendly_local");
  assert.equal(stats().generateCalls, 0);
  assert.match(String(result.answer), /7-day week pack|copy captions/i);
  assert.match(String(result.answer), /Handed to MICAH/);
  assert.match(String(result.nextStep), /copy a caption/i);
  assert.doesNotMatch(String(result.answer), /output_validation_failed/);
  assert.equal(stats().used, 1);
});

test("stored MICAH demeanor is reused and Faith is never defaulted on the DEMO desk", async () => {
  const drafts: string[] = [];
  const { submit, stats } = createHarness({
    isSuperAdmin: true,
    getOrganizationIdentity: async () => DEMO_ORG,
    readMicahDemeanor: async () => "straight",
    createMicahGalleryDraft: async (input) => {
      drafts.push(input.demeanor);
      assert.equal(input.demoDesk, true);
      return {
        status: "success",
        draftId: "draft-1",
        draftIds: ["d1", "d2", "d3", "d4", "d5", "d6", "d7"],
        title: "Week pack",
        headline: "This week",
        caption: "DEMO draft. Download this file and post it yourself.",
        count: 7,
        message:
          "MICAH saved a 7-day week pack in the gallery (7 downloadable cards). Nothing was posted to Facebook or Instagram.",
      };
    },
  });
  const result = await submit(
    initialClientAiActionState,
    askForm("Make a Facebook post and a flyer image for Labor Day"),
  );
  assert.equal(result.status, "success");
  assert.deepEqual(drafts, ["straight"]);
  assert.equal(stats().generateCalls, 0);
  assert.doesNotMatch(String(result.answer), /\bFaith\b/);
});

test("DEMO desk never stores Faith even if the prompt asks for it", async () => {
  let drafted = 0;
  const { submit, stats } = createHarness({
    isSuperAdmin: true,
    getOrganizationIdentity: async () => DEMO_ORG,
    createMicahGalleryDraft: async () => {
      drafted += 1;
      return {
        status: "success",
        draftId: "draft-1",
        title: "Week pack",
        headline: "This week",
        caption: "Draft only.",
        message: "saved",
      };
    },
  });
  const result = await submit(
    initialClientAiActionState,
    askForm("Make a week of posts. Faith."),
  );
  assert.equal(result.status, "blocked");
  assert.equal(result.scopeStatus, "needs_input");
  assert.equal(drafted, 0);
  assert.equal(stats().generateCalls, 0);
  assert.match(String(result.answer), /Faith is not used on this desk/);
});

test("MICAH flyer asks do not fall through to OpenAI when the gallery save fails", async () => {
  const { submit, stats } = createHarness({
    isSuperAdmin: true,
    generateError: new IntegrationRequestError("openai", "output_validation_failed"),
    readMicahDemeanor: async () => "motivational",
    createMicahGalleryDraft: async () => ({
      status: "error",
      draftId: null,
      draftIds: [],
      title: "MICAH draft: Labor Day",
      headline: "Labor Day",
      caption: "Draft only.",
      count: 0,
      message: "MICAH could not save the draft to the gallery. Try again from Talk to Atlas.",
    }),
  });
  const result = await submit(
    initialClientAiActionState,
    askForm("Make a Facebook post and a flyer image for Labor Day"),
  );
  assert.equal(result.status, "failed");
  assert.equal(result.routedTo, "micah");
  assert.equal(stats().generateCalls, 0);
  assert.equal(stats().used, 0);
  assert.match(String(result.answer), /could not save the draft/);
  assert.doesNotMatch(String(result.answer), /output_validation_failed/);
  assert.equal(result.error, null);
});

test("Atlas chat box routes a local-business find to HUNTER review pile, not outreach", async () => {
  let searched = 0;
  const { submit, stats } = createHarness({
    isSuperAdmin: true,
    runHunterChatSearch: async () => {
      searched += 1;
      return {
        status: "success",
        message:
          "2 Google Maps results. 2 listings saved to the REVIEW PILE. They are not Prospects until you accept them. Atlas will not email, call, or text anyone.",
        query: "plumbers in Houston, TX",
        persistedCount: 2,
        places: [
          {
            placeId: "p1",
            name: "Houston Pipe Co",
            formattedAddress: "Houston, TX",
            googleMapsUrl: "https://maps.google.com/?cid=1",
            websiteUrl: null,
            nationalPhoneNumber: null,
            internationalPhoneNumber: null,
            primaryType: "plumber",
            businessStatus: "OPERATIONAL",
          },
          {
            placeId: "p2",
            name: "Bayou Plumbing",
            formattedAddress: "Houston, TX",
            googleMapsUrl: "https://maps.google.com/?cid=2",
            websiteUrl: null,
            nationalPhoneNumber: null,
            internationalPhoneNumber: null,
            primaryType: "plumber",
            businessStatus: "OPERATIONAL",
          },
        ],
      };
    },
  });
  const result = await submit(
    initialClientAiActionState,
    askForm("Find plumbers in Houston, TX"),
  );
  assert.equal(result.status, "success");
  assert.equal(result.routedTo, "hunter");
  assert.equal(searched, 1);
  assert.equal(stats().generateCalls, 0);
  assert.match(String(result.answer), /REVIEW PILE/);
  assert.match(String(result.answer), /Handed to HUNTER/);
  assert.match(String(result.answer), /Houston Pipe Co/);
  assert.doesNotMatch(String(result.answer), /emailed|called these businesses/i);
  assert.equal(stats().used, 1);
});

test("Talk to Atlas starts a HUNTER search from leads in a city without a staff click", async () => {
  let query = "";
  const { submit, stats } = createHarness({
    isSuperAdmin: true,
    runHunterChatSearch: async ({ prompt }) => {
      query = prompt;
      return {
        status: "success",
        message:
          "10 Google Maps results. 10 listings saved to the REVIEW PILE. They are not Prospects until you accept them. Atlas will not email, call, or text anyone.",
        query: prompt,
        persistedCount: 10,
        places: [
          {
            placeId: "g1",
            name: "Galveston Shop",
            formattedAddress: "Galveston, TX",
            googleMapsUrl: "https://maps.google.com/?cid=1",
            websiteUrl: null,
            nationalPhoneNumber: null,
            internationalPhoneNumber: null,
            primaryType: "store",
            businessStatus: "OPERATIONAL",
          },
        ],
      };
    },
  });
  const result = await submit(initialClientAiActionState, askForm("leads in Galveston, TX"));
  assert.equal(result.status, "success");
  assert.equal(result.routedTo, "hunter");
  assert.equal(query, "leads in Galveston, TX");
  assert.equal(stats().generateCalls, 0);
  assert.match(String(result.nextStep), /Prospects/);
  assert.doesNotMatch(String(result.nextStep), /Open HUNTER|tap HUNTER/i);
});

test("HUNTER chat search without a market asks for ZIP or city and does not count", async () => {
  const { submit, stats } = createHarness({
    isSuperAdmin: true,
    runHunterChatSearch: async () => ({
      status: "needs_input",
      message: "Enter a business type plus a ZIP code or city/state.",
    }),
  });
  const result = await submit(initialClientAiActionState, askForm("Find local businesses for HUNTER"));
  assert.equal(result.status, "blocked");
  assert.equal(result.scopeStatus, "needs_input");
  assert.equal(stats().used, 0);
  assert.equal(stats().generateCalls, 0);
});

test("Who do I call today stays in scope and workspace includes published phones", async () => {
  const { submit, stats } = createHarness({
    isSuperAdmin: true,
    dashboard: dashboardWithProspects(),
  });
  const result = await submit(initialClientAiActionState, askForm("What should I say when I call ABC Plumbing today?"));
  assert.equal(result.status, "success");
  assert.equal(result.routedTo, "david");
  assert.doesNotMatch(String(result.answer), /I only work this desk/);
  const payload = stats().generateInputs[0] ?? "";
  assert.match(payload, /ABC Plumbing/);
  assert.match(payload, /\(555\) 010-0101/);
  assert.match(payload, /Bayou HVAC/);
  assert.match(payload, new RegExp(PHONE_NOT_PUBLISHED_EN));
  assert.match(payload, /crmSnapshot|callToday/);
  assert.match(stats().generateInstructions[0] ?? "", /Never invent phone numbers/);
  assert.match(stats().generateInstructions[0] ?? "", /Advise only/);
  assert.doesNotMatch(stats().generateInstructions[0] ?? "", /I only work this desk/);
  assert.doesNotMatch(payload, /713-555-9999/);
});

test("DAVID fallback lists published phones and never invents missing ones", async () => {
  const { submit, stats } = createHarness({
    isSuperAdmin: true,
    dashboard: dashboardWithProspects(),
    generateError: new IntegrationRequestError("openai", "incomplete_response"),
  });
  const result = await submit(initialClientAiActionState, askForm("What should I say when I call ABC Plumbing today?"));
  assert.equal(result.status, "success");
  assert.equal(result.routedTo, "david");
  assert.match(String(result.answer), /ABC Plumbing/);
  assert.match(String(result.answer), /\(555\) 010-0101/);
  assert.match(String(result.answer), /Bayou HVAC/);
  assert.match(String(result.answer), new RegExp(PHONE_NOT_PUBLISHED_EN));
  assert.match(String(result.answer), /did not call, email, or text anyone/i);
  assert.doesNotMatch(String(result.answer), /I called|I emailed|I texted|sent SMS/i);
  assert.equal(stats().used, 1);
});

const ATLAS_GENERIC_PROMPT = "What is the priority for this desk today?";

test("ATLAS_BRIDGE_FILE_QUEUE defaults off and the generic ask stays on OpenAI", async () => {
  const previous = process.env.ATLAS_BRIDGE_FILE_QUEUE;
  delete process.env.ATLAS_BRIDGE_FILE_QUEUE;
  try {
    const { submit, stats } = createHarness({
      isSuperAdmin: true,
      useDefaultAtlasBridge: true,
    });
    const result = await submit(initialClientAiActionState, askForm(ATLAS_GENERIC_PROMPT));
    assert.equal(result.status, "success");
    assert.equal(result.routedTo, "atlas");
    assert.equal(stats().generateCalls, 1);
    assert.doesNotMatch(stats().loggedResponses.join("\n"), /atlas-bridge/);
    assert.doesNotMatch(String(result.answer), /fallback|grok-bot-cos|atlas-bridge/);
  } finally {
    if (previous === undefined) delete process.env.ATLAS_BRIDGE_FILE_QUEUE;
    else process.env.ATLAS_BRIDGE_FILE_QUEUE = previous;
  }
});

test("generic atlas bridge answer skips OpenAI and logs grok-bot-cos", async () => {
  const { submit, stats } = createHarness({
    isSuperAdmin: true,
    runAtlasFileQueue: async () => ({
      action: "answer",
      answer: "The priority on this desk is the approval sitting in the queue.",
      nextStep: "Open the approval and decide it.",
      requestId: "bridge-req-1",
    }),
  });
  const result = await submit(initialClientAiActionState, askForm(ATLAS_GENERIC_PROMPT));
  assert.equal(result.status, "success");
  assert.equal(result.routedTo, "atlas");
  assert.match(String(result.answer), /approval sitting in the queue/);
  assert.doesNotMatch(String(result.answer), /fallback|grok-bot-cos|atlas-bridge|openai/i);
  assert.equal(stats().generateCalls, 0);
  assert.equal(stats().reserveCalls, 1);
  assert.match(stats().loggedResponses[0] ?? "", /"brain":"grok-bot-cos"/);
  assert.doesNotMatch(stats().loggedResponses[0] ?? "", /"fallback":"openai"/);
});

test("bridge timeout falls back to OpenAI without a user-facing fallback", async () => {
  const { submit, stats } = createHarness({
    isSuperAdmin: true,
    runAtlasFileQueue: async () => ({ action: "openai", reason: "timeout", requestId: "bridge-req-2" }),
  });
  const result = await submit(initialClientAiActionState, askForm(ATLAS_GENERIC_PROMPT));
  assert.equal(result.status, "success");
  assert.equal(result.error, null);
  assert.match(String(result.answer), /ABC Plumbing/);
  assert.doesNotMatch(String(result.answer), /fallback|timed out|Drive|heartbeat|grok/i);
  assert.equal(stats().generateCalls, 1);
  assert.match(stats().loggedResponses[0] ?? "", /"brain":"openai"/);
  assert.match(stats().loggedResponses[0] ?? "", /"fallback":"openai"/);
});

test("Hunter Places path does not enter the file queue", async () => {
  let bridgeCalls = 0;
  const { submit, stats } = createHarness({
    isSuperAdmin: true,
    runHunterChatSearch: async () => ({
      status: "success",
      message: "Found one shop.",
      query: "plumbers 70119",
      places: [{ name: "ABC Plumbing", formattedAddress: "1 Main St" }],
      persistedCount: 1,
    }),
    runAtlasFileQueue: async () => {
      bridgeCalls += 1;
      return { action: "skip" };
    },
  });
  const result = await submit(initialClientAiActionState, askForm("Find plumbers in 70119"));
  assert.equal(result.status, "success");
  assert.equal(result.routedTo, "hunter");
  assert.equal(bridgeCalls, 0);
  assert.equal(stats().generateCalls, 0);
});



test("Manny’s routine question answers from the authorized workspace without a model call", async () => {
  const reads: string[] = [];
  const { submit, stats } = createHarness({
    todayRecords: async (organizationId) => {
      reads.push(organizationId);
      return [
        {id:"dent",name:"QA Dent",stage:"contacted",dueDate:"2020-01-01",phone:"281-555-0147"},
        {id:"pave",name:"QA Paving",stage:"responded",dueDate:"2020-01-01",phone:"281-555-0148"},
        {id:"cold",name:"QA Cold",stage:"ready_for_follow_up",dueDate:null,phone:"281-555-0149"},
      ];
    },
  });
  const result = await submit(initialClientAiActionState, askForm("who can i call today? whats due?"));
  assert.deepEqual(reads, [DEMO_ORG_ID]);
  assert.equal(result.status, "success");
  assert.equal(result.routedTo, "david");
  assert.match(result.answer ?? "", /^I checked with David\. I found 2 overdue follow-ups/);
  assert.match(result.answer ?? "", /1\. QA Paving:[^\n]+\n2\. QA Dent:/);
  assert.doesNotMatch(result.answer ?? "", /QA Cold|281-555|ready_for_follow_up/);
  assert.equal(stats().generateCalls, 0);
  assert.equal(stats().reserveCalls, 1);
  assert.equal(stats().loggedResponses[0], result.answer);
});

test("a routine query cannot fetch another workspace or quietly call OpenAI when David is unavailable", async () => {
  let reads = 0;
  const { submit, stats } = createHarness({
    isSuperAdmin: false,
    todayRecords: async () => { reads += 1; return null; },
  });
  const denied = await submit(initialClientAiActionState, askForm("What’s due?", "some-other-workspace"));
  assert.equal(denied.status, "blocked");
  assert.equal(reads, 0);
  const failed = await submit(initialClientAiActionState, askForm("What’s due?"));
  assert.equal(failed.status, "failed");
  assert.match(failed.error ?? "", /couldn’t load David/);
  assert.equal(reads, 1);
  assert.equal(stats().generateCalls, 0);
  assert.equal(stats().reserveCalls, 0);
});
