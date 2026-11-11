import Image from "next/image";
import type { Conversation } from "./chat-data";

export function ChatAvatar({
  conversation,
  size = 48,
}: {
  conversation: Conversation;
  size?: 40 | 48;
}) {
  return (
    <span
      aria-hidden="true"
      className={`relative inline-grid shrink-0 place-items-center overflow-hidden rounded-full bg-primary/10 font-medium text-primary ${size === 40 ? "size-10" : "size-12"}`}
    >
      {conversation.name[0]}
      <Image
        src={conversation.image}
        alt=""
        width={size}
        height={size}
        className="absolute inset-0 size-full object-cover object-[center_30%]"
      />
    </span>
  );
}
