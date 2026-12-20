import { Link } from "react-router";

const media = "/semence-media";

export function HarvestHero() {
  return (
    <section className="harvest-hero" aria-labelledby="harvest-title">
      <div className="container-shell harvest-layout">
        <div className="harvest-copy">
          <p className="hero-kicker">Семена за градината</p>
          <h1 id="harvest-title">Всяка градина започва със семенце.</h1>
          <p>Открийте семена за зеленчуци, ароматни подправки и красиви цветя. От първата сеитба до богатата реколта.</p>
          <div className="action-row">
            <Link className="btn-primary" to="/shop">Разгледайте семената</Link>
            <Link className="btn-secondary" to="/calendar">Градински календар</Link>
          </div>
        </div>
        <picture className="harvest-media">
          <source media="(max-width: 640px)" srcSet={`${media}/hero-harvest-mobile.webp`} width={760} height={1060} />
          <source media="(max-width: 1179px)" srcSet={`${media}/hero-harvest-medium.webp`} width={1100} height={472} />
          <img src={`${media}/hero-harvest.webp`} alt="Плетена кошница с домати, краставици и градински цветя" width={1800} height={773} fetchPriority="high" />
        </picture>
      </div>
    </section>
  );
}
