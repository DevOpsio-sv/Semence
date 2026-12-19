const queries = [
  "pink tomato fruit",
  "oxheart tomato",
  "orange cherry tomato",
  "gherkin cucumber plant",
  "yellow cucumber fruit",
  "green bell pepper fruit",
  "kapia pepper",
  "chili pepper red fruit",
  "yellow wax bean",
  "French Breakfast radish",
  "daikon",
  "black radish",
  "Nantes carrot",
  "yellow carrot",
  "round carrot",
  "butternut squash",
  "oil pumpkin",
  "dill herb",
  "spinach leaves",
  "flat leaf parsley",
  "Lollo Bionda",
  "purple kohlrabi",
  "popcorn maize ear",
  "celeriac root",
  "petunia flowers",
  "peppermint plant",
  "Black Beauty zucchini",
];

const ua = { "User-Agent": "Semence-P02C-Photography/1.0 (local catalogue preview; https://semence.bg)", Accept: "application/json" };

async function search(query) {
  const url = new URL("https://commons.wikimedia.org/w/api.php");
  url.search = new URLSearchParams({
    action: "query", format: "json", origin: "*",
    generator: "search", gsrsearch: `${query} filetype:bitmap`, gsrnamespace: "6", gsrlimit: "8",
    prop: "imageinfo", iiprop: "url|size|mime|extmetadata",
    iiextmetadatafilter: "LicenseShortName|ImageDescription",
  }).toString();
  const res = await fetch(url, { headers: ua });
  const data = await res.json();
  return Object.values(data.query?.pages ?? {}).map((page) => {
    const info = page.imageinfo?.[0];
    const meta = info?.extmetadata ?? {};
    return {
      title: page.title,
      mime: info?.mime,
      width: info?.width,
      licence: meta.LicenseShortName?.value,
      desc: (meta.ImageDescription?.value ?? "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").slice(0, 90),
    };
  }).filter((row) => row.mime?.startsWith("image/") && row.mime !== "image/svg+xml" && (row.width ?? 0) >= 400);
}

for (const query of queries) {
  const rows = await search(query);
  process.stdout.write(`\n== ${query}\n`);
  for (const row of rows.slice(0, 5)) {
    process.stdout.write(`  ${row.width} ${row.licence} ${row.title} | ${row.desc}\n`);
  }
  await new Promise((r) => setTimeout(r, 200));
}
