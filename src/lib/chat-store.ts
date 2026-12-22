import { create } from "zustand";
import { persist } from "zustand/middleware";

export type ChatRole = "user" | "assistant";

export type ChatMessage = {
  id: string;
  role: ChatRole;
  content: string;
};

export type Thread = {
  id: string;
  title: string;
  updatedAt: number;
  messages: ChatMessage[];
};

const NEW_TITLE = "محادثة جديدة";
const MAX_THREADS = 40;

type ChatState = {
  threads: Thread[];
  activeId: string | null;
  newThread: () => string;
  setActive: (id: string) => void;
  removeThread: (id: string) => void;
  appendMessage: (threadId: string, message: ChatMessage) => void;
  updateMessage: (threadId: string, messageId: string, content: string) => void;
  dropMessage: (threadId: string, messageId: string) => void;
};

function uid() {
  return crypto.randomUUID();
}

export const useChatStore = create<ChatState>()(
  persist(
    (set, get) => ({
      threads: [],
      activeId: null,
      newThread: () => {
        const id = uid();
        const thread: Thread = {
          id,
          title: NEW_TITLE,
          updatedAt: Date.now(),
          messages: [],
        };
        set({
          threads: [thread, ...get().threads].slice(0, MAX_THREADS),
          activeId: id,
        });
        return id;
      },
      setActive: (id) => set({ activeId: id }),
      removeThread: (id) => {
        const threads = get().threads.filter((thread) => thread.id !== id);
        const activeId = get().activeId === id ? (threads[0]?.id ?? null) : get().activeId;
        set({ threads, activeId });
      },
      appendMessage: (threadId, message) =>
        set({
          threads: get().threads.map((thread) => {
            if (thread.id !== threadId) return thread;
            const title =
              thread.title === NEW_TITLE && message.role === "user"
                ? message.content.replace(/\s+/g, " ").slice(0, 42)
                : thread.title;
            return {
              ...thread,
              title,
              updatedAt: Date.now(),
              messages: [...thread.messages, message],
            };
          }),
        }),
      updateMessage: (threadId, messageId, content) =>
        set({
          threads: get().threads.map((thread) => {
            if (thread.id !== threadId) return thread;
            return {
              ...thread,
              updatedAt: Date.now(),
              messages: thread.messages.map((message) =>
                message.id === messageId ? { ...message, content } : message,
              ),
            };
          }),
        }),
      dropMessage: (threadId, messageId) =>
        set({
          threads: get().threads.map((thread) => {
            if (thread.id !== threadId) return thread;
            return {
              ...thread,
              messages: thread.messages.filter((message) => message.id !== messageId),
            };
          }),
        }),
    }),
    { name: "alghulam-chats", skipHydration: true },
  ),
);

export function createMessage(role: ChatRole, content: string): ChatMessage {
  return { id: uid(), role, content };
}
