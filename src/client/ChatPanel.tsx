import { ChatMessageView } from "./social/ChatMessageView";
import { VoiceDock } from "./voice/VoiceControls";
import type { ImageQuality, Attachment } from "../domain/attachments";
import { ChatComposer } from "./social/ChatComposer";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import type { Snapshot } from "../domain/protocol";
import type { Preferences } from "./preferences";
import { chatMemberId, ChatReadState } from "./chat-read";
import { notifyMessage, playCue } from "./notifications";

export function ChatPanel({
  snapshot: inputSnapshot,
  hideCompanion = false,
  endpoint,
  preferences,
  onText,
  onImage,
  token,
  onBannerDisplay,
  onImageQuality,
  onUnread,
  onClose,
  showClose = true,
}: {
  snapshot: Snapshot;
  hideCompanion?: boolean;
  endpoint?: string;
  preferences: Preferences;
  onText: (text: string) => void;
  onImage?: (image: Attachment) => void;
  token?: string;
  onBannerDisplay?: (enabled: boolean) => void;
  onImageQuality?: (quality: ImageQuality) => void;
  onUnread: (count: number) => void;
  onClose: () => void;
  showClose?: boolean;
}) {
  const snapshot = useMemo(
    () =>
      hideCompanion
        ? {
            ...inputSnapshot,
            companion: {
              ...inputSnapshot.companion,
              enabled: false,
              configured: false,
              available: false,
              name: "",
            },
            chat: inputSnapshot.chat.filter((message) => message.source !== "ai"),
          }
        : inputSnapshot,
    [hideCompanion, inputSnapshot],
  );
  const panel = useRef<HTMLElement>(null);
  const ownId = chatMemberId(snapshot);
  const key = `chat-read:${endpoint || "local"}:${snapshot.room}:${ownId}`;
  const read = useMemo(() => new ChatReadState(key, localStorage), [key]);
  const [atBottom, setAtBottom] = useState(true),
    [active, setActive] = useState(!document.hidden && document.hasFocus()),
    [expanded, setExpanded] = useState(false);
  const messages = useRef<HTMLDivElement>(null),
    lastSeen = useRef(snapshot.chatSequence);
  const [, refreshRead] = useState(0);
  useEffect(() => {
    if (!preferences.chatVisible) setExpanded(false);
  }, [preferences.chatVisible]);
  useEffect(() => {
    const update = (event: StorageEvent) => {
      if (event.key === key) refreshRead((value) => value + 1);
    };
    window.addEventListener("storage", update);
    return () => window.removeEventListener("storage", update);
  }, [key]);
  const sequence = snapshot.chatSequence,
    own = snapshot.chatTotals[ownId] || 0;
  const unread = localStorage.getItem(key) ? read.unread(sequence, own) : 0;
  useEffect(() => {
    const update = () => setActive(!document.hidden && document.hasFocus());
    window.addEventListener("focus", update);
    window.addEventListener("blur", update);
    document.addEventListener("visibilitychange", update);
    return () => {
      window.removeEventListener("focus", update);
      window.removeEventListener("blur", update);
      document.removeEventListener("visibilitychange", update);
    };
  }, []);
  useEffect(() => {
    if (!localStorage.getItem(key)) read.mark(sequence, own);
    if (preferences.chatVisible && atBottom && active) {
      read.mark(sequence, own);
      onUnread(0);
    } else onUnread(unread);
    const incoming = snapshot.chat.filter(
      (message) =>
        message.sequence > lastSeen.current &&
        message.sender !== ownId &&
        message.type !== "system",
    );
    lastSeen.current = sequence;
    if (!incoming.length) return;
    if (preferences.messageSound) playCue("message", preferences.soundVolume);
    if (preferences.systemNotifications && !active) {
      const latest = incoming.at(-1)!;
      notifyMessage(latest.name, latest.text);
    }
  }, [
    sequence,
    own,
    ownId,
    key,
    preferences.chatVisible,
    preferences.messageSound,
    preferences.systemNotifications,
    atBottom,
    active,
    unread,
  ]);
  useLayoutEffect(() => {
    if (preferences.chatVisible && atBottom && messages.current)
      messages.current.scrollTop = messages.current.scrollHeight;
  }, [sequence, preferences.chatVisible, atBottom]);
  const jump = () => {
    setAtBottom(true);
    if (messages.current)
      messages.current.scrollTop = messages.current.scrollHeight;
    read.mark(sequence, own);
    onUnread(0);
  };
  const avatars = useMemo(() => {
    const map = new Map<string, string>();
    snapshot.seats.forEach((seat) => {
      if (seat.avatar) map.set(seat.id, seat.avatar);
    });
    return map;
  }, [snapshot.seats]);
  const chat = snapshot.chat;
  return (
    <aside ref={panel} className="chat-panel" data-compact={expanded ? "false" : "true"} hidden={!preferences.chatVisible}>
      {showClose && (
        <div className="chat-heading">
          <h2>房间消息</h2>
          <button type="button" aria-label="收起聊天" onClick={onClose}>
            ×
          </button>
        </div>
      )}
      <div className="chat-compact-head">
        <strong>聊天</strong>
        <button type="button" className="chat-compact-toggle" aria-expanded={expanded} onClick={() => setExpanded(true)}>
          展开聊天
        </button>
        <button type="button" className="chat-compact-close" aria-label="收起聊天" title="收起聊天" onClick={onClose}>
          ×
        </button>
      </div>
      <div
        ref={messages}
        className="chat-messages"
        role="log"
        aria-label="聊天消息"
        aria-live="polite"
        aria-relevant="additions text"
        onScroll={(event) => {
          const box = event.currentTarget;
          setAtBottom(box.scrollHeight - box.scrollTop - box.clientHeight < 36);
        }}
      >
        {chat.length === 0 ? (
          <div className="chat-empty">
            <svg
              aria-hidden="true"
              width="26"
              height="26"
              viewBox="0 0 20 20"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.4"
              strokeLinejoin="round"
            >
              <path d="M6 3h8a4 4 0 0 1 4 4v4a4 4 0 0 1-4 4H9l-5 3v-3.6A4 4 0 0 1 2 11V7a4 4 0 0 1 4-4Z" />
              <path d="M6 9h1m2.5 0h1M13 9h1" strokeLinecap="round" />
            </svg>
            <p>还没有消息</p>
          </div>
        ) : (
          chat.map((message, index) => {
            const previous = chat[index - 1];
            const continuation =
              !!previous &&
              previous.type !== "system" &&
              previous.type !== "achievement" &&
              message.type !== "system" &&
              message.type !== "achievement" &&
              previous.sender === message.sender &&
              previous.name === message.name &&
              message.time >= previous.time &&
              message.time - previous.time < 5 * 60 * 1000;
            return (
              <ChatMessageView
                key={message.id}
                message={message}
                ownId={ownId}
                serverTime={snapshot.serverTime}
                session={
                  token
                    ? { room: snapshot.room, token, endpoint }
                    : undefined
                }
                avatar={
                  avatars.get(message.sender) ??
                  (message.source === "ai" ? "🤖" : undefined)
                }
                continuation={continuation}
              />
            );
          })
        )}
      </div>
      {!atBottom && unread > 0 && (
        <button className="new-messages" onClick={jump}>
          新消息 · {unread}
        </button>
      )}
      <ChatComposer
        snapshot={snapshot}
        preferences={preferences}
        onText={(value) => {
          onText(value);
          jump();
        }}
        onImage={onImage}
        session={token ? { room: snapshot.room, token, endpoint } : undefined}
        onBannerDisplay={onBannerDisplay}
        onImageQuality={onImageQuality}
        onFocus={() => setExpanded(true)}
      />
      <VoiceDock />
    </aside>
  );
}
