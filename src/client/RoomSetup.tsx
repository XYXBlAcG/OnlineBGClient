import { LibraryArt } from "./lobby/LibraryArt";
import { Emoji } from "./Emoji";
import { GolfDifficultyControl } from "./golf/GolfDifficultyControl";
import { DrawModeControl } from "./drawguess/DrawModeControl";
import { gameSeatMinimum } from "../domain/catalogue";
import { supportsLlmDecisions } from "../domain/companion";
import { PoolOptionsControl } from "./pool/PoolOptionsControl";
import type { CommandRegistry } from "./commands";
import { Shortcut } from "./ui/Shortcut";
import {
  ExpeditionOptionsControl,
  expeditionAiDifficultyNames,
} from "./expedition/ExpeditionOptionsControl";
import { DominionOptionsControl } from "./dominion/DominionOptionsControl";
import { balanceSeats } from "../domain/room-balance";
import { fitSeats } from "../domain/room-seats";
import { GraphwarOptionsControl } from "./graphwar/GraphwarOptionsControl";
import { FlightOptionsControl } from "./flight/FlightOptionsControl";
import { CheckersOptionsControl } from "./checkers/CheckersOptionsControl";
import { MinerOptionsControl } from "./miner/MinerOptionsControl";
import { MahjongOptionsControl } from "./mahjong/MahjongOptionsControl";
import { auxiliaryView } from "./native/contract";
import { useNativeWindow } from "./native/windows";
import { useState, useEffect } from "react";
import { gameCatalogue, gameKinds, type GameKind } from "../domain/catalogue";
import { automaticNames } from "../domain/names";
import {
  configSchema,
  type RoomSetup as Setup,
  type Snapshot,
} from "../domain/protocol";
import { Button, Panel, Select, TextField } from "./ui/Controls";
import { confirmation } from "./confirmation-controller";
import { difficultyNames } from "./game-difficulty";
export function RoomSetup({
  snapshot,
  registry,
  binding = "",
  onApply,
  onError,
  onClose,
  overlayClassName,
  purpose = "game",
  proposedConfig,
  showLlm = true,
}: {
  purpose?: "game" | "enqueue";
  proposedConfig?: Snapshot["config"];
  showLlm?: boolean;
  snapshot: Snapshot;
  registry?: CommandRegistry;
  binding?: string;
  onApply: (setup: Setup) => void;
  onError: (message: string) => void;
  onClose?: () => void;
  overlayClassName?: string;
}) {
  const [open, setOpen] = useState(auxiliaryView === "roomsetup"),
    [draftConfig, updateConfig] = useState(proposedConfig ?? snapshot.config),
    [retain, setRetain] = useState<string[]>(
      snapshot.seats.filter((s) => !s.difficulty && s.name).map((s) => s.id),
    ),
    [members, setMembers] = useState<string[]>(
      snapshot.seats.filter((s) => !s.difficulty && s.name).map((s) => s.id),
    );
  const config = balanceSeats(fitSeats(draftConfig));
  const setConfig = (next: typeof config) =>
    updateConfig(balanceSeats(fitSeats(next)));
  const detached = useNativeWindow(
    "roomsetup",
    open,
    { view: "roomsetup", snapshot },
    (intent) => {
      if (!open || purpose !== "game" || proposedConfig) return;
      if (intent.type === "close") setOpen(false);
      if (intent.type === "setup") {
        onApply(intent.setup);
        setOpen(false);
      }
      if (intent.type === "error") onError(intent.message);
    },
    purpose === "game" && !proposedConfig,
  );
  const openSetup = () => {
    setConfig(structuredClone(proposedConfig ?? snapshot.config));
    const ids = snapshot.seats
      .filter((s) => !s.difficulty && s.name)
      .map((s) => s.id);
    setRetain(ids);
    setMembers(ids);
    setOpen(true);
  };
  useEffect(
    () =>
      registry?.register({
        id: "room.setup",
        title: "更换游戏或开始下一局",
        scope: "global",
        binding,
        enabled: () => snapshot.canManage,
        run: openSetup,
      }),
    [registry, snapshot, binding],
  );
  const changeGame = (
    kind: GameKind,
    expedition = config.expedition,
    mahjong = config.mahjong,
  ) => {
    const g = gameCatalogue[kind],
      total = Math.max(
        gameSeatMinimum(kind, config.drawguess.mode),
        Math.min(config.humans + config.ai.length, g.maxPlayers),
      ),
      humans = g.ai
        ? Math.max(
            ["tq", "scmj"].includes(kind) ? 0 : 1,
            Math.min(config.humans, total),
          )
        : total;
    setConfig({
      ...config,
      kind,
      expedition,
      mahjong,
      humans,
      ai: g.ai
        ? Array.from({ length: total - humans }, (_, i) =>
            config.ai[i]
              ? { ...config.ai[i], balance: undefined }
              : { difficulty: "normal", name: "" },
          )
        : [],
      team: g.team && config.team,
    });
  };
  const game = gameCatalogue[config.kind];
  const switching = purpose !== "enqueue";
  const excess = switching ? Math.max(0, retain.length - config.humans) : 0;
  const vacant = config.humans - retain.length;
  const minSeats = gameSeatMinimum(config.kind, config.drawguess.mode);
  const aiDifficultyNames =
    config.kind === "expedition"
      ? expeditionAiDifficultyNames
      : difficultyNames;
  return (
    <>
      {!auxiliaryView && (
        <Button data-room-action="setup" onClick={openSetup}>
          {purpose === "enqueue"
            ? "添加下一局"
            : proposedConfig
              ? "确认席位并切换"
              : snapshot.finished ? "换游戏" : "更换游戏 / 下一局"}{" "}
          <Shortcut binding={binding} />
        </Button>
      )}
      {!detached && (
        <Panel
          open={open}
          onOpenChange={(value) => {
            setOpen(value);
            if (!value) onClose?.();
          }}
          className="next-room-setup"
          title={switching ? "换游戏与调整席位" : "规划下一局"}
          overlayClassName={overlayClassName}
        >
          <div className="next-room-preview">
            <LibraryArt kind={config.kind} />
            <div>
              <strong>{game.name}</strong>
              <small>{config.humans} 个真人席位{config.ai.length > 0 && `，${config.ai.length} 名 AI`}</small>
            </div>
          </div>
          <label className="setting-row">
            游戏
            <Select
              aria-label="下一局游戏"
              value={config.kind}
              onValueChange={(value) => {
                const next = value as GameKind;
                changeGame(next);
              }}
            >
              {gameKinds.map((kind) => (
                <option key={kind} value={kind}>
                  {gameCatalogue[kind].name}
                </option>
              ))}
            </Select>
          </label>
          <fieldset className="opening-choice" disabled={false}>
            <label className="setting-row">
              真人席位
              <Select
                aria-label="下一局真人席位"
                value={config.humans}
                onValueChange={(value) => {
                  const humans = Number(value),
                    manual = config.ai.filter((entry) => !entry.balance);
                  setConfig({
                    ...config,
                    humans,
                    ai: game.ai
                      ? Array.from(
                          {
                            length: Math.max(
                              minSeats - humans,
                              Math.min(manual.length, game.maxPlayers - humans),
                            ),
                          },
                          (_, i) =>
                            manual[i]
                              ? { ...manual[i], balance: undefined }
                              : { difficulty: "normal", name: "" },
                        )
                      : [],
                  });
                }}
              >
                {Array.from(
                  {
                    length:
                      game.maxPlayers -
                      (["tq", "scmj"].includes(config.kind)
                        ? 0
                        : game.ai
                          ? 1
                          : minSeats) +
                      1,
                  },
                  (_, i) => (
                    <option
                      key={i}
                      value={
                        i +
                        (["tq", "scmj"].includes(config.kind)
                          ? 0
                          : game.ai
                            ? 1
                            : minSeats)
                      }
                    >
                      {i +
                        (["tq", "scmj"].includes(config.kind)
                          ? 0
                          : game.ai
                            ? 1
                            : minSeats)}
                    </option>
                  ),
                )}
              </Select>
            </label>
            {game.ai && (
              <label className="setting-row">
                AI 席位
                <Select
                  aria-label="下一局AI席位"
                  value={config.ai.length}
                  onValueChange={(value) => {
                    const ai: typeof config.ai = Array.from(
                      { length: Number(value) },
                      (_, i) =>
                        config.ai[i]
                          ? { ...config.ai[i], balance: undefined }
                          : { difficulty: "normal", name: "" },
                    );
                    setConfig({
                      ...config,
                      ai,
                      companion: {
                        ...config.companion,
                        aiSeatIndex:
                          config.companion.aiSeatIndex !== null &&
                          config.companion.aiSeatIndex < ai.length
                            ? config.companion.aiSeatIndex
                            : null,
                      },
                    });
                  }}
                >
                  {Array.from(
                    {
                      length:
                        game.maxPlayers -
                        Math.max(config.humans, minSeats) +
                        1,
                    },
                    (_, i) => (
                      <option
                        key={i}
                        value={i + Math.max(0, minSeats - config.humans)}
                      >
                        {i + Math.max(0, minSeats - config.humans)}
                      </option>
                    ),
                  )}
                </Select>
              </label>
            )}
            {switching && members.length > 0 && (
              <section className="next-room-members" aria-label="继续参与的玩家">
                <h3>继续参与的玩家</h3>
                {snapshot.seats.filter((seat) => members.includes(seat.id)).map((seat) => (
                  <label key={seat.id}>
                    <input type="checkbox" checked={retain.includes(seat.id)}
                      disabled={seat.id === snapshot.seats[0].id}
                      onChange={(event) => setRetain(event.target.checked
                        ? [...retain, seat.id]
                        : retain.filter((id) => id !== seat.id))} />
                    <Emoji text={seat.avatar || "😊"} />
                    <span>{seat.name}</span>
                    <small>{retain.includes(seat.id) ? "入座" : "转为旁观"}</small>
                  </label>
                ))}
                <p role="status" data-excess={excess > 0}>
                  {excess ? `还差 ${excess} 个真人席位，请增加席位或取消勾选部分玩家`
                    : vacant > 0 ? `还有 ${vacant} 个真人席位，未勾选的玩家转为旁观`
                    : "未勾选的玩家转为旁观，房间和聊天记录保留"}
                </p>
              </section>
            )}
            {config.ai.some((s) => s.balance) && (
              <p className="muted">
                已自动加入平衡补位 AI，可在席位列表调整名称与难度。
              </p>
            )}
            {config.kind === "graphwar" && (
              <GraphwarOptionsControl
                value={config.graphwar}
                onChange={(graphwar) => setConfig({ ...config, graphwar })}
              />
            )}
            {config.kind === "expedition" && (
              <ExpeditionOptionsControl
                value={config.expedition}
                onChange={(expedition) => setConfig({ ...config, expedition })}
              />
            )}
            {config.kind === "dominion" && (
              <DominionOptionsControl
                value={config.dominion}
                onChange={(dominion) => setConfig({ ...config, dominion })}
              />
            )}
            {config.kind === "scmj" && (
              <MahjongOptionsControl
                value={config.mahjong}
                onChange={(mahjong) => setConfig({ ...config, mahjong })}
              />
            )}
            {config.kind === "fxq" && (
              <FlightOptionsControl
                value={config.flight}
                onChange={(flight) => setConfig({ ...config, flight })}
              />
            )}
            {config.kind === "golf" && <GolfDifficultyControl value={config.golf?.difficulty ?? "standard"} onChange={(difficulty) => setConfig({ ...config, golf: { difficulty } })} />}
            {config.kind === "pool" && (
              <PoolOptionsControl
                value={config.pool}
                onChange={(pool) => setConfig({ ...config, pool })}
              />
            )}
            {config.kind === "drawguess" && (
              <DrawModeControl
                value={config.drawguess.mode}
                drawingSeconds={config.drawguess.drawingSeconds}
                wordSource={config.drawguess.wordSource}
                onChange={(mode) =>
                  setConfig({
                    ...config,
                    drawguess: { ...config.drawguess, mode },
                    humans: Math.max(config.humans, gameSeatMinimum(config.kind, mode)),
                  })
                }
                onDrawingSecondsChange={(drawingSeconds) =>
                  setConfig({ ...config, drawguess: { ...config.drawguess, drawingSeconds } })
                }
                onWordSourceChange={(wordSource) =>
                  setConfig({ ...config, drawguess: { ...config.drawguess, wordSource } })
                }
              />
            )}
            {config.kind === "tq" && (
              <CheckersOptionsControl
                value={config.checkers}
                onChange={(checkers) => setConfig({ ...config, checkers })}
              />
            )}
            {config.kind === "miner" && (
              <MinerOptionsControl
                value={config.miner}
                onChange={(miner) => setConfig({ ...config, miner })}
              />
            )}
            {config.ai.map((ai, i) => (
              <div className="setting-row" key={i}>
                <TextField
                  label={`AI ${i + 1} 名称`}
                  aria-label={`AI ${i + 1} 名称`}
                  maxLength={24}
                  value={ai.name}
                  onChange={(event) =>
                    setConfig({
                      ...config,
                      ai: config.ai.map((entry, index) =>
                        index === i
                          ? { ...entry, name: event.target.value }
                          : entry,
                      ),
                    })
                  }
                />
                <Select
                  aria-label={`AI ${i + 1} 难度`}
                  value={ai.difficulty}
                  onValueChange={(value) =>
                    setConfig({
                      ...config,
                      ai: config.ai.map((entry, index) =>
                        index === i
                          ? {
                              ...entry,
                              difficulty: value as typeof ai.difficulty,
                            }
                          : entry,
                      ),
                    })
                  }
                >
                  {Object.entries(aiDifficultyNames).map(([value, label]) => (
                    <option value={value} key={value}>
                      {label}
                    </option>
                  ))}
                </Select>
                {showLlm && (
                <Select
                  aria-label={`AI ${i + 1} 驱动`}
                  value={
                    supportsLlmDecisions(config.kind) &&
                    snapshot.companion.server
                      ? (ai.driver ?? "search")
                      : "search"
                  }
                  onValueChange={(driver) =>
                    setConfig({
                      ...config,
                      ai: config.ai.map((entry, index) =>
                        index === i
                          ? {
                              ...entry,
                              driver: driver as "search" | "llm",
                            }
                          : entry,
                      ),
                    })
                  }
                >
                  <option value="search">搜索策略</option>
                  <option
                    value="llm"
                    disabled={
                      !supportsLlmDecisions(config.kind) ||
                      !snapshot.companion.server
                    }
                  >
                    LLM 决策（UNO 联机）
                  </option>
                </Select>
                )}
              </div>
            ))}
            {showLlm && config.ai.some((seat) => seat.driver === "llm") && (
              <p className="muted">
                LLM 席位需要先在设置 → 接入 AI 配置模型；失败时回退搜索。
              </p>
            )}
            {showLlm && game.ai && config.ai.length > 0 && (
              <label className="setting-row">
                聊天 AI
                <Select
                  aria-label="聊天 AI 席位"
                  value={config.companion.aiSeatIndex ?? ""}
                  onValueChange={(value) =>
                    setConfig({
                      ...config,
                      companion: {
                        ...config.companion,
                        aiSeatIndex: value === "" ? null : Number(value),
                      },
                    })
                  }
                >
                  <option value="">自动（第一个 AI）</option>
                  {config.ai.map((ai, index) => (
                    <option value={index} key={index}>
                      {ai.name || automaticNames[index] || `AI ${index + 1}`}
                    </option>
                  ))}
                </Select>
              </label>
            )}
            {game.team && (
              <label className="setting-row">
                <span>组队模式</span>
                <input
                  type="checkbox"
                  checked={config.team}
                  disabled={
                    ["uno", "miner"].includes(config.kind) &&
                    ![4, 6].includes(config.humans + config.ai.length)
                  }
                  onChange={(event) =>
                    setConfig({ ...config, team: event.target.checked })
                  }
                />
              </label>
            )}
            {config.kind === "ktd" && (
              <label className="setting-row">
                <span>AI 主动交易</span>
                <input
                  type="checkbox"
                  checked={config.catanTrades}
                  onChange={(event) =>
                    setConfig({ ...config, catanTrades: event.target.checked })
                  }
                />
              </label>
            )}
            <div className="next-room-apply">
            <button
              className="primary-button"
              disabled={excess > 0}
              onClick={async () => {
                const parsed = configSchema.safeParse(config);
                if (!parsed.success) {
                  onError(parsed.error.issues[0].message);
                  return;
                }
                if (purpose !== "enqueue" && retain.length > config.humans) {
                  onError("保留玩家超过真人席位数");
                  return;
                }
                const removed = snapshot.seats
                  .filter(
                    (s) => members.includes(s.id) && !retain.includes(s.id),
                  )
                  .map((s) => s.name);
                const playing =
                  purpose !== "enqueue" &&
                  !!snapshot.state &&
                  !snapshot.finished;
                if (
                  purpose !== "enqueue" &&
                  (playing || removed.length || proposedConfig) &&
                  !(await confirmation.request(
                    [
                      playing ? "当前对局将结束并保存回放。" : "",
                      removed.length ? `转为旁观：${removed.join("、")}。` : "",
                      "确认应用下一局配置？",
                    ].join(""),
                    "应用配置",
                  ))
                )
                  return;
                onApply({
                  config: parsed.data,
                  retain,
                  members,
                  endCurrent: playing,
                });
                setOpen(false);
                onClose?.();
              }}
            >
              {purpose === "enqueue" ? "加入队列"
                : excess ? `还差 ${excess} 个真人席位`
                : config.kind === snapshot.kind ? "应用本局设置" : `切换到${game.name}`}
            </button>
            </div>
          </fieldset>
        </Panel>
      )}
    </>
  );
}
