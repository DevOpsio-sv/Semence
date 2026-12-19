/**
 * Targeted Commons/Wikipedia lookup for exact-cultivar or unnamed-species photos.
 * Writes data/private/p02c/commons-files.json
 */
import { writeFileSync, mkdirSync } from "node:fs";
import { resolve } from "node:path";

const userAgent = "Semence-P02C-Photography-Research/1.0 (local catalogue preview; https://semence.bg)";
const allowedLicences = /^(cc0|cc zero|public domain|pd|pd self|cc by\b)/i;

const files = [
  "File:Black krim tomato.jpg",
  "File:TomateSanMarzano.jpg",
  "File:San Marzano Tomatoes.jpg",
  "File:Roma VF tomatoes.jpg",
  "File:Roma tomatoes.jpg",
  "File:Yellow Pear tomatoes.jpg",
  "File:Yellow Pear Tomato.jpg",
  "File:Solanum lycopersicum 'Yellow Pear'.jpg",
  "File:Gardeners Delight tomato.jpg",
  "File:Gardener's Delight tomatoes.jpg",
  "File:Cuore di bue.jpg",
  "File:Cuore di Bue tomato.jpg",
  "File:Oxheart tomato.jpg",
  "File:Rio Grande tomatoes.jpg",
  "File:Homestead tomato.jpg",
  "File:Ace tomato.jpg",
  "File:Raphanus sativus Saxa 2 (radish) (SaatPilot).jpg",
  "File:French Breakfast radishes.jpg",
  "File:French Breakfast radish.jpg",
  "File:Raphanus sativus 'French Breakfast'.jpg",
  "File:Black Spanish radish.jpg",
  "File:Raphanus sativus Niger.jpg",
  "File:Insalata lollo rossa.jpg",
  "File:Lollo rossa Setzlinge.JPG",
  "File:Lollo Bionda.jpg",
  "File:Lollo bionda lettuce.jpg",
  "File:Iceberg lettuce (IJssla krop).jpg",
  "File:Beet root before bolting.jpg",
  "File:'Golden Bantam' - Corn (35373809983).jpg",
  "File:Redcabbage-planted.jpg",
  "File:Rotkohl (Brassica oleracea convar).JPG",
  "File:Flor Calabrese.JPG",
  "File:Calabrese in fields near Treassowe - geograph.org.uk - 129674.jpg",
  "File:Rosmarinus officinalis133095382.jpg",
  "File:Rosemary (Salvia rosmarinus) in Athens on June 25, 2023.jpg",
  "File:Spearmint Mentha spicata in Hardwick Hall garden 2012.jpg",
  "File:Mentha spicata var. viridis 001.JPG",
  "File:Aquilegia vulgaris in Aveyron 02.jpg",
  "File:Pink Impatiens walleriana (1).jpg",
  "File:Honeydew.jpg",
  "File:Jalapeno.png",
  "File:Jalapeño.jpg",
  "File:Capsicum annuum Jalapeno.jpg",
  "File:Jalapeno peppers.jpg",
  "File:Sugar Baby watermelon.jpg",
  "File:Crimson Sweet watermelon.jpg",
  "File:Black Beauty zucchini.jpg",
  "File:Zucchini 'Black Beauty'.jpg",
  "File:Cucurbita pepo Black Beauty.jpg",
  "File:Clemson Spineless okra.jpg",
  "File:Okra Clemson Spineless.jpg",
  "File:Vicia faba Aquadulce.jpg",
  "File:Aquadulce Claudia.jpg",
  "File:Phaseolus vulgaris Marconi.jpg",
  "File:Marconi bean.jpg",
  "File:Meraviglia di Venezia.jpg",
  "File:Phaseolus vulgaris 'Meraviglia di Venezia'.jpg",
  "File:Pattypan squash.jpg",
  "File:Cucurbita pepo pattypan.jpg",
  "File:Brussels sprouts.jpg",
  "File:Brassica oleracea gemmifera.jpg",
  "File:Bellis perennis 001.JPG",
  "File:Bellis perennis - daisy.jpg",
  "File:Ocimum basilicum.jpg",
  "File:Sweet basil.jpg",
  "File:Thymus vulgaris.jpg",
  "File:Origanum vulgare.jpg",
  "File:Eruca sativa.jpg",
  "File:Eruca vesicaria.jpg",
  "File:Pastinaca sativa.jpg",
  "File:Levisticum officinale.jpg",
  "File:Petroselinum crispum.jpg",
  "File:Curly parsley.jpg",
  "File:Rainbow chard.jpg",
  "File:Swiss chard mix.jpg",
  "File:Beta vulgaris cicla.jpg",
  "File:Kohlrabi blue.jpg",
  "File:Blauer Delikatesz.jpg",
  "File:Giant Prague celeriac.jpg",
  "File:Apium graveolens rapaceum.jpg",
  "File:Nantes carrots.jpg",
  "File:Daucus carota Nantes.jpg",
  "File:Chantenay carrots.jpg",
  "File:Musquée de Provence.jpg",
  "File:Cucurbita moschata Musquee.jpg",
  "File:Ananas melon.jpg",
  "File:Cucumis melo Ananas.jpg",
  "File:Kurtovska kapia.jpg",
  "File:Kurtovska kapiya.jpg",
  "File:Tagetes patula mix.jpg",
  "File:Tagetes patula.jpg",
  "File:Helianthus annuus mix.jpg",
  "File:Helianthus annuus.jpg",
  "File:Chrysanthemum morifolium.jpg",
  "File:Petunia hybrida.jpg",
  "File:Primula vulgaris.jpg",
  "File:Dianthus caryophyllus.jpg",
  "File:Callistephus chinensis.jpg",
  "File:Apium graveolens secalinum.jpg",
  "File:Leaf celery.jpg",
  "File:Satureja hortensis.jpg",
  "File:Anethum graveolens.jpg",
  "File:Spinacia oleracea.jpg",
  "File:Butterhead lettuce.jpg",
  "File:Lactuca sativa butterhead.jpg",
];

