import { Link } from "react-router";

export function Logo() {
  return (
    <Link to="/" className="brand" aria-label="семенце. — начало">
      <img src="/semence-media/semence-logo.webp" alt="" width={144} height={144} />
      <span>семенце<span className="brand-dot">.</span></span>
    </Link>
  );
}
