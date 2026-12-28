import type { Snapshot } from "../domain/protocol";

export function seatStatus(seat: Snapshot["seats"][number]) {
  if (seat.difficulty) return "ready";
  if (!seat.name) return "empty";
  if (!seat.online) return "offline";
  return seat.ready ? "ready" : "waiting";
}

export function roomReadiness(seats: Snapshot["seats"]): {
  canStart: boolean;
  message: string;
} {
  const waiting = seats.flatMap((seat, index) => {
    switch (seatStatus(seat)) {
      case "empty":
        return [`席位 ${index + 1} 加入`];
      case "offline":
        return [`${seat.name}重新连接`];
      case "waiting":
        return [`${seat.name}准备`];
      case "ready":
        return [];
    }
  });
  return {
    canStart: waiting.length === 0,
    message: waiting.length ? `等待${waiting.join("、")}` : "所有玩家已准备",
  };
}
