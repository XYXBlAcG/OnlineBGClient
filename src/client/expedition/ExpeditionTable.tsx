import {Panel} from "../ui/Controls";
import { EventScene } from "./DesktopJourney";
import { ProfessionArt } from "./ProfessionArt";
import { RoguelikeHud } from "../ui/RoguelikeHud";
import { advancedBalance } from "../../domain/expedition/advanced";
import { ExpeditionHint } from "./ExpeditionHint";
import { VoteStatus } from "./VoteStatus";
import { ballotPhase } from "../../domain/expedition/ballot";
import { chapterAt, waystationRecovery } from "../../domain/expedition/chapters";
import { ascensionProfile } from "../../domain/expedition/ascension";
import {
  legacyEffectLines,
  legacyProfile,
} from "../../domain/expedition/legacy";
import { cardServices } from "../../domain/expedition/card-services";
import { Inventory } from "./Inventory";
import { RestSite, Shop } from "./CardNodes";
import { EnemyIntentStrip } from "./BattleScene";
import { ExpeditionMap } from "./ExpeditionMap";
import { useGameCommands } from "../use-game-commands";
import { expeditionDifficulties } from "../../domain/expedition/adventure-types";
import { Energy, useCardDrag } from "./DesktopHand";
import { useMediaQuery, useMobile } from "../use-mobile";
import {usePresentation} from "../motion";
import { lazy, Suspense, useState, useEffect, useId } from "react";
import { tableInteractive } from "../game-sizing/table-state";
import type { GameSnapshot } from "../OriginalGame";
import { AvatarSurface, type AvatarSurfaceProps } from "../AvatarSurface";
import type { Action } from "../../domain/types";
import { ExpeditionAdventure } from "../../domain/expedition/adventure";
import type {
  ExpeditionGameState,
  ExpeditionMove,
} from "../../domain/expedition/adventure-types";
import { ExpeditionRules } from "../../domain/expedition/rules";
import {
  cards,
  heroContent,
  definition,
  effectsText,
} from "../../domain/expedition/content";
import {
  potions,
  relics,
  storyEvents,
  relicText,
  eventText,
} from "../../domain/expedition/world";
import type { Target } from "../../domain/expedition/types";
import { ExpeditionCard } from "./ExpeditionCard";
import { BattleScene } from "./BattleScene";
import { ProfessionDetail } from "./ProfessionDetail";
import { ProfessionPreview } from "./ProfessionPreview";
import { professionIntro } from "./profession-intro";
import { RelicGainedOverlay } from "./RelicGainedOverlay";
import { CompanionRoster } from "./CompanionRoster";
import { ExpeditionDrawer } from "./ExpeditionDrawer";
import { ExpeditionVictory } from "./ExpeditionVictory";
import "./expedition.css";
import "./table.css";
import "./desktop-atlas.css";
import "./desktop-duel.css";
const DevExpeditionController = import.meta.env.DEV
  ? lazy(() =>
      import("./DevExpeditionController").then((module) => ({
        default: module.DevExpeditionController,
      })),
    )
  : null;
const rules = new ExpeditionAdventure(),
  combat = new ExpeditionRules();
