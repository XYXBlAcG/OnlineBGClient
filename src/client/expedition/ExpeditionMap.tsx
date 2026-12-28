import { ExpeditionHint } from "./ExpeditionHint";
import styles from "./ExpeditionMap.module.css";
import { Emoji } from "../Emoji";
import "./world-art.css";
import { VoteStatus } from "./VoteStatus";
import { ChoiceButton, useConfirmedAction } from "../ui/ConfirmedChoice";
import { useGameCommands } from "../use-game-commands";
import { AtlasTerrain } from "./AtlasTerrain";
import { chapterAt } from "../../domain/expedition/chapters";
import { useEffect, useMemo, useRef, useState } from "react";
import { mapChoices, nodeNames, travelCost } from "../../domain/expedition/map";
import { ballotOption, routeLabel } from "../../domain/expedition/ballot";
import { routeProfiles } from "../../domain/expedition/route-profiles";
import { NodeSymbol } from "./NodeSymbol";
import type { ExpeditionRun } from "../../domain/expedition/adventure-types";
import { MapViewport } from "../MapViewport";
import { routeLayout } from "./map-layout";
import { ascensionProfile } from "../../domain/expedition/ascension";
import { ExpeditionDrawer } from "./ExpeditionDrawer";
import { useMediaQuery, useMobile } from "../use-mobile";

const WIDE_MAP_KEY = "expedition.wide-map";

function storedMapPreference(key: string, fallback = false) {
  try {
    const value = localStorage.getItem(key);
    return value === null ? fallback : value === "1";
  } catch {
    return fallback;
  }
}

