"use client";
import { useT } from "@/lib/i18n";
import Link from "next/link";
import { Notice } from "@/components/ui";

export default function ErrorPage({ reset }: { error: Error; reset: () => void }) {
  const t = useT();
  return (
    <Notice title={t("Something fell out of the tree")}>
      <p className="mb-5">{t("Your place in the game is kept. Try again first.")}</p>
      <div className="flex justify-center gap-3">
        <button className="btn btn-main" onClick={reset}>{t("Try again")}</button>
        <Link className="btn" href="/">{t("Home")}</Link>
      </div>
    </Notice>
  );
}
