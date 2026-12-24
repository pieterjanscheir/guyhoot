export function newId(): string {
  // randomUUID needs a secure context; phones on http://192.168.x.x lack it.
  const bytes = crypto.getRandomValues(new Uint8Array(12));
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

export function newPin(): string {
  return String(100000 + Math.floor(Math.random() * 900000));
}