export function ExpeditionMap({
  run,
  atlas = false,
  actor = -1,
  available,
  names,
  avatars,
  onVote,
  pending = false,
}: {
  run: ExpeditionRun;
  atlas?: boolean;
  actor?: number;
  available: string[];
  names: string[];
  avatars?: string[];
  onVote: (id: string) => void;
  pending?: boolean;
}) {
  const [selected, select] = useState<string | null>(null);
  const [wideChoice, setWideChoice] = useState(() =>
    storedMapPreference(WIDE_MAP_KEY, atlas),
  );
  const [routeOpen, setRouteOpen] = useState(() =>
    storedMapPreference(
      atlas ? "expedition.atlas-panel" : "expedition.vote-panel",
      atlas,
    ),
  );
  useEffect(() => select(null), [run.current, run.chapter]);
  const mobile = useMobile();
  const landscape = useMediaQuery("(orientation: landscape)");
  const wide = mobile ? landscape : wideChoice;
  const compact = true;
  const solo = atlas && run.combat.heroes.length === 1;
  const route = useRef<HTMLDivElement>(null);
  const label = (text: string) =>
    atlas && wide
      ? text
          .replace("最左侧", "上方")
          .replace("最右侧", "下方")
          .replace("从左", "从上")
      : text;
  useEffect(() => {
    const pane = route.current?.querySelector<HTMLElement>(".map-scroll");
    if (!atlas || !wide || !pane) return;
    const scroll = (e: WheelEvent) => {
      if (
        e.ctrlKey ||
        e.metaKey ||
        e.shiftKey ||
        Math.abs(e.deltaX) >= Math.abs(e.deltaY) ||
        pane.scrollHeight > pane.clientHeight + 1 ||
        pane.scrollWidth <= pane.clientWidth
      )
        return;
      e.preventDefault();
      pane.scrollLeft += e.deltaY * (e.deltaMode === 1 ? 18 : 1);
    };
    pane.addEventListener("wheel", scroll, { passive: false });
    return () => pane.removeEventListener("wheel", scroll);
  }, [atlas, wide]);
  const setPanel = (next: boolean) => {
    setRouteOpen(next);
    try {
      localStorage.setItem(
        atlas ? "expedition.atlas-panel" : "expedition.vote-panel",
        next ? "1" : "0",
      );
    } catch {}
  };
  const nodes = run.map.flat();
  const options = mapChoices(run).filter(
    (node) => run.phase !== "tie" || run.tieChoices.includes(node.id),
  );
  const confirm = useConfirmedAction(run.sequence, pending, (id: string) => {
    if (!available.includes(id) || run.votes[actor] === id) return false;
    onVote(id);
    if (mobile) setPanel(false);
  });
  const [pointed, point] = useState<string | null>(null);
  const chosen = options.find((node) => node.id === selected);
  const focusNode = (atlas && options.find(node => node.id === pointed)) || chosen;
  const trace = (id: string) => atlas ? {
    onMouseEnter: () => point(id),
    onMouseLeave: () => point(null),
    onFocus: () => point(id),
    onBlur: () => point(null),
  } : {};
  useEffect(() => {
    if (!atlas || !selected) return;
    const pane = route.current?.querySelector<HTMLElement>(".map-scroll");
    const target = pane?.querySelector<HTMLElement>('[data-preview="true"]');
    if (!pane || !target) return;
    const view = pane.getBoundingClientRect();
    const box = target.getBoundingClientRect();
    if (
      box.left < view.left ||
      box.right > view.right ||
      box.top < view.top ||
      box.bottom > view.bottom
    ) {
      pane.scrollBy({
        left: box.left + box.width / 2 - view.left - view.width / 2,
        top: box.top + box.height / 2 - view.top - view.height / 2,
        behavior: matchMedia("(prefers-reduced-motion: reduce)").matches
          ? "instant"
          : "smooth",
      });
    }
  }, [atlas, selected]);
  const leader = Math.max(0, run.floor) % run.combat.heroes.length;
  useGameCommands([
    ...Array.from({ length: 9 }, (_, index) => ({
      id: `expedition.route-${index + 1}`,
      title: `选择第 ${index + 1} 条路线`,
      scope: "expedition",
      binding: String(index + 1),
      enabled: () => !pending && !!options[index],
      run: () => {
        if (options[index]) select(options[index].id);
      },
    })),
    {
      id: "expedition.vote-route",
      title: "投票所选路线",
      scope: "expedition",
      binding: "Enter",
      enabled: () =>
        !!chosen &&
        available.includes(chosen.id) &&
        run.votes[actor] !== chosen.id &&
        !pending,
      run: () => {
        if (chosen) confirm(chosen.id);
      },
    },
  ]);
  const layout = routeLayout(run.map, wide ? "landscape" : "portrait");
  const readingSize = useMemo(
    () =>
      wide
        ? {
            width: Math.min(layout.width, 784),
            height: atlas ? layout.height : Math.min(layout.height, 480),
          }
        : undefined,
    [wide, atlas, layout.width, layout.height],
  );
  const { points } = layout,
    routeCost = 1 + ascensionProfile(run.ascension).extraRouteCost;
  const toggleWide = () => {
    const next = !wideChoice;
    setWideChoice(next);
    try {
      localStorage.setItem(WIDE_MAP_KEY, next ? "1" : "0");
    } catch {}
  };
  const routePanel = (
    <>
      {!solo && (
        <VoteStatus run={run} names={names} actor={actor} avatars={avatars} />
      )}
      <strong>
        {run.phase === "tie"
          ? `平票 · 由${names[leader] || `玩家 ${leader + 1}`}领队裁决`
          : atlas ? "路线去向" : "选择路线"}
      </strong>
      {!atlas && <div className="exp-route-legend" aria-label="路线图例">
        <span data-kind="shortcut">捷径 · {routeCost} 罗盘</span>
        <span data-kind="backward">回溯 · {routeCost} 罗盘</span>
      </div>}
      <div className="exp-route-options">
        {options.map((node) => {
          const option = ballotOption(run, "map", node.id);
          const trip = travelCost(run, node);
          const next = nodes.filter(n => node.next.includes(n.id));
          const duplicate = options.some(n => n.id !== node.id && n.kind === node.kind);
          return (
            <ChoiceButton
              {...trace(node.id)}
              key={node.id}
              value={node.id}
              selected={selected === node.id}
              onChoose={select}
              onConfirm={available.includes(node.id) ? confirm : undefined}
              disabled={pending}
            >
              <NodeSymbol kind={node.kind} />
              <span>
                {atlas ? <>
                  <strong>{duplicate ? label(option.label) : nodeNames[node.kind]}</strong>
                  {trip.visited && <small>已探索，仅可通行</small>}
                  {trip.cost > 0 && <small>{trip.backward ? "回溯" : trip.shortcut ? "捷径" : "进入"}需 {trip.cost} 罗盘</small>}
                  {next.length > 0 && <small>可达 {[...new Set(next.map(n => nodeNames[n.kind]))].join("、")}</small>}
                </> : <strong>{label(option.label)}</strong>}
              </span>
            </ChoiceButton>
          );
        })}
      </div>
      {atlas && chosen?.route && (
        <p className="exp-trail-note">{routeProfiles[chosen.route].summary}</p>
      )}
      {chosen && available.includes(chosen.id) && (
        <button
          className="primary"
          disabled={pending || run.votes[actor] === chosen.id}
          onClick={() => confirm(chosen.id)}
        >
          {run.votes[actor] === chosen.id
            ? "已投票"
            : solo || run.phase === "tie"
              ? "确认前往"
              : "投票"}
        </button>
      )}
      {atlas && <details className="exp-trail-note"><summary>章节规则</summary>{chapterAt(run.chapter).rule}</details>}
    </>
  );
  return (
    <div
      className={`exp-route exp-biome-${run.chapter ?? 0}`}
      ref={route}
      data-guide-target="expedition.map"
      data-compact={compact}
      data-wide={wide}
    >
      <div className="exp-route-toolbar">
        <button
          className="exp-drawer-trigger"
          aria-expanded={routeOpen}
          onClick={() => setPanel(!routeOpen)}
        >
          {atlas
            ? routeOpen
              ? "收起路线"
              : "展开路线"
            : routeOpen
              ? "关闭投票面板"
              : "投票面板"}
        </button>
        <span className="exp-route-toolbar-choice">
          {chosen
            ? label(ballotOption(run, "map", chosen.id).label)
            : run.phase === "tie"
              ? `等待领队${names[leader] ? `（${names[leader]}）` : ""}在地图裁决`
              : atlas
                ? `共 ${run.map.length} 站 · 单击预览路线，双击或按 Enter ${solo ? "前往" : "投票"}`
                : `第 ${Math.max(1, run.floor + 1)} 站`}
        </span>
        {(!atlas || !routeOpen) && chosen && available.includes(chosen.id) && (
          <button
            className="primary"
            disabled={pending || run.votes[actor] === chosen.id}
            onClick={() => confirm(chosen.id)}
          >
            {pending
              ? "正在提交…"
              : run.votes[actor] === chosen.id
                ? "已投票"
                : solo || run.phase === "tie"
                  ? "确认前往"
                  : "投票"}
          </button>
        )}
        {!mobile && (
          <button className="exp-drawer-trigger" onClick={toggleWide}>
            {wide ? "竖屏地图" : "横屏地图"}
          </button>
        )}
      </div>

      <div className={styles.body}>
        <MapViewport
          key={wide ? "landscape" : "portrait"}
          naturalSize={layout}
          initialZoom={wide ? 1 : 0.85}
          fitWidthOnMount={!wide}
          readingSize={readingSize}
          compact={compact}
          focusLabel="当前位置"
          focusTarget={`[data-route-node="${run.current ?? run.map[0][0].id}"]`}
        >
          <div className="exp-route-canvas">
            <svg
              viewBox={`0 0 ${layout.width} ${layout.height}`}
              aria-label="秘塔路线图"
              className="exp-route-svg"
            >
              <defs>
                <marker
                  id="exp-route-shortcut-arrow"
                  markerWidth="6"
                  markerHeight="6"
                  refX="4.5"
                  refY="3"
                  orient="auto"
                >
                  <path d="M0,0 L6,3 L0,6 Z" fill="var(--exp-blue)" />
                </marker>
                <marker
                  id="exp-route-backward-arrow"
                  markerWidth="6"
                  markerHeight="6"
                  refX="4.5"
                  refY="3"
                  orient="auto"
                >
                  <path d="M0,0 L6,3 L0,6 Z" fill="var(--exp-red)" />
                </marker>
              </defs>
              {atlas && <AtlasTerrain biome={chapterAt(run.chapter).biome} />}
              <g className="exp-route-links" fill="none">
                {layout.links.map((link) => (
                  <path
                    key={`${link.from}:${link.to}`}
                    data-visited={
                      atlas
                        ? run.path.some(
                            (id, i) =>
                              id === link.from && run.path[i + 1] === link.to,
                          )
                        : run.path.includes(link.from) &&
                          run.path.includes(link.to)
                    }
                    data-reachable={link.from === run.current}
                    data-shortcut={link.shortcut}
                    data-backward={link.backward}
                    data-route-kind={
                      link.backward
                        ? "backward"
                        : link.shortcut
                          ? "shortcut"
                          : "normal"
                    }
                    data-focus={
                      focusNode
                        ? (link.from === run.current &&
                            link.to === focusNode.id) ||
                          link.from === focusNode.id
                          ? "active"
                          : "muted"
                        : undefined
                    }
                    markerEnd={
                      link.backward
                        ? "url(#exp-route-backward-arrow)"
                        : link.shortcut
                          ? "url(#exp-route-shortcut-arrow)"
                          : undefined
                    }
                    d={link.path}
                  />
                ))}
              </g>
              {run.map.map((_, floor) => (
                <text
                  key={floor}
                  x={layout.floorLabels[floor].x}
                  y={layout.floorLabels[floor].y}
                  textAnchor={wide ? "middle" : "start"}
                  className="exp-route-floor"
                >
                  {floor + 1}
                </text>
              ))}
            </svg>
            <div className="exp-route-nodes">
              {nodes.map((node) => {
                const point = points.get(node.id)!,
                  voterIds = Object.entries(run.votes)
                    .filter(([, id]) => id === node.id)
                    .map(([actor]) => Number(actor)),
                  voters = voterIds.map((index) => names[index]);
                return (
                  <ChoiceButton
                    {...trace(node.id)}
                    value={node.id}
                    selected={selected === node.id}
                    onChoose={select}
                    onConfirm={
                      available.includes(node.id) ? confirm : undefined
                    }
                    key={node.id}
                    style={{
                      fontSize:
                        "calc(var(--font-size-control) * var(--map-zoom, 1))",
                      left: `${(point.x / layout.width) * 100}%`,
                      top: `${(point.y / layout.height) * 100}%`,
                      width: `${(layout.nodeWidth / layout.width) * 100}%`,
                      height: `${(layout.nodeHeight / layout.height) * 100}%`,
                    }}
                    className="exp-route-node"
                    data-control="custom"
                    data-kind={node.kind}
                    data-route-node={node.id}
                    data-my-vote={run.votes[actor] === node.id}
                    data-current={node.id === run.current}
                    data-available={available.includes(node.id)}
                    data-visited={run.path.includes(node.id)}
                    data-route={node.route}
                    data-traced={atlas && focusNode?.id === node.id || undefined}
                    data-preview={selected === node.id}
                    disabled={
                      pending ||
                      !options.some((option) => option.id === node.id)
                    }
                    aria-label={` ${label(routeLabel(run.map, node))}${voters.length ? `，${voters.join("、")}已投票` : ""}`}
                  >
                    <NodeSymbol kind={node.kind} />
                    <span>{nodeNames[node.kind]}</span>
                    {voters.length > 0 && (
                      <span className={styles.voters} title={voters.join("、")}>
                        {voterIds.slice(0, 2).map((index) => (
                          <span
                            key={index}
                            aria-label={`${names[index]}已投票`}
                          >
                            <Emoji text={avatars?.[index] ?? "👤"} />
                          </span>
                        ))}
                        {voters.length > 2 && (
                          <small>+{voters.length - 2}</small>
                        )}
                        <small>
                          {voters.length} 票
                          {run.votes[actor] === node.id ? " · 我" : ""}
                        </small>
                      </span>
                    )}
                  </ChoiceButton>
                );
              })}
            </div>
          </div>
        </MapViewport>
        {routeOpen && !mobile && (
          <aside className={`exp-route-choice ${styles.panel}`}>
            {routePanel}
          </aside>
        )}
      </div>
      {!atlas && (
        <ExpeditionHint
          text={
            pending
              ? "正在提交投票…"
              : mobile
                ? "点选节点，再点投票；可拖动或缩放地图"
                : "单击选择，双击投票；也可选中后按 Enter"
          }
        />
      )}
      <ExpeditionDrawer
        open={routeOpen && mobile}
        title={run.phase === "tie" ? "裁决路线" : "选择路线"}
        onClose={() => setPanel(false)}
      >
        <div className="exp-route-drawer">{routePanel}</div>
      </ExpeditionDrawer>
    </div>
  );
}
