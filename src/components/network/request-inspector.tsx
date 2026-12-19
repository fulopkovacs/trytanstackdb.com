import { Trash2, X } from "lucide-react";
import { useRef, useState } from "react";

import { clearRequestLog, useRequestLog } from "@/api/request-log";
import { useNetworkConfig } from "@/api/network-config";
import { cn } from "@/lib/utils";

import { setInspectorOpen, useIsInspectorOpen } from "./inspector-store";
import { formatLatency } from "./latency";
import { RequestLog, usePendingRequestCount } from "./network-controls";

export const REQUEST_INSPECTOR_ID = "request-inspector";

/** The drawer never gets shorter than this (matches `min-h-40`). */
const MIN_DRAWER_HEIGHT = 160;
/** How much of the page the drawer always leaves showing above it. */
const MIN_PAGE_HEIGHT = 120;
/** How far one arrow key press moves the divider. */
const KEYBOARD_STEP = 16;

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
  // `null` until the reader drags the divider: then the CSS default applies.
  const [height, setHeight] = useState<number | null>(null);

  return (
    <section
      ref={sectionRef}
      id={REQUEST_INSPECTOR_ID}
      aria-label="Request inspector"
      data-spotlight="request-inspector"
      hidden={!open}
      // A dragged height still gives way when the window gets shorter: the
      // browser's tab strip and toolbar (84px) and some page stay visible.
      style={
        height === null
          ? undefined
          : { height, maxHeight: `calc(100% - ${84 + MIN_PAGE_HEIGHT}px)` }
      }
      className={cn(
        "relative flex min-h-40 shrink-0 flex-col border-t bg-background text-foreground",
        height === null && "h-[min(42%,22rem)]",
      )}
    >
      <DrawerResizeHandle sectionRef={sectionRef} height={height} onResize={setHeight} />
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

/**
 * The drawer's top edge: drag it (or focus it and use the arrow keys) to make
 * the drawer taller or shorter. Double-click puts it back to its default size.
 */
function DrawerResizeHandle({
  sectionRef,
  height,
  onResize,
}: {
  sectionRef: React.RefObject<HTMLElement | null>;
  height: number | null;
  onResize: (height: number | null) => void;
}) {
  const dragRef = useRef<{ startY: number; startHeight: number; maxHeight: number } | null>(null);
  const [dragging, setDragging] = useState(false);

  function measure() {
    const section = sectionRef.current;
    if (!section) return null;
    const current = section.getBoundingClientRect().height;
    // The page sits right above the drawer and gives up the space it takes.
    const page = section.previousElementSibling;
    const pageHeight = page ? page.getBoundingClientRect().height : 0;
    const maxHeight = Math.max(MIN_DRAWER_HEIGHT, current + pageHeight - MIN_PAGE_HEIGHT);
    return { current, maxHeight };
  }

  function handlePointerDown(event: React.PointerEvent<HTMLDivElement>) {
    if (event.button !== 0) return;
    const size = measure();
    if (!size) return;
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    dragRef.current = {
      startY: event.clientY,
      startHeight: size.current,
      maxHeight: size.maxHeight,
    };
    setDragging(true);
  }

  function handlePointerMove(event: React.PointerEvent<HTMLDivElement>) {
    const drag = dragRef.current;
    if (!drag) return;
    const next = drag.startHeight + (drag.startY - event.clientY);
    onResize(clampHeight(next, drag.maxHeight));
  }

  function handlePointerEnd(event: React.PointerEvent<HTMLDivElement>) {
    if (!dragRef.current) return;
    dragRef.current = null;
    setDragging(false);
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
  }

  function handleKeyDown(event: React.KeyboardEvent<HTMLDivElement>) {
    const size = measure();
    if (!size) return;
    let next: number;
    if (event.key === "ArrowUp") next = size.current + KEYBOARD_STEP;
    else if (event.key === "ArrowDown") next = size.current - KEYBOARD_STEP;
    else if (event.key === "Home") next = size.maxHeight;
    else if (event.key === "End") next = MIN_DRAWER_HEIGHT;
    else return;
    event.preventDefault();
    onResize(clampHeight(next, size.maxHeight));
  }

  return (
    <div
      role="separator"
      aria-orientation="horizontal"
      aria-label="Resize the request inspector"
      aria-controls={REQUEST_INSPECTOR_ID}
      aria-valuemin={MIN_DRAWER_HEIGHT}
      aria-valuenow={height === null ? undefined : Math.round(height)}
      tabIndex={0}
      title="Drag to resize, double-click to reset"
      data-dragging={dragging || undefined}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerEnd}
      onPointerCancel={handlePointerEnd}
      onDoubleClick={() => onResize(null)}
      onKeyDown={handleKeyDown}
      className="group/resize absolute inset-x-0 -top-1.5 z-10 flex h-3 cursor-row-resize touch-none items-center justify-center outline-none"
    >
      <span className="h-0.5 w-full bg-transparent transition-colors group-hover/resize:bg-foreground/25 group-focus-visible/resize:bg-guide-accent group-data-[dragging]/resize:bg-guide-accent" />
    </div>
  );
}

function clampHeight(height: number, maxHeight: number): number {
  return Math.min(Math.max(height, MIN_DRAWER_HEIGHT), maxHeight);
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
