import { useId } from "react";
import { heroContent } from "../../domain/expedition/content";
import { ProfessionDetail } from "./ProfessionDetail";

export function ProfessionPreview({
  profession,
  panelId,
  heading,
  headingId,
  onPreview,
}: {
  profession: number;
  panelId: string;
  heading?: string;
  headingId?: string;
  onPreview: (index: number) => void;
}) {
  const baseId = useId(),
    active = heroContent[profession] ? profession : 0;
  return (
    <div className="exp-profession-preview">
      {heading ? (
        <h2 className="exp-profession-panel-title" id={headingId}>
          {heading}
        </h2>
      ) : null}
      <div
        className="exp-profession-tabs"
        role="tablist"
        aria-label={heading ? undefined : "预览职业"}
        aria-labelledby={heading ? headingId : undefined}
      >
        {heroContent.map((hero, index) => (
          <button
            key={hero.name}
            type="button"
            role="tab"
            id={`${baseId}-tab-${index}`}
            aria-selected={active === index}
            aria-controls={panelId}
            onClick={() => onPreview(index)}
          >
            {hero.icon} {hero.name}
          </button>
        ))}
      </div>
      <div
        id={panelId}
        className="exp-profession-tabpanel"
        role="tabpanel"
        aria-labelledby={`${baseId}-tab-${active}`}
      >
        <ProfessionDetail profession={active} />
      </div>
    </div>
  );
}
