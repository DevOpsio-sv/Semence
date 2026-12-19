const titles = [
  "File:Brandywine tomato.jpg",
  "File:Tomate Coeur de Boeuf.jpg",
  "File:Coeur de Boeuf.jpg",
  "File:Cucumis sativus.jpg",
  "File:Cucumber and cross section.jpg",
  "File:Phaseolus vulgaris.jpg",
  "File:Green bean.jpg",
  "File:Yellow wax bean.jpg",
  "File:French Breakfast.jpg",
  "File:Raphanus sativus.jpg",
  "File:Daucus carota.jpg",
  "File:Yellow carrot.jpg",
  "File:Spinach.jpg",
  "File:Dill.jpg",
  "File:Petunia.jpg",
  "File:Zucchini.jpg",
  "File:Pea.jpg",
  "File:Okra.jpg",
  "File:Eggplant.jpg",
  "File:Cabbage.jpg",
  "File:Lettuce.jpg",
  "File:Kohlrabi.jpg",
  "File:Celeriac1.jpg",
  "File:Leek.jpg",
  "File:Savory.jpg",
  "File:Mint.jpg",
  "File:Capsicum.jpg",
  "File:Chili pepper.jpg",
  "File:Pumpkin.jpg",
  "File:Melon.jpg",
  "File:Sunflower.jpg",
  "File:Marigold.jpg",
  "File:Aster.jpg",
  "File:Chrysanthemum.jpg",
  "File:Gherkin cucumbers.jpg",
  "File:Pickling cucumber.jpg",
  "File:Tomato 'Black Krim'.jpg",
  "File:Solanum lycopersicum fruit 1.jpg",
  "File:Red tomatoes.jpg",
  "File:Pink tomato fruit.jpg",
  "File:Lollo biondo.jpg",
  "File:Batavia lettuce.jpg",
  "File:Broad bean.jpg",
  "File:Vicia faba pods.jpg",
  "File:Pisum sativum pods.jpg",
  "File:Cucurbita pepo.jpg",
  "File:Musque de Provence.jpg",
  "File:Butternut squash.jpg",
  "File:Apium graveolens rapaceum Wurzel.jpg",
  "File:Sellerie.jpg",
  "File:Porree.jpg",
  "File:Rote Bete.jpg",
  "File:Mangold.jpg",
  "File:Fenchel.jpg",
];
const ua = { "User-Agent": "Semence-P02C-Photography/1.0 (local catalogue preview; https://semence.bg)", Accept: "application/json" };
for (let i = 0; i < titles.length; i += 15) {
  const url = new URL("https://commons.wikimedia.org/w/api.php");
  url.search = new URLSearchParams({
    action: "query", format: "json", origin: "*",
    titles: titles.slice(i, i + 15).join("|"),
    prop: "imageinfo", iiprop: "url|size|mime|extmetadata",
    iiextmetadatafilter: "LicenseShortName",
  }).toString();
  const res = await fetch(url, { headers: ua });
  const data = await res.json();
  for (const page of Object.values(data.query?.pages ?? {})) {
    const info = page.imageinfo?.[0];
    const lic = info?.extmetadata?.LicenseShortName?.value ?? "";
    const ok = !page.missing && info?.mime?.startsWith("image/") && info.mime !== "image/svg+xml";
    process.stdout.write(`${ok ? "OK" : "MISS"} ${page.title}${ok ? ` ${info.width}x${info.height} ${lic}` : ""}\n`);
  }
  await new Promise((r) => setTimeout(r, 150));
}
