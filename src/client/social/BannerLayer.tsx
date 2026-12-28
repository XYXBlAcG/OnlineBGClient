import { Emoji, emojiUrl } from "../Emoji";
import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { bannerLifetime } from "../../domain/banner";
import { interactionCatalogue, type ChatMessage } from "../../domain/social";
import { usePresentation } from "../motion";
import { bannerEffectMotion } from "../effect-motion";
import type { Preferences } from "../preferences";
type BannerMessage = Extract<ChatMessage, { type: "banner" }>;
type QueuedBanner = BannerMessage & { receivedAt: number };
type BannerEffectDefinition =
  (typeof interactionCatalogue)[keyof typeof interactionCatalogue];
const comboSlot = 1100;

function BannerEffect({
  effect,
  motion,
  duration,
  slot,
}: {
  effect: BannerEffectDefinition;
  motion: boolean;
  duration: number;
  slot: number;
}) {
  const host = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const element = host.current;
    const emoji = element?.querySelector<HTMLElement>(".banner-effect-emoji");
    const aura = element?.querySelector<HTMLElement>(".banner-effect-aura");
    if (!element || !emoji) return;
    if (!motion) {
      emoji.style.opacity = "1";
      return;
    }
    const spread =
      typeof window === "undefined"
        ? 1
        : Math.min(1, Math.max(0.55, window.innerWidth / 1100));
    const frames = bannerEffectMotion(effect.style, duration, 1.25, spread);
    const main = emoji.animate(frames.body, {
      duration: frames.duration,
      easing: "linear",
      fill: "both",
    });
    const auraAnimation = aura?.animate(
      [
        { opacity: 0, transform: "translate(-50%, -50%) scale(0.72)" },
        {
          opacity: 0.55,
          offset: 0.14,
          transform: "translate(-50%, -50%) scale(1)",
        },
        {
          opacity: 0.34,
          offset: 0.82,
          transform: "translate(-50%, -50%) scale(1.06)",
        },
        { opacity: 0, transform: "translate(-50%, -50%) scale(1.14)" },
      ],
      { duration: frames.duration, easing: "ease-out", fill: "both" },
    );
    const ring = document.createElement("span");
    ring.className = "banner-effect-ring";
    element.insertBefore(ring, emoji);
    const ringAnimation = ring.animate(frames.ring, {
      duration: frames.ringDuration,
      delay: frames.impactAt,
      easing: "ease-out",
      fill: "both",
    });
    ringAnimation.onfinish = () => ring.remove();
    const particles = frames.fragments.map((keyframes, index) => {
      const particle = document.createElement("span");
      particle.className = "banner-effect-particle";
      particle.style.opacity = "0";
      const text = index % 3 === 0 ? effect.emoji : effect.particles;
      const url = emojiUrl(text);
      if (url) {
        const image = document.createElement("img");
        image.className = "shared-emoji";
        image.src = url;
        image.alt = text;
        image.onerror = () => {
          image.remove();
          particle.textContent = text;
        };
        particle.append(image);
      } else particle.textContent = text;
      element.append(particle);
      const animation = particle.animate(keyframes, {
        duration: frames.fragmentDuration,
        delay: frames.impactAt + (index % 4) * frames.stagger,
        easing: "ease-out",
        fill: "both",
      });
      animation.onfinish = () => particle.remove();
      return particle;
    });
    return () => {
      main.cancel();
      auraAnimation?.cancel();
      ringAnimation.cancel();
      ring.remove();
      particles.forEach((particle) => {
        particle.getAnimations().forEach((animation) => animation.cancel());
        particle.remove();
      });
    };
  }, [effect, motion, duration, slot]);
  return (
    <div
      ref={host}
      className="banner-effect-stage"
      data-style={effect.style}
      style={{ "--effect-color": effect.color } as React.CSSProperties}
      aria-hidden="true"
    >
      <span className="banner-effect-aura" />
      <span className="banner-effect-emoji">
        <Emoji text={effect.emoji} />
      </span>
    </div>
  );
}
export function BannerLayer({
  messages,
  room,
  preferences,
  serverTime,
  inline = false,
}: {
  messages: ChatMessage[];
  room: string;
  preferences: Preferences;
  serverTime?: number;
  inline?: boolean;
}) {
  const [queue, setQueue] = useState<QueuedBanner[]>([]),
    [, tick] = useState(0);
  const seen = useRef(0);
  const { social: motion } = usePresentation();
  const clock = useMemo(
    () => ({ server: serverTime ?? Date.now(), received: Date.now() }),
    [serverTime],
  );
  const now = clock.server + Date.now() - clock.received;
  useEffect(() => {
    seen.current = 0;
    setQueue([]);
  }, [room]);
  useEffect(() => {
    const fresh = messages.filter((message) => message.sequence > seen.current);
    const clear =
      [...fresh].reverse().find((message) => message.type === "clear")
        ?.sequence ?? 0;
    const incoming = fresh.filter(
      (message): message is BannerMessage =>
        message.type === "banner" &&
        message.sequence > clear &&
        now - message.time < bannerLifetime(message.banner) &&
        message.time <= now + 1000,
    );
    seen.current = messages.at(-1)?.sequence ?? seen.current;
    if (!preferences.bannerDisplay || document.hidden) {
      setQueue([]);
      return;
    }
    if (incoming.length || clear)
      setQueue((current) =>
        [
          ...current.filter((message) => message.sequence > clear),
          ...incoming.map((message) => ({
            ...message,
            receivedAt: Date.now(),
          })),
        ].slice(0, 3),
      );
  }, [messages, preferences.bannerDisplay, room, serverTime]);
  const current = queue[0];
  const started = useMemo(() => Date.now(), [current?.sequence, room]);
  const duration = current ? bannerLifetime(current.banner) : 0;
  const deadline =
    current?.banner.kind === "countdown"
      ? current.time + duration - clock.server + clock.received
      : current
        ? started + duration
        : 0;
  useEffect(() => {
    if (!current) return;
    const timer = setTimeout(
      () =>
        setQueue((queue) =>
          queue.slice(1).filter((item) => Date.now() - item.receivedAt < 12000),
        ),
      Math.max(0, deadline - Date.now()),
    );
    return () => clearTimeout(timer);
  }, [current, deadline]);
  useEffect(() => {
    if (
      current?.banner.kind !== "countdown" &&
      current?.banner.kind !== "combo"
    )
      return;
    const timer = setInterval(() => tick((value) => value + 1), 100);
    return () => clearInterval(timer);
  }, [current]);
  useEffect(() => {
    const hide = () => {
      if (document.hidden) setQueue([]);
    };
    document.addEventListener("visibilitychange", hide);
    return () => document.removeEventListener("visibilitychange", hide);
  }, []);
  if (!preferences.bannerDisplay || !current) return null;
  const banner = current.banner;
  const comboElapsed =
    banner.kind === "combo" ? Math.max(0, Date.now() - started) : 0;
  const comboIndex =
    banner.kind === "combo"
      ? Math.min(
          banner.effects.length - 1,
          Math.max(0, Math.floor(comboElapsed / comboSlot)),
        )
      : 0;
  const slotProgress =
    banner.kind === "combo"
      ? Math.max(
          0,
          Math.min(1, (comboElapsed - comboIndex * comboSlot) / comboSlot),
        )
      : 0;
  const effect =
    banner.kind === "effect"
      ? interactionCatalogue[banner.effect]
      : banner.kind === "combo"
        ? interactionCatalogue[banner.effects[comboIndex]]
        : null;
  const count =
    banner.kind === "countdown"
      ? Math.max(
          0,
          Math.ceil((current.time + banner.seconds * 1000 - now) / 1000),
        )
      : null;
  const layer = (
    <div
      key={`${room}:${current.sequence}`}
      className={`social-banner banner-${banner.kind} ${motion ? "banner-animated" : ""}`}
      data-motion-scope="social"
      data-style={effect?.style}
      data-preset={"style" in banner ? (banner.style ?? "gold") : "gold"}
      style={
        {
          animationDuration: `${duration}ms`,
          ...("color" in banner && banner.color
            ? {
                "--banner-color": banner.color,
              }
            : {}),
          ...(effect ? { "--effect-color": effect.color } : {}),
        } as React.CSSProperties
      }
      data-custom-color={"color" in banner && !!banner.color}
      aria-live="polite"
      role="status"
    >
      {effect ? (
        <BannerEffect
          effect={effect}
          motion={motion}
          duration={banner.kind === "combo" ? comboSlot : duration}
          slot={banner.kind === "combo" ? comboIndex : 0}
        />
      ) : banner.kind === "countdown" ? (
        <>
          <strong key={count} className="banner-count">
            {count || "开始！"}
          </strong>
          <span className="banner-caption">{banner.text}</span>
        </>
      ) : (
        <>
          <strong
            data-length={Array.from(banner.text).length > 16 ? "long" : "short"}
          >
            {banner.text}
          </strong>
          {banner.kind === "announce" && (
            <span className="banner-caption">房间公告</span>
          )}
        </>
      )}
      {banner.kind === "combo" && (
        <span className="banner-combo-dots" aria-hidden="true">
          {banner.effects.map((_, index) => (
            <span
              key={index}
              className="banner-combo-dot"
              data-active={index === comboIndex || undefined}
            >
              {index === comboIndex && (
                <span
                  style={{ transform: `scaleX(${slotProgress})` }}
                />
              )}
            </span>
          ))}
        </span>
      )}
      <small key={`${current.sequence}:${comboIndex}`}>
        {current.name}
        {effect ? ` · ${effect.name}` : ""}
      </small>
    </div>
  );
  return inline ? layer : createPortal(layer, document.body);
}