const phaseNames = {
  waystation: "层间驿站",
  profession: "选择职业",
  map: "选择路线",
  battle: "共同战斗",
  reward: "战利品",
  shop: "旅途商店",
  camp: "围炉休整",
  event: "秘塔奇遇",
  oracle: "观星台",
  contract: "誓约碑",
  pawnshop: "当铺",
  gamble: "赌局",
  library: "禁书库",
  hunt: "追猎台",
  rift: "深渊裂隙",
  recruit: "旅伴营地",
  recovery: "整理牌组",
  treasure: "选择遗物",
  holder: "分配遗物",
  tie: "领队裁决",
  won: "远征胜利",
  lost: "远征结束",
};
const optionalNodeText = {
  pawnshop: {
    name: "当铺",
    text: "典当旧遗物，或把金币换成新的命运。",
  },
  gamble: {
    name: "赌局",
    text: "概率与结果公开，押注后由远征种子裁决。",
  },
  oracle: {
    name: "观星台",
    text: "观测星象，由全队投票选择一项星恩。",
  },
  contract: {
    name: "誓约碑",
    text: "签下孵巢契约会立刻获得金币，但下一首领将增加幼体；也可以拒绝。",
  },
  library: {
    name: "禁书库",
    text: "禁书会永久占据牌组，也会给出稀有资源。",
  },
  hunt: {
    name: "追猎台",
    text: "用下一场精英的额外词条换取队伍赏金。",
  },
  rift: {
    name: "深渊裂隙",
    text: "随机献出牌与遗物，进入短而高度随机的深层；归来时获得额外资源。",
  },
} as const;
export function ExpeditionTable({
  snapshot,
  act,
  replay,
  avatar,
  pending,
  onAutoplay,
}: {
  snapshot: GameSnapshot;
  act: (action: Action) => void;
  replay: boolean;
  avatar: Omit<AvatarSurfaceProps, "index">;
  pending: boolean;
  onAutoplay?: (enabled: boolean, index?: number) => void;
}) {
  const state = snapshot.state as ExpeditionGameState;
  const mobile = useMobile();
  const wide = useMediaQuery("(min-width: 960px) and (min-height: 620px)");
  const largeScreen = !mobile && wide;
  // Keep the same stage mounted for the finishing blow. Never defer the
  // network snapshot, replay, or controls for a subsequent encounter.
  const motion = usePresentation().game;
  const live = state.view;
  const [battle, setBattle] = useState<typeof live>();
  const finishing = largeScreen && !replay && motion !== "reduced" &&
    !!battle && battle.runId === live.runId && battle.sequence + 1 === live.sequence &&
    battle.combat.battleSerial === live.combat.battleSerial &&
    (live.phase === "reward" || live.phase === "lost") &&
    live.combat.visuals.some(effect => effect.kind === "damage");
  useEffect(() => {
    if (finishing) {
      const timer = setTimeout(() => setBattle(undefined), 880);
      return () => clearTimeout(timer);
    }
    setBattle(largeScreen && live.phase === "battle" ? live : undefined);
  }, [finishing, live, largeScreen]);
  const run = finishing ? {...live, phase:"battle" as const} : live,
    actor = snapshot.actor,
    hero = run.combat.heroes[actor],
    ascension = ascensionProfile(run.ascension),
    legacy = run.legacy?.length ? legacyProfile(run.legacy) : null;
  const [selected, setSelected] = useState<string | null>(null),
    [hover, setHover] = useState<Target | null>(null),
    [inspect, setInspect] = useState<number | null>(null),
    [markMode, setMarkMode] = useState(false),
    [professionPreview, setProfessionPreview] = useState<number | null>(null),
    [professionSheetOpen, setProfessionSheetOpen] = useState(false),
    [professionOpen, setProfessionOpen] = useState(false),
    [menuOpen, setMenuOpen] = useState(false),
    [playersOpen, setPlayersOpen] = useState(false),
    [dismissedResult, setDismissedResult] = useState<number | null>(null),
    [manualAction, setManualAction] = useState({
      token: 0,
      version: snapshot.version,
    }),
    professionCompact = useMediaQuery(
      "(max-width: 900px), (orientation: landscape) and (max-height: 500px)",
    ),
    professionPanelId = useId(),
    professionPanelHeadingId = useId(),
    previewProfession = professionPreview ?? run.professions[actor] ?? 0;
  useEffect(() => {
    setSelected(null);
    setHover(null);
    setMarkMode(false);
    setProfessionSheetOpen(false);
    setProfessionPreview(null);
  }, [run.phase, run.current, actor]);
  useEffect(() => {
    setSelected((value) =>
      value &&
      !value.startsWith("potion:") &&
      !hero?.hand.some((card) => card.id === value)
        ? null
        : value,
    );
  }, [hero?.hand]);
  useEffect(() => {
    setSelected((value) => (value?.startsWith("potion:") ? null : value));
  }, [hero?.potions.join(":")]);
  const candidates =
    !finishing && tableInteractive(snapshot, replay) &&
    !pending &&
    !snapshot.seats[actor]?.autoplay
      ? rules.candidates(state, actor)
      : [];
  const moves = candidates.flatMap((c) =>
    c.action.type === "expedition-action"
      ? [{ ...c, move: c.action.move }]
      : [],
  );
  const send = (move: ExpeditionMove) => {
    const candidate = moves.find(
      (c) => JSON.stringify(c.move) === JSON.stringify(move),
    );
    if (candidate) {
      act(candidate.action);
      setManualAction((value) => ({
        token: value.token + 1,
        version: snapshot.version,
      }));
    }
  };
  const cardActions = moves.filter(
    (c) =>
      (c.move.type === "card" && c.move.instance === selected) ||
      (c.move.type === "potion" && `potion:${c.move.index}` === selected),
  );
  const targetActions = cardActions.filter(
    (c) => "target" in c.move && c.move.target,
  );
  const direct =
    cardActions.find((c) => !("target" in c.move) || !c.move.target) ??
    (targetActions.length === 1 &&
    "target" in targetActions[0].move &&
    targetActions[0].move.target?.side === "hero" &&
    targetActions[0].move.target.index === actor
      ? targetActions[0]
      : undefined);
  const desktop = largeScreen && run.phase === "battle";
  const atlas = largeScreen &&
    (run.phase === "map" || (run.phase === "tie" && run.votePhase === "map"));
  const station = largeScreen && run.phase === "waystation";
  const landscape = chapterAt(station ? run.chapter + 1 : run.chapter);
  const journey =
    !mobile &&
    wide &&
    [
      "profession",
      "shop",
      "reward",
      "camp",
      "recovery",
      "event",
      "oracle",
      "contract",
      "pawnshop",
      "gamble",
      "library",
      "hunt",
      "rift",
      "recruit",
      "treasure",
      "holder",
      "tie",
    ].includes(run.phase) &&
    !(run.phase === "tie" && run.votePhase === "map");
  const summary = largeScreen && (run.phase === "won" || run.phase === "lost");
  const soloJourney = (journey || station || summary) && run.combat.heroes.length === 1;
  const directTargets: Target[] = [];
  if (desktop && direct?.move.type === "card" && !direct.move.target) {
    const instance = hero?.hand.find(card => card.id === selected);
    const target = instance && definition(instance).target;
    if (target === "self") directTargets.push({side: "hero", index: actor});
    if (target === "all-enemies") {
      run.combat.enemies.forEach((enemy, index) => {
        if (enemy.hp > 0) directTargets.push({side: "enemy", index});
      });
    }
  }
  const previewAction = desktop && direct ? direct : hover
    ? targetActions.find(
        (c) =>
          "target" in c.move &&
          c.move.target?.side === hover.side &&
          c.move.target?.index === hover?.index,
      )
    : desktop
      ? undefined
      : cardActions[0];
  const preview =
    previewAction?.move.type === "card"
      ? combat.preview(run.combat, {
          type: "play",
          actor,
          instance: previewAction.move.instance,
          ...(previewAction.move.target
            ? { target: previewAction.move.target }
            : {}),
        })
      : undefined;
  const vote = (choice: string) =>
    send({ type: run.phase === "tie" ? "tie" : "vote", choice });
  // The protocol uses "heal" for both a card ID and instant recovery.
  // The room resolves this move as recovery, so show that action only once.
  const rewardCards = run.phase === "reward"
    ? run.offers[actor]?.filter((id) => !journey || id !== "heal")
    : undefined;
  const immediateHeal = journey && hero && hero.hp < hero.maxHp
    ? moves.find(({ move }) => move.type === "reward" && move.choice === "heal")
    : undefined;
  const choices = moves.filter(
    (c) =>
      !(journey && c.move.type === "reward" && c.move.choice === "heal" && c !== immediateHeal) &&
      ![
        "card",
        "potion",
        "discard-potion",
        "ping",
        "upgrade",
        "remove",
      ].includes(c.move.type) &&
      !(run.phase === "shop" && ["buy", "sell-relic"].includes(c.move.type)) &&
      !(
        run.phase === "reward" &&
        c.move.type === "reward" &&
        !["heal", "skip"].includes(c.move.choice)
      ),
  );
  const hand = hero?.hand ?? [];
  const [peek, setPeek] = useState<string | null>(null);
  const inspected = hand.find((c) => c.id === (selected ?? peek));
  const cancelCard = () => {
    setSelected(null);
    setHover(null);
  };
  const dropAction = (id: string, target?: string) =>
    moves.find(({ move }) => {
      if (move.type !== "card" || move.instance !== id) return false;
      if (target?.startsWith("enemy-") && !run.combat.enemies[Number(target.slice(6))]?.hp) return false;
      if (move.target)
        return `${move.target.side}-${move.target.index}` === target;
      if (!target) return true;
      const instance = hand.find((card) => card.id === id);
      if (!instance) return false;
      const kind = definition(instance).target;
      return kind === "self"
        ? target === `hero-${actor}`
        : kind === "all-enemies" && target.startsWith("enemy-");
    });
  const drag = useCardDrag(
    (id) => {
      setSelected(id);
      setHover(null);
      setMarkMode(false);
    },
    cancelCard,
    (id, target) => {
      const match = dropAction(id, target);
      if (match) send(match.move);
      else cancelCard();
    },
    (id, key) => {
      const target = moves.find(
        ({ move }) =>
          move.type === "card" && move.instance === id &&
          move.target &&
          `${move.target.side}-${move.target.index}` === key,
      )?.move;
      setHover(target && "target" in target ? (target.target ?? null) : null);
    },
    (id, key) => !!dropAction(id, key),
  );
  const forecast = desktop && !pending && !finishing && !markMode ? preview : undefined;
  useEffect(() => {
    if (!desktop || !selected) drag.clear();
  }, [desktop, selected]);
  const turnButtons = moves
    .filter((c) => ["ready", "unready"].includes(c.move.type))
    .map((c) => (
      <button key={c.move.type} onClick={() => send(c.move)}>
        {c.label} · E
      </button>
    ));

  useGameCommands(
    run.phase === "battle"
      ? [
          ...Array.from({ length: 9 }, (_, slot) => ({
            id: `expedition.hand-${slot + 1}`,
            title: `选择第 ${slot + 1} 张手牌`,
            scope: "expedition",
            binding: String(slot + 1),
            enabled: () =>
              run.phase === "battle" &&
              !!hand[slot] &&
              moves.some(
                (c) =>
                  c.move.type === "card" && c.move.instance === hand[slot].id,
              ),
            run: () => {
              const card = hand[slot];
              setSelected(card.id);
              if (desktop) setMarkMode(false);
              const target = moves.find(
                (c) => c.move.type === "card" && c.move.instance === card.id,
              );
              setHover(
                target && "target" in target.move
                  ? (target.move.target ?? null)
                  : null,
              );
            },
          })),
          ...[-1, 1].map((direction) => ({
            id: `expedition.target-${direction}`,
            title: direction < 0 ? "上一个目标" : "下一个目标",
            scope: "expedition",
            binding: direction < 0 ? "ArrowUp" : "ArrowDown",
            enabled: () => !pending && targetActions.length > 0,
            run: () => {
              const targets = targetActions.flatMap((c) =>
                  "target" in c.move && c.move.target ? [c.move.target] : [],
                ),
                index = targets.findIndex(
                  (t) => t.side === hover?.side && t.index === hover.index,
                );
              setHover(
                targets[(index + direction + targets.length) % targets.length],
              );
            },
          })),
          {
            id: "expedition.confirm-card",
            title: "确认出牌或使用药水",
            scope: "expedition",
            binding: "Enter",
            enabled: () => !pending && cardActions.length > 0,
            run: () => {
              const action =
                direct ??
                (desktop && targetActions.length === 1 && !hover ? targetActions[0] : undefined) ??
                targetActions.find(
                  (c) =>
                    "target" in c.move &&
                    c.move.target?.side === hover?.side &&
                    c.move.target?.index === hover?.index,
                );
              if (action) send(action.move);
            },
          },
          {
            id: "expedition.cancel-card",
            title: "取消选牌",
            scope: "expedition",
            binding: "Escape",
            enabled: () => !!selected,
            run: () => {
              setSelected(null);
              setHover(null);
            },
          },
        ]
      : [],
  );
  const waiting = run.combat.heroes.filter(
    (_, i) => run.nodeReady[i] || run.votes[i] !== undefined,
  ).length;
  const shopRaidRemaining = run.shopRaidDeadlineRound
    ? Math.max(0, run.shopRaidDeadlineRound - run.combat.round + 1)
    : null;
  const closeMenu = () => setMenuOpen(false);
  const statusActions = () => (
    <>
      <button
        onClick={() => {
          closeMenu();
          setInspect(Math.max(0, actor));
        }}
      >
        牌组与遗物
      </button>
      {hero && run.professions[actor] !== undefined && (
        <button
          aria-expanded={professionOpen}
          onClick={() => {
            closeMenu();
            setProfessionOpen((open) => !open);
          }}
        >
          职业详情
        </button>
      )}
      {!replay && !snapshot.finished && onAutoplay && (
        <>
          <button
            onClick={() => {
              closeMenu();
              onAutoplay(!snapshot.seats[actor]?.autoplay);
            }}
          >
            {snapshot.seats[actor]?.autoplay ? "收回控制" : "暂离托管"}
          </button>
          {snapshot.canManage &&
            snapshot.seats.map((s, i) =>
              !s.difficulty && !s.online && !s.autoplay ? (
                <button
                  key={i}
                  onClick={() => {
                    closeMenu();
                    onAutoplay(true, i);
                  }}
                >
                  托管 {s.name}
                </button>
              ) : null,
            )}
        </>
      )}
    </>
  );
  return (
    <section
      className={`expedition-table exp-chapter-${run.chapter}`}
      aria-label="秘塔远征牌桌"
      tabIndex={0}
      data-motion-scope="game"
      data-journey={journey ? run.phase : undefined}
      data-ink-stage={desktop || journey || atlas || station || summary || undefined}
      data-outcome-stage={summary || undefined}
      data-atlas={atlas || undefined}
      data-biome={largeScreen ? landscape.biome : undefined}
      data-finishing={finishing || undefined}
      data-ink-battle={desktop || undefined}
      data-desktop-expedition={largeScreen || undefined}
    >
      {largeScreen && (
        <div
          aria-hidden="true"
          key={`${run.chapter}:${run.current}:${run.phase}`}
          className="exp-passage"
        />
      )}
      <header
        className="exp-table-status"
        data-guide-target="expedition.status"
        data-motion-zone="expedition.status"
      >
        <div className="exp-phase-block">
          <small
            title={`第 ${run.chapter + 1} 大层 / 第 ${Math.max(1, run.floor + 1)} 站，共 ${run.map.length} 站`}
          >
            {chapterAt(run.chapter).name} 第 {Math.max(1, run.floor + 1)} 站
          </small>
          <strong>
            {phaseNames[run.phase]}
            {run.phase === "battle" ? ` · 第 ${run.combat.round} 回合` : ""}
          </strong>
        </div>
        <div className="exp-status-badges">
          <span className="exp-ascension-badge exp-badge">
            N{run.ascension}
          </span>
          {run.legacy?.length ? (
            <span
              className="exp-legacy-badge exp-badge"
              title={
                legacy
                  ? legacyEffectLines({
                      ...legacy,
                      campHealing: legacy.campHealing - 1,
                    }).join(" · ")
                  : ""
              }
            >
              传承 {run.legacy.length}
            </span>
          ) : null}
          {run.side && (
            <span className="exp-side-badge exp-badge">深层裂隙</span>
          )}
          {shopRaidRemaining !== null && (
            <span className="exp-shop-raid-countdown exp-badge" role="status">
              抢店剩余 <strong>{shopRaidRemaining}</strong> 回合
            </span>
          )}
          {run.contract && (
            <span className="exp-contract-badge exp-badge">
              誓约 · 下一首领增援
            </span>
          )}
        </div>
        <RoguelikeHud className="exp-status-resources" metrics={hero && !(journey && run.phase === "profession") ? [
          { name: "生命", value: hero.hp, limit: hero.maxHp, tone: "health" },
          { name: "金币", value: hero.gold, tone: "gold" },
          ...(run.phase === "battle" && !desktop ? [{ name: "能量", value: hero.energy, tone: "energy" as const }] : []),
          { name: "罗盘", value: run.compass },
        ] : []} />
        <div className="exp-status-actions">{statusActions()}</div>
        <div className="exp-status-triggers">
          <button
            className="exp-drawer-trigger"
            aria-expanded={playersOpen}
            onClick={() => setPlayersOpen(true)}
          >
            玩家
          </button>
          <button
            className="exp-drawer-trigger"
            aria-expanded={menuOpen}
            onClick={() => setMenuOpen(true)}
          >
            操作
          </button>
        </div>
      </header>
      <ExpeditionDrawer
        open={playersOpen}
        title="队伍"
        onClose={() => setPlayersOpen(false)}
      >
        <div className="exp-drawer-players">
          {run.combat.heroes.map((h, i) => (
            <button
              key={i}
              onClick={() => {
                setPlayersOpen(false);
                setInspect(i);
              }}
            >
              <AvatarSurface {...avatar} index={i} />
              <span>
                <strong>{snapshot.seats[i]?.name ?? h.name}</strong>
                <small>
                  {h.name} · {h.hp}/{h.maxHp} 生命 · {h.gold} 金币 ·{" "}
                  {h.ready ? "已结束" : h.hp <= 0 ? "倒地" : "行动中"}
                </small>
              </span>
            </button>
          ))}
        </div>
      </ExpeditionDrawer>
      <ExpeditionDrawer
        open={menuOpen}
        title="远征操作"
        onClose={() => setMenuOpen(false)}
      >
        <div className="exp-drawer-actions">{statusActions()}</div>
      </ExpeditionDrawer>
      {DevExpeditionController && !replay && (
        <Suspense fallback={null}>
          <DevExpeditionController
            snapshot={snapshot}
            act={act}
            pending={pending}
            manualActionToken={manualAction.token}
            manualActionVersion={manualAction.version}
          />
        </Suspense>
      )}
      {run.lastNodeResult &&
        dismissedResult !== run.lastNodeResult.sequence && (
          <RelicGainedOverlay
            result={run.lastNodeResult}
            actor={actor}
            onClose={() => setDismissedResult(run.lastNodeResult!.sequence)}
          />
        )}
      {professionOpen && hero && largeScreen && (
        <Panel open title="职业详情" className="exp-class-sheet" overlayClassName="exp-ink-overlay" onOpenChange={setProfessionOpen}>
          <ProfessionDetail profession={hero.profession} />
        </Panel>
      )}
      {professionOpen && hero && !largeScreen && (
        <div className="exp-inline-profession">
          <ProfessionDetail profession={hero.profession} />
        </div>
      )}
      {!soloJourney && !["profession", "battle", "map"].includes(run.phase) &&
        !(run.phase === "tie" && run.votePhase === "map") && (
          <div className="exp-party" data-guide-target="expedition.party">
            {run.combat.heroes.map((h, i) => (
              <div key={i}>
                <AvatarSurface {...avatar} index={i} />
                <button onClick={() => setInspect(i)}>
                  {h.name} · {h.hp}/{h.maxHp} ♥︎ · {h.gold} ◈︎
                </button>
              </div>
            ))}
          </div>
        )}
      {run.phase === "waystation" && (
        <section className="exp-waystation">
          <h3>下一大层 · {chapterAt(run.chapter + 1).name}</h3>
          <p>{chapterAt(run.chapter + 1).rule}</p>
          <div className="exp-station-recovery">
            {run.combat.heroes.map((member, index) => (
              <span key={index}>
                {snapshot.seats[index]?.name ?? member.name} · {member.hp} →{" "}
                {member.hp +
                  Math.ceil(
                    (member.hp > 0 ? member.maxHp - member.hp : member.maxHp) *
                      waystationRecovery,
                  )}{" "}
                ♥︎
              </span>
            ))}
          </div>
          <p className="muted">
            {soloJourney ? "选择一项进阶，继续远征" : "每人选择一项进阶；全员完成后一起出发。"}
          </p>
        </section>
      )}
      {run.phase === "profession" && (
        <div
          className="exp-profession-stage"
          data-compact={professionCompact ? "true" : undefined}
        >
          <div
            className="exp-professions"
            data-guide-target="expedition.profession"
          >
            {heroContent.map((h, i) => {
              const intro = professionIntro(i),
                chosen = run.professions[actor] === i,
                selectable = moves.some(
                  (c) =>
                    c.move.type === "profession" && c.move.profession === i,
                );
              return (
                <button
                  key={h.name}
                  type="button"
                  aria-pressed={chosen}
                  aria-disabled={!selectable}
                  aria-expanded={
                    professionCompact
                      ? professionSheetOpen && previewProfession === i
                      : undefined
                  }
                  aria-controls={
                    professionCompact
                      ? professionSheetOpen
                        ? professionPanelId
                        : undefined
                      : professionPanelId
                  }
                  data-previewed={(journey && previewProfession === i) || undefined}
                  data-selected={chosen}
                  onClick={() => {
                    setProfessionPreview(i);
                    if (professionCompact) setProfessionSheetOpen(true);
                    send({ type: "profession", profession: i });
                  }}
                  onMouseEnter={() => {
                    if (previewProfession !== i) setProfessionPreview(i);
                  }}
                  onFocus={() => {
                    if (previewProfession !== i) setProfessionPreview(i);
                  }}
                >
                  <ProfessionArt profession={i} />
                  <h2>{h.name}</h2>
                  <p className="exp-profession-verb">{intro.verb}</p>
                  <small className="exp-profession-skill">
                    代表技能 · {intro.skillName}
                  </small>
                </button>
              );
            })}
          </div>
          {!professionCompact && (
            <aside
              className="exp-profession-panel"
              aria-label={journey ? "职业详情" : undefined}
              aria-labelledby={journey ? undefined : professionPanelHeadingId}
            >
              {journey ? (
                <div id={professionPanelId}>
                  <ProfessionDetail key={previewProfession} profession={previewProfession}
                    openingBonus={ascension.startMaxHp + (legacy?.startMaxHp ?? 0) + expeditionDifficulties[run.difficulty].compensation.maxHp} />
                </div>
              ) : <ProfessionPreview
                profession={previewProfession}
                panelId={professionPanelId}
                heading="查看职业详细信息"
                headingId={professionPanelHeadingId}
                onPreview={setProfessionPreview}
              />}
            </aside>
          )}
          <ExpeditionDrawer
            open={professionCompact && professionSheetOpen}
            title="查看职业详细信息"
            closeLabel="收起"
            onClose={() => setProfessionSheetOpen(false)}
            className="exp-profession-sheet"
          >
            <ProfessionPreview
              profession={previewProfession}
              panelId={professionPanelId}
              onPreview={setProfessionPreview}
            />
          </ExpeditionDrawer>
        </div>
      )}
      {!soloJourney && ballotPhase(run) && ballotPhase(run) !== "map" && (
        <VoteStatus
          run={run}
          names={snapshot.seats.map((seat) => seat.name)}
          actor={actor}
          avatars={snapshot.seats.map((seat) => seat.avatar ?? "👤")}
        />
      )}
      {!soloJourney && !(desktop && run.combat.heroes.length === 1) && run.lastBallot && !ballotPhase(run) && (
        <details className="exp-vote-result" key={run.lastBallot.sequence}>
          <summary>投票结果 · {run.lastBallot.label}</summary>
          {Object.entries(run.lastBallot.votes).map(([voter, choice]) => (
            <div key={voter}>
              {snapshot.seats[Number(voter)]?.name} ·{" "}
              {run.lastBallot!.options[choice!]}
              {choice === run.lastBallot!.choice ? " · 最终方案" : ""}
            </div>
          ))}
        </details>
      )}
      {(run.phase === "map" ||
        (run.phase === "tie" && run.votePhase === "map")) && (
        <ExpeditionMap
          atlas={atlas}
          run={run}
          actor={actor}
          available={moves.flatMap((c) =>
            c.move.type === "vote" || c.move.type === "tie"
              ? [c.move.choice]
              : [],
          )}
          names={snapshot.seats.map((seat) => seat.name)}
          avatars={snapshot.seats.map((seat) => seat.avatar ?? "👤")}
          pending={pending}
          onVote={vote}
        />
      )}
      {run.phase === "battle" && (
        <>
          <CompanionRoster
            companions={run.companions}
            moves={moves.map((candidate) => candidate.move)}
            send={send}
          />
          <EnemyIntentStrip
            state={run.combat}
            names={snapshot.seats.map((seat) => seat.name)}
          />
          <div className="exp-battle" data-guide-target="expedition.scene">
            <BattleScene
              desktop={desktop}
              forecast={forecast}
              finalTurn={finishing ? battle?.combat : undefined}
              key={`${run.runId}:${run.combat.battleSerial}`}
              markers={run.marks.map((mark) => ({
                target: mark.target,
                label: `${snapshot.seats[mark.actor]?.name}：${mark.kind === "attack" ? "集火" : "保护"}`,
              }))}
              state={run.combat}
              actor={actor}
              names={snapshot.seats.map((seat) => seat.name)}
              onActor={setInspect}
              onTarget={(target) => {
                if (markMode) {
                  send({
                    type: "ping",
                    target,
                    kind: target.side === "enemy" ? "attack" : "protect",
                  });
                  setMarkMode(false);
                  return;
                }
                if (direct && directTargets.some(t => t.side === target.side && t.index === target.index)) {
                  send(direct.move);
                  return;
                }
                const match = targetActions.find(
                  (c) =>
                    "target" in c.move &&
                    c.move.target?.side === target.side &&
                    c.move.target.index === target.index,
                );
                if (match) send(match.move);
              }}
              legalTargets={
                markMode
                  ? moves.flatMap((c) =>
                      c.move.type === "ping" ? [c.move.target] : [],
                    )
                  : directTargets.length ? directTargets : targetActions.flatMap((c) =>
                      "target" in c.move && c.move.target
                        ? [c.move.target]
                        : [],
                    )
              }
              previewTarget={hover}
              onPreview={setHover}
              renderAvatar={(i) => (
                <AvatarSurface {...avatar} index={i} showName={false} />
              )}
            />
          </div>

          {!desktop && preview && (
            <p className="exp-preview" aria-live="polite">
              预计伤害{" "}
              {run.combat.enemies.reduce(
                (sum, e, i) => sum + e.hp - preview.enemies[i].hp,
                0,
              )}{" "}
              · 预计治疗{" "}
              {run.combat.heroes.reduce(
                (sum, h, i) => sum + preview.heroes[i].hp - h.hp,
                0,
              )}{" "}
              · 预计格挡{" "}
              {run.combat.heroes.reduce(
                (sum, h, i) => sum + preview.heroes[i].block - h.block,
                0,
              )}
            </p>
          )}
          {hero && hero.silenced > 0 && (
            <p className="exp-preview" role="status">
              你本轮被封口，不能出牌或使用药水；队友的净化可以提前解除。
            </p>
          )}
          <div className="exp-ally-bar">
            {run.combat.heroes.map((h, i) => (
              <div key={i} data-motion-zone={`expedition.deck-${i}`}>
                <AvatarSurface
                  {...avatar}
                  index={i}
                  effectAnchor={false}
                  isTurn={!h.ready && h.hp > 0}
                />
                <button onClick={() => setInspect(i)}>
                  {snapshot.seats[i]?.name} · {h.name} · {h.hand.length} 手牌
                </button>
                <small>
                  {h.ready ? "已结束" : h.hp <= 0 ? "已倒地" : "行动中"}
                </small>
              </div>
            ))}
          </div>
          <div
            className="exp-table-controls"
            data-guide-target="expedition.actions"
          >
            {!replay && (
              <ExpeditionHint
                text={
                  finishing ? (live.phase === "lost" ? "队伍倒下了" : "战斗胜利") : pending
                    ? "正在确认操作…"
                    : hero?.ready
                      ? "你已结束行动，等待队友"
                      : markMode
                        ? "点击角色发送团队标记"
                        : direct
                          ? "点击确认使用，或按 Enter"
                          : selected
                            ? "点击高亮角色确认目标"
                            : desktop
                              ? "拖牌至目标，或点击选牌，右键查看详情"
                              : `剩余 ${hero?.energy ?? 0} 能量，选择手牌或结束行动`
                }
              />
            )}

            {selected && !pending && (
              <button
                onClick={() => {
                  setSelected(null);
                  setHover(null);
                }}
              >
                取消选择
              </button>
            )}
            {!replay && moves.some((c) => c.move.type === "ping") && (
              <button
                aria-pressed={markMode}
                onClick={() => {
                  setSelected(null);
                  setMarkMode((value) => !value);
                }}
              >
                标记目标
              </button>
            )}
            {direct && (
              <button
                className="primary"
                disabled={pending}
                onClick={() => send(direct.move)}
              >
                确认使用
              </button>
            )}
            {!desktop && turnButtons}
            {hero?.potions.map((id, i) => (
              <button
                key={i}
                title={effectsText(potions[id].effects)}
                disabled={
                  !moves.some(
                    (c) => c.move.type === "potion" && c.move.index === i,
                  )
                }
                aria-pressed={selected === `potion:${i}`}
                onClick={() => setSelected(`potion:${i}`)}
              >
                ⚗︎ {potions[id].name}
              </button>
            ))}
          </div>
          {desktop && hero && (
            <Energy
              value={hero.energy}
              cost={inspected ? definition(inspected).cost : undefined}
              after={forecast?.heroes[actor]?.energy}
            />
          )}
          {desktop && <div className="exp-turn">{turnButtons}</div>}
          {desktop && drag.guide}
          <div
            {...(desktop ? drag.handlers : {})}
            onMouseOver={desktop ? (event) => {
              const card = (event.target as Element).closest<HTMLElement>("[data-card-instance]");
              setPeek(card?.dataset.cardInstance ?? null);
            } : undefined}
            onMouseLeave={desktop ? () => setPeek(null) : undefined}
            className="exp-table-hand"
            style={desktop ? { "--hand-count": hand.length } as React.CSSProperties : undefined}
            data-guide-target="expedition.hand"
            data-room-region="expedition.hand"
            data-motion-zone="expedition.hand"
          >
            {hero?.hand.map((card, index) => (
              <ExpeditionCard
                key={card.id}
                instance={card}
                ink={desktop}
                tilt={desktop ? Math.max(-2, Math.min(2, index - (hand.length - 1) / 2)) : undefined}
                selected={selected === card.id}
                disabled={
                  !moves.some(
                    (c) =>
                      c.move.type === "card" && c.move.instance === card.id,
                  )
                }
                onChoose={() => {
                  setSelected((value) => (value === card.id ? null : card.id));
                  setHover(null);
                  setMarkMode(false);
                }}
              />
            ))}
          </div>
        </>
      )}
      {run.phase === "battle" &&
        run.combat.enemies.some(
          (enemy) => enemy.key === "advanced-shield" && enemy.hp > 0,
        ) && (
          <p className="exp-battle-note" role="status">
            屏障机关存活：每轮开始时，其他敌人获得 {advancedBalance.shield}{" "}
            格挡。击破机关可停止加固。
          </p>
        )}
      {run.phase === "battle" && run.teamContract && (
        <section
          className="exp-team-contract"
          aria-label="协作契约"
          data-status={run.teamContract.status}
        >
          <strong>
            协作契约：
            {
              {
                offered: "可选",
                active: "进行中",
                declined: "本战跳过",
                completed: "已完成",
              }[run.teamContract.status]
            }
          </strong>
          {run.teamContract.status === "active" && (
            <span>
              同轮由不同角色完成攻击与格挡；单人可自行完成，奖励全队{" "}
              {advancedBalance.contract}
              格挡。攻击：
              {run.teamContract.attack
                .map((id) => snapshot.seats[id]?.name)
                .join("、") || "待完成"}
              ；格挡：
              {run.teamContract.defend
                .map((id) => snapshot.seats[id]?.name)
                .join("、") || "待完成"}
            </span>
          )}
          {moves
            .filter((c) => c.move.type === "team-contract")
            .map((c) => (
              <button
                key={c.label}
                disabled={pending}
                onClick={() => send(c.move)}
              >
                {c.label}
              </button>
            ))}
        </section>
      )}
      {moves
        .filter((c) => c.move.type === "compass-supply")
        .map((c) => (
          <button
            key={c.label}
            className="exp-compass-supply"
            disabled={pending}
            onClick={() => send(c.move)}
          >
            {c.label}
          </button>
        ))}
      {run.phase === "reward" && (
        <div
          className="exp-node-content"
          data-guide-target="expedition.rewards"
        >
          <h2>{journey ? "选择一张牌加入牌组" : "选择自己的战利品"}</h2>
          <div className="exp-reward-cards">
            {rewardCards?.map((id, i) => (
              <ExpeditionCard
                key={id}
                ink={journey}
                instance={{ card: id, id: `reward-${i}`, upgradeLevel: 0 }}
                disabled={!moves.some((c) => c.move.type === "reward")}
                onChoose={() => send({ type: "reward", choice: id })}
              />
            ))}
          </div>
        </div>
      )}
      {run.phase === "shop" && hero && (
        <Shop
          ink={journey}
          hero={hero}
          items={run.shop[actor] ?? []}
          moves={moves.map((c) => c.move)}
          send={send}
          removalPrice={Math.ceil(
            cardServices.removalPrice * ascension.shopPrice,
          )}
          onRaid={
            moves.some((candidate) => candidate.move.type === "raid-shop")
              ? () => send({ type: "raid-shop" })
              : undefined
          }
          shopRaidFailed={run.shopRaidFailed}
          progress={{
            nodes: run.stats.nodesVisited,
            battles: run.stats.battlesWon,
            cards: run.stats.cardsPlayed[actor] ?? 0,
          }}
        />
      )}
      {run.phase === "event" && (
        <div className="exp-node-content">
          {journey && <EventScene event={run.event!} />}
          <h2>{storyEvents[run.event!].name}</h2>
          <p>{storyEvents[run.event!].text}</p>
          <div
            className="exp-event-options"
            data-guide-target="expedition.choices"
          >
            {storyEvents[run.event!].choices.map((choice, index) => (
              <button
                key={choice.name}
                aria-pressed={run.votes[actor] === String(index)}
                disabled={
                  !moves.some(
                    (c) =>
                      c.move.type === "vote" && c.move.choice === String(index),
                  )
                }
                onClick={() => vote(String(index))}
              >
                <strong>{choice.name}</strong>
                <span>{eventText(choice.effects)}</span>
              </button>
            ))}
            <button
              disabled={
                !moves.some(
                  (c) => c.move.type === "vote" && c.move.choice === "leave",
                )
              }
              onClick={() => vote("leave")}
            >
              离开，不作改变
            </button>
            {moves.some(
              (c) => c.move.type === "vote" && c.move.choice === "reroll",
            ) && (
              <button
                aria-pressed={run.votes[actor] === "reroll"}
                onClick={() => vote("reroll")}
              >
                全员同意重选奇遇 · 每人 1 幸运筹码
              </button>
            )}
          </div>
          {!soloJourney && <p className="muted">选择对全队生效；支出由每人分别承担。</p>}
        </div>
      )}
      {run.phase === "recruit" && (
        <div className="exp-node-content exp-recruit">
          <h2>旅伴营地</h2>
          <p>选择一名临时 AI 队友，或保留当前阵容。</p>
          <div className="exp-recruit-offers">
            {run.companionOffers.map((offer) => (
              <button
                key={offer.id}
                onClick={() => vote(offer.id)}
                disabled={
                  !moves.some(
                    (candidate) =>
                      candidate.move.type === "vote" &&
                      candidate.move.choice === offer.id,
                  )
                }
              >
                <span>{heroContent[offer.profession].icon}</span>
                <strong>{offer.name}</strong>
                <small>
                  {heroContent[offer.profession].name} ·{" "}
                  {offer.mode === "fragile"
                    ? "阵亡后永久离队"
                    : offer.mode === "limited"
                      ? "仅可出战 1–3 场，阵亡时全队恢复 6 生命"
                      : "每战可复起"}
                </small>
                <p>
                  {offer.deck
                    .map((card) => cards[card]?.name ?? card)
                    .join(" / ")}
                </p>
                <p>
                  {relics[offer.relic].icon} {relics[offer.relic].name}
                </p>
              </button>
            ))}
          </div>
          <button
            className="primary"
            disabled={
              !moves.some(
                (candidate) =>
                  candidate.move.type === "vote" &&
                  candidate.move.choice === "leave",
              )
            }
            onClick={() => vote("leave")}
          >
            不招募，继续前进
          </button>
        </div>
      )}
      {run.phase in optionalNodeText && (
        <div className="exp-node-content exp-encounter">
          <h2>
            {optionalNodeText[run.phase as keyof typeof optionalNodeText].name}
          </h2>
          <p>
            {optionalNodeText[run.phase as keyof typeof optionalNodeText].text}
          </p>
        </div>
      )}
      {run.phase === "treasure" && (
        <div className="exp-relic-choices">
          {run.treasure.map((id) => (
            <button
              key={id}
              onClick={() => vote(id)}
              disabled={!moves.some((c) => c.move.type === "vote")}
            >
              <span>{relics[id].icon}</span>
              <h3>{relics[id].name}</h3>
              <p>{relicText(id)}</p>
            </button>
          ))}
        </div>
      )}
      {run.phase === "holder" && (
        <div className="exp-node-content exp-encounter">
          <h2>把{relics[run.selectedRelic!].name}交给谁？</h2>
        </div>
      )}
      {run.phase === "tie" && run.votePhase !== "map" && (
        <div className="exp-node-content exp-encounter">
          <h2>
            票数相同，请领队{" "}
            {
              snapshot.seats[Math.max(0, run.floor) % run.combat.heroes.length]
                ?.name
            }{" "}
            决定
          </h2>
        </div>
      )}
      {["camp", "recovery"].includes(run.phase) && hero && (
        <RestSite
          ink={journey}
          key={`${run.current}:${run.phase}`}
          hero={hero}
          moves={moves.filter((c) => c.move.type !== "ping").map((c) => c.move)}
          send={send}
          recovery={run.phase === "recovery"}
          recoveryMultiplier={ascension.campHealing * (journey ? legacy?.campHealing ?? 1 : 1)}
        />
      )}
      {!(run.phase === "tie" && run.votePhase === "map") &&
        ![
          "battle",
          "profession",
          "map",
          "treasure",
          "camp",
          "recovery",
          "shop",
          "event",
          "recruit",
        ].includes(run.phase) && (
          <div
            className="exp-node-actions"
            data-guide-target="expedition.choices"
          >
            {choices.map((c, i) => (
              <button
                key={i}
                aria-pressed={
                  "choice" in c.move && run.votes[actor] === c.move.choice
                }
                onClick={() => send(c.move)}
              >
                {c === immediateHeal && hero
                  ? `恢复 ${Math.min(8, hero.maxHp - hero.hp)} 生命`
                  : c.label}
              </button>
            ))}
          </div>
        )}
      {!soloJourney && [
        "reward",
        "shop",
        "camp",
        "event",
        "treasure",
        "holder",
        "recovery",
        "oracle",
        "contract",
        "pawnshop",
        "gamble",
        "library",
        "hunt",
        "rift",
        "recruit",
      ].includes(run.phase) && (
        <small className="exp-progress">
          {waiting}/{run.combat.heroes.length} 人已确认
          {run.votes[actor] !== undefined ? " · 可以在全员确认前改票" : ""}
        </small>
      )}
      {(run.phase === "won" || run.phase === "lost") && (
        <ExpeditionVictory run={run} />
      )}
      <Inventory
        ink={largeScreen}
        hero={inspect !== null ? run.combat.heroes[inspect] : undefined}
        name={inspect !== null ? (snapshot.seats[inspect]?.name ?? "") : ""}
        onClose={() => setInspect(null)}
      />
    </section>
  );
}
