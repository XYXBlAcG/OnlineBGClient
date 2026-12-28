import { cardDefinition, type CardId } from "../../domain/dominion/cards";
import { DetailSurface } from "../DetailSurface";
export function DominionCard({
  card,
  count,
  onClick,
  disabled,
  label,
  small = false,
  motionZone,
}: {
  card: CardId;
  count?: number;
  onClick?: () => void;
  disabled?: boolean;
  label?: string;
  small?: boolean;
  motionZone?: string;
}) {
  const info = cardDefinition(card);
  const type = {
    action: "行动",
    treasure: "财宝",
    victory: "胜利",
    curse: "诅咒",
  }[info.type];
  const effects = [
    { key: "cards", label: "加牌", value: info.cards ?? 0 },
    { key: "actions", label: "行动", value: info.actions ?? 0 },
    { key: "buys", label: "购买", value: info.buys ?? 0 },
    { key: "coins", label: "金币", value: info.coins ?? info.value ?? 0 },
  ];
  const extraEffect = Boolean(info.effect) && !info.attack && !info.reaction;
  return (
    <DetailSurface
      title={info.name}
      label={`${info.name}，价格 ${info.cost}，${info.text}`}
      description={
        <>
          <strong>
            {info.name} · {info.cost} 金币
          </strong>
          <p>
            {type}
            {info.attack ? " · 攻击" : ""}
            {info.reaction ? " · 反应" : ""}
            {info.points !== undefined ? ` · 分值 ${info.points}` : ""}
          </p>
          <p>{info.text}</p>
        </>
      }
    >
      {(detail) => (
        <article
          className={`dominion-card ${small ? "is-small" : ""}`}
          data-card-type={info.type}
          data-card-id={card}
          data-motion-zone={motionZone}
        >
          <button
            type="button"
            data-control="custom"
            className="dominion-card-main"
            disabled={disabled || !onClick}
            onClick={onClick}
            aria-label={label ?? info.name}
            title={info.text}
          >
            <span className="dominion-card-heading">
              <b>{info.name}</b>
              <span className="dominion-price">{info.cost}</span>
            </span>
            <span className="dominion-card-symbol" aria-hidden="true">
              {info.symbol}
            </span>
            {!small && (
              <span className="dominion-card-effects">
                {effects.map((effect) => (
                  <span
                    key={effect.key}
                    className={`dominion-card-effect${effect.value > 0 ? "" : " is-zero"}`}
                    data-effect={effect.key}
                  >
                    <span className="dominion-card-effect-label">
                      {effect.label}
                    </span>{" "}
                    <b className="dominion-card-effect-value">
                      {effect.value > 0 ? `+${effect.value}` : effect.value}
                    </b>
                  </span>
                ))}
              </span>
            )}
            <span className="dominion-card-footer">
              <span className="dominion-card-kind">
                {type}
                {info.attack ? " · 攻击" : ""}
                {info.reaction ? " · 反应" : ""}
                {info.points !== undefined ? ` · 分值 ${info.points}` : ""}
                {extraEffect ? " · 另有效果" : ""}
              </span>
              {count !== undefined && (
                <strong aria-label={`剩余 ${count} 张`}>×{count}</strong>
              )}
            </span>
          </button>
          {detail}
        </article>
      )}
    </DetailSurface>
  );
}
