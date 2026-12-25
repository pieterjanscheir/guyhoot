import { ClipPlayer } from "@/components/ClipPlayer";
import { Centre } from "./Result";

/** A slide as one person sees it, on a phone or while practising. */
export function Slide({ slide, children }: { slide: { prompt: string; image?: string; clip?: string; note?: string }; children?: React.ReactNode }) {
  return (
    <Centre>
      {slide.image && <img src={slide.image} alt="" className="mx-auto mb-6 max-h-[45vh] rounded-2xl object-contain" />}
      <h1 id="result" className="text-3xl font-bold break-words">{slide.prompt}</h1>
      {slide.note && <p className="mt-4 text-lg break-words">{slide.note}</p>}
      {slide.clip && <ClipPlayer src={slide.clip} playing className="mx-auto mt-6" />}
      {children}
    </Centre>
  );
}
