"use client";

import Image from "next/image";
import { useEffect, useRef, useState, type ComponentProps, type CSSProperties, type KeyboardEvent, type PointerEvent } from "react";
import { useSiteLanguage } from "@/components/language-switcher";
import { AtlasStaffPane } from "@/components/lions-den/atlas-staff-pane";
import { ATLAS_LION_SRC } from "@/lib/lions-den/atlas-brand";
import {
  ATLAS_BRIDGE_STAGE_COPY,
  ATLAS_BRIDGE_STAGE_EVENT,
  type AtlasBridgeStage,
} from "@/lib/lions-den/atlas-bridge-copy";
import { MICAH_TALK_EVENT } from "@/lib/lions-den/micah-starter-week";
import {
  ATLAS_STAFF_MAX_WIDTH,
  ATLAS_STAFF_MIN_WIDTH,
  atlasStaffMaxWidth,
  atlasStaffWidthFromKey,
  atlasStaffWidthKey,
  clampAtlasStaffWidth,
} from "@/lib/lions-den/atlas-staff-width";
import type { SiteLanguage } from "@/lib/site-language";

type AtlasStaffRailProps = ComponentProps<typeof AtlasStaffPane> & {
  initialLanguage?: SiteLanguage;
};

const STORAGE_PREFIX = "lions-den-atlas-staff-rail:";

export function atlasStaffRailStorageKey(organizationId: string) {
  return `${STORAGE_PREFIX}${organizationId || "desk"}`;
}

