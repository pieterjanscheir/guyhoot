"use client";
import { useEffect, useRef, useState } from "react";
import { CLIP_RATE, CLIP_SECONDS, cut, MAX_SONG_BYTES, minutes, wav } from "@/lib/clip";
import { useT } from "@/lib/i18n";
import { ErrorText, useAction } from "./ui";

async function readSong(file: File): Promise<Float32Array[]> {
  if (file.size > MAX_SONG_BYTES) throw new Error("That file is too large. Pick one of 40 MB at most.");
  const song = await new OfflineAudioContext(1, 1, CLIP_RATE).decodeAudioData(await file.arrayBuffer()).catch(() => {
    throw new Error("That file is not a sound this browser can read.");
  });
  return Array.from({ length: song.numberOfChannels }, (_, i) => song.getChannelData(i));
}

const toDataUrl = (blob: Blob) =>
  new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = () => reject(new Error("That file is not a sound this browser can read."));
    reader.readAsDataURL(blob);
  });

export function ClipInput({ clip, onChange, onBusy }: {
  clip: string | undefined;
  onChange: (clip: string | undefined) => void;
  /** Told about work on the way, so hosting can wait for it. */
  onBusy: (done: Promise<void>) => void;
}) {
  const t = useT();
  const { run, error, busy } = useAction();
  /** A song longer than a clip, of which another part can still be chosen, and what was there before. */
  const [song, setSong] = useState<{ channels: Float32Array[]; before?: string } | null>(null);
  const [from, setFrom] = useState(0);
  const length = song ? song.channels[0]!.length / CLIP_RATE : 0;
  /** Goes up when what is still being made is not wanted any more. */
  const turn = useRef(0);
  const keep = async (channels: Float32Array[], start: number) => {
    const mine = turn.current;
    const part = await toDataUrl(wav(cut(channels, start)));
    if (mine === turn.current) onChange(part);
  };

  /** A move of the slider that is not kept yet. */
  const moved = useRef<{ keep: () => void; drop: () => void } | null>(null);
  const drop = () => {
    turn.current++;
    moved.current?.drop();
  };
  /** Kept once it lies still, as each version is uploaded. Hosting waits for that. */
  const slide = (channels: Float32Array[], to: number) => {
    setFrom(to);
    const before = moved.current;
    onBusy(new Promise((resolve, reject) => {
      const timer = setTimeout(() => mine.keep(), 1000);
      const mine = {
        keep: () => { over(); keep(channels, to).then(resolve, reject); },
        drop: () => { over(); resolve(); },
      };
      const over = () => {
        clearTimeout(timer);
        if (moved.current === mine) moved.current = null;
      };
      moved.current = mine;
    }));
    // After the new one is known, so nobody thinks for a moment that all is done.
    before?.drop();
  };
  // Another question or page: then at once.
  useEffect(() => () => moved.current?.keep(), []);

  const pick = async (file: File) => {
    const channels = await readSong(file);
    drop();
    // Its start is kept at once, so nothing is lost for who starts the game before choosing.
    await keep(channels, 0);
    setFrom(0);
    setSong(channels[0]!.length > CLIP_SECONDS * CLIP_RATE ? { channels, before: song ? song.before : clip } : null);
  };
  const start = (work: Promise<void>) => {
    onBusy(work);
    void run(() => work);
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-3">
        {clip && !song && <audio src={clip} controls preload="none" aria-label={t("Sound clip")} className="w-full max-w-xs" />}
        <label className="btn has-focus-visible:outline-3 has-focus-visible:outline-gold">
          {busy ? t("Reading the sound…") : clip ? t("Replace sound") : t("Add sound")}
          <input
            type="file" accept="audio/*" className="sr-only" disabled={busy}
            onChange={(e) => {
              const file = e.target.files?.[0];
              e.target.value = "";
              if (file) start(pick(file));
            }}
          />
        </label>
        {clip && !song && <button className="btn btn-quiet" onClick={() => onChange(undefined)}>{t("Remove sound")}</button>}
      </div>
      {song && (
        <div className="space-y-3 rounded-2xl bg-moss p-4">
          <label className="block font-semibold">
            {t("Which {n} seconds? Now {from} to {to}.", { n: CLIP_SECONDS, from: minutes(from), to: minutes(from + CLIP_SECONDS) })}
            <input type="range" className="mt-2 block w-full accent-amber" min={0} max={Math.floor(length - CLIP_SECONDS)} step={1} value={from} onChange={(e) => slide(song.channels, e.target.valueAsNumber)} />
          </label>
          <Preview song={song.channels} from={from} />
          <div className="flex flex-wrap gap-2">
            <button className="btn btn-main" disabled={busy} onClick={() => { drop(); start(keep(song.channels, from).then(() => setSong(null))); }}>{t("Use this part")}</button>
            <button className="btn btn-quiet" disabled={busy} onClick={() => { drop(); onChange(song.before); setSong(null); }}>{t("Cancel")}</button>
          </div>
        </div>
      )}
      {clip && <p className="text-mist">{t("The big screen plays it, when the answers appear.")}</p>}
      <ErrorText>{error}</ErrorText>
    </div>
  );
}

function Preview({ song, from }: { song: Float32Array[]; from: number }) {
  const t = useT();
  const [src, setSrc] = useState<string>();
  // Not at every step of the slider.
  useEffect(() => {
    let url = "";
    const timer = setTimeout(() => setSrc((url = URL.createObjectURL(wav(cut(song, from))))), 200);
    return () => {
      clearTimeout(timer);
      if (url) URL.revokeObjectURL(url);
    };
  }, [song, from]);
  return <audio src={src} controls aria-label={t("Listen to this part")} className="w-full max-w-md" />;
}
