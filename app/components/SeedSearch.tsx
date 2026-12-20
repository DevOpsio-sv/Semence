import { Form } from "react-router";
import { searchLimit } from "../lib/storefront";
import { Icon } from "./Icon";

export function SeedSearch({
  label,
  query,
  category,
}: {
  label: string;
  query?: string;
  category?: string;
}) {
  return (
    <Form className="seed-search" method="get" action="/shop" role="search" aria-label={label}>
      {category && <input type="hidden" name="category" value={category} />}
      <input key={query} type="search" name="q" defaultValue={query} aria-label="Търси семена"
        placeholder="Търси семена, сорт, култура…" maxLength={searchLimit} />
      <button type="submit" aria-label="Търси"><Icon name="search" /></button>
    </Form>
  );
}
