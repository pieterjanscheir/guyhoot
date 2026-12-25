"use client";
import { useT } from "@/lib/i18n";
import Link from "next/link";
import { Notice } from "@/components/ui";

export default function NotFound() {
  const t = useT();
  return <Notice title={t("Nobody lives on this riverbank")}><Link className="btn btn-main" href="/">{t("Home")}</Link></Notice>;
}
