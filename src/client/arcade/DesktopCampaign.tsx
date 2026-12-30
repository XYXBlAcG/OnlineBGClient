import { useState, useEffect, useRef } from "react";
import {
  arcadeCampCost,
  arcadeCollectionSize,
  arcadeCollections,
  arcadeMaxLives,
  arcadeStageCount,
  arcadeStreak,
  canHealArcadeCamp,
  defaultArcadeSettings,
  type ArcadeReward,
} from "../../domain/arcade/campaign";
import { gameCatalogue } from "../../domain/catalogue";
import type {
  ArcadeSnapshot,
  ArcadeAction,
  Snapshot,
} from "../../domain/protocol";
import { LibraryArt } from "../lobby/LibraryArt";
import { Button } from "../ui/Controls";
import { CheckIcon } from "../ui/icons";
import { challengeGoal, deadlineGoal } from "./goals";
import "./desktop-campaign.css";

const awards: Record<ArcadeReward, [string, string, string]> = {
  supply: ["补给", "恢复 1 格生命", "M8 3h8v5h5v8h-5v5H8v-5H3V8h5z"],
  shield: [
    "护符",
    "抵消 1 格生命损失",
    "M12 2 21 6v5q0 7-9 11-9-4-9-11V6zM8 11l3 3 5-5",
  ],
  scout: [
    "探路",
    "下一关多一条路线",
    "M12 21V10M12 13 4 5m0 6V5h6m2 8 8-8m-6 0h6v6",
  ],
  overtime: [
    "怀表",
    "下一关增加 20 秒",
    "M20 14a8 8 0 1 1-16 0 8 8 0 0 1 16 0M12 6V2m-3 0h6m-3 8v4l3 2",
  ],
  reroute: [
    "路书",
    "可重抽一次路线",
    "M2 5l7-3 6 3 7-3v17l-7 3-6-3-7 3zM9 2v17m6-14v17",
  ],
};
function Mark({ path }: { path: string }) {
  return (
    <svg
      width="26"
      height="26"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={path} />
    </svg>
  );
}
type Option = ArcadeSnapshot["options"][number];
function shields(a: ArcadeSnapshot) {
  return a.relics.filter((r) => r === "shield").length;
}
function limit(c: Option, a: ArcadeSnapshot) {
  const settings = a.settings ?? defaultArcadeSettings;
  return [
    settings.countdown && c.durationMs && `${c.durationMs / 1000} 秒`,
    settings.actionLimit && c.actionLimit && `${c.actionLimit} 次行动`,
  ]
    .filter(Boolean)
    .join(" 或 ");
}
function merits(c: Option, a: ArcadeSnapshot) {
  const loss = c.relief ? 0 : c.contract ? 2 : 1;
  const blocked = Math.min(loss, shields(a));
  const damage = loss - blocked;
  return (
    <span className="trip-stakes">
      <span>
        达标 +{c.contract ? 3 : 1} 印记{c.risky && !c.boss ? "，可选护符" : ""}
      </span>
      <span data-danger={!c.relief && (damage >= a.lives || c.contract)}>
        {c.boss
          ? "未达标则远征失败"
          : c.relief
            ? "援护生效，失败免扣生命"
            : `失败${blocked ? `消耗 ${blocked} 护符` : ""}${damage ? `${blocked ? "，" : ""}扣 ${damage} 生命` : ""}${damage >= a.lives ? "，远征结束" : ""}`}
      </span>
    </span>
  );
}
export function CampaignBar({
  arcade: a,
  paused,
  seconds,
  onRetreat,
}: {
  arcade: ArcadeSnapshot;
  paused: boolean;
  seconds?: number;
  onRetreat?: () => void;
}) {
  const current = a.phase === "playing" ? a.current : null;
  const streak = arcadeStreak(a.results);
  const previous = useRef(a);
  const [change, showChange] = useState("");
  useEffect(() => {
    const before = previous.current;
    previous.current = a;
    if (
      before.phase === a.phase &&
      before.id === a.id &&
      before.stage === a.stage
    ) {
      if (a.phase === "reward" && a.lives > before.lives)
        showChange(`营地补给，生命 +${a.lives - before.lives}`);
      return;
    }
    if (
      before.id !== a.id ||
      before.phase !== "playing" ||
      before.stage !== a.stage
    ) {
      showChange("");
      return;
    }
    const delta = (what: string, n: number) =>
      n ? `${what} ${n > 0 ? "+" : ""}${n}` : "";
    showChange(
      [
        delta("生命", a.lives - before.lives),
        delta("护符", shields(a) - shields(before)),
      ]
        .filter(Boolean)
        .join("，"),
    );
  }, [a]);
  return (
    <div className="arcade-progress trip-bar" aria-label="远征状态">
      <strong>
        第 {a.stage + 1} / {arcadeStageCount} 关
      </strong>
      {current && (
        <span className="trip-mini" aria-hidden="true">
          {Array.from({ length: arcadeStageCount }, (_, i) => (
            <i
              key={i}
              data-stop={
                a.results[i]
                  ? a.results[i].won
                    ? "win"
                    : "loss"
                  : i === a.stage
                    ? "now"
                    : "later"
              }
            />
          ))}
        </span>
      )}
      {current && (
        <b key={current.id} className="trip-live">
          {challengeGoal(current)}
          {limit(current, a) && deadlineGoal(current)
            ? `，${deadlineGoal(current)}`
            : ""}
        </b>
      )}
      <span
        className="trip-life"
        aria-label={`团队生命 ${a.lives} / ${arcadeMaxLives}`}
      >
        生命{" "}
        {Array.from({ length: arcadeMaxLives }, (_, i) => (
          <span key={i} aria-hidden="true" data-full={i < a.lives}>
            ♥
          </span>
        ))}
      </span>
      {change && (
        <b
          className="trip-change"
          data-loss={change.includes("-")}
          role="status"
        >
          {change}
        </b>
      )}
      <span>
        印记 <b>{a.medals ?? 0}</b>
      </span>
      {shields(a) > 0 && (
        <span>
          护符 <b>{shields(a)}</b>
        </span>
      )}
      {streak >= 2 && <span>{streak} 连胜</span>}
      {a.actionsLeft !== undefined && <span>剩余 {a.actionsLeft} 次行动</span>}
      {(paused || seconds !== undefined) && (
        <b className="trip-time" data-urgent={!paused && Number(seconds) <= 10}>
          {paused
            ? "已暂停"
            : `${a.phase === "route" ? "投票" : a.phase === "reward" ? "准备" : "挑战"}剩余 ${seconds} 秒`}
        </b>
      )}
      {onRetreat && <Button onClick={onRetreat}>提前撤离</Button>}
    </div>
  );
}
type Props = {
  snapshot: Snapshot & { arcade: ArcadeSnapshot };
  act: (action: ArcadeAction) => void;
  onReplay?: (playId: string) => void;
  onStart: () => void;
};
export function DesktopCampaign({ snapshot, act, onReplay, onStart }: Props) {
  const { arcade: a, seats, actor, paused } = snapshot;
  const manager = snapshot.canManage && (!snapshot.host || actor === -1);
  const humans = seats.flatMap((s, i) => (s.difficulty ? [] : [i]));
  const solo = humans.length === 1 && humans[0] === actor;
  const route = a.phase === "route",
    done = a.phase === "finished";
  const [choice, choose] = useState<ArcadeReward>();
  const [review, inspect] = useState<number>();
  const ready = a.ready.includes(actor);
  const last = a.results.at(-1);
  const past = review === undefined ? undefined : a.results[review];
  const collected = arcadeCollections(a.results);
  const base = { run: a.id, stage: a.stage };
  const mineral = route && a.options.every((c) => c.kind === "miner");
  const waiting = humans.filter((i) =>
    route ? !a.votes[i] : !a.ready.includes(i),
  );
  const selecting =
    manager && !ready && !a.rewardConfirmed && a.rewards.length > 0;
  const full = a.lives >= arcadeMaxLives;
  const selected = choice === "supply" && full ? undefined : choice;
  const sendReady = (reward?: ArcadeReward) =>
    act({ type: "ready", ...base, ...(reward ? { reward } : {}) });
  const vote = a.votes[actor];
  const ending =
    last?.won && last.challenge.boss
      ? "远征通关"
      : a.lives === 0 || last?.challenge.boss
        ? "远征失败"
        : "远征已结束";
  const actionText = actor < 0 ? "确认" : "准备";
  return (
    <section className="arcade-table trip-table" aria-label="多游戏远征">
      <div className="trip-sheet" data-phase={a.phase}>
        <ol className="trip-stops" aria-label="远征行程">
          {Array.from({ length: arcadeStageCount }, (_, i) => {
            const result = a.results[i],
              current = i === a.stage;
            const label = result
              ? gameCatalogue[result.challenge.kind].name
              : i === arcadeStageCount - 1
                ? "首领关"
                : `第 ${i + 1} 关`;
            const content = (
              <>
                <span>
                  {result ? result.won ? <CheckIcon size={20} /> : "×" : i + 1}
                </span>
                <b>{label}</b>
              </>
            );
            return (
              <li
                key={i}
                data-outcome={
                  result
                    ? result.won
                      ? "win"
                      : "loss"
                    : current
                      ? "now"
                      : "future"
                }
                aria-current={current ? "step" : undefined}
              >
                {result ? (
                  <button
                    aria-label={`第 ${i + 1} 关 ${label} ${result.won ? "达标" : "未达标"} 战报`}
                    aria-expanded={review === i}
                    onClick={() => inspect(review === i ? undefined : i)}
                  >
                    {content}
                  </button>
                ) : (
                  <div>{content}</div>
                )}
              </li>
            );
          })}
        </ol>
        {past && (
          <div className="trip-history">
            <b>
              {gameCatalogue[past.challenge.kind].name}　
              {past.won ? "达标" : "未达标"}
            </b>
            <span>{past.detail}</span>
            {onReplay && (
              <Button onClick={() => onReplay(past.playId)}>查看回放</Button>
            )}
            <Button onClick={() => inspect(undefined)}>收起</Button>
          </div>
        )}
        {route ? (
          <>
            <header className="trip-heading">
              <div>
                <h2>
                  {mineral
                    ? a.options[0].boss
                      ? "黄金矿脉首领关"
                      : "黄金矿脉"
                    : "选择路线"}
                </h2>
                <p>
                  {mineral
                    ? `${limit(a.options[0], a) ? `挑战限时 ${limit(a.options[0], a)}，` : ""}选择采集目标`
                    : "选择一项团队挑战"}
                  {solo ? "，选定后立即开始" : ""}
                  {humans.length > 1 ? "，平票时优先选择排在前面的路线" : ""}
                </p>
              </div>
              {a.optionsReward &&
                ["scout", "overtime"].includes(a.optionsReward) && (
                  <b className="trip-effect">
                    {a.optionsReward === "scout"
                      ? "探路生效，增加一条路线"
                      : "怀表生效，限时已增加 20 秒"}
                  </b>
                )}
              {manager && a.relics.includes("reroute") && (
                <Button
                  disabled={paused}
                  onClick={() => act({ type: "reroute", ...base })}
                >
                  {solo ? "用路书重抽路线" : "用路书重抽并清空投票"}
                </Button>
              )}
            </header>
            <div className="trip-options" data-count={a.options.length}>
              {a.options.map((c, i) => {
                const voters = humans.filter((n) => a.votes[n] === c.id);
                const budget = limit(c, a);
                return (
                  <button
                    type="button"
                    key={c.id}
                    className="trip-option"
                    aria-pressed={vote === c.id}
                    disabled={paused || !humans.includes(actor)}
                    onClick={() => act({ type: "vote", ...base, option: c.id })}
                  >
                    <span className="trip-title">
                      <LibraryArt kind={c.kind} />
                      <b>
                        {mineral
                          ? ["稳妥", "挑战", "极限"][i]
                          : gameCatalogue[c.kind].name}
                      </b>
                      {c.contract && <em>契约</em>}
                    </span>
                    <strong>
                      {mineral ? (
                        <>
                          {c.target.toLocaleString("zh-CN")} <small>分</small>
                        </>
                      ) : (
                        challengeGoal(c)
                      )}
                    </strong>
                    {!mineral && budget && (
                      <span className="trip-budget">
                        {budget}
                        {deadlineGoal(c) && (
                          <small>{deadlineGoal(c)}</small>
                        )}
                      </span>
                    )}
                    {merits(c, a)}
                    {!solo && (
                      <span className="trip-votes">
                        <b>{voters.length} 票</b>
                        <span>
                          {voters
                            .map((n) => (n === actor ? "我" : seats[n].name))
                            .join("、")}
                        </span>
                        {vote === c.id && <CheckIcon />}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </>
        ) : (
          last && (
            <>
              <header className="trip-heading">
                <div>
                  <h2>
                    {done
                      ? ending
                      : `${gameCatalogue[last.challenge.kind].name} ${last.won ? "达标" : "未达标"}`}
                  </h2>
                  <p>
                    {last.detail}
                    {last.won
                      ? `，获得 ${last.challenge.contract ? 3 : 1} 印记`
                      : last.challenge.relief
                        ? "，援护免扣生命"
                        : ""}
                  </p>
                </div>
                {!last.won && !done ? (
                  <strong className="trip-life-left">
                    剩余 {a.lives} 格生命
                  </strong>
                ) : (
                  <div className="trip-collection">
                    已达标 {collected} 款游戏
                    <small>每集齐 {arcadeCollectionSize} 款获 1 护符</small>
                  </div>
                )}
              </header>
              {done ? (
                <ol className="trip-log">
                  {a.results.map((r) => (
                    <li key={r.playId}>
                      <LibraryArt kind={r.challenge.kind} />
                      <b>{gameCatalogue[r.challenge.kind].name}</b>
                      <span>
                        {r.won ? "达标" : "未达标"}　{r.detail}
                      </span>
                      {onReplay && (
                        <Button onClick={() => onReplay(r.playId)}>
                          查看回放
                        </Button>
                      )}
                    </li>
                  ))}
                </ol>
              ) : (
                (a.rewards.length > 0 || (manager && canHealArcadeCamp(a))) && (
                  <div className="trip-camp">
                    {a.rewards.length > 0 ? (
                      <>
                        <h3>
                          {a.rewardConfirmed
                            ? a.reward
                              ? `已选${awards[a.reward][0]}，进入下一关时生效`
                              : "已跳过奖励"
                            : selecting
                              ? "选择一份团队奖励"
                              : "等待房主选择团队奖励"}
                        </h3>
                        <div className="trip-prizes">
                          {a.rewards.map((id) => {
                            const [name, desc, path] = awards[id];
                            return (
                              <button
                                key={id}
                                type="button"
                                disabled={
                                  !selecting ||
                                  paused ||
                                  (id === "supply" && full)
                                }
                                aria-pressed={
                                  (a.rewardConfirmed ? a.reward : selected) ===
                                  id
                                }
                                onClick={() => choose(id)}
                              >
                                <Mark path={path} />
                                <b>{name}</b>
                                <span>
                                  {id === "supply"
                                    ? full
                                      ? "生命已满"
                                      : `生命 ${a.lives} → ${a.lives + 1}`
                                    : desc}
                                </span>
                              </button>
                            );
                          })}
                        </div>
                      </>
                    ) : null}
                    {manager && canHealArcadeCamp(a) && (
                      <Button
                        disabled={paused}
                        onClick={() => act({ type: "camp-heal", ...base })}
                      >
                        用 {arcadeCampCost} 印记换 1 格生命
                      </Button>
                    )}
                  </div>
                )
              )}
            </>
          )
        )}
        {!(route && solo) && (
          <footer className="trip-footer" data-solo={solo}>
            {done ? (
              <>
                <b>共达标 {a.results.filter((r) => r.won).length} 关</b>
                {manager && (
                  <Button variant="primary" disabled={paused} onClick={onStart}>
                    再来一章
                  </Button>
                )}
              </>
            ) : (
              <>
                {!solo && (
                  <div aria-live="polite">
                    <b>
                      {humans.length - waiting.length} / {humans.length}{" "}
                      {route ? "已投票" : "已准备"}
                    </b>
                    <p>
                      {waiting.length
                        ? `等待${waiting.map((n) => seats[n].name).join("、")}`
                        : "队员已就绪"}
                    </p>
                  </div>
                )}
                {route ? (
                  <span>
                    {actor < 0
                      ? "正在观战"
                      : vote
                        ? "已投票，其他人投完前可以改选"
                        : "点击路线投票"}
                  </span>
                ) : selecting ? (
                  <div className="trip-buttons">
                    <Button disabled={paused} onClick={() => sendReady()}>
                      {actor < 0 ? "跳过奖励" : "跳过并准备"}
                    </Button>
                    <Button
                      variant="primary"
                      disabled={paused || !selected}
                      onClick={() => sendReady(selected)}
                    >
                      {selected
                        ? `领取${awards[selected][0]}并${actionText}`
                        : "请选择奖励"}
                    </Button>
                  </div>
                ) : (
                  actor >= 0 && (
                    <Button
                      variant="primary"
                      disabled={paused || ready}
                      onClick={() => sendReady()}
                    >
                      {ready ? "已准备" : "准备下一关"}
                    </Button>
                  )
                )}
              </>
            )}
          </footer>
        )}
      </div>
    </section>
  );
}
