const colors: Record<string, string> = {
  "0": "#000000",
  "1": "#0000aa",
  "2": "#00aa00",
  "3": "#00aaaa",
  "4": "#aa0000",
  "5": "#aa00aa",
  "6": "#ffaa00",
  "7": "#aaaaaa",
  "8": "#555555",
  "9": "#5555ff",
  a: "#55ff55",
  b: "#55ffff",
  c: "#ff5555",
  d: "#ff55ff",
  e: "#ffff55",
  f: "#ffffff",
};

export function minecraftMotdSegments(motd: string) {
  const result: Array<{
    text: string;
    color: string;
    bold: boolean;
    italic: boolean;
  }> = [];
  let color = colors.f,
    bold = false,
    italic = false;
  for (const token of motd.split(/(§[0-9a-fk-or])/gi)) {
    if (/^§[0-9a-fk-or]$/i.test(token)) {
      const code = token[1].toLowerCase();
      if (colors[code]) {
        color = colors[code];
        bold = false;
        italic = false;
      }
      if (code === "l") bold = true;
      if (code === "o") italic = true;
      if (code === "r") {
        color = colors.f;
        bold = false;
        italic = false;
      }
    } else if (token) result.push({ text: token, color, bold, italic });
  }
  return result;
}
