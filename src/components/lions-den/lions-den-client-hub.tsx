import type { ReactNode } from "react";
import Link from "next/link";
import { signOut } from "@/server/auth/actions";
import { LanguageSwitcher } from "@/components/language-switcher";
import { AtlasStaffRail } from "@/components/lions-den/atlas-staff-rail";
import { getClientPortalName, getClientPortalOrgLabel, isAfeCrmDemoOrganization } from "@/lib/client-portal/identity";
import { readRuntimeEnv } from "@/lib/env";
import { atlasBridgeUiEnabled } from "@/lib/lions-den/atlas-bridge";
import {
  lionsDenHref,
  lionsDenClientViewBoard,
  lionsDenOperatorBoards,
  visibleLionsDenBoards,
  type LionsDenBoard,
} from "@/lib/lions-den/client-hub";
import { signScoutNavLabel, signScoutUnsetHint } from "@/lib/lions-den/signscout";
import { trialInboxNavLabel } from "@/lib/lions-den/trial-inbox";
import { TRIAL_UPGRADE_HREF, trialPillCopy, type DeskTrialStatus } from "@/lib/lions-den/trial-status";
import { getSiteLanguage } from "@/lib/site-language-server";
import type { ClientAiRequest } from "@/server/client-ai/queries";
import type { ClientAiDailyUsage } from "@/server/client-ai/queries";

type LionsDenClientHubProps = {
  board: LionsDenBoard;
  organizationId?: string;
  organizationName?: string | null;
  organizationSlug?: string | null;
  previewOrgSlug?: string;
  workspaceSlug?: string;
  workspaces?: Array<{ name: string; slug: string }>;
  aiRequests?: ClientAiRequest[];
  aiUsage?: ClientAiDailyUsage | null;
  showSignScout?: boolean;
  showTrialInbox?: boolean;
  showClientView?: boolean;
  clientView?: boolean;
  signScoutUrl?: string | null;
  trialInboxCount?: number;
  trial?: DeskTrialStatus | null;
  children: ReactNode;
};

