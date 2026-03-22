export function formatTimestamp(ts: number): string {
  return new Date(ts).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

export function truncateId(id: string, maxLen = 20): string {
  return id.length > maxLen ? id.slice(0, maxLen) + "…" : id;
}

export function formatNodeType(type: string): string {
  return type.replace(/([A-Z])/g, " $1").trim();
}
