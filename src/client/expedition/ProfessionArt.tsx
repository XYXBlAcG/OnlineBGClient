import "./profession-art.css";

// Indexed by the same profession IDs as heroContent and combat heroes.
const portraits = [
  "guard", "ranger", "alchemist",
  "machinist", "astrologer", "priestess",
  "walker", "blade", "dicemancer",
] as const;

export function CombatArt({ profession }: { profession: number }) {
  const portrait = portraits[profession];
  return (
    <div className="exp-poses" data-profession={portrait}>
      <ProfessionArt profession={profession} />
      {(["ready", "act"] as const).map((pose) => (
        <img
          key={pose}
          data-pose={pose}
          src={`/art/expedition/poses/${portrait}-${pose}.webp`}
          alt=""
          draggable={false}
        />
      ))}
    </div>
  );
}

export function ProfessionArt({ profession }: { profession: number }) {
  const portrait = portraits[profession];
  if (!portrait) return null;
  return (
    <img
      className="exp-profession-art"
      src={`/art/expedition/voyagers/${portrait}.webp`}
      alt=""
      draggable={false}
    />
  );
}

// Combat snapshots include a localized name and a shared icon category.
// Use the actual creature name so distinct enemies never share a random face.
const ruinsArt = new Map([
  ["铁壳守卫", "sentinel"], ["裂爪兽", "beast"], ["晶簇哨兵", "crystal"],
  ["针尾猎手", "stalker"], ["回声晶核", "drone"], ["失落骑士", "knight"],
  ["灰烬飞蛾", "moth"], ["窥视之眼", "watcher"], ["岩甲巨人", "giant"],
  ["群巢之母", "matriarch"], ["共鸣方碑", "obelisk"], ["遗迹守门者", "warden"],
  ["裂隙先知", "oracle"], ["缄默抄写员", "silentScribe"], ["禁言祭司", "silencePriest"],
  ["墓誓执刃", "oathblade"], ["失语圣像", "silentIdol"], ["熔金掠夺者", "marketReaver"],
  ["戒律碑", "seal"], ["封印碑", "seal"], ["裁决碑", "judgment"],
]);

export function ruinsPortrait(name: string) {
  const portrait = ruinsArt.get(name);
  return portrait && `/art/expedition/voyagers/${portrait}.webp`;
}
