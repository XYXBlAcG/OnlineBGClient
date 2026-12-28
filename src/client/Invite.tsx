import { useNativeWindow } from "./native/windows";
import { useEffect, useRef, useState } from "react";
import QRCode from "qrcode";
import { Panel } from "./ui/Controls";
export function Invite({
  url,
  open,
  onOpenChange,
  onError,
}: {
  url: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onError: (message: string) => void;
}) {
  const detached = useNativeWindow(
    "invite",
    open,
    { view: "invite", url },
    (intent) => {
      if (intent.type === "close") onOpenChange(false);
      if (intent.type === "error") onError(intent.message);
    },
  );
  const [qr, setQr] = useState("");
  const [copyState, setCopyState] = useState<"idle" | "copied" | "manual">(
    "idle",
  );
  const reportError = useRef(onError);
  reportError.current = onError;
  const field = useRef<HTMLInputElement>(null);
  useEffect(() => {
    setQr("");
    setCopyState("idle");
    if (!open || detached) return;
    let active = true;
    void QRCode.toDataURL(url, {
      width: 288,
      margin: 4,
      errorCorrectionLevel: "M",
    })
      .then((image) => {
        if (active) setQr(image);
      })
      .catch((error) => {
        if (active) reportError.current(String(error));
      });
    return () => {
      active = false;
    };
  }, [url, open, detached]);
  if (detached || !open) return null;
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      setCopyState("copied");
    } catch {
      field.current?.select();
      setCopyState("manual");
    }
  };
  const local = /^https?:\/\/(?:127\.[\d.]+|localhost|\[::1\])[:/]/i.test(url);
  return (
    <Panel
      title="邀请好友"
      open={open}
      onOpenChange={onOpenChange}
      className="invite-panel"
    >
      <div className="friend-invite">
        <p>
          {local
            ? "此链接仅限本机使用。邀请其他设备请使用局域网或公网地址。"
            : "用手机扫码或打开链接，选择入座或旁观。"}
        </p>
        {qr && <img className="invite-qr" src={qr} alt="房间邀请二维码" />}
        <input
          ref={field}
          className="invite-url"
          aria-label="房间邀请链接"
          data-copyable
          readOnly
          value={url}
          onFocus={(event) => event.target.select()}
        />
        {copyState === "manual" && (
          <span role="status">请手动复制上方链接</span>
        )}
        <div className="invite-actions">
          <button
            className="primary-button"
            aria-live="polite"
            onClick={() => void copy()}
          >
            {copyState === "copied" ? "已复制" : "复制链接"}
          </button>
          {navigator.share && (
            <button
              onClick={() =>
                void navigator
                  .share({ title: "一起玩桌游", url })
                  .catch((error) => {
                    if (error.name !== "AbortError") onError(String(error));
                  })
              }
            >
              分享邀请
            </button>
          )}
        </div>
      </div>
    </Panel>
  );
}
