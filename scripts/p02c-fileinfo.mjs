const titles = [
  "File:Solanum lycopersicum 'Yellow Pear' (tomato), fruit (SaatPilot).jpg",
  "File:Plante de tomate Garderner’s Delight 01.jpg",
  "File:1643Sugar Baby Watermelon 01.jpg",
  "File:Immature jalapeno capsicum annuum var annuum.jpeg",
  "File:Thymus vulgaris1.JPG",
  "File:Sweet basil.jpg",
  "File:Brussels sprout closeup.jpg",
  "File:Liebstöckel.JPG",
  "File:Root z05 pastinaken.JPG",
  "File:Chinese celery.jpg",
  "File:Bellis perennis sl1.jpg",
  "File:W carnation4051.jpg",
  "File:Roma tomatoes.jpg",
  "File:Rainbow chard.jpg",
  "File:Origanum vulgare - harilik pune.jpg",
  "File:Eruca sativa.jpg",
  "File:Curly parsley.jpg",
  "File:Pattypan squash.jpg",
  "File:Crimson Sweet watermelon.jpg",
  "File:Rotkohl (Brassica oleracea convar).JPG",
  "File:Jalapeño.jpg",
  "File:Aneth FR 2012.jpg",
  "File:Butterhead lettuce.jpg",
  "File:Rosemary in bloom.JPG",
  "File:Brassica oleracea var. gongylodes (kohlrabi).jpg",
  "File:Insalata lollo rossa.jpg",
  "File:Black krim tomato.jpg",
  "File:TomateSanMarzano.jpg",
  "File:Iceberg lettuce (IJssla krop).jpg",
  "File:Beet root before bolting.jpg",
  "File:'Golden Bantam' - Corn (35373809983).jpg",
  "File:Flor Calabrese.JPG",
  "File:Pink Impatiens walleriana (1).jpg",
  "File:Aquilegia vulgaris in Aveyron 02.jpg",
  "File:Honeydew.jpg",
  "File:Ocimum basilicum.jpg",
];
const url = new URL("https://commons.wikimedia.org/w/api.php");
url.search = new URLSearchParams({
  action: "query", format: "json", origin: "*",
  titles: titles.join("|"), prop: "imageinfo",
  iiprop: "url|size|mime|extmetadata",
  iiextmetadatafilter: "LicenseShortName|LicenseUrl|Artist|Credit|ImageDescription",
  iiurlwidth: "1600",
});
const response = await fetch(url, { headers: { "User-Agent": "Semence-P02C-Photography-Research/1.0 (local preview)" } });
const pages = Object.values((await response.json()).query.pages);
for (const page of pages) {
  const info = page.imageinfo?.[0];
  const meta = info?.extmetadata || {};
  console.log(page.missing ? "MISS" : "OK", page.title);
  if (!info) continue;
  console.log(" ", info.mime, `${info.width}x${info.height}`, meta.LicenseShortName?.value);
  console.log("  artist:", (meta.Artist?.value || "").replace(/<[^>]+>/g, "").slice(0, 80));
  console.log("  desc:", (meta.ImageDescription?.value || "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").slice(0, 160));
  console.log("  url:", info.url);
}
