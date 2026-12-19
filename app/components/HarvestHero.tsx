import { Link } from "react-router";
import { Icon } from "./Icon";

const media = "/semence-media";

export function HarvestHero() {
  return (
    <section className="harvest-hero" aria-labelledby="harvest-title">
      <picture className="harvest-media" aria-hidden="true">
        <source media="(max-width: 640px)" srcSet={`${media}/hero-harvest-mobile.webp`} width={760} height={1060} />
        <source media="(max-width: 1179px)" srcSet={`${media}/hero-harvest-medium.webp`} width={1100} height={472} />
        <img src={`${media}/hero-harvest.webp`} alt="" width={1800} height={773} fetchPriority="high" />
      </picture>
      <div className="container-shell harvest-inner">
        <div className="harvest-copy">
          <p className="eyebrow hero-eyebrow">Семена за градината и балкона</p>
          <h1 id="harvest-title">Семена за добра <em>реколта.</em></h1>
          <p>Подбрани семена за зеленчуци, подправки и цветя — с ясен каталог и практически градински инструменти.</p>
          <div className="action-row">
            <Link className="btn-primary hero-primary" to="/shop">Разгледай каталога <Icon name="arrow" /></Link>
            <Link className="btn-secondary hero-secondary" to="/calendar">Градински календар</Link>
          </div>
        </div>
      </div>
    </section>
  );
}
