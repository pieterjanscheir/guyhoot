"use client";
import { useMessage } from "@/lib/i18n";
import { NAME } from "@/lib/name";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { Owl } from "./Owl";
import { Scene } from "./Scene";

export function Logo({ href = "/" }: { href?: string }) {
  return (
    <Link href={href} className="inline-flex items-center gap-2 rounded-lg text-2xl font-extrabold tracking-tight">
      <Owl look={{ body: 7, eyes: 0, hat: 0 }} className="size-9" />
      {NAME.toLowerCase()}
    </Link>
  );
}

export function Notice({ title, children }: { title: string; children?: React.ReactNode }) {
  return (
    <main className="grid min-h-dvh place-items-center p-6 text-center">
      <Scene />
      <div className="animate-rise">
        <Owl look={{ body: 1, eyes: 1, hat: 0 }} className="mx-auto mb-4 size-28" />
        <h1 className="text-3xl font-bold">{title}</h1>
        <div className="mt-4 text-mist">{children}</div>
      </div>
    </main>
  );
}

/** Runs an async action, exposing its error message and guarding double submits. */
export function useAction() {
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const running = useRef(false);
  const run = useCallback(async (action: () => Promise<unknown>) => {
    if (running.current) return;
    running.current = true;
    setBusy(true);
    setError(null);
    try {
      await action();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Something went wrong.");
    } finally {
      running.current = false;
      setBusy(false);
    }
  }, []);
  return { run, error, busy, setError };
}

export function ErrorText({ children }: { children: React.ReactNode }) {
  const message = useMessage();
  return children ? <p role="alert" className="font-semibold text-bad">{typeof children === "string" ? message(children) : children}</p> : null;
}

/** Button that asks once more before doing something destructive. */
/** For the `ref` of a dialog that only exists while open. Also closes with Escape, as a modal dialog should. */
export function showModal(dialog: HTMLDialogElement | null) {
  if (dialog && !dialog.open) dialog.showModal();
}

export function ConfirmButton({ onConfirm, children, confirm, label, disabled, className = "" }: {
  onConfirm: () => void;
  children: React.ReactNode;
  confirm: string;
  /** For when the button shows only a sign. */
  label?: string;
  disabled?: boolean;
  className?: string;
}) {
  const [asking, setAsking] = useState(false);
  useEffect(() => {
    if (!asking) return;
    const timer = setTimeout(() => setAsking(false), 3000);
    return () => clearTimeout(timer);
  }, [asking]);
  return (
    <button
      type="button"
      disabled={disabled}
      aria-label={asking ? undefined : label}
      className={`btn ${className} ${asking ? "!bg-bad !text-bark" : ""}`}
      onClick={() => {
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
