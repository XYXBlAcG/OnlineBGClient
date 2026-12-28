import { useEffect, useRef, useState } from "react";
import type { ChatMessage } from "../domain/social";

export const greetings = ["大家好！", "等我一下"];
export const replies = ["打得漂亮！", "等我一下", "换个游戏吧"];
const phrases = new Set([...greetings, ...replies]);
const responses = new Map([
  ["大家好！", "你好呀！"],
  ["等我一下", "没问题"],
  ["打得漂亮！", "谢谢！"],
  ["换个游戏吧", "好呀！"],
]);
const answers = new Set(responses.values());
export function quickAnswer(
  message: ChatMessage | undefined,
  self: string | undefined,
) {
  if (!message || message.sender === self) return;
  return responses.get(message.text);
}

// Use the existing room chat stream. History and messages received before
// this screen opened stay in chat instead of replaying as new reactions.
export function latestReply(
  chat: ChatMessage[],
  after: number,
  desktop = false,
) {
  for (let index = chat.length - 1; index >= 0; index--) {
    const message = chat[index];
    if (message.sequence <= after) break;
    if (
      message.type === "text" &&
      message.source === "human" &&
      (phrases.has(message.text) || (desktop && answers.has(message.text)))
    )
      return message;
  }
}

export function useRoundReplies(
  chat: ChatMessage[],
  sequence: number,
  onText: (text: string) => void,
  desktop = false,
) {
  const cursor = useRef(sequence);
  const [reply, setReply] = useState<ChatMessage>();
  const [cooling, setCooling] = useState(false);
  useEffect(() => {
    const next = latestReply(chat, cursor.current, desktop);
    cursor.current = sequence;
    if (next) setReply(next);
  }, [chat, sequence, desktop]);
  useEffect(() => {
    if (!reply) return;
    const timer = setTimeout(() => setReply(undefined), 7000);
    return () => clearTimeout(timer);
  }, [reply]);
  useEffect(() => {
    if (!cooling) return;
    const timer = setTimeout(() => setCooling(false), 1800);
    return () => clearTimeout(timer);
  }, [cooling]);
  return {
    reply,
    cooling,
    send(text: string) {
      if (cooling) return;
      setCooling(true);
      onText(text);
    },
  };
}
