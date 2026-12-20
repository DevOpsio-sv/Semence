import { useEffect } from "react";
import { parseOfficeLocatorMessage, SPEEDY_OFFICE_LOCATOR_ORIGIN, speedyOfficeLocatorSrc, type SpeedyOfficeKind } from "../modules/delivery/office-locator";

export function SpeedyOfficeLocator({
  officeType,
  selectedOfficeId,
  selectedOfficeName,
  onSelect,
}: {
  officeType: SpeedyOfficeKind;
  selectedOfficeId: string;
  selectedOfficeName: string;
  onSelect: (officeId: number) => void;
}) {
  useEffect(() => {
    function onMessage(event: MessageEvent) {
      if (event.origin !== SPEEDY_OFFICE_LOCATOR_ORIGIN) return;
      const officeId = parseOfficeLocatorMessage(event.data);
      if (officeId) onSelect(officeId);
    }
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, [onSelect]);

  return (
    <div className="speedy-locator">
      <p className="commerce-note">
        Избери {officeType === "APT" ? "автомат" : "офис"} от официалната карта на Speedy.
      </p>
      <iframe
        title={officeType === "APT" ? "Автомати на Speedy" : "Офиси на Speedy"}
        className="speedy-locator-frame"
        src={speedyOfficeLocatorSrc(officeType)}
        loading="lazy"
        referrerPolicy="no-referrer-when-downgrade"
      />
      <input type="hidden" name="office_id" value={selectedOfficeId} />
      {selectedOfficeId ? (
        <p role="status">Избран {officeType === "APT" ? "автомат" : "офис"}: {selectedOfficeName || selectedOfficeId}</p>
      ) : (
        <p className="commerce-note">Все още няма избран офис или автомат.</p>
      )}
    </div>
  );
}