const wikiPages = [
  { wiki: "en", title: "Black Krim" },
  { wiki: "en", title: "San Marzano tomato" },
  { wiki: "en", title: "Roma tomato" },
  { wiki: "en", title: "Yellow pear tomato" },
  { wiki: "en", title: "Gardener's Delight" },
  { wiki: "en", title: "Sugar Baby (watermelon)" },
  { wiki: "en", title: "Crimson Sweet" },
  { wiki: "en", title: "Jalapeño" },
  { wiki: "en", title: "Iceberg lettuce" },
  { wiki: "en", title: "Lollo rosso" },
  { wiki: "en", title: "Homestead (tomato)" },
  { wiki: "en", title: "Golden Bantam" },
  { wiki: "en", title: "French Breakfast (radish)" },
  { wiki: "en", title: "Clemson Spineless" },
  { wiki: "en", title: "Pattypan squash" },
  { wiki: "en", title: "Brussels sprout" },
  { wiki: "en", title: "Kohlrabi" },
  { wiki: "en", title: "Swiss chard" },
  { wiki: "en", title: "Honeydew (melon)" },
  { wiki: "en", title: "Musquée de Provence" },
  { wiki: "en", title: "Aquilegia vulgaris" },
  { wiki: "en", title: "Impatiens walleriana" },
  { wiki: "en", title: "Bellis perennis" },
  { wiki: "en", title: "Ocimum basilicum" },
  { wiki: "en", title: "Thymus vulgaris" },
  { wiki: "en", title: "Oregano" },
  { wiki: "en", title: "Eruca vesicaria" },
  { wiki: "en", title: "Parsnip" },
  { wiki: "en", title: "Lovage" },
  { wiki: "en", title: "Parsley" },
  { wiki: "en", title: "Spearmint" },
  { wiki: "en", title: "Rosemary" },
  { wiki: "en", title: "Helianthus annuus" },
  { wiki: "en", title: "Tagetes" },
  { wiki: "en", title: "Garden pansy" },
  { wiki: "en", title: "Petunia" },
  { wiki: "en", title: "Primula" },
  { wiki: "en", title: "Dianthus caryophyllus" },
  { wiki: "en", title: "Callistephus" },
  { wiki: "en", title: "Chrysanthemum" },
  { wiki: "en", title: "Cucurbita pepo" },
  { wiki: "en", title: "Nantes carrot" },
  { wiki: "en", title: "Chantenay carrot" },
  { wiki: "en", title: "Okra" },
  { wiki: "bg", title: "Куртовска капия" },
  { wiki: "bg", title: "Сиврия" },
  { wiki: "bg", title: "Трапезица (домат)" },
  { wiki: "bg", title: "Биволско сърце (домат)" },
  { wiki: "en", title: "Beefsteak tomato" },
  { wiki: "en", title: "Celeriac" },
  { wiki: "en", title: "Leaf celery" },
  { wiki: "en", title: "Summer savory" },
  { wiki: "en", title: "Dill" },
  { wiki: "en", title: "Spinach" },
  { wiki: "en", title: "Butterhead lettuce" },
  { wiki: "en", title: "Black Spanish radish" },
  { wiki: "en", title: "Daikon" },
];

