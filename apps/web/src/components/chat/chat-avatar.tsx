"use client";

import Image from "next/image";
import type { Peer } from "./chat-api";

export function ChatAvatar({ peer, size = 48 }: { peer: Peer; size?: 40 | 48 }) {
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
          onError={(event) => {
            event.currentTarget.hidden = true;
          }}
          className="absolute inset-0 size-full object-cover object-[center_30%]"
        />
      )}
    </span>
  );
}
