import { Trash2, X } from "lucide-react";
import { useLayoutEffect, useRef, useState } from "react";
import type { KeyboardEvent, PointerEvent, RefObject } from "react";

import { clearRequestLog, useRequestLog } from "@/api/request-log";
import { useNetworkConfig } from "@/api/network-config";

import {
  setInspectorHeight,
  setInspectorOpen,
  useInspectorHeight,
  useIsInspectorOpen,
} from "./inspector-store";
import { formatLatency } from "./latency";
import { RequestLog, usePendingRequestCount } from "./network-controls";

export const REQUEST_INSPECTOR_ID = "request-inspector";

/** The drawer never gets shorter than this, */
const MIN_DRAWER_HEIGHT = 160;
/** and always leaves this much of the app above it. */
const MIN_APP_HEIGHT = 160;
const KEYBOARD_STEP = 16;
const KEYBOARD_BIG_STEP = 64;

/**
 * The request inspector as a drawer under the app (wide screens): every call
 * to the fake API, live. Opened from the browser toolbar or from the guide.
 */
export function RequestInspectorDrawer() {
  const open = useIsInspectorOpen();
  const count = useRequestLog().length;
  const pending = usePendingRequestCount();
  const { latencyMs } = useNetworkConfig();
  const sectionRef = useRef<HTMLElement>(null);
  const storedHeight = useInspectorHeight();
  const { height: measuredHeight, maxHeight } = useDrawerSize(sectionRef, open);
  // The window may have shrunk since the drawer was resized: keep the app visible.
  const height = storedHeight === null ? null : clampHeight(storedHeight, maxHeight);

  return (
    <section
      ref={sectionRef}
      id={REQUEST_INSPECTOR_ID}
      aria-label="Request inspector"
      data-spotlight="request-inspector"
      hidden={!open}
      style={height === null ? undefined : { height }}
      className="relative flex h-[min(42%,22rem)] min-h-40 shrink-0 flex-col border-t bg-background text-foreground"
    >
      <ResizeHandle
        sectionRef={sectionRef}
        height={height ?? measuredHeight}
        maxHeight={maxHeight}
      />
      <header className="flex h-9 shrink-0 items-center gap-2 border-b px-3">
        <h2 className="text-[13px] font-semibold">Requests</h2>
        <span className="text-[12px] text-muted-foreground tabular-nums">
          {count} {count === 1 ? "request" : "requests"}
          {pending > 0 && `, ${pending} pending`} · latency {formatLatency(latencyMs)}
        </span>
        <div className="ml-auto flex items-center gap-0.5">
          <DrawerButton label="Clear the list" onClick={clearRequestLog} disabled={count === 0}>
            <Trash2 />
          </DrawerButton>
          <DrawerButton label="Close the request inspector" onClick={() => setInspectorOpen(false)}>
            <X />
          </DrawerButton>
        </div>
      </header>
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
        <RequestLog />
      </div>
    </section>
  );
}

function clampHeight(height: number, maxHeight: number): number {
  return Math.round(Math.max(MIN_DRAWER_HEIGHT, Math.min(height, maxHeight)));
}

/**
 * The tallest the drawer can be: the drawer plus the page above it (its
 * previous sibling in the browser frame), minus the room the app keeps.
 */
function getMaxHeight(section: HTMLElement): number {
  const page = section.previousElementSibling;
  const available = section.offsetHeight + (page instanceof HTMLElement ? page.offsetHeight : 0);
  return Math.max(MIN_DRAWER_HEIGHT, available - MIN_APP_HEIGHT);
}

