import type { Snapshot } from "../domain/protocol";
import { heroName } from "../domain/terms";

// The snapshot actor is the viewer. Only use public turn information here,
// and never infer other players' hidden choices from local candidates.
export function roomActivity({
  state,
  seats,
  finished,
  paused,
  minerPaused,
  resolving,
  playing,
}: Pick<
  Snapshot,
  | "state"
  | "seats"
  | "finished"
  | "paused"
  | "minerPaused"
  | "resolving"
  | "playing"
>): string {
  if (finished) return "对局结束";
  if (paused || (state?.kind === "miner" && minerPaused)) return "已暂停";
  if (!state) return playing ? "对局进行中" : "等待开局";
  const turn = (seat: number) =>
    seats[seat]?.name ? `轮到 ${seats[seat].name}` : "对局进行中";
  switch (state.kind) {
    case "sgs": {
      const { stage, hero, dcdPlayerId, whoseTurn } = state.view;
      if (stage === 1 || stage === 2) return "选择武将中";
      if (resolving) return "等待无懈可击响应";
      const name = seats[dcdPlayerId]?.name;
      if (!name) return "等待响应";
      const id = hero[dcdPlayerId];
      const who = id ? `${name}（${heroName(id)}）` : name;
      return whoseTurn === dcdPlayerId ? `轮到 ${who}` : `等待 ${who} 响应`;
    }
    case "miner":
      switch (state.view.phase) {
        case "character":
          return "选择角色中";
        case "map":
          return "路线投票中";
        case "live":
          return "共同采矿中";
        case "shop":
        case "intermission":
          return "关间补给中";
        case "camp":
          return "营地休整中";
        case "event":
          return "矿洞奇遇";
        default:
          return "结算中";
      }
    case "scmj":
      switch (state.view.phase) {
        case "exchange":
          return "换三张中";
        case "lack":
          return "定缺中";
        case "response":
          return "等待响应";
        case "play":
          return turn(state.view.turn);
        default:
          return "结算中";
      }
    case "uno":
      return state.view.isStart ? turn(state.view.waitFor) : "等待先手";
    case "ddz":
      return state.view.state ? turn(state.view.state - 1) : "抢地主中";
    case "tq":
    case "ccbs":
      return turn(state.view.waitFor);
    case "fxq":
      return turn(state.view.state & 3);
    case "dy":
      return turn(state.view.state);
    case "dominion":
      return turn(state.view.prompt?.actor ?? state.view.turn);
    case "pool":
    case "graphwar":
      return turn(state.view.turn);
    case "golf":
      return state.view.phase === "scorecard" ? "查看记分卡" : "球场进行中";
    case "drawguess":
      if (state.view.phase === "drawing" && "artist" in state.view) {
        const name = seats[state.view.artist]?.name;
        if (name) return `${name} 正在画图`;
      }
      return "对局进行中";
    default:
      return resolving ? "等待响应" : "对局进行中";
  }
}
