import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";
import { atlasStaffMaxWidth, atlasStaffWidthFromKey, atlasStaffWidthKey, clampAtlasStaffWidth } from "./atlas-staff-width.ts";

const root = join(dirname(fileURLToPath(import.meta.url)), "../../..");

function readRepo(rel: string) {
  return readFileSync(join(root, rel), "utf8");
}

test("Ask Atlas staff rail defaults collapsed and restores the full pane", () => {
  const rail = readRepo("src/components/lions-den/atlas-staff-rail.tsx");
  const hub = readRepo("src/components/lions-den/lions-den-client-hub.tsx");
  const pane = readRepo("src/components/lions-den/atlas-staff-pane.tsx");
  const css = readRepo("src/app/globals.css");

  assert.match(hub, /<AtlasStaffRail/);
  assert.match(rail, /<AtlasStaffPane/);
  assert.match(rail, /useState\(false\)/);
  assert.match(rail, /localStorage/);
  assert.match(rail, /lions-den-atlas-staff-rail:/);
  assert.match(rail, /Ask Atlas/);
  assert.match(rail, /Expand Ask Atlas/);
  assert.match(rail, /Collapse Ask Atlas/);
  assert.match(rail, /Pregunta a Atlas/);
  assert.match(rail, /Expandir Pregunta a Atlas/);
  assert.match(rail, /Contraer Pregunta a Atlas/);
  assert.match(rail, /: "Collapse"/);
  assert.match(rail, /\? "Contraer"/);
  assert.match(rail, /\{collapseText\}/);
  assert.match(rail, /MICAH_TALK_EVENT/);
  assert.match(rail, /data-staff-toggle="expand"/);
  assert.match(rail, /data-staff-toggle="collapse"/);
  assert.doesNotMatch(rail, /onDrag|draggable/);
  assert.match(pane, /Talk to Atlas/);
  assert.match(pane, /submitClientAiRequest/);
  assert.match(pane, /id="atlas-staff-prompt"/);

  assert.match(css, /grid-template-columns:\s*9rem\s+minmax\(0,\s*1fr\)\s+auto/);
  assert.match(
    css,
    /\.lions-den-hub-staff\[data-staff="expanded"\]\s*\{[^}]*var\(--atlas-staff-width, 272px\)/,
  );
  assert.match(css, /max-width:\s*1279px/);

  assert.doesNotMatch(readRepo("src/components/client-portal-shell.tsx"), /AtlasStaffRail|lions-den-hub-staff/);
  assert.doesNotMatch(readRepo("src/components/sis-crm-dashboard.tsx"), /AtlasStaffRail/);
  assert.doesNotMatch(readRepo("src/components/client-qtime-dashboard.tsx"), /AtlasStaffRail/);
});


test("Ask Atlas resizing preserves space and supports directional keyboard controls", () => {
  assert.equal(atlasStaffMaxWidth(1280), 512);
  assert.equal(atlasStaffMaxWidth(1920), 704);
  assert.equal(clampAtlasStaffWidth(900, atlasStaffMaxWidth(1280)), 512);
  assert.equal(clampAtlasStaffWidth(-1), 272);
  assert.equal(clampAtlasStaffWidth(NaN), 272);
  assert.equal(atlasStaffWidthFromKey("ArrowLeft", 272, 512), 296);
  assert.equal(atlasStaffWidthFromKey("ArrowRight", 296, 512), 272);
  assert.equal(atlasStaffWidthFromKey("Home", 400, 512), 272);
  assert.equal(atlasStaffWidthFromKey("End", 400, 512), 512);
  assert.equal(atlasStaffWidthFromKey("Enter", 400, 512), null);
  assert.notEqual(atlasStaffWidthKey("workspace-a"), atlasStaffWidthKey("workspace-b"));

  const rail = readRepo("src/components/lions-den/atlas-staff-rail.tsx");
  const css = readRepo("src/app/globals.css");
  assert.match(rail, /role="separator"/);
  assert.match(rail, /setPointerCapture\(/);
  assert.match(rail, /onKeyDown=\{resizeWithKeyboard\}/);
  assert.match(css, /\.atlas-staff-resize\s*\{\s*display: none;\s*\}/);
});
