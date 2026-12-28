import { useState } from "react";

const CATAN_RESOURCES = [
  { key: "lumber", icon: "🪵", label: "木材" },
  { key: "brick", icon: "🧱", label: "砖块" },
  { key: "wool", icon: "🐑", label: "羊毛" },
  { key: "grain", icon: "🌾", label: "谷物" },
  { key: "ore", icon: "🪨", label: "矿石" },
] as const;

export function CatanMobileExtras({
  resources,
  selecting,
}: {
  resources: readonly number[] | null | undefined;
  selecting: boolean;
}) {
  const [detailsOpen, setDetailsOpen] = useState(false);
  return (
    <>
      <div
        className="catan-self-resources"
        data-catan-selecting={selecting ? "true" : undefined}
        role="group"
        aria-label="你的资源"
      >
        {CATAN_RESOURCES.map((resource, index) => {
          const count = resources?.[index] ?? 0;
          return (
            <span
              key={resource.key}
              className="catan-self-resource"
              data-resource={resource.key}
              data-count={count}
              title={`${resource.label} ${count}`}
              aria-label={`${resource.label} ${count}`}
            >
              <span className="catan-self-resource-icon" aria-hidden="true">
                {resource.icon}
              </span>
              <b className="catan-self-resource-count">{count}</b>
              <small className="catan-self-resource-label">
                {resource.label}
              </small>
            </span>
          );
        })}
      </div>
      <div className="catan-mobile-details">
        <button
          type="button"
          className="catan-details-toggle"
          aria-expanded={detailsOpen}
          onClick={() => setDetailsOpen((open) => !open)}
        >
          {detailsOpen ? "收起银行与帮助" : "银行与帮助"}
        </button>
      </div>
    </>
  );
}
