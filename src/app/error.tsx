"use client";
import { useT } from "@/lib/i18n";
import Link from "next/link";
import { lazy, Suspense } from "react";
import { Damaged, isBlocked } from "@/lib/storage";
import { Notice } from "@/components/ui";

/** Every page loads this file, and hardly anyone needs that part. */
const DamagedLibrary = lazy(() => import("@/components/DamagedLibrary"));

export default function ErrorPage({ error, reset }: { error: Error; reset: () => void }) {
  const t = useT();
  if (isBlocked())
    return (
      <Notice title={t("This browser may not remember anything")}>
        <p className="mb-5">{t("Allow cookies and site data for this site, and load the page again. Your quizzes are kept there.")}</p>
        <button className="btn btn-main" onClick={() => location.reload()}>{t("Try again")}</button>
      </Notice>
    );
  if (error instanceof Damaged) return <Suspense><DamagedLibrary at={error.key} /></Suspense>;
  return (
    <Notice title={t("Something fell in the water")}>
      <p className="mb-5">{t("Your place in the game is kept. Try again first.")}</p>
      <div className="flex justify-center gap-3">
        <button className="btn btn-main" onClick={reset}>{t("Try again")}</button>
        <Link className="btn" href="/">{t("Home")}</Link>
      </div>
    </Notice>
  );
}