export async function LionsDenClientHub({
  board,
  organizationId,
  organizationName,
  organizationSlug,
  previewOrgSlug,
  workspaceSlug,
  workspaces = [],
  aiRequests = [],
  aiUsage = null,
  showSignScout = false,
  showTrialInbox = false,
  showClientView = false,
  clientView = false,
  signScoutUrl = null,
  trialInboxCount = 0,
  trial = null,
  children,
}: LionsDenClientHubProps) {
  const language = await getSiteLanguage();
  const spanish = language === "es";
  const trialPill = trial ? trialPillCopy(trial, spanish) : null;
  const settingsHref = lionsDenHref("/client/settings", previewOrgSlug, workspaceSlug, clientView);
  const utilityLinks = [
    { id: "settings", href: settingsHref, label: spanish ? "Ajustes y plan" : "Settings & plan" },
    { id: "help", href: `${settingsHref}#help`, label: spanish ? "Ayuda" : "Help" },
  ];
  const organization = { name: organizationName, slug: organizationSlug || workspaceSlug };
  const portalName = getClientPortalName(organizationName, organization);
  const orgLabel = getClientPortalOrgLabel(organization);
  const boards = visibleLionsDenBoards({
    name: organizationName,
    slug: workspaceSlug || previewOrgSlug,
  });

  return (
    <div className="lions-den-hub bg-white text-[#071b42]">
      <header className="shrink-0 border-b border-[#0a2a5c] bg-[#071b42] text-white">
        <div className="flex items-center justify-between gap-3 px-3 py-2">
          <div className="min-w-0">
            <p className="text-[10px] font-black uppercase tracking-[0.2em] text-[#f5b932]">
              {portalName}
            </p>
            <h1 className="truncate font-[family-name:var(--font-display)] text-lg leading-tight tracking-[-0.03em] sm:text-xl">
              {orgLabel || (spanish ? "Escritorio de trabajo" : "Working desk")}
            </h1>
          </div>
          <nav aria-label={spanish ? "Acciones del espacio" : "Workspace actions"} className="flex shrink-0 flex-wrap items-center gap-2">
            {workspaces.length > 1
              ? workspaces.map((workspace) => (
                  <Link
                    className={`rounded-full border px-3 py-1.5 text-xs font-semibold transition ${
                      workspace.slug === organizationSlug || workspace.name === organizationName
                        ? "border-[#f5b932] bg-[#f5b932] text-[#071b42]"
                        : "border-white/25 bg-transparent text-white hover:border-[#f5b932]"
                    }`}
                    href={`/client?workspace=${encodeURIComponent(workspace.slug)}`}
                    key={workspace.slug}
                  >
                    {getClientPortalOrgLabel(workspace) || workspace.name}
                  </Link>
                ))
              : null}
            {trialPill ? (
              <Link
                aria-label={`${trialPill.label}. ${trialPill.action}`}
                className={`ld-trial-pill inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-semibold transition ${
                  trial?.endingSoon || trial?.expired
                    ? "border-[#ffb4a2] bg-[#ffb4a2]/15 text-[#ffd8cc] hover:bg-[#ffb4a2]/25"
                    : "border-[#f5b932]/60 bg-[#f5b932]/10 text-[#ffe08a] hover:bg-[#f5b932]/20"
                }`}
                data-days-remaining={trial?.daysRemaining}
                href={TRIAL_UPGRADE_HREF}
              >
                <span>{trialPill.label}</span>
                <span className="rounded-full bg-[#f5b932] px-2 py-0.5 text-[#071b42]">{trialPill.action}</span>
              </Link>
            ) : null}
            {showSignScout ? (
              <SignScoutNavLink
                spanish={spanish}
                url={signScoutUrl}
                variant="corner"
              />
            ) : null}
            <LanguageSwitcher />
            <form action={signOut}>
              <button
                className="rounded-full bg-[#f5b932] px-3 py-1.5 text-xs font-semibold text-[#071b42] transition hover:bg-[#ffd266]"
                type="submit"
              >
                {spanish ? "Cerrar sesión" : "Sign out"}
              </button>
            </form>
          </nav>
        </div>
      </header>

      <div className="lions-den-hub-body">
        <aside className="lions-den-hub-nav border-b border-[#0a2a5c] bg-[#071b42] text-white xl:border-b-0 xl:border-r">
          <div className="hidden px-2 pt-3 xl:block">
            <p className="text-[10px] font-black uppercase tracking-[0.14em] text-[#f5b932]">
              {spanish ? "Menú del escritorio" : "Desk menu"}
            </p>
          </div>
          <nav aria-label="The Lion’s Den" className="flex gap-1 overflow-x-auto p-2 xl:block xl:space-y-0.5 xl:overflow-visible xl:px-2 xl:py-2.5">
            {boards.map((item) => {
              const active = item.id === board;
              return (
                <Link
                  className={`block shrink-0 rounded-md px-2.5 py-1.5 text-sm font-semibold transition ${
                    active
                      ? "bg-[#f5b932] text-[#071b42]"
                      : "text-white/85 hover:bg-white/10 hover:text-white"
                  }`}
                  href={lionsDenHref(item.href, previewOrgSlug, workspaceSlug, clientView)}
                  key={item.id}
                >
                  {spanish ? item.labelEs : item.label}
                </Link>
              );
            })}
            {showClientView ? (
              <Link
                className={`block shrink-0 rounded-md px-2.5 py-1.5 text-sm font-semibold transition ${
                  board === lionsDenClientViewBoard.id
                    ? "bg-[#f5b932] text-[#071b42]"
                    : "text-white/85 hover:bg-white/10 hover:text-white"
                }`}
                data-client-view-nav
                href={lionsDenClientViewBoard.href}
              >
                {spanish ? lionsDenClientViewBoard.labelEs : lionsDenClientViewBoard.label}
              </Link>
            ) : null}
            {showTrialInbox
              ? lionsDenOperatorBoards.map((item) => {
                  const active = item.id === board;
                  const hasNew = trialInboxCount > 0;
                  return (
                    <Link
                      className={`block shrink-0 rounded-md px-2.5 py-1.5 text-sm font-semibold transition ${
                        active
                          ? "bg-[#f5b932] text-[#071b42]"
                          : hasNew
                            ? "ld-trial-nav-new text-[#f5b932] hover:bg-white/10"
                            : "text-white/85 hover:bg-white/10 hover:text-white"
                      }`}
                      href={item.href}
                      key={item.id}
                    >
                      {trialInboxNavLabel(trialInboxCount, spanish)}
                    </Link>
                  );
                })
              : null}
            {showSignScout ? (
              <SignScoutNavLink
                spanish={spanish}
                url={signScoutUrl}
                variant="rail"
              />
            ) : null}
            <span aria-hidden className="hidden xl:block xl:h-px xl:my-2 xl:bg-white/15" />
            {utilityLinks.map((item) => {
              const active = item.id === board;
              return (
                <Link
                  className={`block shrink-0 rounded-md px-2.5 py-1.5 text-sm font-semibold transition ${
                    active
                      ? "bg-[#f5b932] text-[#071b42]"
                      : "text-white/70 hover:bg-white/10 hover:text-white"
                  }`}
                  href={item.href}
                  key={item.id}
                >
                  {item.label}
                </Link>
              );
            })}
          </nav>
        </aside>

        <main className="lions-den-hub-main min-w-0 bg-[#f7f5ee] p-3 sm:p-4" data-board={board}>
          {children}
        </main>

        <AtlasStaffRail
          clientView={clientView}
          compact
          dailyUsage={aiUsage}
          fileQueueBridge={atlasBridgeUiEnabled({
            flag: readRuntimeEnv("ATLAS_BRIDGE_FILE_QUEUE"),
            allowlist: readRuntimeEnv("ATLAS_BRIDGE_ORG_ALLOWLIST"),
            organization: {
              id: organizationId,
              name: organizationName,
              slug: organizationSlug || workspaceSlug,
            },
            trialDesk: Boolean(trial),
          })}
          initialLanguage={language}
          organizationId={organizationId ?? ""}
          organizationName={orgLabel || portalName}
          previewOrgSlug={previewOrgSlug}
          requests={aiRequests}
          workspaceSlug={workspaceSlug}
          sampleDesk={isAfeCrmDemoOrganization({ name: organizationName, slug: organizationSlug || workspaceSlug })}
        />
      </div>
    </div>
  );
}