export function AtlasStaffRail({
  initialLanguage = "en",
  organizationId,
  ...paneProps
}: AtlasStaffRailProps) {
  const language = useSiteLanguage(initialLanguage);
  const spanish = language === "es";
  const [expanded, setExpanded] = useState(false);
  const [bridgeStage, setBridgeStage] = useState<AtlasBridgeStage | null>(null);
  const [preferredWidth, setPreferredWidth] = useState(ATLAS_STAFF_MIN_WIDTH);
  const [maxWidth, setMaxWidth] = useState(ATLAS_STAFF_MAX_WIDTH);
  const [resizing, setResizing] = useState(false);
  const drag = useRef<{ pointerId: number; left: number; initialWidth: number; currentWidth: number } | null>(null);
  const staffWidth = clampAtlasStaffWidth(preferredWidth, maxWidth);
  const expandedRef = useRef(false);
  const expandRef = useRef<HTMLButtonElement>(null);
  const collapseRef = useRef<HTMLButtonElement>(null);
  const pendingFocus = useRef<"collapse" | "expand" | null>(null);
  const expandLabel = spanish ? "Expandir Pregunta a Atlas" : "Expand Ask Atlas";
  const collapseLabel = spanish ? "Contraer Pregunta a Atlas" : "Collapse Ask Atlas";
  const railLabel = spanish ? "Pregunta a Atlas" : "Ask Atlas";
  const collapseText = spanish ? "Contraer" : "Collapse";

  const resizeLabel = spanish ? "Ajustar el ancho de Pregunta a Atlas" : "Resize Ask Atlas";

  useEffect(() => {
    const updateViewport = () => setMaxWidth(atlasStaffMaxWidth(window.innerWidth));
    updateViewport();
    window.addEventListener("resize", updateViewport);
    return () => window.removeEventListener("resize", updateViewport);
  }, []);

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(atlasStaffWidthKey(organizationId));
      // eslint-disable-next-line react-hooks/set-state-in-effect -- client-only preference
      setPreferredWidth(clampAtlasStaffWidth(Number(saved)));
    } catch {
      // Resizing still works when storage is unavailable.
    }
  }, [organizationId]);

  function saveWidth(width: number) {
    setPreferredWidth(width);
    try {
      window.localStorage.setItem(atlasStaffWidthKey(organizationId), String(width));
    } catch {
      // The current width still applies even when it cannot be saved.
    }
  }

  function startResize(event: PointerEvent<HTMLDivElement>) {
    if (event.button !== 0 || drag.current) return;
    drag.current = { pointerId: event.pointerId, left: event.clientX, initialWidth: staffWidth, currentWidth: staffWidth };
    event.currentTarget.focus({ preventScroll: true });
    event.currentTarget.setPointerCapture(event.pointerId);
    setResizing(true);
  }

  function moveResize(event: PointerEvent<HTMLDivElement>) {
    const session = drag.current;
    if (!session || session.pointerId !== event.pointerId) return;
    session.currentWidth = clampAtlasStaffWidth(session.initialWidth + session.left - event.clientX, maxWidth);
    setPreferredWidth(session.currentWidth);
  }

  function finishResize(event: PointerEvent<HTMLDivElement>) {
    const session = drag.current;
    if (!session || session.pointerId !== event.pointerId) return;
    drag.current = null;
    setResizing(false);
    if (event.type === "pointercancel") setPreferredWidth(session.initialWidth);
    else if (session.currentWidth !== session.initialWidth) saveWidth(session.currentWidth);
  }

  function resizeWithKeyboard(event: KeyboardEvent<HTMLDivElement>) {
    const next = atlasStaffWidthFromKey(event.key, staffWidth, maxWidth);
    if (next == null) return;
    event.preventDefault();
    saveWidth(next);
  }

  useEffect(() => {
    expandedRef.current = expanded;
  }, [expanded]);

  useEffect(() => {
    function onBridgeStage(event: Event) {
      const stage = (event as CustomEvent<{ stage?: AtlasBridgeStage | null }>).detail?.stage ?? null;
      setBridgeStage(stage);
    }
    window.addEventListener(ATLAS_BRIDGE_STAGE_EVENT, onBridgeStage);
    return () => window.removeEventListener(ATLAS_BRIDGE_STAGE_EVENT, onBridgeStage);
  }, []);

  useEffect(() => {
    // Preference lives in localStorage, so it can only be read after mount.
    // eslint-disable-next-line react-hooks/set-state-in-effect -- client-only preference
    setExpanded(window.localStorage.getItem(atlasStaffRailStorageKey(organizationId)) === "expanded");
  }, [organizationId]);

  useEffect(() => {
    const target = pendingFocus.current;
    if (!target) return;
    pendingFocus.current = null;
    const handle = window.setTimeout(() => {
      if (target === "expand") expandRef.current?.focus();
      else collapseRef.current?.focus();
    }, 0);
    return () => window.clearTimeout(handle);
  }, [expanded]);

  useEffect(() => {
    function onMicahTalk() {
      const opening = !expandedRef.current;
      expandedRef.current = true;
      setExpanded(true);
      window.localStorage.setItem(atlasStaffRailStorageKey(organizationId), "expanded");
      window.setTimeout(() => {
        document.getElementById("atlas-staff-prompt")?.focus();
      }, opening ? 60 : 0);
    }
    window.addEventListener(MICAH_TALK_EVENT, onMicahTalk);
    return () => window.removeEventListener(MICAH_TALK_EVENT, onMicahTalk);
  }, [organizationId]);

  function writeExpanded(next: boolean) {
    expandedRef.current = next;
    pendingFocus.current = next ? "collapse" : "expand";
    setExpanded(next);
    window.localStorage.setItem(
      atlasStaffRailStorageKey(organizationId),
      next ? "expanded" : "collapsed",
    );
  }

  return (
    <aside
      aria-label={railLabel}
      className={`lions-den-hub-staff border-t border-[#d5d0c4] xl:border-t-0 xl:border-l ${
        expanded ? "bg-[#fbfaf4]" : "bg-[#071b42]"
      }`}
      data-staff={expanded ? "expanded" : "collapsed"}
      data-resizing={resizing || undefined}
      style={expanded ? { "--atlas-staff-width": `${staffWidth}px` } as CSSProperties : undefined}
    >
      {expanded ? (
        <div
          aria-controls="atlas-staff-pane"
          aria-label={resizeLabel}
          aria-orientation="vertical"
          aria-valuemax={maxWidth}
          aria-valuemin={ATLAS_STAFF_MIN_WIDTH}
          aria-valuenow={staffWidth}
          className="atlas-staff-resize"
          onDoubleClick={() => saveWidth(ATLAS_STAFF_MIN_WIDTH)}
          onKeyDown={resizeWithKeyboard}
          onLostPointerCapture={finishResize}
          onPointerCancel={finishResize}
          onPointerDown={startResize}
          onPointerMove={moveResize}
          onPointerUp={finishResize}
          role="separator"
          tabIndex={0}
          title={spanish ? "Arrastra para ajustar. Doble clic para restablecer." : "Drag to resize. Double-click to reset."}
        />
      ) : null}
      <button
        aria-controls="atlas-staff-pane"
        aria-expanded={false}
        aria-label={expandLabel}
        className={
          expanded
            ? "hidden"
            : "flex min-h-11 w-full items-center justify-center gap-2 bg-transparent px-3 py-2 text-[#f5b932] xl:h-full xl:flex-col xl:justify-start xl:gap-3 xl:px-1 xl:py-4"
        }
        data-staff-toggle="expand"
        onClick={() => writeExpanded(true)}
        ref={expandRef}
        title={expandLabel}
        type="button"
      >
        <span
          className={`grid h-8 w-8 shrink-0 place-items-center overflow-hidden rounded-full border-2 border-[#f5b932] bg-black ${bridgeStage && bridgeStage !== "answer" ? "atlas-bridge-lion" : ""}`}
          data-atlas-bridge={bridgeStage ?? "idle"}
        >
          <Image alt="" className="h-full w-full object-contain" height={64} src={ATLAS_LION_SRC} width={64} />
        </span>
        {bridgeStage ? (
          <span className="sr-only">
            {spanish ? ATLAS_BRIDGE_STAGE_COPY[bridgeStage].es : ATLAS_BRIDGE_STAGE_COPY[bridgeStage].en}
          </span>
        ) : null}
        <span className="text-[11px] font-black uppercase tracking-[0.14em] xl:[writing-mode:vertical-rl]">
          {railLabel}
        </span>
        <span className="ml-auto xl:ml-0 xl:mt-auto">
          <RailChevron direction="left" />
        </span>
      </button>

      <div
        className={expanded ? "flex h-full min-h-0 w-full min-w-0 flex-1 flex-col" : "hidden"}
        id="atlas-staff-pane"
        inert={expanded ? undefined : true}
      >
        <div className="flex shrink-0 items-center justify-between gap-2 border-b border-[#0a2a5c] bg-[#071b42] px-2 py-1.5">
          <p className="text-[10px] font-black uppercase tracking-[0.14em] text-[#f5b932]">{railLabel}</p>
          <button
            aria-controls="atlas-staff-pane"
            aria-expanded={true}
            aria-label={collapseLabel}
            className="inline-flex min-h-11 shrink-0 items-center gap-1 rounded-full bg-[#f5b932] px-3 text-xs font-semibold text-[#071b42] hover:bg-[#ffd266]"
            data-staff-toggle="collapse"
            onClick={() => writeExpanded(false)}
            ref={collapseRef}
            title={collapseLabel}
            type="button"
          >
            <span>{collapseText}</span>
            <RailChevron direction="right" />
          </button>
        </div>
        <div className="flex min-h-0 flex-1 flex-col overflow-hidden [&>section]:min-h-0 [&>section]:flex-1">
          <AtlasStaffPane organizationId={organizationId} {...paneProps} />
        </div>
      </div>
    </aside>
  );
}

function RailChevron({ direction }: { direction: "left" | "right" }) {
  return (
    <svg aria-hidden="true" className="shrink-0" fill="none" height="16" viewBox="0 0 24 24" width="16">
      <path
        d={direction === "left" ? "M14.5 6 8.5 12l6 6" : "M9.5 6 15.5 12l-6 6"}
        stroke="currentColor"
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth="1.8"
      />
    </svg>
  );
}
