import { useRef, useState } from "react";
import type { Action } from "../../domain/types";
import type { HeroGuide } from "../../domain/hero-guide";
import type { GameSnapshot } from "../OriginalGame";
import { SgsDraftSkills } from "../dev/SgsDraftSkills";
import { AvatarSurface, type AvatarSurfaceProps } from "../AvatarSurface";
import { DetailSurface } from "../DetailSurface";
import { HeroDescription } from "../HeroSurface";
import { draftModel, draftSeat } from "./hero-draft";
import theme from "../dev/SgsTheme.module.css";
import styles from "../dev/SgsDraft.module.css";

function heroLabel(hero: HeroGuide) {
  return `${hero.name}，${hero.faction}武将牌，体力 ${hero.health}，${hero.skills
    .map((skill) => skill.name)
    .join("、")}`;
}

function CardFace({ hero }: { hero: HeroGuide }) {
  return (
    <>
      <span className={styles.art} />
      <span className={styles.faction} data-faction={hero.faction}>
        {hero.faction}
      </span>
      <span className={styles.caption}>
        <strong>{hero.name}</strong>
        <span className={styles.life} aria-hidden="true">
          {Array.from({ length: hero.health }, (_, i) => (
            <i key={i} />
          ))}
        </span>
      </span>
    </>
  );
}

export function HeroDraft({
  snapshot,
  act,
  interactive,
  pending,
  preview = false,
  avatar,
}: {
  snapshot: GameSnapshot;
  act: (action: Action) => void;
  interactive: boolean;
  pending: boolean;
  preview?: boolean;
  avatar?: Omit<AvatarSurfaceProps, "index">;
}) {
  const model = draftModel(snapshot);
  // Only preselect on first offer. A teammate taking a highlighted hero
  // must never cause a subsequent confirmation to pick a different one.
  const [selectedId, setSelectedId] = useState<number | undefined>();
  const [firstOffer, setFirstOffer] = useState(() => model.choices[0]?.hero.id);
  if (firstOffer === undefined && model.choices.length)
    setFirstOffer(model.choices[0].hero.id);
  const selected = model.choices.find(
    ({ hero }) => hero.id === (selectedId ?? firstOffer),
  );
  const chosen = model.chosen;
  const detail = selected?.hero ?? chosen;
  const view = snapshot.state?.kind === "sgs" ? snapshot.state.view : undefined;
  const submitting = useRef(false);
  const disabled = !interactive || pending;
  const canSubmit = interactive && !pending && selected !== undefined;

  const submit = () => {
    if (!canSubmit || !selected || submitting.current) return;
    submitting.current = true;
    try {
      act(selected.action);
    } finally {
      // The connection owns the lock once the action is in flight.
      queueMicrotask(() => {
        submitting.current = false;
      });
    }
  };

  const body = (
    <>
      {preview ? (
        <h1>{model.title}</h1>
      ) : (
        <header className={styles.heading}>
          <h1>{model.title}</h1>
          <span role="status">
            {pending
              ? "出战确认中…"
              : model.choices.length && !selected
                ? "这名武将已被队友选走，请重新选择"
                : model.status}
          </span>
          {detail && (
            <DetailSurface
              key={detail.id}
              label={detail.name + "武将牌"}
              title={detail.name}
              buttonLabel={`查看${detail.name}技能`}
              buttonClassName="hero-detail-button"
              description={<HeroDescription hero={detail} />}
            >
              {(button) => <div className={styles.detail}>{button}</div>}
            </DetailSurface>
          )}
        </header>
      )}
      {model.choices.length > 0 ? (
        <>
          <div className={styles.lineup} role="group" aria-label="候选武将">
            {model.choices.map(({ hero }) => (
              <button
                key={hero.id}
                type="button"
                className={styles.card}
                data-hero={hero.id}
                data-guide-target="sgs.hero"
                data-guide-id={hero.id}
                aria-label={heroLabel(hero)}
                aria-pressed={hero.id === selected?.hero.id}
                disabled={disabled}
                onClick={() => setSelectedId(hero.id)}
              >
                <CardFace hero={hero} />
              </button>
            ))}
          </div>
          <div className={styles.panel}>
            {selected ? (
              <div
                className={styles.skills}
                key={selected.hero.id}
                aria-live="polite"
              >
                <SgsDraftSkills hero={selected.hero} />
              </div>
            ) : (
              <div className={styles.skills} />
            )}
            <button
              type="button"
              className={styles.play}
              disabled={!canSubmit}
              onClick={submit}
            >
              确认出战
            </button>
          </div>
        </>
      ) : chosen ? (
        <div className={styles.locked}>
          <div className={styles.lineup} aria-label="已锁定武将">
            <div
              className={styles.card}
              data-hero={chosen.id}
              data-guide-target="sgs.hero"
              data-guide-id={chosen.id}
              aria-label={heroLabel(chosen)}
            >
              <CardFace hero={chosen} />
            </div>
          </div>
          <div className={styles.skills} key={chosen.id} aria-live="polite">
            <SgsDraftSkills hero={chosen} />
          </div>
        </div>
      ) : (
        <div className={styles.seal} aria-hidden="true">
          将
        </div>
      )}
    </>
  );

  // 预览只输出 .draft 内层，stage 等外层由原预览保留。
  if (preview) return <div className={styles.draft}>{body}</div>;
  return (
    <section
      className={`${styles.stage} ${theme.type}`}
      data-sgs-draft=""
      data-count={model.choices.length}
    >
      {avatar && view && (
        <div className={styles.seats} aria-label="出战席位">
          {snapshot.seats.map((seat, i) => {
            const { lord, ally, name } = draftSeat(view, snapshot.actor, i);
            return (
              <AvatarSurface
                key={seat.id}
                {...avatar}
                index={i}
                showName={false}
                className={
                  i === snapshot.actor ? styles.self : ally ? styles.ally : ""
                }
              >
                {lord && <b>主</b>}
                <span title={seat.name}>
                  {name ?? (i === snapshot.actor ? "你" : seat.name)}
                </span>
                {view.hero[i] > 0 && <small aria-label="已选定">✓</small>}
              </AvatarSurface>
            );
          })}
        </div>
      )}
      <div className={styles.draft}>{body}</div>
    </section>
  );
}
