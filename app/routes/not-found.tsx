import type { Route } from "./+types/not-found";
import { htmlSecurityHeaders } from "../lib/security";

export function loader(_args: Route.LoaderArgs) {
  throw new Response("Not Found", {
    status: 404,
    statusText: "Not Found",
    headers: htmlSecurityHeaders(),
  });
}

export default function NotFound() {
  return null;
}
