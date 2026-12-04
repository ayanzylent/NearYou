"use client";

import Image from "next/image";
import { useRef } from "react";
import type { Peer } from "./chat-api";
import { useMemberSession } from "./member-session";

export function ChatAvatar({ peer, size = 48 }: { peer: Peer; size?: 40 | 48 }) {
  const { refresh } = useMemberSession();
  const retriedUrl = useRef<string | undefined>(undefined);

  return (
    <span
      aria-hidden="true"
      className={`relative inline-grid shrink-0 place-items-center overflow-hidden rounded-full bg-primary/10 font-medium text-primary ${size === 40 ? "size-10" : "size-12"}`}
    >
      {peer.name[0]?.toUpperCase()}
      {peer.photoUrl && (
        <Image
          key={peer.photoUrl}
          src={peer.photoUrl}
          alt=""
          width={size}
          height={size}
          unoptimized
          referrerPolicy="no-referrer"
          onError={(event) => {
            const expired =
              Boolean(peer.photoExpiresAt) && Date.parse(peer.photoExpiresAt ?? "") <= Date.now();
            if (expired && retriedUrl.current !== peer.photoUrl) {
              retriedUrl.current = peer.photoUrl;
              refresh();
              return;
            }
            event.currentTarget.hidden = true;
          }}
          className="absolute inset-0 size-full object-cover object-[center_30%]"
        />
      )}
    </span>
  );
}
