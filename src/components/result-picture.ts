import { wrap } from "@/lib/wrap";

export type OnRock = { drawing: SVGSVGElement; name: string; line: string };

const SIZE = 1080;

/** The drawing on the page as a picture for a canvas. Its colours are in the drawing itself. */
async function load(drawing: SVGSVGElement): Promise<HTMLImageElement> {
  const copy = drawing.cloneNode(true) as SVGSVGElement;
  // Hats and scarves stick out of the drawing, and Firefox wants a size.
  copy.setAttribute("viewBox", "-125 -135 250 250");
  copy.setAttribute("width", "500");
  copy.setAttribute("height", "500");
  const image = new Image();
  image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(new XMLSerializer().serializeToString(copy))}`;
  await image.decode();
  return image;
}

/** A square picture for a group chat: who won, the best three on their rocks, and which quiz. */
export async function resultPicture({ headline, best, footer }: { headline: string; best: OnRock[]; footer: string }): Promise<Blob> {
  const drawings = await Promise.all(best.map((b) => load(b.drawing)));
  const canvas = Object.assign(document.createElement("canvas"), { width: SIZE, height: SIZE });
  const c = canvas.getContext("2d")!;
  const family = getComputedStyle(document.body).fontFamily;
  const font = (size: number, weight = 800) => { c.font = `${weight} ${size}px ${family}`; };
  const measure = (weight: number) => (text: string, size: number) => { font(size, weight); return c.measureText(text).width; };
  const write = (text: string, x: number, y: number, width: number, lines: number, size: number, weight: number) => {
    const fitted = wrap(text, width, lines, size, measure(weight));
    font(fitted.size, weight);
    fitted.rows.forEach((row, i) => c.fillText(row, x, y + (i - (fitted.rows.length - 1) / 2) * fitted.size * 1.15, width));
  };
  c.textAlign = "center";
  c.textBaseline = "middle";

  c.fillStyle = "#c8eeea";
  c.fillRect(0, 0, SIZE, SIZE);
  c.fillStyle = "#4a2f26";
  write(headline, SIZE / 2, 145, 960, 2, 84, 800);

  // Sideways from the middle, top of the otter, its size.
  const spots = best.length === 1 ? [[0, 270, 430]] as const : [[0, 250, 340], [-330, 420, 270], [330, 480, 270]] as const;
  best.forEach((b, i) => {
    const [aside, top, size] = spots[i]!;
    const x = SIZE / 2 + aside;
    // The chin rests on the rock.
    const foot = top + size * 0.84 + 45;
    c.fillStyle = "#cdb7a6";
    c.strokeStyle = "#6b4636";
    c.lineWidth = 6;
    c.beginPath();
    c.roundRect(x - 150, foot - 45, 300, SIZE, 60);
    c.fill();
    c.stroke();
    c.drawImage(drawings[i]!, x - size / 2, top, size, size);
    c.fillStyle = "#fff3e0";
    c.beginPath();
    c.roundRect(x - 155, foot, 310, 116, 28);
    c.fill();
    c.fillStyle = "#4a2f26";
    write(b.name, x, foot + 40, 286, 1, 40, 800);
    write(b.line, x, foot + 84, 286, 1, 32, 600);
  });

  c.fillStyle = "#58b4bb";
  c.beginPath();
  c.moveTo(0, 940);
  for (let x = 0; x <= SIZE; x += 10) c.lineTo(x, 935 + Math.sin(x / 86) * 14);
  c.lineTo(SIZE, SIZE);
  c.lineTo(0, SIZE);
  c.fill();
  c.fillStyle = "#4a2f26";
  write(footer, SIZE / 2, 1015, 1000, 2, 38, 700);
  return new Promise((done, failed) => canvas.toBlob((blob) => (blob ? done(blob) : failed(new Error("no picture"))), "image/png"));
}
