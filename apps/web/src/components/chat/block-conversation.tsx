"use client";

import { Ban } from "lucide-react";
import { type RefObject, useRef } from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";

export function BlockConversation({
  name,
  blocked,
  onBlock,
  heading,
}: {
  name: string;
  blocked?: boolean;
  onBlock: () => void;
  heading: RefObject<HTMLHeadingElement | null>;
}) {
  const cancelRef = useRef<HTMLButtonElement>(null);
  const confirmed = useRef(false);

  return (
    <Dialog>
      {!blocked && (
        <DialogTrigger asChild>
          <Button
            type="button"
            variant="ghost"
            className="min-h-11 shrink-0 px-2.5 text-sm text-muted-foreground sm:px-3"
          >
            <Ban className="size-4" aria-hidden="true" />
            Block
          </Button>
        </DialogTrigger>
      )}
      <DialogContent
        showCloseButton={false}
        className="max-h-[calc(100dvh-2rem)] gap-4 overflow-y-auto p-5 sm:max-w-sm sm:p-6"
        onOpenAutoFocus={(event) => {
          event.preventDefault();
          cancelRef.current?.focus();
        }}
        onCloseAutoFocus={(event) => {
          if (confirmed.current) {
            event.preventDefault();
            heading.current?.focus();
          }
        }}
      >
        <span className="grid size-11 place-items-center rounded-full bg-destructive/10 text-destructive">
          <Ban className="size-5" aria-hidden="true" />
        </span>
        <DialogTitle className="text-xl leading-snug font-semibold">Block {name}?</DialogTitle>
        <DialogDescription className="text-base leading-relaxed">
          This conversation will end, and you won’t be able to contact each other. They won’t be
          notified.
        </DialogDescription>
        <DialogFooter>
          <DialogClose asChild>
            <Button
              ref={cancelRef}
              type="button"
              variant="outline"
              className="min-h-11 px-4 text-base"
            >
              Cancel
            </Button>
          </DialogClose>
          <DialogClose asChild>
            <Button
              type="button"
              variant="destructive"
              className="min-h-11 px-4 text-base"
              onClick={() => {
                confirmed.current = true;
                onBlock();
              }}
            >
              Block
            </Button>
          </DialogClose>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
