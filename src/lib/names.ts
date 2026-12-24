const FIRST = ["Sleepy", "Brave", "Sly", "Quiet", "Jolly", "Mossy", "Clever", "Snowy", "Swift", "Misty", "Lucky", "Fuzzy"];
const LAST = ["Acorn", "Badger", "Fox", "Hedgehog", "Moth", "Otter", "Pinecone", "Squirrel", "Toadstool", "Wren", "Hare", "Newt"];

const pick = (list: string[], random: () => number) => list[Math.floor(random() * list.length)]!;

/** A friendly name for whoever has no inspiration, never the same twice in a row. */
export function randomName(now = "", random = Math.random): string {
  let name: string;
  do name = `${pick(FIRST, random)} ${pick(LAST, random)}`;
  while (name === now);
  return name;
}
