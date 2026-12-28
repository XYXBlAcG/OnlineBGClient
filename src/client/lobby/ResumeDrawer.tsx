import { useEffect, useState } from "react";
import { RunShelf } from "../expedition/RunShelf";
import { ClientStore, type RunLink } from "../storage";
import { Button, Panel } from "../ui/Controls";
import "./resume-drawer.css";

export function ResumeDrawer({
  busy,
  hosted,
  localSave,
  lastRoom,
  hostedGame,
  localGame,
  lastGame,
  onRestoreHosted,
  onRestoreLocal,
  onRestoreNetwork,
  onRestoreRun,
  onAbandonRun,
}: {
  busy: boolean;
  hosted: boolean;
  localSave: boolean;
  lastRoom: string | null;
  hostedGame?: string;
  localGame?: string;
  lastGame?: string;
  onRestoreHosted: () => void;
  onRestoreLocal: () => void;
  onRestoreNetwork: (room: string) => void;
  onRestoreRun: (link: RunLink) => void;
  onAbandonRun: (link: RunLink) => Promise<void>;
}) {
  const [open, setOpen] = useState(false);
  const [store] = useState(() => new ClientStore());
  const [runLinks, setRunLinks] = useState<RunLink[] | null>(null);
  const [runLoadFailed, setRunLoadFailed] = useState(false);
  useEffect(() => {
    let active = true;
    void store
      .runLinks()
      .then((links) => {
        if (active) setRunLinks(links);
      })
      .catch(() => {
        if (active) {
          setRunLoadFailed(true);
          setRunLinks([]);
        }
      });
    return () => {
      active = false;
    };
  }, [store]);
  const links = runLinks ?? [];
  const others: {
    id: string;
    label: string;
    game: string;
    restore: () => void;
  }[] = [];
  if (hosted)
    others.push({
      id: "hosted",
      label: "恢复我创建的公网房间",
      game: hostedGame || "联机房间",
      restore: onRestoreHosted,
    });
  if (localSave)
    others.push({
      id: "local",
      label: "恢复本地对局",
      game: localGame || "本地对局",
      restore: onRestoreLocal,
    });
  if (lastRoom)
    others.push({
      id: "network",
      label: "恢复最近联机房间",
      game: lastGame || "联机房间",
      restore: () => onRestoreNetwork(lastRoom),
    });
  const count = others.length + links.length;
  if (!count && !runLoadFailed) return null;
  const gameNames = [
    ...others.map((item) => item.game),
    ...links.map(() => "秘塔远征"),
  ];
  const triggerLabel = count === 1 ? `继续${gameNames[0]}` : "继续对局";
  const closeAnd = (action: () => void) => {
    setOpen(false);
    action();
  };
  return (
    <>
      <Button className="resume-trigger" onClick={() => setOpen(true)}>
        {triggerLabel}
      </Button>
      <Panel
        className="resume-drawer"
        title="继续对局"
        open={open}
        onOpenChange={setOpen}
      >
        <div className="resume-drawer-body">
          <RunShelf
            busy={busy}
            onRestore={(link) => closeAnd(() => onRestoreRun(link))}
            onAbandon={async (link) => {
              await onAbandonRun(link);
              setRunLinks((current) =>
                (current ?? []).filter((item) => item.id !== link.id),
              );
            }}
          />
          {!!others.length && (
            <section className="resume-other">
              <h3>其他未完成</h3>
              {others.map((item) => (
                <Button
                  key={item.id}
                  disabled={busy}
                  onClick={() => closeAnd(item.restore)}
                >
                  {item.label}
                  <small className="resume-other-game">{item.game}</small>
                </Button>
              ))}
            </section>
          )}
        </div>
      </Panel>
    </>
  );
}
