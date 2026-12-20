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
            <li><Link to="/cart">Количка</Link></li>
            <li><Link to="/info/contact">Контакт</Link></li>
            <li><Link to="/info/delivery-payment">Доставка и плащане</Link></li>
            <li><Link to="/info/terms">Общи условия</Link></li>
            <li><Link to="/info/privacy">Поверителност</Link></li>
            <li><Link to="/info/cookies">Бисквитки</Link></li>
            <li><Link to="/info/returns">Връщане и рекламации</Link></li>
            <li><Link to="/info/merchant">Данни за търговеца</Link></li>
          </ul>
        </nav>
        <p className="footer-meta">Семенце · България. Правните текстове очакват одобрение от търговеца.</p>
      </div>
    </footer>
  );
}