/** The drawer's current height and the most it may grow to, kept up to date while it is open. */
function useDrawerSize(sectionRef: RefObject<HTMLElement | null>, open: boolean) {
  const [size, setSize] = useState({ height: 0, maxHeight: Number.POSITIVE_INFINITY });

  useLayoutEffect(() => {
    const section = sectionRef.current;
    if (!open || !section) return;
    function measure() {
      if (!section) return;
      const next = { height: section.offsetHeight, maxHeight: getMaxHeight(section) };
      setSize((previous) =>
        previous.height === next.height && previous.maxHeight === next.maxHeight ? previous : next,
      );
    }
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(section);
    if (section.previousElementSibling) observer.observe(section.previousElementSibling);
    return () => observer.disconnect();
  }, [sectionRef, open]);

  return size;
}

/**
 * The drawer's top edge: drag it, or focus it and use the arrow keys, to
 * change the drawer's height. Double-click or Enter goes back to the default.
 */
function ResizeHandle({
  sectionRef,
  height,
  maxHeight,
}: {
  sectionRef: RefObject<HTMLElement | null>;
  height: number;
  maxHeight: number;
}) {
  const [dragging, setDragging] = useState(false);
  const dragRef = useRef<{ startY: number; startHeight: number; maxHeight: number } | null>(null);

  function onPointerDown(event: PointerEvent<HTMLDivElement>) {
    const section = sectionRef.current;
    if (!section || event.button !== 0) return;
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    dragRef.current = {
      startY: event.clientY,
      startHeight: section.offsetHeight,
      maxHeight: getMaxHeight(section),
    };
    setDragging(true);
  }

  function onPointerMove(event: PointerEvent<HTMLDivElement>) {
    const drag = dragRef.current;
    if (!drag) return;
    setInspectorHeight(clampHeight(drag.startHeight + drag.startY - event.clientY, drag.maxHeight));
  }

  function endDrag(event: PointerEvent<HTMLDivElement>) {
    if (!dragRef.current) return;
    dragRef.current = null;
    setDragging(false);
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
  }

  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    const step = event.shiftKey ? KEYBOARD_BIG_STEP : KEYBOARD_STEP;
    let next: number | null;
    switch (event.key) {
      case "ArrowUp":
        next = clampHeight(height + step, maxHeight);
        break;
      case "ArrowDown":
        next = clampHeight(height - step, maxHeight);
        break;
      case "Home":
        next = MIN_DRAWER_HEIGHT;
        break;
      case "End":
        next = clampHeight(maxHeight, maxHeight);
        break;
      case "Enter":
        next = null;
        break;
      default:
        return;
    }
    event.preventDefault();
    setInspectorHeight(next);
  }

  return (
    <div
      role="separator"
      aria-orientation="horizontal"
      aria-label="Resize the request inspector"
      aria-controls={REQUEST_INSPECTOR_ID}
      aria-valuenow={Math.round(height)}
      aria-valuemin={MIN_DRAWER_HEIGHT}
      aria-valuemax={Number.isFinite(maxHeight) ? Math.round(maxHeight) : undefined}
      tabIndex={0}
      title="Drag to resize, double-click to reset"
      data-dragging={dragging || undefined}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={endDrag}
      onPointerCancel={endDrag}
      onDoubleClick={() => setInspectorHeight(null)}
      onKeyDown={onKeyDown}
      className="group/resize absolute inset-x-0 -top-1.5 z-10 flex h-3 cursor-row-resize touch-none items-center justify-center outline-none"
    >
      <span className="h-1 w-10 rounded-full bg-foreground/15 opacity-0 transition-[opacity,background-color] group-hover/resize:opacity-100 group-focus-visible/resize:bg-guide-accent group-focus-visible/resize:opacity-100 group-data-dragging/resize:bg-guide-accent group-data-dragging/resize:opacity-100" />
      {dragging && <div className="fixed inset-0 z-50 cursor-row-resize" aria-hidden />}
    </div>
  );
}

function DrawerButton({
  label,
  onClick,
  disabled,
  children,
}: {
  label: string;
  onClick: () => void;
  disabled?: boolean;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={onClick}
      disabled={disabled}
      className="grid size-7 place-items-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground disabled:opacity-40 [&_svg]:size-3.5"
    >
      {children}
    </button>
  );
}
