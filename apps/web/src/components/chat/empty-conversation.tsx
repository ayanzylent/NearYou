import { Heart, MessageCircle, Sparkles } from "lucide-react";

export function EmptyConversation() {
  return (
    <section
      aria-labelledby="empty-conversation-title"
      className="hidden min-h-0 min-w-0 overflow-y-auto bg-primary/[0.02] p-8 lg:grid"
    >
      <div className="m-auto max-w-sm text-center">
        <div aria-hidden="true" className="relative mx-auto mb-6 h-36 w-44">
          <span className="absolute inset-2 rounded-full border border-dashed border-primary/25" />
          <span className="absolute top-7 left-4 grid h-14 w-18 -rotate-12 place-items-center rounded-2xl rounded-bl-md bg-primary/10 text-primary">
            <Heart className="size-6" />
          </span>
          <span className="absolute right-4 bottom-5 grid h-17 w-21 rotate-12 place-items-center rounded-2xl rounded-br-md bg-primary text-primary-foreground">
            <MessageCircle className="size-8" />
          </span>
          <Sparkles className="absolute top-3 right-5 size-5 text-primary" />
        </div>
        <h2
          id="empty-conversation-title"
          className="text-[2rem]/tight font-semibold tracking-tight"
        >
          Good conversations start with a hello.
        </h2>
        <p className="mt-3 text-base leading-relaxed text-muted-foreground">
          Choose a conversation to read or reply.
        </p>
      </div>
    </section>
  );
}
