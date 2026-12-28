import type { ReactNode } from "react";
import { Button, Select } from "./ui/Controls";
import { ChatIcon, CollapseIcon, MoreIcon } from "./ui/icons";
export function FocusControls({
  onExit,
  onChat,
  onEnd,
  unread,
  chatOpen = false,
  players = [],
  selected = "",
  onPlayer,
  status,
}: {
  onExit: () => void;
  onChat: () => void;
  onEnd?: () => void;
  unread: number;
  chatOpen?: boolean;
  players?: { id: string; name: string }[];
  selected?: string;
  onPlayer?: (id: string) => void;
  status?: ReactNode;
}) {
  return (
    <nav className="focus-controls" aria-label="沉浸模式操作">
      {status}
      {players.length > 1 && onPlayer && (
        <Select
          aria-label="当前本地玩家"
          value={selected}
          onValueChange={onPlayer}
        >
          {players.map((player) => (
            <option key={player.id} value={player.id}>
              {player.name}
            </option>
          ))}
        </Select>
      )}
      {onEnd && (
        <details className="focus-more">
          <summary aria-label="对局操作" title="对局操作">
            <MoreIcon />
          </summary>
          <div className="focus-more-actions">
            <Button variant="danger" data-room-action="end" onClick={onEnd}>
              结束对局
            </Button>
          </div>
        </details>
      )}
      <Button
        className="focus-exit"
        aria-label="退出沉浸"
        title="退出沉浸"
        onClick={onExit}
      >
        <CollapseIcon size={17} />
        <kbd>Esc</kbd>
      </Button>
      <Button
        className={`immersive-chat ${unread ? "chat-unread" : ""}`}
        aria-label={`聊天${unread ? ` · ${unread}` : ""}`}
        title="聊天"
        aria-expanded={chatOpen}
        onClick={onChat}
      >
        <ChatIcon />
        {unread > 0 && (
          <span className="room-action-badge" aria-hidden="true">
            {unread > 99 ? "99+" : unread}
          </span>
        )}
      </Button>
    </nav>
  );
}
