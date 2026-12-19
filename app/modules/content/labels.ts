export function monthName(m: number) {
  return ["януари","февруари","март","април","май","юни","юли","август","септември","октомври","ноември","декември"][m - 1] || String(m);
}
export function seasonName(s: string) {
  return ({ spring: "Пролет", summer: "Лято", autumn: "Есен", winter: "Зима" } as Record<string, string>)[s] || s;
}
export function slugify(input: string) {
  const map: Record<string, string> = {
    "\u0430":"a","\u0431":"b","\u0432":"v","\u0433":"g","\u0434":"d","\u0435":"e","\u0436":"zh","\u0437":"z","\u0438":"i","\u0439":"y","\u043A":"k","\u043B":"l","\u043C":"m","\u043D":"n","\u043E":"o","\u043F":"p","\u0440":"r","\u0441":"s","\u0442":"t","\u0443":"u","\u0444":"f","\u0445":"h","\u0446":"ts","\u0447":"ch","\u0448":"sh","\u0449":"sht","\u044A":"a","\u044C":"","\u044E":"yu","\u044F":"ya","\u0451":"e"
  };
  return input.toLowerCase().trim()
    .replace(/[""''`]/g, "")
    .replace(/[\u0400-\u04FF]/g, (ch) => map[ch.toLowerCase()] ?? ch)
    .replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").replace(/--+/g, "-").slice(0, 100);
}
