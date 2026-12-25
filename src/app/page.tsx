"use client";
import { LanguagePicker } from "@/components/LanguagePicker";
import { T, useT } from "@/lib/i18n";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Owl } from "@/components/Owl";
import { Scene } from "@/components/Scene";
import { Logo } from "@/components/ui";

const flock = [
  { body: 1, eyes: 0, hat: 4 },
  { body: 0, eyes: 2, hat: 1 },
  { body: 3, eyes: 3, hat: 6 },
  { body: 2, eyes: 1, hat: 7 },
];

export default function Home() {
  const t = useT();
  const router = useRouter();
  const [pin, setPin] = useState("");
  const input = useRef<HTMLInputElement>(null);
  const type = (text: string) => setPin(text.replace(/\D/g, "").slice(0, 6));
  // On a slow connection people type before React is there to hear it.
  useEffect(() => type(input.current!.value), []);
  return (
    <main className="mx-auto flex min-h-dvh max-w-5xl flex-col px-5 py-6">
      <Scene />
      <header className="flex items-center justify-between">
        <Logo />
        <Link href="/library" className="btn">{t("Your quizzes")}</Link>
      </header>
      <div className="grid flex-1 items-center gap-10 py-10 md:grid-cols-[1.2fr_1fr]">
        <div>
          <h1 className="text-5xl leading-[1.02] font-extrabold tracking-tight sm:text-7xl">{t("Who knows?")}<br /><span className="text-amber">{t("Hoot knows.")}</span></h1>
          <p className="mt-5 max-w-md text-lg text-mist">{t("A live quiz on the big screen, with every phone in the room as an answer button.")}</p>
          <div className="mt-10 flex items-end border-b-[10px] border-[#6b4a30]">
            {flock.map((look, i) => (
              <div key={i} className="animate-bob" style={{ animationDelay: `${i * -0.7}s` }}>
                <Owl look={look} className="size-18 sm:size-24" />
              </div>
            ))}
          </div>
        </div>
        <form
          className="card space-y-4 p-7"
          onSubmit={(e) => { e.preventDefault(); if (pin.length === 6) router.push(`/play/${pin}`); }}
        >
          <label htmlFor="pin" className="block text-xl font-bold">{t("Got a PIN?")}</label>
          <input
            ref={input} id="pin" className="field text-center text-4xl font-extrabold tracking-[0.2em] tabular-nums"
            inputMode="numeric" autoComplete="off" placeholder="000000" value={pin}
            onChange={(e) => type(e.target.value)}
          />
          <button className="btn btn-main w-full text-lg" disabled={pin.length !== 6}>{t("Join the game")}</button>
          <p className="text-center text-mist"><T text="or {link}" link={<Link href="/library" className="inline-block py-2 font-semibold text-paper underline underline-offset-4">{t("host one yourself")}</Link>} /></p>
        </form>
      </div>
      <LanguagePicker />
    </main>
  );
}
