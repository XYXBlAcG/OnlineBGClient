// Names correspond to localized enemy templates, including spawned parts.
const plates = [
  [
    "孢子寄生体",
    "苔衣培育者",
    "荆棘甲壳",
    "迷雾潜藤",
    "散粉飞蛾",
    "吸髓藤",
    "寄生果园",
    "刺冠行者",
    "双生菌后",
    "菌根",
    "蔓根守卫",
    "裂巢母兽",
    "裂巢幼体",
    "爆裂孢子囊",
    "裂隙幼体",
    "高塔幼体",
  ],
  [
    "铆钉工蜂",
    "蓄力炮手",
    "缝铁维修机",
    "熔渣猎犬",
    "电弧核心",
    "超载机枢",
    "熔金税吏",
    "熔金暴君",
    "蒸汽重骑",
    "铸造巨像",
    "左冷却阀",
    "守钟机师",
    "屏障机关",
    "断契者",
    "裂隙塞壬",
    "遗物贪食者",
  ],
  [
    "镜影仆从",
    "玻璃哨兵",
    "回声月蛾",
    "潮壳蟹",
    "潮汐修补者",
    "相位游鱼",
    "折光棱壳",
    "镜铠骑士",
    "月潮侍祭",
    "镜月女王",
    "映身领主",
  ],
];
const portraits = new Map(
  plates.flatMap((names, sheet) =>
    names.map((name, index) => [name, `${sheet}-${index}`] as const),
  ),
);
export function foeArt(name: string) {
  const key = portraits.get(name === "右冷却阀" ? "左冷却阀" : name);
  return key && `/art/expedition/foes/${key}.webp`;
}
