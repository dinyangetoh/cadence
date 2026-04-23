export function parseSseBlock(block: string): { id: string; event: string; data: string } | null {
  const lines = block.split(/\r?\n/).filter((l) => l.length > 0);
  let id = "";
  let event = "message";
  const dataParts: string[] = [];
  for (const line of lines) {
    if (line.startsWith("id:")) {
      id = line.slice(3).trim();
    } else if (line.startsWith("event:")) {
      event = line.slice(6).trim();
    } else if (line.startsWith("data:")) {
      dataParts.push(line.startsWith("data: ") ? line.slice(6) : line.slice(5));
    }
  }
  if (!dataParts.length) return null;
  return { id, event, data: dataParts.join("\n") };
}
