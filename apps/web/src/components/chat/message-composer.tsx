"use client";

import { chatConstants } from "@nearyou/constants";
import { Send, Smile } from "lucide-react";
import { type FormEvent, useEffect, useId, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { requestError } from "./chat-api";

const emojiChoices = [
  ["🙂", "Slight smile"],
  ["😊", "Smiling face"],
  ["😄", "Big smile"],
  ["🤍", "White heart"],
  ["✨", "Sparkles"],
  ["☕", "Coffee"],
  ["👋", "Wave"],
  ["🙌", "Raised hands"],
] as const;

const messageLimit = chatConstants.maxChatMessageLength;

export function MessageComposer({
  connectionVersion,
  onSend,
}: {
  connectionVersion: number;
  onSend: (text: string, clientMessageId: string, connectionVersion: number) => Promise<void>;
}) {
  const [draft, setDraft] = useState("");
  const [showEmoji, setShowEmoji] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const attempt = useRef<{ text: string; id: string; connectionVersion: number } | undefined>(
    undefined,
  );
  const input = useRef<HTMLTextAreaElement>(null);
  const emojiToggle = useRef<HTMLButtonElement>(null);
  const firstEmoji = useRef<HTMLButtonElement>(null);
  const emojiId = useId();

  useEffect(() => {
    if (showEmoji) firstEmoji.current?.focus();
  }, [showEmoji]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const text = draft.trim();
    if (!text || sending) return;
    if (attempt.current?.text !== text) {
      attempt.current = { text, id: crypto.randomUUID(), connectionVersion };
    }
    setSending(true);
    setError("");
    setShowEmoji(false);
    try {
      await onSend(text, attempt.current.id, attempt.current.connectionVersion);
      attempt.current = undefined;
      setDraft("");
    } catch (problem) {
      setError(requestError(problem, "Couldn’t send your message. Use Send to try again."));
    } finally {
      setSending(false);
      requestAnimationFrame(() => input.current?.focus());
    }
  }

  function insertEmoji(emoji: string) {
    const field = input.current;
    if (!field) return;
    const { selectionStart, selectionEnd } = field;
    const next = draft.slice(0, selectionStart) + emoji + draft.slice(selectionEnd);
    if (next.length > messageLimit) return;

    setDraft(next);
    setShowEmoji(false);
    field.focus();
    requestAnimationFrame(() => {
      if (document.activeElement === field) {
        const caret = selectionStart + emoji.length;
        field.setSelectionRange(caret, caret);
      }
    });
  }

  return (
    <form
      onSubmit={(event) => void submit(event)}
      onKeyDown={(event) => {
        if (event.key === "Escape" && showEmoji) {
          setShowEmoji(false);
          emojiToggle.current?.focus();
        }
      }}
      className="border-t bg-background px-3 pt-2.5 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:px-5"
    >
      <div className="mx-auto w-full max-w-3xl">
        {error && (
          <p role="alert" className="mb-2 text-sm text-destructive">
            {error}
          </p>
        )}
        <div
          id={emojiId}
          hidden={!showEmoji}
          className="mb-2 max-h-[min(8rem,25dvh)] overflow-y-auto rounded-2xl border bg-background p-1"
        >
          <fieldset className="flex flex-wrap gap-0.5">
            <legend className="sr-only">Choose an emoji</legend>
            {emojiChoices.map(([emoji, label], index) => (
              <Button
                key={emoji}
                ref={index === 0 ? firstEmoji : undefined}
                type="button"
                variant="ghost"
                size="icon"
                className="size-[44px] text-xl"
                aria-label={label}
                onClick={() => insertEmoji(emoji)}
              >
                {emoji}
              </Button>
            ))}
          </fieldset>
        </div>
        <div className="flex min-w-0 items-end gap-1 rounded-3xl border bg-muted/40 p-1 focus-within:border-ring">
          <Button
            ref={emojiToggle}
            type="button"
            size="icon"
            variant="ghost"
            className="size-[44px] shrink-0 rounded-full text-muted-foreground"
            aria-label="Emoji picker"
            aria-expanded={showEmoji}
            aria-controls={emojiId}
            disabled={sending}
            onClick={() => setShowEmoji((open) => !open)}
          >
            <Smile className="size-5" />
          </Button>
          <textarea
            ref={input}
            rows={1}
            className="field-sizing-content max-h-24 min-h-[44px] min-w-0 flex-1 resize-none bg-transparent px-1 py-2 text-base leading-relaxed outline-none placeholder:text-muted-foreground"
            aria-label="Message"
            placeholder="Write a message…"
            maxLength={messageLimit}
            value={draft}
            readOnly={sending}
            onChange={(event) => {
              setDraft(event.target.value);
              setError("");
            }}
            onKeyDown={(event) => {
              if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
                event.preventDefault();
                event.currentTarget.form?.requestSubmit();
              }
            }}
          />
          <Button
            type="submit"
            size="icon"
            className="size-[44px] shrink-0 rounded-full"
            aria-label={sending ? "Sending message" : "Send message"}
            disabled={!draft.trim() || sending}
          >
            <Send className="size-4.5" />
          </Button>
        </div>
      </div>
    </form>
  );
}
