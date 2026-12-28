import { AvatarSurface } from "../AvatarSurface";
import {
  isTransparent,
  suitNames,
  tileType,
  tileName,
} from "../../domain/mahjong/types";
import { MahjongTile } from "./MahjongTile";
import {
  SichuanActions,
  SichuanCenter,
  SichuanFooter,
  SichuanHand,
  SichuanHeading,
  SichuanPanels,
  useSichuanModel,
  type SichuanTableProps,
} from "./SichuanShared";
import { MahjongMotion, usePublicPlay } from "./MahjongMotion";
import "./mahjong.css";

export function SichuanTable2D({
  snapshot,
  act,
  replay,
  onAutoplay,
  toolbar,
  avatar,
  animationRate,
  motion,
}: SichuanTableProps) {
  const model = useSichuanModel({ snapshot, act, replay });
  const play = usePublicPlay(snapshot);
  if (!model) return null;
  const { v, me, phase, turn, riichi, washizu, setInspectSeat } = model;
  const recent = play?.tile;
  const same = (tile: number) =>
    phase === "play" &&
    tile >= 0 &&
    model.selectedTile >= 0 &&
    tileType(tile) === tileType(model.selectedTile);
  const PublicHand = washizu ? "button" : "div";
  const seat = (id: number, position: string) => (
    <section
      className={`scmj-seat scmj-${position}`}
      data-seat={id}
      data-play={play?.actors.includes(id) ? play.type : undefined}
      data-turn={
        (phase === "play" && v.turn === id) ||
        (phase === "response" && !!turn && id === me)
      }
      key={id}
    >
      <div className="scmj-rack">
        <div className="scmj-player">
          {play?.actors.includes(id) && play.type !== "discard" && (
            <span
              className="scmj-call"
              role="status"
              aria-label={snapshot.seats[id].name + play.verb}
            >
              {play.verb}
            </span>
          )}
          <AvatarSurface
            {...avatar}
            index={id}
            isTurn={
              (phase === "play" && v.turn === id) ||
              (phase === "response" && turn && id === me)
            }
          />
          <div>
            <strong>
              {snapshot.seats[id].name}
              {id === v.dealer ? " · 庄" : ""}
            </strong>
            <small data-guide-target="scmj.score" data-guide-player={id}>
              {v.wins.some((w) => w.player === id)
                ? `已胡 · 第${v.wins.findIndex((w) => w.player === id) + 1}家`
                : riichi
                  ? `${v.hands[id].length} 张${v.riichi?.ready[id] ? " · 立直" : ""}`
                  : `${v.hands[id].length} 张 · ${v.lacks[id] < 0 ? "待定缺" : `缺${suitNames[v.lacks[id]]}`}`}{" "}
              · {v.scores[id] > 0 ? "+" : ""}
              {v.scores[id]} 分
            </small>
          </div>
        </div>
        {id !== me && (
          <PublicHand
            className="scmj-hidden-hand"
            data-motion-zone={`scmj.rack.${id}`}
            type={washizu ? "button" : undefined}
            onClick={washizu ? () => setInspectSeat(id) : undefined}
            aria-label={`${snapshot.seats[id].name}的公开手牌`}
          >
            {v.hands[id].map((tile, i) => (
              <span key={tile < 0 ? i : tile}>
                <MahjongTile
                  tile={tile}
                  transparent={washizu && isTransparent(tile)}
                />
              </span>
            ))}
          </PublicHand>
        )}
        <div
          className="scmj-melds"
          data-guide-target={id === me ? "scmj.melds" : undefined}
        >
          {v.melds[id].map((meld, i) => (
            <div
              className="scmj-meld"
              key={i}
              data-guide-target="scmj.meld"
              data-guide-player={id}
              aria-label={
                meld.type === "chi"
                  ? "吃牌"
                  : meld.type === "pong"
                    ? "碰牌"
                    : meld.type === "closed"
                      ? "暗杠"
                      : "杠牌"
              }
            >
              {meld.tiles.map((tile, j) => (
                <span
                  data-same={same(tile) || undefined}
                  data-motion-key={tile >= 0 ? `scmj-tile-${tile}` : undefined}
                  key={j}
                >
                  <MahjongTile
                    tile={tile}
                    transparent={washizu && isTransparent(tile)}
                  />
                </span>
              ))}
            </div>
          ))}
        </div>
      </div>
      <div
        className="scmj-river"
        role="group"
        aria-label={snapshot.seats[id].name + "的牌河"}
        data-guide-target="scmj.river"
        data-guide-player={id}
      >
        {v.rivers[id].map((tile) => (
          <span
            className={`scmj-river-tile ${recent === tile ? "is-last" : ""}`}
            data-same={same(tile) || undefined}
            role="img"
            aria-label={tileName(tile)}
            data-guide-target="scmj.river-tile"
            data-guide-player={id}
            data-motion-key={`scmj-tile-${tile}`}
            key={tile}
          >
            <MahjongTile
              tile={tile}
              transparent={washizu && isTransparent(tile)}
            />
          </span>
        ))}
      </div>
    </section>
  );
  return (
    <section className="scmj-table" data-phase={phase}>
      <SichuanHeading model={model} onAutoplay={onAutoplay} toolbar={toolbar} />
      <div className="scmj-board" data-mode={v.options.mode ?? "sichuan"}>
        {seat((me + 2) % 4, "north")}
        {seat((me + 3) % 4, "west")}
        <svg
          className="scmj-inlay"
          aria-hidden="true"
          viewBox="-200 -200 400 400"
          fill="none"
          stroke="currentColor"
        >
          <circle r="181" strokeWidth=".8" />
          <circle r="175" strokeWidth="2" />
          <circle r="148" />
          {[0, 90, 180, 270].map((angle) => (
            <g key={angle} transform={`rotate(${angle})`}>
              <path d="M-98 -98 Q-68 -134 -36 -140 L-19 -151 L0 -142 L19 -151 L36 -140 Q68 -134 98 -98 M-21 -161 L0 -173 L21 -161 L0 -149Z" />
              <path
                d="M-94 -131 Q-66 -151 -37 -157 L-38 -150 Q-70 -139 -94 -131 M94 -131 Q66 -151 37 -157 L38 -150 Q70 -139 94 -131"
                fill="currentColor"
              />
              <path
                d="M-130 -130 L-104 -118 L-102 -102 L-118 -104 Z M-124 -124 L-106 -106 M-89 -89 L-79 -79"
                strokeWidth="2"
              />
            </g>
          ))}
        </svg>
        <SichuanCenter model={model} recent={play?.summary} />
        <MahjongMotion
          snapshot={snapshot}
          play={play}
          rate={animationRate}
          game={motion}
        />
        {seat((me + 1) % 4, "east")}
        <div className="scmj-own">
          {seat(me, "south")}
          <SichuanActions model={model} />
          <SichuanHand model={model} />
          <SichuanFooter model={model} />
        </div>
      </div>
      <SichuanPanels model={model} />
    </section>
  );
}
