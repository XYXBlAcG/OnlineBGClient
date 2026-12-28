import type { ChatMessage } from "../../domain/social";
import type { MediaSession } from "./media";
import { ChatImage } from "./ChatImage";
import { ChatRoll } from "./ChatRoll";
import { Emoji } from "../Emoji";
export function ChatMessageView({
  message,
  ownId,
  session,
  serverTime,
  avatar,
  continuation = false,
}: {
  message: ChatMessage;
  ownId: string;
  session?: MediaSession;
  serverTime: number;
  avatar?: string;
  continuation?: boolean;
}) {
  if (message.type === "system")
    return (
      <div className="chat-message chat-system-message" data-content="system">
        <p>{message.text}</p>
      </div>
    );
  if (message.type === "achievement")
    return (
      <div
        className="chat-message chat-achievement"
        data-content="achievement"
        data-game={message.game}
        data-rarity={message.rarity}
        aria-label={message.text}
      >
        <span className="chat-achievement-symbol" aria-hidden="true">
          {message.symbol}
        </span>
        <span className="chat-achievement-copy">
          <small>{message.name} 达成成就</small>
          <strong>{message.title}</strong>
        </span>
      </div>
    );
  const own = message.sender === ownId;
  return (
    <div
      data-content={message.type}
      data-continuation={continuation || undefined}
      className={`chat-message chat-message-entry${own ? " own-message" : ""}`}
    >
      {!own && (
        <span className="chat-message-avatar" aria-hidden="true">
          <Emoji text={avatar ?? (message.source === "ai" ? "🤖" : "🙂")} />
        </span>
      )}
      <div className="chat-message-body">
        {!continuation && (
          <div className="chat-message-meta">
            <small>
              {own ? "我" : message.name}
              {message.source === "ai" && (
                <span className="ai-badge"> AI</span>
              )}
            </small>
            {message.time ? (
              <time
                dateTime={new Date(message.time).toISOString()}
                title={new Date(message.time).toLocaleString()}
              >
                {new Date(message.time).toLocaleTimeString([], {
                  hour12: false,
                  hour: "2-digit",
                  minute: "2-digit",
                })}
              </time>
            ) : (
              <small>历史消息</small>
            )}
          </div>
        )}
        <div className="chat-message-bubble">
          {message.type === "roll" ? (
            <ChatRoll message={message} serverTime={serverTime} />
          ) : message.type === "image" && session ? (
            <ChatImage image={message.attachment} session={session} />
          ) : (
            <p data-copyable tabIndex={0}>
              {message.type === "banner" || message.type === "emote"
                ? "✦ "
                : ""}
              <Emoji text={message.text} />
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