function SignScoutNavLink({
  spanish,
  url,
  variant,
}: {
  spanish: boolean;
  url: string | null;
  variant: "corner" | "rail";
}) {
  const label = signScoutNavLabel();
  const hint = signScoutUnsetHint(spanish);
  const ready = Boolean(url);
  const className =
    variant === "corner"
      ? `inline-flex items-center rounded-full border px-3 py-1.5 text-xs font-semibold transition ${
          ready
            ? "border-[#f5b932] bg-[#f5b932] text-[#071b42] hover:bg-[#ffd266]"
            : "cursor-not-allowed border-white/25 bg-transparent text-white/55"
        }`
      : `block shrink-0 rounded-md px-2.5 py-1.5 text-sm font-semibold transition ${
          ready
            ? "text-white/85 hover:bg-white/10 hover:text-white"
            : "cursor-not-allowed text-white/45"
        }`;

  if (!url) {
    return (
      <span
        aria-disabled="true"
        className={className}
        data-signscout-corner={variant === "corner" ? "unset" : undefined}
        data-signscout-nav="unset"
        title={hint}
      >
        {label}
        <span className="ml-1 font-medium opacity-80">· {hint}</span>
      </span>
    );
  }

  return (
    <a
      className={className}
      data-signscout-corner={variant === "corner" ? "ready" : undefined}
      data-signscout-nav="ready"
      href={url}
      rel="noopener noreferrer"
      target="_blank"
    >
      {label}
    </a>
  );
}
