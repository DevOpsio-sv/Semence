import { Link } from "react-router";
import { Logo } from "./Logo";

export function SiteFooter() {
  return (
    <footer className="site-footer">
      <div className="container-shell footer-inner">
        <div>
          <Logo />
          <p className="footer-text">Семена за зеленчуци, подправки и цветя.</p>
        </div>
        <nav className="footer-col" aria-label="Магазин">
          <h2>Магазин</h2>
          <ul>
            <li><Link to="/shop">Всички семена</Link></li>
            <li><Link to="/favorites">Любими</Link></li>
            <li><Link to="/cart">Количка</Link></li>
            <li><Link to="/info/delivery-payment">Доставка и плащане</Link></li>
            <li><Link to="/info/returns">Връщане и рекламации</Link></li>
          </ul>
        </nav>
        <nav className="footer-col" aria-label="Градина">
          <h2>Градина</h2>
          <ul>
            <li><Link to="/calendar">Градински календар</Link></li>
            <li><Link to="/garden-planner">Градински планер</Link></li>
            <li><Link to="/journal">Дневник</Link></li>
          </ul>
        </nav>
        <nav className="footer-col footer-nav" aria-label="Връзки във футъра">
          <h2>Информация</h2>
          <ul>
            <li><Link to="/info/contact">Контакт</Link></li>
            <li><Link to="/info/terms">Общи условия</Link></li>
            <li><Link to="/info/privacy">Поверителност</Link></li>
            <li><Link to="/info/cookies">Бисквитки</Link></li>
            <li><Link to="/info/merchant">Данни за търговеца</Link></li>
          </ul>
        </nav>
        <p className="footer-meta">Семенце · България</p>
      </div>
    </footer>
  );
}
