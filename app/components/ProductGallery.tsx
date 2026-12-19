import { useRef, useState, type KeyboardEvent } from "react";
import type { MediaImage } from "../modules/catalogue/public-data";
import { imageUrl, ProductPhoto } from "./CataloguePreview";

const roleLabels: Record<MediaImage["role"], string> = {
  verified_cultivar: "Снимка на сорта",
  illustrative_crop: "Илюстративна снимка",
  packaging_front: "Оригинална опаковка · лице",
  packaging_back: "Оригинална опаковка · гръб",
  packaging_gallery: "Оригинална опаковка · допълнителна снимка",
};

export function mediaRoleText(role: MediaImage["role"]) {
  return roleLabels[role];
}

export function ProductGallery({ images }: { images: MediaImage[] }) {
  const cultivarIndex = images.findIndex((image) => image.role === "verified_cultivar");
  const [selected, setSelected] = useState(cultivarIndex >= 0 ? cultivarIndex : -1);
  const links = useRef<(HTMLAnchorElement | null)[]>([]);
  const current = selected >= 0 ? images[selected] : undefined;

  function select(index: number) {
    setSelected(index);
  }

  function onKeyDown(event: KeyboardEvent<HTMLAnchorElement>, index: number) {
    if (!images.length) return;
    let next = index;
    if (event.key === "ArrowRight" || event.key === "ArrowDown") next = (index + 1) % images.length;
    else if (event.key === "ArrowLeft" || event.key === "ArrowUp") next = (index - 1 + images.length) % images.length;
    else if (event.key === "Home") next = 0;
    else if (event.key === "End") next = images.length - 1;
    else return;
    event.preventDefault();
    select(next);
    links.current[next]?.focus();
  }

  return (
    <div className="catalogue-gallery-shell">
      <figure className="catalogue-gallery-main">
        <ProductPhoto key={current ? `${current.kind}-${current.id}` : "empty"} image={current}
          eager sizes="(max-width: 767px) 95vw, 640px" showLabel={false} />
        <figcaption className="catalogue-gallery-caption">
          {current ? (
            <>
              <span className={`catalogue-role ${current.role === "verified_cultivar" ? "is-cultivar" : ""}`}>
                {mediaRoleText(current.role)}
              </span>
              <span>Снимка {selected + 1} от {images.length}</span>
            </>
          ) : <span>Няма налична снимка</span>}
        </figcaption>
      </figure>
      {images.length > 0 && (
        <>
          <ul className="catalogue-gallery" aria-label="Миниатюри на снимките">
            {images.map((image, index) => (
              <li key={`${image.kind}-${image.id}`}>
                <a href={imageUrl(image, image.sizes.at(-1)?.width ?? 480)}
                  ref={(node) => { links.current[index] = node; }}
                  aria-label={`${mediaRoleText(image.role)} — снимка ${index + 1} от ${images.length}`}
                  aria-current={index === selected ? "true" : undefined}
                  onClick={(event) => {
                    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
                    event.preventDefault();
                    select(index);
                  }}
                  onKeyDown={(event) => onKeyDown(event, index)}>
                  <ProductPhoto image={image} sizes="120px" showLabel={false} />
                </a>
              </li>
            ))}
          </ul>
          <p className="catalogue-gallery-hint">Използвай стрелките ← → или избери миниатюра.</p>
        </>
      )}
    </div>
  );
}
