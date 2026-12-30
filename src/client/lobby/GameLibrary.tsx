import { playerCount } from "./player-count";
import { useEffect, useRef, useState } from "react";
import {
  libraryCatalogue,
  libraryEntries,
  type LibraryEntry,
} from "./library-entries";
import { LibraryArt } from "./LibraryArt";
import { SearchField } from "../ui/Controls";
import { useLayoutEffectSafe } from "../use-layout-effect";
import { usePresentation } from "../motion";

const aliases: Partial<Record<LibraryEntry, string>> = {
  ddz: "ddz doudizhu",
  scmj: "scmj mj majiang 四川麻将 川麻",
  sgs: "sgs sanguosha",
  fxq: "fxq feixingqi",
  tq: "tq tiaoqi",
  pool: "taiqiu 桌球 billiards",
  drawguess: "nhwc nihuawocai 画画 猜词 画板",
  expedition: "mtyz mitayuanzheng 爬塔",
  arcade: "多游 dyxyz duoyouxiyuanzheng",
  miner: "黄金矿工 hjkg hjkm",
  golf: "高尔夫 mngef gaoerfu",
  graphwar: "函数战争 hszz",
  ktd: "katandao catan",
  ccbs: "璀璨 宝石 splendor",
  dominion: "lt lingtu",
  dy: "duyao",
};
export function GameLibrary({
  selected,
  favorites,
  recent,
  latest = [],
  onSelect,
  onFavorite,
  disabled = false,
  animate = true,
}: {
  selected: LibraryEntry;
  favorites: readonly string[];
  recent: readonly string[];
  latest?: readonly string[];
  onSelect: (kind: LibraryEntry) => void;
  onFavorite: (kind: LibraryEntry) => void;
  disabled?: boolean;
  animate?: boolean;
}) {
  const [query, setQuery] = useState(""),
    [category, setCategory] = useState("全部");
  const library = useRef<HTMLElement>(null);
  const motion = usePresentation().ui && animate;
  const term = query.normalize("NFKC").replace(/\s+/g, "").toLowerCase();
  const picker = useRef<HTMLDivElement>(null);
  const [outside, setOutside] = useState(false);
  const previousCategory = useRef(category);
  useLayoutEffectSafe(() => {
    const changed = previousCategory.current !== category;
    previousCategory.current = category;
    if (!changed || !motion || !picker.current?.animate) return;
    const animation = picker.current.animate(
      [
        { opacity: 0.72, translate: "0 4px" },
        { opacity: 1, translate: "0 0" },
      ],
      { duration: 170, easing: "cubic-bezier(.2,.7,.2,1)" },
    );
    return () => animation.cancel();
  }, [category, motion]);
  useEffect(() => {
    if (typeof document === "undefined") return;
    const focusSearch = (event: KeyboardEvent) => {
      if (
        event.key !== "/" ||
        event.isComposing ||
        event.ctrlKey ||
        event.altKey ||
        event.metaKey ||
        event.defaultPrevented ||
        disabled
      )
        return;
      if (
        event.target instanceof Element &&
        event.target.closest(
          "input, textarea, select, [contenteditable], [role=dialog], [role=menu]",
        )
      )
        return;
      const field =
        library.current?.querySelector<HTMLInputElement>("input[type=search]");
      if (
        !field ||
        field.closest('[inert], [aria-hidden="true"]') ||
        document.querySelector("[role=dialog]")
      )
        return;
      event.preventDefault();
      field.focus();
      field.select();
    };
    document.addEventListener("keydown", focusSearch);
    return () => document.removeEventListener("keydown", focusSearch);
  }, [disabled]);
  // Search across the entire catalogue, retaining the active filter for Escape.
  const filter = term ? "全部" : category;
  const kinds = libraryEntries.filter(
    (kind) =>
      (filter === "全部" ||
        libraryCatalogue[kind].category === filter ||
        (filter === "收藏" && favorites.includes(kind)) ||
        (filter === "最近" && latest.includes(kind)) ||
        (filter === "常玩" && recent.includes(kind))) &&
      (libraryCatalogue[kind].name.toLowerCase().includes(term) ||
        [kind, ...(aliases[kind]?.split(" ") ?? [])].some((alias) =>
          alias.startsWith(term),
        )),
  );
  const shown = kinds.includes(selected);
  useEffect(() => {
    const card = picker.current?.querySelector(
      ".game-card-main[aria-pressed=true]",
    );
    if (!card || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry) setOutside(entry.intersectionRatio < 0.65);
      },
      { threshold: [0, 0.65, 1] },
    );
    observer.observe(card);
    return () => observer.disconnect();
  }, [shown, selected]);
  const order = filter === "最近" ? latest : recent;
  kinds.sort((a, b) => {
    const ai = order.indexOf(a),
      bi = order.indexOf(b);
    if (ai < 0 && bi < 0) return 0;
    if (ai < 0) return 1;
    if (bi < 0) return -1;
    return ai - bi;
  });
  return (
    <section ref={library} className="game-library" aria-disabled={disabled}>
      <div className="library-heading">
        <h1>今天玩什么？</h1>
        {!disabled && (!shown || outside) && (
          <button
            className="library-return"
            aria-label={`定位${libraryCatalogue[selected].name}`}
            title={`定位${libraryCatalogue[selected].name}`}
            onClick={() => {
              setCategory("全部");
              setQuery("");
              requestAnimationFrame(() => {
                const card = picker.current?.querySelector<HTMLButtonElement>(
                  ".game-card-main[aria-pressed=true]",
                );
                card?.focus({ preventScroll: true });
                card?.scrollIntoView({
                  block: "center",
                  behavior: motion ? "smooth" : "instant",
                });
              });
            }}
          >
            定位<span>{libraryCatalogue[selected].name}</span>
          </button>
        )}
        <SearchField
          label="搜索游戏"
          type="search"
          aria-label="搜索游戏"
          value={query}
          onClear={() => setQuery("")}
          title="按 / 搜索，回车选择，Esc 清空"
          aria-keyshortcuts="/"
          onKeyDown={(event) => {
            if (event.nativeEvent.isComposing || event.keyCode === 229) return;
            if (event.key === "Escape" && query) {
              event.preventDefault();
              event.stopPropagation();
              setQuery("");
            }
            if (event.key === "ArrowDown" && kinds.length && !disabled) {
              event.preventDefault();
              picker.current
                ?.querySelector<HTMLButtonElement>(".game-card-main")
                ?.focus();
              return;
            }
            if (event.key === "Enter" && term && kinds[0] && !disabled) {
              event.preventDefault();
              onSelect(kinds[0]);
              picker.current
                ?.querySelector<HTMLButtonElement>(".game-card-main")
                ?.focus();
            }
          }}
          onChange={(event) => setQuery(event.target.value)}
        />
      </div>
      <nav className="category-tabs" aria-label="游戏分类">
        {[
          "全部",
          ...(latest.length ? ["最近"] : []),
          "常玩",
          "收藏",
          ...new Set(
            libraryEntries.map((kind) => libraryCatalogue[kind].category),
          ),
        ].map((value) => (
          <button
            key={value}
            aria-pressed={filter === value}
            className={filter === value ? "active" : ""}
            onClick={() => {
              setQuery("");
              setCategory(value);
            }}
          >
            {value}
          </button>
        ))}
      </nav>
      <div
        ref={picker}
        className="game-picker"
        onKeyDown={(event) => {
          if (
            disabled ||
            event.altKey ||
            event.metaKey ||
            event.ctrlKey ||
            event.nativeEvent.isComposing
          )
            return;
          if (event.key === "Escape" && query) {
            event.preventDefault();
            setQuery("");
            library.current?.querySelector("input")?.focus();
            return;
          }
          if (
            !(event.target instanceof HTMLButtonElement) ||
            !event.target.matches(".game-card-main")
          )
            return;
          if (
            !["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(
              event.key,
            )
          )
            return;
          const cards = Array.from(
            event.currentTarget.querySelectorAll<HTMLButtonElement>(
              ".game-card-main",
            ),
          );
          const index = cards.indexOf(event.target);
          const columns = getComputedStyle(
            event.currentTarget,
          ).gridTemplateColumns.split(" ").length;
          const step =
            event.key === "ArrowUp"
              ? -columns
              : event.key === "ArrowDown"
                ? columns
                : event.key === "ArrowLeft"
                  ? -1
                  : 1;
          event.preventDefault();
          if (event.key === "ArrowUp" && index < columns) {
            library.current?.querySelector("input")?.focus();
          } else {
            cards[index + step]?.focus();
          }
        }}
      >
        {kinds.map((kind) => (
          <article
            key={kind}
            className={`game-card club-game-card ${kind === selected ? "active" : ""}`}
          >
            <button
              className="game-card-main"
              aria-label={`选择${libraryCatalogue[kind].name}`}
              aria-pressed={kind === selected}
              disabled={disabled}
              onClick={() => onSelect(kind)}
            >
              <LibraryArt kind={kind} />
              <span className="club-card-copy">
                <strong>{libraryCatalogue[kind].name}</strong>
                <small>
                  {playerCount(
                    libraryCatalogue[kind].minPlayers,
                    libraryCatalogue[kind].maxPlayers,
                  )}
                </small>
              </span>
            </button>
            <button
              className="game-favorite"
              aria-label={`${favorites.includes(kind) ? "取消收藏" : "收藏"}${libraryCatalogue[kind].name}`}
              aria-pressed={favorites.includes(kind)}
              onClick={() => onFavorite(kind)}
            >
              <svg
                aria-hidden="true"
                viewBox="0 0 24 24"
                width="18"
                height="18"
              >
                <path
                  d="m12 2.7 3 6.15 6.82.99-4.93 4.8 1.17 6.78-6.06-3.2-6.06 3.2 1.17-6.78-4.93-4.8L9 8.85Z"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinejoin="round"
                  fill={favorites.includes(kind) ? "currentColor" : "none"}
                />
              </svg>
            </button>
          </article>
        ))}
      </div>
      {!kinds.length && (
        <div className="club-empty" role="status">
          <strong>
            {!term && category === "收藏"
              ? "还没有收藏游戏"
              : !term && category === "常玩"
                ? "还没有玩过游戏"
                : "没有找到游戏"}
          </strong>
          <button
            onClick={() => {
              setQuery("");
              setCategory("全部");
            }}
          >
            查看全部游戏
          </button>
        </div>
      )}
    </section>
  );
}
