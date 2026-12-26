"use client";
import { LanguagePicker } from "@/components/LanguagePicker";
import { ThemeButton } from "@/components/ThemeButton";
import { T, useT } from "@/lib/i18n";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import otter from "@/assets/otter.svg";
import { Scene } from "@/components/Scene";
import { lastGame } from "@/lib/seat";
import { Logo } from "@/components/ui";

export default function Home() {
  const t = useT();
  const router = useRouter();
  const [pin, setPin] = useState("");
  const input = useRef<HTMLInputElement>(null);
  const type = (text: string) => setPin(text.replace(/\D/g, "").slice(0, 6));
  // On a slow connection people type before React is there to hear it.
  useEffect(() => type(input.current!.value), []);
  const [game, setGame] = useState<string | null>(null);
  useEffect(() => setGame(lastGame(Date.now())), []);
  return (
    <main className="mx-auto flex min-h-dvh max-w-5xl flex-col px-5 py-6">
      <Scene />
      <header className="flex items-center justify-between">
        <Logo />
        <Link prefetch={false} href="/library" className="btn">{t("Your quizzes")}</Link>
      </header>
      <div className="grid flex-1 items-center gap-8 py-6 md:gap-10 md:py-10 md:grid-cols-[1.2fr_1fr]">
        <div>
          <h1 className="text-4xl leading-[1.02] font-extrabold tracking-tight sm:text-7xl">{t("Who knows?")}<br /><span className="text-gold">{t("Otter knows.")}</span></h1>
          <p className="mt-5 max-w-md text-lg text-mist">{t("A live quiz on the big screen, with every phone in the room as an answer button.")}</p>
          <img src={otter.src} width={410} height={360} alt="" className="mt-6 h-auto w-full max-w-64 sm:max-w-88" />
        </div>
        <form
          className="card space-y-4 p-7 max-md:order-first"
          onSubmit={(e) => { e.preventDefault(); if (pin.length === 6) router.push(`/play/${pin}`); }}
        >
          <label htmlFor="pin" className="block text-xl font-bold">{t("Got a PIN?")}</label>
          <input
            ref={input} id="pin" className="field text-center text-4xl font-extrabold tracking-[0.2em] tabular-nums"
            inputMode="numeric" autoComplete="off" placeholder="000000" value={pin}
            onChange={(e) => type(e.target.value)}
          />
          <button className="btn btn-main w-full text-lg" disabled={pin.length !== 6}>{t("Join the game")}</button>
          {game && <Link prefetch={false} className="btn w-full" href={`/play/${game}`}>{t("Back to game {pin}", { pin: game })}</Link>}
          <p className="text-center text-mist"><T text="or {link}" link={<Link prefetch={false} href="/library" className="inline-block py-2 font-semibold text-ink underline underline-offset-4">{t("host one yourself")}</Link>} /></p>
        </form>
      </div>
      <footer className="flex flex-wrap items-center justify-center gap-x-6"><LanguagePicker /><ThemeButton /></footer>
    </main>
  );
}
