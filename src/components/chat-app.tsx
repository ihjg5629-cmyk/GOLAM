import { useEffect, useRef, useState } from "react";
import { ArrowUp, Menu, Plus, Square, Trash2, X } from "lucide-react";
import { previewPathPrefix } from "@/lib/preview-path-prefix";
import { createMessage, useChatStore, type ChatMessage } from "@/lib/chat-store";
import { cn } from "@/lib/utils";
import { MarkdownText } from "@/components/markdown-text";

const SUGGESTIONS = [
  "مين أقوى، غوكو ولا فيجيتا؟",
  "اشرح لي فكرة صعبة ببساطة",
  "اكتب لي رسالة قصيرة ولبقة",
  "وش رأيك في ون بيس؟",
];

function apiUrl(path: string) {
  const prefix = previewPathPrefix(window.location.hostname, window.location.pathname) ?? "";
  return `${prefix}${path}`;
}

function dayLabel(ts: number) {
  return new Date(ts).toLocaleDateString("ar", { day: "numeric", month: "short" });
}

function Sidebar({
  threads,
  activeId,
  confirmId,
  onConfirm,
  onNew,
  onClose,
}: {
  threads: { id: string; title: string; updatedAt: number }[];
  activeId: string | null;
  confirmId: string | null;
  onConfirm: (id: string | null) => void;
  onNew: () => void;
  onClose?: () => void;
}) {
  return (
    <div className="flex h-full w-full flex-col bg-bg">
      <div className="flex items-center gap-1 px-3 py-3">
        {onClose ? (
          <button
            type="button"
            className="press inline-flex size-11 items-center justify-center rounded-md text-faint hover:bg-subtle hover:text-fg"
            onClick={onClose}
            aria-label="إغلاق القائمة"
          >
            <X className="size-5" strokeWidth={1.75} />
          </button>
        ) : null}
        <p className="min-w-0 flex-1 truncate px-2 font-display text-xl leading-none">الغلام</p>
        <button
          type="button"
          className="press inline-flex size-11 items-center justify-center rounded-md text-fg hover:bg-subtle"
          onClick={onNew}
          aria-label="محادثة جديدة"
        >
          <Plus className="size-5" strokeWidth={1.75} />
        </button>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto px-3 pb-4">
        {threads.length === 0 ? (
          <p className="px-2 py-6 text-sm text-faint">ما فيه محادثات بعد</p>
        ) : (
          <ul className="flex flex-col gap-1">
            {threads.map((thread) => {
              const selected = thread.id === activeId;
              return (
                <li key={thread.id}>
                  <div
                    className={cn(
                      "flex items-center gap-1 rounded-md pe-1",
                      selected ? "bg-subtle" : "hover:bg-elevated",
                    )}
                  >
                    <button
                      type="button"
                      className="min-h-11 min-w-0 flex-1 truncate px-3 text-start text-sm"
                      onClick={() => {
                        useChatStore.getState().setActive(thread.id);
                        onClose?.();
                        onConfirm(null);
                      }}
                    >
                      {thread.title}
                    </button>
                    <button
                      type="button"
                      className="press inline-flex size-11 shrink-0 items-center justify-center rounded-sm text-faint hover:text-fg"
                      aria-label={confirmId === thread.id ? "تأكيد الحذف" : "حذف المحادثة"}
                      onClick={() => {
                        if (confirmId === thread.id) {
                          useChatStore.getState().removeThread(thread.id);
                          onConfirm(null);
                        } else {
                          onConfirm(thread.id);
                        }
                      }}
                    >
                      <Trash2 className="size-4" strokeWidth={1.75} />
                    </button>
                  </div>
                  <p className="px-3 pb-2 text-xs text-faint">{dayLabel(thread.updatedAt)}</p>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}

export function ChatApp() {
  const threads = useChatStore((state) => state.threads);
  const activeId = useChatStore((state) => state.activeId);
  const [draft, setDraft] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [streaming, setStreaming] = useState(false);
  const [drawer, setDrawer] = useState(false);
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const scrollerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  const active = threads.find((thread) => thread.id === activeId) ?? null;
  const messages = active?.messages ?? [];

  useEffect(() => {
    void useChatStore.persist.rehydrate();
  }, []);

  useEffect(() => {
    const node = scrollerRef.current;
    if (!node) return;
    node.scrollTop = node.scrollHeight;
  }, [messages, streaming]);

  useEffect(() => {
    if (!drawer) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setDrawer(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [drawer]);

  function openFresh() {
    const current = useChatStore.getState();
    const thread = current.threads.find((item) => item.id === current.activeId);
    if (thread && thread.messages.length === 0) {
      setDrawer(false);
      inputRef.current?.focus();
      return;
    }
    current.newThread();
    setError(null);
    setDrawer(false);
    inputRef.current?.focus();
  }

  async function send(text: string) {
    const content = text.trim();
    if (!content || streaming) return;
    if (content.length > 4000) {
      setError("الرسالة طويلة. قصّرها شوي.");
      return;
    }

    const store = useChatStore.getState();
    let threadId = store.activeId;
    const existing = store.threads.find((thread) => thread.id === threadId);
    if (!threadId || !existing) threadId = store.newThread();

    const user = createMessage("user", content);
    const assistant = createMessage("assistant", "");
    store.appendMessage(threadId, user);
    store.appendMessage(threadId, assistant);
    setDraft("");
    setError(null);
    setStreaming(true);
    setDrawer(false);

    const history: Pick<ChatMessage, "role" | "content">[] = [
      ...(existing?.messages ?? []),
      user,
    ]
      .filter((message) => message.content.trim())
      .slice(-16)
      .map((message) => ({ role: message.role, content: message.content }));

    const controller = new AbortController();
    abortRef.current = controller;

    try {
      const response = await fetch(apiUrl("/api/chat"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ messages: history }),
        signal: controller.signal,
      });

      if (!response.ok || !response.body) {
        const payload = (await response.json().catch(() => null)) as { error?: string } | null;
        throw new Error(payload?.error || "ما قدر الغلام يرد الحين. جرّب مرة ثانية.");
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let acc = "";
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        acc += decoder.decode(value, { stream: true });
        useChatStore.getState().updateMessage(threadId, assistant.id, acc);
      }
      acc += decoder.decode();
      if (!acc.trim()) {
        useChatStore.getState().dropMessage(threadId, assistant.id);
        setError("الغلام ما كتب شيء. جرّب مرة ثانية.");
      } else {
        useChatStore.getState().updateMessage(threadId, assistant.id, acc);
      }
    } catch (err) {
      if (controller.signal.aborted) {
        const latest = useChatStore
          .getState()
          .threads.find((thread) => thread.id === threadId)
          ?.messages.find((message) => message.id === assistant.id);
        if (!latest?.content.trim()) {
          useChatStore.getState().dropMessage(threadId, assistant.id);
        }
      } else {
        useChatStore.getState().dropMessage(threadId, assistant.id);
        setError(err instanceof Error ? err.message : "صار خلل. جرّب مرة ثانية.");
      }
    } finally {
      if (abortRef.current === controller) abortRef.current = null;
      setStreaming(false);
    }
  }

  function stop() {
    abortRef.current?.abort();
  }

  return (
    <div className="flex h-dvh bg-bg text-fg">
      <aside className="hidden w-72 shrink-0 border-e border-line md:flex">
        <Sidebar
          threads={threads}
          activeId={activeId}
          confirmId={confirmId}
          onConfirm={setConfirmId}
          onNew={openFresh}
        />
      </aside>

      {drawer ? (
        <div className="fixed inset-0 z-40 md:hidden" role="dialog" aria-modal="true" aria-label="المحادثات">
          <button
            type="button"
            className="absolute inset-0 bg-bg/70"
            aria-label="إغلاق"
            onClick={() => setDrawer(false)}
          />
          <div className="drawer-panel absolute inset-y-0 start-0 flex w-72 border-e border-line">
            <Sidebar
              threads={threads}
              activeId={activeId}
              confirmId={confirmId}
              onConfirm={setConfirmId}
              onNew={openFresh}
              onClose={() => setDrawer(false)}
            />
          </div>
        </div>
      ) : null}

      <main className="flex min-w-0 flex-1 flex-col">
        <header className="flex h-16 shrink-0 items-center gap-2 border-b border-line px-3 md:px-5">
          <button
            type="button"
            className="press inline-flex size-11 items-center justify-center rounded-md text-fg hover:bg-subtle md:hidden"
            aria-label="المحادثات"
            onClick={() => setDrawer(true)}
          >
            <Menu className="size-5" strokeWidth={1.75} />
          </button>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-medium">{active?.title ?? "الغلام"}</p>
            <p className="text-xs text-faint">يتكلم عربي · يحب دراغون بول</p>
          </div>
          <button
            type="button"
            className="press hidden h-11 items-center gap-2 rounded-md px-3 text-sm text-muted hover:bg-subtle md:inline-flex"
            onClick={openFresh}
          >
            <Plus className="size-4" strokeWidth={1.75} />
            جديد
          </button>
        </header>

        <div ref={scrollerRef} className="min-h-0 flex-1 overflow-y-auto">
          {messages.length === 0 ? (
            <div className="mx-auto flex h-full max-w-2xl flex-col justify-end px-5 pb-8 md:justify-center">
              <p className="font-display text-2xl leading-none">الغلام</p>
              <p className="mt-4 max-w-md text-base text-muted">
                اسأل اللي تبي. يجاوبك بالعربي، ويحب دراغون بول.
              </p>
              <div className="mt-8 grid grid-cols-1 gap-2 sm:grid-cols-2">
                {SUGGESTIONS.map((suggestion) => (
                  <button
                    key={suggestion}
                    type="button"
                    className="press min-h-11 rounded-lg border border-line bg-elevated px-4 py-3 text-start text-sm text-fg hover:bg-subtle"
                    onClick={() => void send(suggestion)}
                  >
                    {suggestion}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <div className="mx-auto flex max-w-2xl flex-col gap-6 px-5 py-6">
              {messages.map((message) => (
                <article key={message.id} className="msg-in">
                  {message.role === "user" ? (
                    <div className="max-w-lg rounded-lg bg-subtle px-4 py-3">
                      <p className="mb-1 text-xs text-faint">أنت</p>
                      <p className="whitespace-pre-wrap text-base">{message.content}</p>
                    </div>
                  ) : (
                    <div>
                      <p className="mb-2 text-xs text-faint">الغلام</p>
                      {message.content ? (
                        <MarkdownText text={message.content} />
                      ) : (
                        <p className="text-sm text-muted">يكتب…</p>
                      )}
                    </div>
                  )}
                </article>
              ))}
            </div>
          )}
        </div>

        <form
          className="composer-bar shrink-0 border-t border-line px-4 pt-3"
          onSubmit={(event) => {
            event.preventDefault();
            void send(draft);
          }}
        >
          <div className="mx-auto flex max-w-2xl items-end gap-2">
            <label className="min-w-0 flex-1">
              <span className="sr-only">رسالتك</span>
              <textarea
                ref={inputRef}
                value={draft}
                rows={1}
                placeholder="اكتب للغلام…"
                className="composer-input max-h-36 min-h-11 w-full resize-none rounded-lg border border-line bg-elevated px-4 py-3 text-base text-fg outline-none placeholder:text-faint focus:border-muted"
                onChange={(event) => setDraft(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
                    event.preventDefault();
                    void send(draft);
                  }
                }}
              />
            </label>
            {streaming ? (
              <button
                type="button"
                className="press inline-flex size-11 shrink-0 items-center justify-center rounded-md bg-accent text-ink"
                aria-label="إيقاف"
                onClick={stop}
              >
                <Square className="size-4" strokeWidth={1.75} />
              </button>
            ) : (
              <button
                type="submit"
                className="press inline-flex size-11 shrink-0 items-center justify-center rounded-md bg-accent text-ink disabled:opacity-40"
                aria-label="إرسال"
                disabled={!draft.trim()}
              >
                <ArrowUp className="size-5" strokeWidth={1.75} />
              </button>
            )}
          </div>
          {error ? <p className="mx-auto mt-2 max-w-2xl text-sm text-danger">{error}</p> : null}
        </form>
      </main>
    </div>
  );
}
