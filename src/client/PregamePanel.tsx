import type { ReactNode } from "react";
import { roomArt } from "./lobby/RoomArt";
import { LibraryArt } from "./lobby/LibraryArt";
import { RoomReplies } from "./RoomReplies";
import { Emoji } from "./Emoji";
import { supportsLlmDecisions } from "../domain/companion";
import { arcadeLibraryEntry } from "../domain/arcade/campaign";
import { gameCatalogue } from "../domain/catalogue";
import type { SeatConfig, Snapshot } from "../domain/protocol";
import { expeditionAiDifficultyNames } from "./expedition/ExpeditionOptionsControl";
import { difficultyNames } from "./game-difficulty";
import { roomReadiness, seatStatus } from "./room-readiness";
import { Select, Switch } from "./ui/Controls";
import { DrawWordPreview } from "./drawguess/DrawWordPreview";
import { CheckIcon, CopyIcon } from "./ui/icons";

export function PregamePanel({
  snapshot,
  starting,
  onReady,
  onInvite,
  onCopyInvite,
  onReply,
  setup,
  inviteCopied,
  onStart,
  onSeatChange,
  onChatAiSeatChange,
  onChatEnabledChange,
  onOpenAiSettings,
  onOpenWordLibrary,
  showLlm = true,
  local = false,
  desktop = false,
}: {
  snapshot: Snapshot;
  starting: boolean;
  onReady: () => void;
  onInvite?: () => void;
  onCopyInvite?: () => void;
  onReply?: (text: string) => void;
  setup?: ReactNode;
  inviteCopied?: boolean;
  onStart: () => void;
  onSeatChange: (index: number, config: SeatConfig) => void;
  onChatAiSeatChange?: (index: number | null) => void;
  onChatEnabledChange?: (enabled: boolean) => void;
  onOpenAiSettings?: () => void;
  onOpenWordLibrary?: () => void;
  showLlm?: boolean;
  local?: boolean;
  desktop?: boolean;
}) {
  const spectators =
    snapshot.spectators?.filter((member) => member.online) ?? [];
  const watching = snapshot.actor <= -2;
  const game = gameCatalogue[snapshot.kind],
    readiness = roomReadiness(snapshot.seats),
    aiNames =
      snapshot.kind === "expedition"
        ? expeditionAiDifficultyNames
        : difficultyNames,
    readyCount = snapshot.seats.filter(
      (seat) => seatStatus(seat) === "ready",
    ).length,
    currentSeat =
      snapshot.actor >= 0 ? snapshot.seats[snapshot.actor] : undefined;
  const campaign = desktop && snapshot.config.arcade;
  const title = campaign ? arcadeLibraryEntry.name : game.name;
  const solo =
    local &&
    !snapshot.finished &&
    !!currentSeat &&
    currentSeat.ready &&
    snapshot.seats.length > 1 &&
    snapshot.seats.every(
      (seat) => !!seat.difficulty || (seat === currentSeat && !seat.difficulty),
    );
  return (
    <section
      className="pregame-panel"
      aria-label={`${title}准备界面`}
      data-ready={readiness.canStart}
      data-desktop={desktop || undefined}
    >
      {snapshot.resumeRoles && (
        <div className="resume-roles">
          <h3>确认远征角色后继续</h3>
          {snapshot.resumeRoles.map((role, index) => (
            <p key={index}>
              {snapshot.seats[index].name || `等待席位 ${index + 1}`} ·{" "}
              {role.profession}（原玩家：{role.name}）
            </p>
          ))}
          <p className="muted">
            确认本人接管的角色后准备，房主点开始对局继续原进度。
          </p>
        </div>
      )}
      <header
        className="pregame-header"
        data-room-art={campaign ? undefined : roomArt(snapshot.kind)}
      >
        <LibraryArt kind={campaign ? "arcade" : snapshot.kind} />
        <div>
          <small>
            {solo
              ? "本地单人"
              : watching
                ? "旁观席"
                : snapshot.config.humans === 0
                  ? "AI 性能测试"
                  : snapshot.actor === -1
                    ? "托管房间"
                    : snapshot.finished
                      ? "本局已结束"
                      : "等待开局"}{" "}
            · {snapshot.room}
          </small>
          <h2>{title}</h2>
          {!solo && (!desktop || watching) && (
            <p>
              {watching
                ? "你正在旁观，不占玩家席位"
                : currentSeat && !currentSeat.ready
                  ? "确认席位后准备"
                  : snapshot.canManage
                    ? readiness.canStart
                      ? "可以开始对局了"
                      : "等待其他玩家就绪"
                    : "你已准备，等待房主开始"}
            </p>
          )}
        </div>
      </header>
      {(!solo || onInvite) && (
        <div className="pregame-brief">
          {!solo && (
            <div
              className="pregame-progress"
              aria-label={`${readyCount} 个席位已就绪`}
            >
              <strong>
                {readyCount}/{snapshot.seats.length}
              </strong>{" "}
              就绪
              {desktop && (
                <span className="seat-progress" aria-hidden="true">
                  {snapshot.seats.map((seat) => (
                    <i key={seat.id} data-status={seatStatus(seat)} />
                  ))}
                </span>
              )}
            </div>
          )}
          {onInvite && (
            <div className="pregame-invite">
              {onCopyInvite && (
                <button
                  className="pregame-copy-button"
                  onClick={onCopyInvite}
                  aria-label={inviteCopied ? "已复制邀请" : "复制邀请"}
                  title={inviteCopied ? "已复制邀请" : "复制邀请"}
                  aria-live="polite"
                  data-copied={inviteCopied ? "true" : undefined}
                >
                  {inviteCopied ? (
                    <CheckIcon size={17} />
                  ) : (
                    <CopyIcon size={17} />
                  )}
                </button>
              )}
              <button
                onClick={onInvite}
                className={readiness.canStart ? "" : "primary-button"}
              >
                邀请好友
              </button>
            </div>
          )}
        </div>
      )}
      {snapshot.kind === "drawguess" &&
        snapshot.config.drawguess.mode === "classic" &&
        snapshot.canManage && (
          <div className="pregame-word-library">
            <DrawWordPreview />
            {onOpenWordLibrary && (
              <button type="button" onClick={onOpenWordLibrary}>
                管理词库
              </button>
            )}
          </div>
        )}
      {showLlm && snapshot.canManage && (
        <div className="pregame-ai-controls">
          <span>
            {snapshot.companion.configured ? "AI 模型已接入" : "AI 模型未接入"}
          </span>
          {snapshot.seats.some((seat) => seat.difficulty) &&
            onChatAiSeatChange && (
              <label>
                聊天 AI
                <Select
                  aria-label="聊天 AI 席位"
                  value={snapshot.config.companion.aiSeatIndex ?? ""}
                  onValueChange={(value) =>
                    onChatAiSeatChange(value === "" ? null : Number(value))
                  }
                >
                  <option value="">自动（第一个 AI）</option>
                  {snapshot.seats
                    .filter((seat) => seat.difficulty)
                    .map((seat, index) => (
                      <option value={index} key={seat.id}>
                        {seat.name}
                      </option>
                    ))}
                </Select>
              </label>
            )}
          {onChatEnabledChange && (
            <Switch
              label="启用 AI 聊天"
              checked={snapshot.companion.enabled}
              disabled={!snapshot.companion.available}
              onCheckedChange={onChatEnabledChange}
            />
          )}
          {onOpenAiSettings && (
            <button type="button" onClick={onOpenAiSettings}>
              接入 / 测试 AI
            </button>
          )}
        </div>
      )}
      <div className="pregame-seats">
        {snapshot.seats.map((seat, index) => {
          const status = seatStatus(seat);
          const adjustable =
            snapshot.canManage &&
            index > 0 &&
            game.ai &&
            (seat.difficulty || status === "empty");
          const self = index === snapshot.actor;
          return (
            <article
              className="pregame-seat-card"
              key={seat.id}
              data-status={status}
              data-self={self}
            >
              <div className="pregame-seat-index">
                <span>
                  {index + 1} 号
                  {seat.team !== undefined && ` · ${seat.team + 1} 队`}
                </span>
                {index === 0 && !seat.difficulty && status !== "empty" && (
                  <span>{snapshot.host ? "管理" : "房主"}</span>
                )}
              </div>
              <span className="pregame-avatar" aria-hidden="true">
                {desktop && status === "ready" && !solo && (
                  <span className="seat-ready-mark">
                    <CheckIcon size={14} />
                  </span>
                )}
                {status === "empty" ? (
                  <svg
                    viewBox="0 0 32 32"
                    width="28"
                    height="28"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                  >
                    <circle cx="16" cy="10" r="5" />
                    <path d="M6 27v-2a10 8 0 0 1 20 0v2" />
                  </svg>
                ) : (
                  <Emoji
                    text={seat.avatar || (seat.difficulty ? "🤖" : "😊")}
                  />
                )}
              </span>
              <div className="pregame-seat-copy">
                {desktop && status === "empty" && onInvite ? (
                  <button
                    type="button"
                    className="seat-invite"
                    onClick={onInvite}
                    aria-label={`邀请好友入座（空位 ${index + 1}）`}
                  >
                    邀请入座
                  </button>
                ) : (
                  <strong title={seat.name}>{seat.name || "等待加入"}</strong>
                )}
                {self && <b>你</b>}
              </div>
              {!adjustable && (
                <small>
                  {solo && self
                    ? "真人"
                    : status === "empty"
                      ? "真人席位"
                      : status === "offline"
                        ? "离线 · 保留席位"
                        : status === "waiting"
                          ? "未准备"
                          : seat.difficulty
                            ? `${aiNames[seat.difficulty]} AI`
                            : "已准备"}
                </small>
              )}
              {adjustable && (
                <div className="pregame-seat-controls">
                  <Select
                    aria-label={`席位 ${index + 1} 类型`}
                    value={seat.difficulty || "human"}
                    onValueChange={(value) =>
                      onSeatChange(
                        index,
                        value === "human"
                          ? { type: "human" }
                          : {
                              type: "ai",
                              difficulty: value as keyof typeof aiNames,
                              name: "",
                            },
                      )
                    }
                  >
                    <option value="human">真人</option>
                    {Object.entries(aiNames).map(([value, label]) => (
                      <option value={value} key={value}>
                        {label} AI
                      </option>
                    ))}
                  </Select>
                  {showLlm && seat.difficulty && (
                    <Select
                      aria-label={`席位 ${index + 1} AI 驱动`}
                      value={
                        supportsLlmDecisions(snapshot.kind) &&
                        snapshot.companion.server
                          ? (seat.driver ?? "search")
                          : "search"
                      }
                      onValueChange={(driver) =>
                        onSeatChange(index, {
                          type: "ai",
                          difficulty: seat.difficulty as keyof typeof aiNames,
                          name: seat.name,
                          driver: driver as "search" | "llm",
                        })
                      }
                    >
                      <option value="search">搜索</option>
                      <option
                        value="llm"
                        disabled={
                          !supportsLlmDecisions(snapshot.kind) ||
                          !snapshot.companion.server
                        }
                      >
                        LLM（UNO 联机）
                      </option>
                    </Select>
                  )}
                </div>
              )}
            </article>
          );
        })}
      </div>
      {spectators.length > 0 && (
        <div className="pregame-watching">
          旁观中 · {spectators.map((member) => member.name).join("、")}
        </div>
      )}
      {onReply && (
        <RoomReplies desktop={desktop} snapshot={snapshot} onText={onReply} />
      )}
      <footer className="pregame-actions" data-solo={solo ? "true" : undefined}>
        {!solo && (
          <strong role="status">
            {currentSeat && !currentSeat.ready
              ? desktop
                ? "确认席位后准备"
                : "你还未准备"
              : desktop && readiness.canStart
                ? snapshot.canManage
                  ? "可以开始对局了"
                  : "等待房主开始对局"
                : readiness.message}
          </strong>
        )}
        <div className="room-ready-actions">
          {setup}
          {!solo && snapshot.actor >= 0 && (
            <button
              className={currentSeat?.ready ? "" : "primary-button"}
              onClick={onReady}
            >
              {currentSeat?.ready ? "取消准备" : "准备"}
            </button>
          )}
          {snapshot.canManage && !snapshot.playing && (
            <button
              disabled={!readiness.canStart || starting}
              aria-busy={starting}
              className={`primary-button ${starting ? "operation-working" : ""}`}
              onClick={onStart}
            >
              {starting ? "正在开始…" : "开始对局"}
            </button>
          )}
        </div>
      </footer>
    </section>
  );
}
