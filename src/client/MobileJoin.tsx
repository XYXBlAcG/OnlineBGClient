import { invitationLink, parseInvitation } from "./invitation";
import { ThemeControl } from "./ThemeControl";
import { MotionControls } from "./MotionControls";
import { AvatarPicker } from "./AvatarPicker";
import { Emoji } from "./Emoji";
import type { Preferences } from "./preferences";
import { useEffect, useState } from "react";
import { gameCatalogue, gameKinds, type GameKind } from "../domain/catalogue";
import { capabilities } from "./platform";
import { roomArt } from "./lobby/RoomArt";
import { LibraryArt } from "./lobby/LibraryArt";
import { Switch, TextField } from "./ui/Controls";
import { BackIcon } from "./ui/icons";
export function MobileJoin({
  preferences,
  onPreferencesChange,
  room,
  service,
  busy,
  onJoin,
  onBack,
  initialName,
  initialSpectator = false,
}: {
  preferences: Preferences;
  onPreferencesChange: (preferences: Preferences) => void;
  room: string;
  service: string;
  busy: boolean;
  onJoin: (name: string, invitation: string, spectator?: boolean) => void;
  onBack?: () => void;
  initialName?: string;
  initialSpectator?: boolean;
}) {
  const [name, setName] = useState(
      initialName || localStorage.getItem("player-name") || "",
    ),
    [choice, setSpectator] = useState<boolean | undefined>(
      initialSpectator || undefined,
    ),
    [invitation, setInvitation] = useState(room);
  const [info, setInfo] = useState<{
      kind: GameKind;
      players: number;
      seats: number;
    } | null>(null),
    [error, setError] = useState("");
  const [closed, setClosed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const spectator = choice ?? (info !== null && info.seats === info.players);
  const [scanning, setScanning] = useState(false);
  const scanInvitation = async () => {
    setError("");
    setScanning(true);
    try {
      const { Format, scan } =
        await import("@tauri-apps/plugin-barcode-scanner");
      const result = await scan({ formats: [Format.QRCode] });
      const value = result.content.trim();
      parseInvitation(value);
      setInvitation(value);
    } catch (error) {
      if (!/取消|cancel/i.test(String(error))) setError(String(error));
    } finally {
      setScanning(false);
    }
  };
  useEffect(() => {
    setInfo(null);
    setClosed(false);
    setError("");
    if (!room) return;
    const controller = new AbortController();
    const preview = async () => {
      const link = parseInvitation(invitationLink(room, service));
      const url = new URL("/room-info", link.service);
      // Do not contact a different service from an unconfirmed web link.
      if (url.origin !== location.origin) return;
      url.searchParams.set("room", link.room);
      const response = await fetch(url, { signal: controller.signal });
      if (controller.signal.aborted) return;
      if (response.status === 404) {
        const data = await response.json();
        if (!controller.signal.aborted && data.error === "房间不存在")
          setClosed(true);
        return;
      }
      if (!response.ok) return;
      const data = await response.json();
      if (
        !controller.signal.aborted &&
        gameKinds.includes(data.kind) &&
        Number.isInteger(data.players) &&
        Number.isInteger(data.seats) &&
        data.players >= 0 &&
        data.seats >= data.players
      )
        setInfo(data);
    };
    // Preview is optional. Older services still support joining directly.
    void preview().catch(() => {});
    return () => controller.abort();
  }, [room, service, attempt]);
  return (
    <main className="mobile-join" data-invited={!!room}>
      {onBack && (
        <button
          className="join-back"
          onClick={onBack}
          aria-label="返回大厅"
          title="返回大厅"
        >
          <BackIcon />
        </button>
      )}
      <header
        className="join-heading"
        data-room-art={info ? roomArt(info.kind) : undefined}
      >
        {info && <LibraryArt kind={info.kind} />}
        {room && <small>好友邀请 · {room}</small>}
        <h1>
          {closed
            ? "房间已失效"
            : info
              ? gameCatalogue[info.kind].name
              : "加入牌桌"}
        </h1>
        {info && (
          <p>
            {info.seats === info.players
              ? "席位已满，可选择旁观"
              : `还可入座 ${info.seats - info.players} 人`}
          </p>
        )}
      </header>
      {error && <p role="status">{error}</p>}
      {closed ? (
        <div className="join-expired" role="status">
          <p>房间不存在或已关闭，请向房主索取新邀请。</p>
          <button onClick={() => setAttempt(attempt + 1)}>重新检查</button>
        </div>
      ) : (
        <form
          onSubmit={(event) => {
            event.preventDefault();
            try {
              const link = room
                ? invitationLink(room, service)
                : invitation.trim();
              parseInvitation(link);
              setError("");
              onJoin(name.trim(), link, spectator);
            } catch {
              setError("邀请链接无效，请使用房主分享的完整链接");
            }
          }}
        >
          {!room && (
            <>
              <TextField
                label="邀请链接"
                aria-label="邀请链接"
                value={invitation}
                onChange={(event) => setInvitation(event.target.value)}
              />
              {capabilities.qrScanner && (
                <button
                  type="button"
                  disabled={scanning}
                  onClick={() => void scanInvitation()}
                >
                  {scanning ? "正在打开相机…" : "扫描邀请二维码"}
                </button>
              )}
            </>
          )}
          <TextField
            label="你的昵称"
            aria-label="昵称"
            autoComplete="nickname"
            value={name}
            maxLength={24}
            onChange={(event) => setName(event.target.value)}
          />
          <details className="join-personalize">
            <summary>
              <span className="join-personalize-avatar" aria-hidden="true">
                <Emoji text={preferences.avatar} />
              </span>
              头像与外观
            </summary>
            <AvatarPicker
              value={preferences.avatar}
              onChange={(avatar) =>
                onPreferencesChange({ ...preferences, avatar })
              }
            />
            <ThemeControl
              value={preferences.theme}
              onChange={(theme) =>
                onPreferencesChange({ ...preferences, theme })
              }
            />
            <MotionControls
              preferences={preferences}
              onChange={(motion) =>
                onPreferencesChange({ ...preferences, ...motion })
              }
            />
          </details>
          <Switch
            label="只旁观，不占席位"
            checked={spectator}
            onCheckedChange={setSpectator}
          />
          <button
            className="primary-button"
            disabled={busy || scanning || !name.trim() || !invitation.trim()}
            type="submit"
          >
            {busy ? "连接中…" : spectator ? "进入旁观席" : "加入房间"}
          </button>
        </form>
      )}
    </main>
  );
}
