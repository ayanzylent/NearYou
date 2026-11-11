type MessageGroup = {
  direction: "incoming" | "outgoing";
  lines: readonly string[];
  time: string;
};

type SampleConversation = {
  id: string;
  name: string;
  neighborhood: string;
  image: string;
  day: string;
  inboxTime?: string;
  unread?: boolean;
  messages: readonly MessageGroup[];
};

const sampleConversations = [
  {
    id: "ananya",
    name: "Ananya",
    neighborhood: "Indiranagar",
    image: "/images/chat-ananya.jpg",
    day: "Today",
    unread: true,
    messages: [
      { direction: "incoming", lines: ["Hey! Nice to meet you here 🙂"], time: "7:12 pm" },
      { direction: "outgoing", lines: ["Hey Ananya! How’s your week going?"], time: "7:14 pm" },
      {
        direction: "incoming",
        lines: [
          "Pretty good! Finally found time to finish the book I’ve been carrying around everywhere.",
          "How about you?",
        ],
        time: "7:16 pm",
      },
      {
        direction: "outgoing",
        lines: ["A slow evening, a good playlist, and probably too much coffee ☕"],
        time: "7:18 pm",
      },
      {
        direction: "incoming",
        lines: ["That sounds like my kind of evening 🙂"],
        time: "7:19 pm",
      },
    ],
  },
  {
    id: "kavya",
    name: "Kavya",
    neighborhood: "Jayanagar",
    image: "/images/chat-kavya.jpg",
    day: "Yesterday",
    inboxTime: "Yesterday",
    messages: [
      {
        direction: "incoming",
        lines: ["Hey! I’m usually on my second coffee by now."],
        time: "4:32 pm",
      },
      { direction: "outgoing", lines: ["A fellow coffee person, I see!"], time: "4:35 pm" },
    ],
  },
  {
    id: "meera",
    name: "Meera",
    neighborhood: "Koramangala",
    image: "/images/chat-meera.jpg",
    day: "Monday",
    inboxTime: "Monday",
    messages: [{ direction: "incoming", lines: ["Hey! Lovely to meet you."], time: "6:10 pm" }],
  },
] as const satisfies readonly SampleConversation[];

export type ConversationId = (typeof sampleConversations)[number]["id"];
export type Conversation = SampleConversation & { id: ConversationId };
export const conversations: readonly Conversation[] = sampleConversations;

export function getConversation(id: string | null): Conversation | undefined {
  return conversations.find((conversation) => conversation.id === id);
}
