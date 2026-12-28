import type { ArcadeSnapshot } from "../../domain/protocol";
type Challenge = ArcadeSnapshot["options"][number];

export function challengeGoal(challenge: Challenge): string {
  switch (challenge.kind) {
    case "miner":
      return `采集 ${challenge.target} 分`;
    case "fxq":
      return "同一真人抵达 2 架飞机";
    case "ddz":
      return "农民合力出完手牌";
    case "sgs":
      return "合力击退吕布";
    case "dy":
      return `真人平均毒分不超过 ${challenge.target}`;
    case "uno":
      return "任意真人出完手牌";
    case "pool":
      return `全桌合计落袋 ${challenge.target} 个目标球`;
    case "golf":
      return `真人进洞 ${challenge.target} 球`;
    case "ccbs":
      return `任一真人取得 ${challenge.target} 威望`;
    case "dominion":
    case "ktd":
      return `任一真人取得 ${challenge.target} 胜利分`;
    case "scmj":
      return "任一真人胡牌";
    case "tq":
    case "graphwar":
      return "任一真人获胜";
  }
}

export function deadlineGoal(challenge: Challenge): string {
  switch (challenge.kind) {
    case "fxq":
      return `到时至少抵达 ${challenge.target} 架`;
    case "ddz":
      return `到时真人农民剩 ${challenge.target} 张以内`;
    case "sgs":
      return `到时吕布剩 ${challenge.target} 体力以内`;
    case "uno":
      return `到时真人剩 ${challenge.target} 张以内`;
    default:
      return "";
  }
}
