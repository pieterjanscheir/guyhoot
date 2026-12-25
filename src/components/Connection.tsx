"use client";
import { useT } from "@/lib/i18n";
import { useConvexConnectionState } from "convex/react";
import { useEffect, useState } from "react";
import { client } from "@/lib/backend/client";

/** Says so when the connection drops during a game. Short hiccups stay quiet. */
export function Connection() {
  return client ? <Banner /> : null;
}

function Banner() {
  const t = useT();
  const { isWebSocketConnected, hasEverConnected } = useConvexConnectionState();
  const lost = hasEverConnected && !isWebSocketConnected;
  const [shown, setShown] = useState(false);
  useEffect(() => {
    if (!lost) return setShown(false);
    const timer = setTimeout(() => setShown(true), 1500);
    return () => clearTimeout(timer);
  }, [lost]);
  return shown ? (
    <p role="status" className="fixed inset-x-4 bottom-4 z-20 mx-auto max-w-sm rounded-xl bg-bad px-4 py-3 text-center font-bold text-bark">
      {t("Connection lost. Reconnecting…")}
    </p>
  ) : null;
}
