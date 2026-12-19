"use client";

import { useActionState, useEffect, useId, useRef } from "react";
import { useRouter } from "next/navigation";
import { unlockStudio, type UnlockState } from "./actions";
import { Emblem, EmblemSymbol } from "./emblem";

const INITIAL: UnlockState = { error: null };

export function StudioGate() {
  const router = useRouter();
  const [state, action, pending] = useActionState(unlockStudio, INITIAL);
  const submitted = useRef(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const uid = useId();

  useEffect(() => {
    if (!submitted.current || pending) return;
    if (state.error) {
      inputRef.current?.select();
      return;
    }
    router.refresh();
  }, [state, pending, router]);

  return (
    <div className="st-gate" role="dialog" aria-modal="true" aria-labelledby={`${uid}-t`} aria-describedby={`${uid}-d`}>
      <EmblemSymbol />
      <video src="/studio/media/hero.mp4" autoPlay muted loop playsInline preload="auto" aria-hidden="true" />
      <div className="veil" />
      <div className="box">
        <Emblem className="mark" />
        <div className="brand" aria-hidden="true">
          <small>Sambhaal</small>
          <b>Studio</b>
        </div>
        <h1 id={`${uid}-t`}>Private preview</h1>
        <p id={`${uid}-d`} className="lead">
          Enter the PIN you were given to view the Studio.
        </p>
        <form
          action={(fd) => {
            submitted.current = true;
            action(fd);
          }}
        >
          <label htmlFor={`${uid}-pin`}>PIN</label>
          <input
            ref={inputRef}
            id={`${uid}-pin`}
            name="pin"
            type="password"
            autoComplete="off"
            autoCapitalize="none"
            spellCheck={false}
            autoFocus
            required
            placeholder="Enter PIN"
            aria-invalid={Boolean(state.error)}
            aria-describedby={state.error ? `${uid}-err` : undefined}
            maxLength={64}
          />
          {state.error && (
            <p id={`${uid}-err`} className="err" role="alert">
              {state.error}
            </p>
          )}
          <button type="submit" className="btn gold" disabled={pending} aria-disabled={pending}>
            {pending ? "Checking…" : "Enter the Studio"}
          </button>
        </form>
        <p className="fine">Don&apos;t have a PIN? Ask the Sambhaal team.</p>
      </div>
    </div>
  );
}
