const home = await fetch("http://127.0.0.1:3011/").then((r) => r.text());
const shop = await fetch("http://127.0.0.1:3011/shop").then((r) => r.text());
process.stdout.write(`${JSON.stringify({
  homeCards: (home.match(/class="catalogue-card"/g) || []).length,
  homeView: (home.match(/Виж продукта/g) || []).length,
  homeEuro: (home.match(/€/g) || []).length,
  shopCards: (shop.match(/class="catalogue-card"/g) || []).length,
  shopCount: shop.includes("173"),
})}\n`);
