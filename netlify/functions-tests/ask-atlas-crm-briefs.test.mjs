import assert from "node:assert/strict";
import { test } from "node:test";
import { config, runAtlasCrmBriefs } from "../functions/ask-atlas-crm-briefs.mjs";

test("disabled by default and never sends a request without explicit enablement", async () => {
  const response = await runAtlasCrmBriefs({}, () => assert.fail("unexpected fetch"));
  assert.equal(response.status, 204);
});

test("enabled job calls only the dedicated database RPC and accepts no workspace from callers", async () => {
  const response = await runAtlasCrmBriefs({
    ASK_ATLAS_CRM_BRIEFS_ENABLED: "true",
    NEXT_PUBLIC_SUPABASE_URL: "https://example.invalid/",
    SUPABASE_SERVICE_ROLE_KEY: "demo",
  }, async (url, options) => {
    assert.equal(url, "https://example.invalid/rest/v1/rpc/generate_ask_atlas_crm_briefs");
    assert.equal(options.method, "POST");
    assert.equal(options.body, "{}");
    return new Response("2");
  });
  assert.equal(response.status, 204);
  assert.equal(config.schedule, "*/15 * * * *");
});

test("missing credentials fail closed", async () => {
  const response = await runAtlasCrmBriefs({ ASK_ATLAS_CRM_BRIEFS_ENABLED: "true" },
    () => assert.fail("unexpected fetch"));
  assert.equal(response.status, 503);
});
