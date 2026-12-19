import { Link } from "react-router";
import { Logo } from "./Logo";

export function SiteFooter() {
  return (
    <footer className="site-footer">
      <div className="container-shell footer-inner">
        <div>
          <Logo />
          <p className="footer-text">Семена, знания и спокойна градина.</p>
        </div>
        <nav className="footer-nav" aria-label="Връзки във футъра">
          <ul>
            <li><Link to="/shop">Каталог</Link></li>
            <li><Link to="/calendar">Градински календар</Link></li>
            <li><Link to="/journal">Дневник</Link></li>
            <li><Link to="/garden-planner">Градински планер</Link></li>
          </ul>
        </nav>
        <p className="footer-meta">Семенце · България. Онлайн поръчките още не са активни.</p>
      </div>
    </footer>
  );
}
