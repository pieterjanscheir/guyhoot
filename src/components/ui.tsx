"use client";
import { useMessage } from "@/lib/i18n";
import { NAME } from "@/lib/name";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { byKeyboard, focused } from "./use-kept-focus";
import { MASCOT, Otter, Reaction } from "./Otter";
import { Scene } from "./Scene";

export function Logo({ href = "/" }: { href?: string }) {
  return (
    <Link href={href} className="inline-flex items-center gap-2 rounded-lg text-2xl font-extrabold tracking-tight">
      <Otter look={MASCOT} className="size-10" />
      {NAME.toLowerCase()}
    </Link>
  );
}

/** For the `ref` of what should have the focus once it is there. Without a jump: what is above it has to be read first. */
export const focusQuietly = (element: HTMLElement | null) => element?.focus({ preventScroll: true });

export function Notice({ title, children }: { title: string; children?: React.ReactNode }) {
  const heading = useRef<HTMLHeadingElement>(null);
  // It comes in the place of something else, and then a screen reader has to hear it.
  useEffect(() => {
    if (document.activeElement === document.body) focusQuietly(heading.current);
  }, []);
  return (
    <main className="grid min-h-dvh grid-cols-1 place-items-center p-6 text-center">
      <Scene />
      <div className="max-w-full animate-rise">
        <Reaction look={MASCOT} mood="wrong" className="mb-4 size-32" />
        <h1 ref={heading} tabIndex={-1} className="text-3xl font-bold break-words outline-none">{title}</h1>
        <div className="mt-4 text-mist">{children}</div>
      </div>
    </main>
  );
}

/** Runs an async action, exposing its error message and guarding double submits. */
export function useAction() {
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  /** How many are running or waiting. */
  const running = useRef(0);
  const last = useRef<Promise<void>>(Promise.resolve());
  /** Waits its turn, for a choice that may not get lost: each click is another thing. */
  const queue = useCallback((action: () => Promise<unknown>) => {
    const act = async () => {
      setError(null);
      try {
        await action();
      } catch (e) {
        setError(e instanceof Error ? e.message : "Something went wrong.");
      }
      if (--running.current === 0) setBusy(false);
    };
    setBusy(true);
    // At once when it can: the value of a field is only there during its event.
    last.current = running.current++ === 0 ? act() : last.current.then(act);
    return last.current;
  }, []);
  /** Does nothing while something runs, so a double click makes one of a thing. */
  const run = useCallback(async (action: () => Promise<unknown>) => {
    if (running.current === 0) await queue(action);
  }, [queue]);
  return { run, queue, error, busy, setError };
}

/** At the end of an action that opens another page: until that is there, a second click would make another one. */
export const opened = () => new Promise<void>((done) => { setTimeout(done, 1000); });

export type Action = ReturnType<typeof useAction>;

export function ErrorText({ children }: { children: React.ReactNode }) {
  const message = useMessage();
  return children ? <p role="alert" className="font-semibold text-no">{typeof children === "string" ? message(children) : children}</p> : null;
}

/** For the `ref` of a dialog that only exists while open. Also closes with Escape, as a modal dialog should. */
export function showModal(dialog: HTMLDialogElement) {
  const opener = focused();
  if (!dialog.open) dialog.showModal();
  return () => queueMicrotask(() => {
    // The browser goes back only from a dialog that is closed, not from one that is taken away.
    // After a mouse it should not: there the space bar must not open it again.
    if (byKeyboard()) opener?.focus();
    else if (document.activeElement === opener) opener?.blur();
  });
}

/** Whether something was tapped once and waits for the second tap. Not for long. */
export function useAsking(ms = 3000) {
  const [asking, setAsking] = useState(false);
  useEffect(() => {
    if (!asking) return;
    const timer = setTimeout(() => setAsking(false), ms);
    return () => clearTimeout(timer);
  }, [asking, ms]);
  // Just after it came or asked, taps are meant for what stood there before.
  const [settled, setSettled] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setSettled(true), 600);
    return () => clearTimeout(timer);
  }, [asking]);
  const ask = (next: boolean) => {
    setSettled(false);
    setAsking(next);
  };
  return [asking, ask, settled] as const;
}

/** Button that asks once more before doing something destructive. */
export function ConfirmButton({ onConfirm, children, confirm, label, disabled, className = "" }: {
  onConfirm: () => void;
  children: React.ReactNode;
  confirm: string;
  /** For when the button shows only a sign. */
  label?: string;
  disabled?: boolean;
  className?: string;
}) {
  const [asking, setAsking, settled] = useAsking();
  return (
    <button
      type="button"
      aria-disabled={!settled || undefined}
      disabled={disabled}
      aria-label={asking ? undefined : label}
      className={`btn ${className} ${asking ? "!bg-bad !text-bark" : ""}`}
      onClick={() => {
        if (!settled) return;
        if (asking) onConfirm();
        setAsking(!asking);
      }}
    >
      {asking ? confirm : children}
    </button>
  );
}

/** Counts towards a new value so gains are visible. */
export function Counter({ value, from = value }: { value: number; from?: number }) {
  const [shown, setShown] = useState(from);
  const current = useRef(from);
  useEffect(() => {
    const start = current.current;
    if (start === value) return;
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) {
      current.current = value;
      setShown(value);
      return;
    }
    const t0 = performance.now();
    let frame = requestAnimationFrame(function step(t) {
      const k = Math.min(1, Math.max(0, (t - t0) / 900));
      current.current = Math.round(start + (value - start) * (1 - (1 - k) ** 3));
      setShown(current.current);
      if (k < 1) frame = requestAnimationFrame(step);
    });
    return () => cancelAnimationFrame(frame);
  }, [value]);
  return <span className="tabular-nums">{shown}</span>;
}