function licenceOf(info) {
  const meta = info?.extmetadata ?? {};
  return {
    short: meta.LicenseShortName?.value ?? "",
    url: meta.LicenseUrl?.value ?? "",
    artist: (meta.Artist?.value ?? "").replace(/<[^>]+>/g, "").trim(),
    credit: (meta.Credit?.value ?? "").replace(/<[^>]+>/g, "").trim(),
    description: (meta.ImageDescription?.value ?? "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim(),
  };
}

function reusable(short) {
  return allowedLicences.test(short.replace(/[-_]/g, " ").toLowerCase());
}

async function commonsInfo(titles) {
  const url = new URL("https://commons.wikimedia.org/w/api.php");
  url.search = new URLSearchParams({
    action: "query",
    format: "json",
    origin: "*",
    titles: titles.join("|"),
    prop: "imageinfo",
    iiprop: "url|size|mime|extmetadata",
    iiextmetadatafilter: "LicenseShortName|LicenseUrl|Artist|Credit|ImageDescription|ObjectName",
    iiurlwidth: "1600",
  }).toString();
  const response = await fetch(url, { headers: { "User-Agent": userAgent, Accept: "application/json" } });
  if (!response.ok) throw new Error(`Commons ${response.status}`);
  return Object.values((await response.json()).query?.pages ?? {});
}

async function wikiLead(wiki, title) {
  const url = new URL(`https://${wiki}.wikipedia.org/w/api.php`);
  url.search = new URLSearchParams({
    action: "query",
    format: "json",
    origin: "*",
    titles: title,
    prop: "pageimages|info",
    piprop: "original|name",
    inprop: "url",
    pithumbsize: "1600",
  }).toString();
  const response = await fetch(url, { headers: { "User-Agent": userAgent, Accept: "application/json" } });
  if (!response.ok) throw new Error(`Wiki ${response.status} ${wiki}:${title}`);
  const page = Object.values((await response.json()).query?.pages ?? {})[0];
  if (!page || page.missing) return { wiki, title, missing: true };
  return {
    wiki, title,
    pageUrl: page.fullurl,
    image: page.original?.source ?? page.thumbnail?.source ?? null,
    file: page.pageimage ? `File:${page.pageimage}` : null,
  };
}

const found = [];
for (let i = 0; i < files.length; i += 40) {
  const chunk = files.slice(i, i + 40);
  const pages = await commonsInfo(chunk);
  for (const page of pages) {
    if (page.missing) {
      found.push({ title: page.title, missing: true });
      continue;
    }
    const info = page.imageinfo?.[0];
    const rights = licenceOf(info);
    found.push({
      title: page.title,
      missing: false,
      mime: info?.mime,
      width: info?.width,
      height: info?.height,
      url: info?.url,
      thumb: info?.thumburl,
      pageUrl: `https://commons.wikimedia.org/wiki/${encodeURIComponent(page.title)}`,
      rights,
      reusable: reusable(rights.short),
      image: info?.mime?.startsWith("image/"),
    });
  }
  await new Promise((r) => setTimeout(r, 150));
}

const wiki = [];
for (const page of wikiPages) {
  try {
    wiki.push(await wikiLead(page.wiki, page.title));
  } catch (error) {
    wiki.push({ ...page, error: String(error) });
  }
  await new Promise((r) => setTimeout(r, 80));
}

const wikiFiles = [...new Set(wiki.map((row) => row.file).filter(Boolean))];
const wikiFound = [];
for (let i = 0; i < wikiFiles.length; i += 40) {
  const pages = await commonsInfo(wikiFiles.slice(i, i + 40));
  for (const page of pages) {
    const info = page.imageinfo?.[0];
    const rights = licenceOf(info);
    wikiFound.push({
      title: page.title,
      missing: Boolean(page.missing),
      mime: info?.mime,
      width: info?.width,
      height: info?.height,
      url: info?.url,
      thumb: info?.thumburl,
      pageUrl: `https://commons.wikimedia.org/wiki/${encodeURIComponent(page.title)}`,
      rights,
      reusable: reusable(rights.short ?? ""),
      image: info?.mime?.startsWith("image/"),
    });
  }
}

mkdirSync(resolve("data/private/p02c"), { recursive: true });
writeFileSync(resolve("data/private/p02c/commons-files.json"), `${JSON.stringify({
  generatedOn: new Date().toISOString().slice(0, 10),
  files: found,
  wiki,
  wikiFiles: wikiFound,
}, null, 2)}\n`);
const ok = found.filter((row) => !row.missing && row.image && row.reusable);
process.stdout.write(`direct files: ${ok.length} reusable images, ${found.filter((r) => r.missing).length} missing\n`);
process.stdout.write(`wiki leads: ${wiki.filter((r) => r.file).length} with images\n`);
for (const row of ok) process.stdout.write(`OK ${row.title} ${row.rights.short} ${row.width}x${row.height}\n`);
