type Language = "en" | "nl";

const NAMES: Record<Language, { first: string[]; last: string[] }> = {
  en: {
    first: ["Sleepy", "Brave", "Sly", "Quiet", "Jolly", "Mossy", "Clever", "Snowy", "Swift", "Misty", "Lucky", "Fuzzy"],
    last: ["Seal", "Badger", "Fox", "Hedgehog", "Moth", "Otter", "Pinecone", "Squirrel", "Toadstool", "Wren", "Hare", "Newt"],
  },
  // Only animals with "de", so every adjective ends in -e.
  nl: {
    first: ["Slaperige", "Dappere", "Sluwe", "Stille", "Vrolijke", "Koude", "Slimme", "Wilde", "Snelle", "Mistige", "Stoere", "Pluizige"],
    last: ["Das", "Vos", "Egel", "Mot", "Otter", "Bever", "Mees", "Specht", "Haas", "Kikker", "Kever", "Mus"],
  },
};

const pick = (list: string[], random: () => number) => list[Math.floor(random() * list.length)]!;

/** Whether the dice can throw it, in any language. */
export const isDiceName = (name: string): boolean =>
  Object.values(NAMES).some(({ first, last }) => first.some((f) => last.some((l) => name === `${f} ${l}`)));

/** A friendly name for whoever has no inspiration, never the same twice in a row. */
export function randomName(now = "", language: Language = "en", random = Math.random): string {
  let name: string;
  do name = `${pick(NAMES[language].first, random)} ${pick(NAMES[language].last, random)}`;
  while (name === now);
  return name;
}
