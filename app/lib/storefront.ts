export const vegetables = { slug: "zelenchuci", label: "Зеленчуци" };

export const cropCategories = [
  { slug: "domati", label: "Домати", image: "tomato.webp" },
  { slug: "krastavici", label: "Краставици", image: "cucumber.webp" },
  { slug: "piper", label: "Пипер", image: "pepper.webp" },
  { slug: "podpravki", label: "Подправки", image: "herbs.webp" },
  { slug: "dini", label: "Дини и пъпеши", image: "melon.webp" },
  { slug: "cvetya", label: "Цветя", image: "flowers.webp" },
] as const;

export const shopCategories = [vegetables, ...cropCategories];
export const searchLimit = 120;

export function shopUrl(category?: string, query?: string) {
  const params = new URLSearchParams();
  if (category) params.set("category", category);
  if (query) params.set("q", query);
  const search = params.toString();
  return search ? `/shop?${search}` : "/shop";
}
