"use client";

import { useEffect, useRef, useState } from "react";
import { cn } from "@/lib/utils";
import { CHARACTERS, toSvgPath, type MascotCharacter, type MascotState } from "./shapes";
import type { MascotController } from "./engine";

export type { MascotCharacter, MascotState };

/** Static, flat rendering of a mascot. Used before the 3D view loads and when WebGL is unavailable. */
export function MascotStatic({
  character = "ghar",
  state = "idle",
  className,
}: {
  character?: MascotCharacter;
  state?: MascotState;
  className?: string;
}) {
  const spec = CHARACTERS[character];
  const d = toSvgPath(spec.outline(), 40, 50, 50);
  const ex = spec.eyes.gap * 40;
  const ey = 50 - spec.eyes.y * 40;
  const id = `m-${character}`;
  return (
    <svg viewBox="0 0 100 100" className={className} aria-hidden>
      <defs>
        <radialGradient id={`${id}-g`} cx="38%" cy="30%" r="80%">
          <stop offset="0%" stopColor={spec.sheen} />
          <stop offset="45%" stopColor={spec.color} />
          <stop offset="100%" stopColor={spec.shade} />
        </radialGradient>
      </defs>
      <ellipse cx="50" cy="93" rx="30" ry="4" fill="rgba(20,24,60,0.14)" />
      <path d={d} fill={`url(#${id}-g)`} />
      {state === "success"
        ? [-1, 1].map((side) => (
            <path
              key={side}
              d={`M${50 + side * ex - 4.5} ${ey + 1} q4.5 -6 9 0`}
              fill="none"
              stroke="#151830"
              strokeWidth="2.4"
              strokeLinecap="round"
            />
          ))
        : [-1, 1].map((side) => (
            <g key={side}>
              <rect
                x={50 + side * ex - 3.4}
                y={ey - (state === "thinking" ? 3.5 : 5.6)}
                width="6.8"
                height={state === "thinking" ? 7 : 11.2}
                rx="3.4"
                fill="#151830"
              />
              <circle cx={50 + side * ex - 1.2} cy={ey - 2.6} r="1.1" fill="#fff" />
            </g>
          ))}
      {state !== "thinking" ? (
        <path
          d={`M${50 - (state === "success" ? 4.5 : 3)} ${ey + 9} q${state === "success" ? 4.5 : 3} ${state === "success" ? 4.5 : 2.4} ${state === "success" ? 9 : 6} 0`}
          fill="none"
          stroke="#151830"
          strokeWidth="2"
          strokeLinecap="round"
        />
      ) : null}
    </svg>
  );
}

function prefersReducedMotion() {
  return typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
}

function webglAvailable() {
  try {
    const c = document.createElement("canvas");
    return !!(c.getContext("webgl2") || c.getContext("webgl"));
  } catch {
    return false;
  }
}

/**
 * Sambhaal's AI companion. Renders a static mascot immediately, then upgrades to a lazily loaded
 * Three.js character (idle float, blinking, eyes that follow the pointer, hover/click reactions,
 * thinking and success states). The canvas overflows the box a little so bounces aren't clipped.
 */
export function Mascot({
  character = "ghar",
  state = "idle",
  size = 40,
  interactive = true,
  label = "Sambhaal assistant",
  className,
  onClick,
}: {
  character?: MascotCharacter;
  state?: MascotState;
  /** Layout size in px; the drawing area is 1.5× this and centred. */
  size?: number;
  interactive?: boolean;
  label?: string;
  className?: string;
  onClick?: () => void;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const ctrl = useRef<MascotController | null>(null);
  const [ready, setReady] = useState(false);
  const stateRef = useRef(state);
  stateRef.current = state;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !webglAvailable()) return;
    let cancelled = false;
    let ro: ResizeObserver | null = null;
    // Load after first paint so the dashboard never waits on Three.js.
    const start = () =>
      import("./engine")
        .then(({ createMascot }) => {
          if (cancelled) return;
          ctrl.current = createMascot(canvas, {
            character,
            state: stateRef.current,
            reducedMotion: !!prefersReducedMotion(),
            follow: interactive,
          });
          ro = new ResizeObserver(() => ctrl.current?.resize());
          ro.observe(canvas);
          setReady(true);
        })
        .catch(() => {
          /* keep the static mascot */
        });
    const idle = (window as Window & { requestIdleCallback?: (cb: () => void) => number }).requestIdleCallback;
    const handle = idle ? idle(start) : window.setTimeout(start, 200);
    return () => {
      cancelled = true;
      if (!idle) window.clearTimeout(handle);
      ro?.disconnect();
      ctrl.current?.destroy();
      ctrl.current = null;
      setReady(false);
    };
  }, [character, interactive]);

  useEffect(() => {
    ctrl.current?.setState(state);
  }, [state, ready]);

  const overflow = Math.round(size * 0.25);

  return (
    <span
      role="img"
      aria-label={label}
      className={cn("relative inline-block shrink-0 select-none", interactive && "cursor-pointer", className)}
      style={{ width: size, height: size }}
      onPointerEnter={interactive ? () => ctrl.current?.hover(true) : undefined}
      onPointerLeave={interactive ? () => ctrl.current?.hover(false) : undefined}
      onClick={
        interactive
          ? () => {
              ctrl.current?.poke();
              onClick?.();
            }
          : undefined
      }
    >
      <MascotStatic
        character={character}
        state={state}
        className={cn("absolute inset-0 h-full w-full transition-opacity duration-300", ready && "opacity-0")}
      />
      <canvas
        ref={canvasRef}
        aria-hidden
        className={cn("pointer-events-none absolute transition-opacity duration-300", ready ? "opacity-100" : "opacity-0")}
        style={{ left: -overflow, top: -overflow, width: size + overflow * 2, height: size + overflow * 2 }}
      />
    </span>
  );
}
