"use client";
import { useEffect, useRef, useState } from "react";
import { CLIP_RATE, CLIP_SECONDS, cut, MAX_SONG_BYTES, minutes, wav } from "@/lib/clip";
import { useT } from "@/lib/i18n";
import { useMuted } from "@/lib/sound";
import { ErrorText, useAction } from "./ui";

/** Starts by itself and stops when the question is over. The controls stay, to hear it once more. */
export function ClipPlayer({ src, playing, className = "" }: { src: string; playing: boolean; className?: string }) {
  const t = useT();
  const [muted] = useMuted();
  const audio = useRef<HTMLAudioElement>(null);
  useEffect(() => {
    // Refused when nobody has touched the page yet; the button is there then.
    if (playing) audio.current!.play().catch(() => {});
    else audio.current!.pause();
  }, [src, playing]);
  return <audio ref={audio} src={src} controls muted={muted} aria-label={t("Sound clip")} className={`block w-full max-w-md ${className}`} />;
}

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
  /** A song longer than a clip, of which a part still has to be chosen. */
  const [song, setSong] = useState<Float32Array[] | null>(null);
  const [from, setFrom] = useState(0);
  const length = song ? song[0]!.length / CLIP_RATE : 0;
  const keep = async (channels: Float32Array[], start: number) => onChange(await toDataUrl(wav(cut(channels, start))));

  const pick = async (file: File) => {
    const channels = await readSong(file);
    if (channels[0]!.length > CLIP_SECONDS * CLIP_RATE) {
      setFrom(0);
      return setSong(channels);
    }
    setSong(null);
    await keep(channels, 0);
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
            <input type="range" className="mt-2 block w-full accent-amber" min={0} max={Math.floor(length - CLIP_SECONDS)} step={1} value={from} onChange={(e) => setFrom(e.target.valueAsNumber)} />
          </label>
          <Preview song={song} from={from} />
          <div className="flex flex-wrap gap-2">
            <button className="btn btn-main" disabled={busy} onClick={() => start(keep(song, from).then(() => setSong(null)))}>{t("Use this part")}</button>
            <button className="btn btn-quiet" onClick={() => setSong(null)}>{t("Cancel")}</button>
          </div>
        </div>
      )}
      {clip && <p className="text-mist">{t("Only the big screen plays it, when the answers appear.")}</p>}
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
