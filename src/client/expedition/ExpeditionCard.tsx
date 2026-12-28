import { SkillMark } from "./SkillMark";
import { skillArt } from "./skill-art";
import {
  definition,
  cardText,
  type CardInstance,
} from "../../domain/expedition/content";
import { DetailSurface } from "../DetailSurface";
const targets = {
  enemy: "敌方单体",
  ally: "己方单体",
  self: "自身",
  "all-enemies": "敌方全体",
};
export function ExpeditionCard({
  instance,
  ink,
  tilt,
  selected,
  disabled,
  unavailable,
  onChoose,
}: {
  instance: CardInstance;
  ink?: boolean;
  tilt?: number;
  selected?: boolean;
  disabled?: boolean;
  unavailable?: boolean;
  onChoose?: () => void;
}) {
  const card = definition(instance),
    art = skillArt(instance.card);
  const text = cardText(instance, false);
  const body = (
    <>
      <span className="exp-card-top">
        <b className="exp-cost">{card.cost}</b>
        <strong>{card.name}</strong>
        {!ink && card.diceCost ? <small>骰 {card.diceCost}</small> : null}
        {!ink && card.hpCost ? <small>血 {card.hpCost}</small> : null}
      </span>
      <span className="exp-card-art" aria-hidden="true">
        {ink ? (
          <SkillMark card={instance.card} />
        ) : (
          <img draggable={false} alt="" src={art} />
        )}
      </span>
      <span className="exp-card-text">
        {ink
          ? text
              .replace(/。$/, "")
              .split(/(\d+|；)/)
              .map((part, i) =>
                part === "；" && text.length <= 22 ? (
                  <br key={i} />
                ) : /^\d+$/.test(part) ? (
                  <b key={i}>{part}</b>
                ) : (
                  part
                ),
              )
          : text}
      </span>
      <span className="exp-card-bottom">
        {targets[card.target]}
        <i>{card.exhaust ? "消耗" : ""}</i>
      </span>
    </>
  );
  return (
    <DetailSurface
      title={card.name}
      label={`${card.name}，${card.cost} 能量，${cardText(instance)}`}
      description={
        <>
          <strong>
            {card.name} · {card.cost} 能量
          </strong>
          {ink ? (
            <span className="exp-ink-preview">
              <SkillMark card={instance.card} />
            </span>
          ) : <img className="exp-skill-preview" src={art} alt="" />}
          <p>{targets[card.target]}</p>
          <p>{cardText(instance)}</p>
          {instance.card === "protect" && (
            <p>可选择任意存活队友。未使用的格挡在下轮开始时清空。</p>
          )}
        </>
      }
    >
      {(detail) => (
        <article
          className={`exp-card ${selected ? "is-selected" : ""}`}
          data-unavailable={unavailable || disabled || undefined}
          data-card-type={
            card.effects.some((e) => e.kind === "damage") ? "attack" : "skill"
          }
          data-card-role={
            card.unplayable
              ? card.temporary
                ? "temporary"
                : "curse"
              : undefined
          }
          data-guide-target="expedition.card"
          data-guide-id={instance.id}
          data-motion-key={`expedition-card-${instance.id}`}
          data-card-instance={instance.id}
          style={ink ? ({ "--tilt": tilt } as React.CSSProperties) : undefined}
          data-long={(ink && text.length > 22) || undefined}
          onContextMenu={
            ink
              ? (e) => {
                  e.preventDefault();
                  e.currentTarget
                    .querySelector<HTMLButtonElement>(".card-detail-button")
                    ?.click();
                }
              : undefined
          }
          onPointerMove={ink ? (e) => e.preventDefault() : undefined}
          data-upgrade-level={instance.upgradeLevel}
        >
          {onChoose ? (
            <button
              data-control="custom"
              className="exp-card-main"
              aria-label={`选择${card.name}`}
              aria-pressed={selected ?? false}
              disabled={disabled}
              onClick={onChoose}
            >
              {body}
            </button>
          ) : (
            <div className="exp-card-main">{body}</div>
          )}
          {detail}
        </article>
      )}
    </DetailSurface>
  );
}
