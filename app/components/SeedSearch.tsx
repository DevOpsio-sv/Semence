import { Form } from "react-router";
import { searchLimit } from "../lib/storefront";
import { Icon } from "./Icon";

export function SeedSearch({
  label,
  query,
  category,
  extra,
}: {
  label: string;
  query?: string;
  category?: string;
  extra?: Record<string, string>;
}) {
  return (
    <Form className="seed-search" method="get" action="/shop" role="search" aria-label={label}>
      {category && <input type="hidden" name="category" value={category} />}
      {extra && Object.entries(extra).filter(([, value]) => value).map(([name, value]) =>
        <input key={name} type="hidden" name={name} value={value} />)}
      <input key={query} type="search" name="q" defaultValue={query} aria-label="Търси семена"
        placeholder="Търси семена, сорт, култура…" maxLength={searchLimit} />
      <button type="submit" aria-label="Търси"><Icon name="search" /></button>
    </Form>
  );
}
