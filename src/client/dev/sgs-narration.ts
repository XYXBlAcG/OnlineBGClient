import type { SgsView } from "../../domain/types";
import { UpstreamRuntime } from "../../upstream/runtime";
import { cardName, heroName } from "../../domain/terms";

export function narrate(who: string, type: number, target: string) {
  const face = cardName(type);
  const toward = target ? "向" + target : "";
  switch (type) {
    case 0:
    case 1:
    case 2:
      return target
        ? who + toward + "挥出【" + face + "】"
        : who + "打出【" + face + "】";
    case 3:
      return who + "打出【闪】，侧身避锋";
    case 4:
      return who + "用【桃】救治" + (target || "伤者");
    case 5:
      return who + "举盏饮酒";
    case 6:
      return who + "打出【无懈可击】，欲破此计";
    case 7:
      return who + "使出【无中生有】，可摸两张牌";
    case 8:
      return (
        who +
        "使出【过河拆桥】" +
        (target ? "，欲弃去" + target + "一张牌" : "")
      );
    case 9:
      return (
        who + "使出【顺手牵羊】" + (target ? "，欲取" + target + "一张牌" : "")
      );
    case 11:
      return who + toward + "发起决斗，双方轮流出杀";
    case 12:
      return who + toward + "发起火攻";
    case 13:
      return who + "发动【南蛮入侵】，众将须出杀应对";
    case 14:
      return who + "发动【万箭齐发】，众将须出闪应对";
    case 15:
      return who + "启【五谷丰登】，众将依次取牌";
    case 16:
      return who + "设宴【桃园结义】，为众将疗伤";
    case 17:
      return who + "使出【铁索连环】" + (target ? "，指向" + target : "");
    default:
      return who + toward + "使用【" + face + "】";
  }
}

export const lines: Record<string, string> = {
  青囊: "脉尚在，还来得及。",
  急救: "留住这一息！",
  仁德: "粮草分与众军。",
  激将: "谁愿与我并肩？",
  奸雄: "此物，留作我用。",
  反馈: "来而不往，非礼也。",
  鬼才: "天数？再看一眼。",
  裸衣: "卸甲，随我破阵！",
  护驾: "左右何在！",
  遗计: "此计，托付诸君。",
  天妒: "这一步，天助我也。",
  集智: "环环相扣，方成妙计。",
  制衡: "有所舍，方有所得。",
  苦肉: "这一鞭，打得值。",
};

export function promptFor(text: string, names: string[], target?: string) {
  if (text === "你出牌 请选择1张牌。") return "轮到你了，选一张手牌";
  if (text === "选1人")
    return target ? "已选" + target + "，确认后出牌" : "点选一位武将";
  const active = text.match(/^玩家(\d+)(出牌|弃牌)$/);
  if (active && names[Number(active[1]) - 1])
    return "轮到" + names[Number(active[1]) - 1] + active[2];
  const reply = text.match(/^玩家(\d+)出(闪|杀)或不出$/);
  if (reply && names[Number(reply[1]) - 1])
    return (
      "静候" +
      names[Number(reply[1]) - 1] +
      (reply[2] === "杀" ? "出杀应战" : "出闪避锋")
    );
  return undefined;
}

const { qy: phase } = new UpstreamRuntime().load(8655);
type Situation = Pick<
  SgsView,
  "dcdType" | "dcdPlayerId" | "eventStack" | "hero"
>;
export function isDuel(view: Situation) {
  return view.dcdType === phase.RESPOND_TO_JUE_DOU;
}

export function replyFor(view: Situation, actor: number, onlyPass: boolean) {
  const { dcdType: kind, dcdPlayerId: seat, hero } = view;
  const event = view.eventStack.at(-1);
  const name = (pos?: number) =>
    pos && hero[pos - 1] != null ? heroName(hero[pos - 1]) : "";
  const source = name(event?.playerPos);
  const opponent =
    event?.playerPos === seat + 1 ? name(event?.targetPlayerPos) : source;
  const mine = actor === seat;
  const player = name(seat + 1);
  const prefix = mine ? "" : "静候" + player;
  const make = (
    text: string,
    accept: string,
    decline: string,
    waiting: string,
  ) => ({
    text: mine ? text : prefix + waiting,
    accept,
    decline,
  });
  const sha = event?.skillWuShuang ? "须连出两张【杀】" : "打出【杀】";
  const shan = event?.skillWuShuang ? "须连出两张【闪】" : "打出【闪】";
  switch (kind) {
    case phase.RESPOND_TO_JUE_DOU:
      return make(
        onlyPass
          ? "无杀可出，难挡" + (opponent || "对手") + "这一击"
          : (opponent || "对手") + "叫阵，" + sha + "应战",
        "出杀应战",
        "不应战",
        "出杀应战",
      );
    case phase.RESPOND_TO_NAN_MAN:
      return make(
        onlyPass ? "南蛮压境，无杀可出" : "南蛮压境，" + sha + "迎敌",
        "出杀迎敌",
        "放弃抵挡",
        "迎敌",
      );
    case phase.RESPOND_TO_JIE_DAO: {
      const target = name(event?.damagedPlayerPos);
      return make(
        onlyPass
          ? "无杀可出，须交出武器"
          : "对" + (target || "指定武将") + "出杀，否则交出武器",
        "出杀",
        "交出武器",
        "出杀或交出武器",
      );
    }
    case phase.RESPOND_TO_SHA:
      return make(
        onlyPass
          ? (source || "敌将") + "来袭，无闪可出"
          : (source || "敌将") + "来袭，" + shan + "避锋",
        "出闪",
        "不闪",
        "出闪避锋",
      );
    case phase.RESPOND_TO_WAN_JIAN:
      return make(
        onlyPass ? "箭雨已至，无闪可出" : "箭雨已至，" + shan + "避开",
        "出闪",
        "不闪",
        "避开箭雨",
      );
    case phase.RESPOND_TO_DEATH: {
      const dying = event?.playerPos === actor + 1;
      return make(
        onlyPass
          ? dying
            ? "命悬一线，无牌自救"
            : source + "濒死，无牌可救"
          : dying
            ? "命悬一线，出牌自救"
            : source + "濒死，可出【桃】相救",
        dying ? "自救" : "出桃",
        dying ? "放弃自救" : "放弃救援",
        "施救",
      );
    }
    default:
      return undefined;
  }
}
