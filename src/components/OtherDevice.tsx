"use client";
import { QRCodeSVG } from "qrcode.react";
import { useEffect, useState } from "react";
import { libraryLink, offeredLibrary, openLibrary, previousLibrary } from "@/lib/backend";
import { copyText } from "@/lib/copy";

/** Shown after opening a private library link in a browser that has its own library. */
export function OfferedLibrary() {
  const [offered, setOffered] = useState<string | null>(null);
  useEffect(() => {
    const check = () => {
      const key = offeredLibrary();
      if (key) setOffered(key);
    };
    check();
    window.addEventListener("hashchange", check);
    return () => window.removeEventListener("hashchange", check);
  }, []);
  if (!offered) return null;
  return (
    <section className="card mt-8 border-2 border-amber" aria-label="Open another library">
      <h2 className="text-xl font-bold">Open the quizzes from your other device?</h2>
      <p className="mt-1 text-mist">This browser will switch to that library. The quizzes that are here now are kept, and you can switch back at the bottom of this page.</p>
      <div className="mt-4 flex flex-wrap gap-2">
        <button className="btn btn-main" onClick={() => openLibrary(offered)}>Switch to it</button>
        <button className="btn" onClick={() => setOffered(null)}>Stay here</button>
      </div>
    </section>
  );
}

/** Opens the same library on a second device, without accounts. */
export function OtherDevice() {
  const [link, setLink] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [previous, setPrevious] = useState<string | null>(null);
  useEffect(() => {
    setLink(libraryLink());
    setPrevious(previousLibrary());
  }, []);
  if (!link) return null;
  return (
    <details className="mt-10 mb-6 rounded-2xl bg-pine p-5">
      <summary className="text-lg font-bold">Use these quizzes on another device</summary>
      <div className="mt-4 flex flex-wrap items-center gap-6">
        <span className="rounded-xl bg-paper p-3"><QRCodeSVG value={link} size={148} bgColor="#fbf2de" fgColor="#2a2119" title="Private library link" /></span>
        <div className="max-w-md flex-1 basis-64">
          <p>Scan this code, or open the link there. Keep it somewhere safe too: it is the only way back if this browser is cleared.</p>
          <p className="mt-2 font-semibold text-amber">Anyone with the link can change your quizzes. Do not show it on the big screen.</p>
          <button
            className="btn mt-4"
            onClick={async () => { if (await copyText(link)) setCopied(true); else window.prompt("Copy this link", link); }}
          >{copied ? "Copied" : "Copy private link"}</button>
        </div>
      </div>
      {previous && (
        <p className="mt-5 flex flex-wrap items-center gap-3 border-t border-moss pt-4">
          This browser had another library before.
          <button className="btn" onClick={() => openLibrary(previous)}>Switch back to it</button>
        </p>
      )}
    </details>
  );
}
