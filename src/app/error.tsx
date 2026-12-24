"use client";
import Link from "next/link";
import { Notice } from "@/components/ui";

export default function ErrorPage({ reset }: { error: Error; reset: () => void }) {
  return (
    <Notice title="Something fell out of the tree">
      <p className="mb-5">Your place in the game is kept. Try again first.</p>
      <div className="flex justify-center gap-3">
        <button className="btn btn-main" onClick={reset}>Try again</button>
        <Link className="btn" href="/">Home</Link>
      </div>
    </Notice>
  );
}
