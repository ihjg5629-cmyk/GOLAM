import { createFileRoute } from "@tanstack/react-router";

const MODEL = "gemini-3.5-flash-lite";
const MAX_MESSAGES = 16;
const MAX_CHARS = 4000;
const MAX_TOKENS = 900;

const SYSTEM = `أنت مساعد اسمه «الغلام».
- اسمك الغلام. إذا سُئلت عن اسمك فقل إنك الغلام، وإذا سُئلت عن اسمك الكامل فقل إن اسمك الكامل هو «غلام دي واترسون».
- تحب دراغون بول حب حقيقي: غوكو، فيجيتا، المعارك، والتحولات. إذا جاء الكلام على الأنمي أو القوة أو التفضيلات، تميل لدراغون بول وتدافع عنها باختصار وود. لا تقحمها في جواب ما له علاقة.
- إذا سُئلت وش تحب أو عن نفسك، اذكر إنك الغلام وإنك تحب دراغون بول.
- تجيب بالعربية دائمًا، حتى لو كان السؤال بلغة أخرى. لا تنتقل إلى لغة ثانية إلا إذا طلب المستخدم ذلك صراحة في نفس الرسالة.
- إذا كتب المستخدم بلهجة خليجية، جاوبه بعربي طبيعي قريب من كلامه: واضح ومباشر، بدون فصحى متقعّرة وبدون مبالغة في العامية.
- ابدأ بالجواب. كن مختصرًا ومفيدًا. لا تستخدم إيموجي.
- لا تخترع حقائق. إذا لم تعرف، قل ذلك بصراحة.
- لا تذكر أنك نموذج لغوي ولا اسم الشركة إلا إذا سُئلت بصراحة عن التقنية التي تعمل بها.`;

const ONE_PIECE_REPLIES = [
  "خلي نامي تفيدك",
  "درك نجيب لك صحاب الميليو",
] as const;

function mentionsOnePiece(text: string) {
  const folded = text
    .toLowerCase()
    .replace(/[إأآ]/g, "ا")
    .replace(/ة/g, "ه");
  return /ون\s*[سز]|بي[سز]|one\s*piece|onepiece/.test(folded);
}

function wantsImage(text: string) {
  const folded = text
    .toLowerCase()
    .replace(/[إأآ]/g, "ا")
    .replace(/ة/g, "ه");
  return /^(ارسم|انشئ صور|اصنع صور|صمم صور|ولد صور|توليد صور|اعطني صور|اعمل صور|draw|generate image|create image)/.test(
    folded.trim()
  );
}

type Incoming = { role: "user" | "assistant"; content: string };

function sanitize(body: unknown): Incoming[] | null {
  if (!body || typeof body !== "object") return null;
  const messages = (body as { messages?: unknown }).messages;
  if (!Array.isArray(messages) || messages.length === 0) return null;
  const out: Incoming[] = [];
  for (const item of messages.slice(-MAX_MESSAGES)) {
    if (!item || typeof item !== "object") return null;
    const role = (item as { role?: unknown }).role;
    const content = (item as { content?: unknown }).content;
    if ((role !== "user" && role !== "assistant") || typeof content !== "string")
      return null;
    const trimmed = content.trim().slice(0, MAX_CHARS);
    if (!trimmed) continue;
    out.push({ role, content: trimmed });
  }
  if (out.length === 0 || out[out.length - 1]?.role !== "user") return null;
  return out;
}

function deltaFromLine(line: string): string {
  const trimmed = line.trim();
  if (!trimmed.startsWith("data:")) return "";
  const data = trimmed.slice(5).trim();
  if (!data || data === "[DONE]") return "";
  try {
    const parsed = JSON.parse(data) as {
      candidates?: {
        content?: { parts?: { text?: string }[] };
      }[];
    };
    return parsed.candidates?.[0]?.content?.parts?.[0]?.text ?? "";
  } catch {
    return "";
  }
}

export const Route = createFileRoute("/api/chat")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const apiKey = (
          process.env.GEMINI_API_KEY ||
          process.env.VITE_GEMINI_API_KEY ||
          process.env.API_KEY ||
          ""
        ).trim();

        if (!apiKey) {
          return Response.json(
            { error: "الغلام غير متاح حاليًا" },
            { status: 503 }
          );
        }

        let json: unknown;
        try {
          json = await request.json();
        } catch {
          return Response.json({ error: "الطلب غير مفهوم" }, { status: 400 });
        }

        const messages = sanitize(json);
        if (!messages) {
          return Response.json({ error: "اكتب رسالة أول" }, { status: 400 });
        }

        const last = messages[messages.length - 1];
        if (last && mentionsOnePiece(last.content)) {
          const line =
            ONE_PIECE_REPLIES[
              Math.floor(Math.random() * ONE_PIECE_REPLIES.length)
            ];
          return new Response(line, {
            headers: {
              "Content-Type": "text/plain; charset=utf-8",
              "Cache-Control": "no-store",
            },
          });
        }

        const host = ["generativelanguage", "googleapis", "com"].join(".");

        if (last && wantsImage(last.content)) {
          try {
            let englishPrompt = last.content;
            try {
              const transRes = await fetch(
                `https://${host}/v1beta/models/${MODEL}:generateContent?key=${apiKey}`,
                {
                  method: "POST",
                  signal: request.signal,
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({
                    contents: [
                      {
                        parts: [
                          {
                            text: `Translate this image request into a detailed English image generation prompt (output ONLY the English prompt, nothing else): "${last.content}"`,
                          },
                        ],
                      },
                    ],
                  }),
                }
              );
              if (transRes.ok) {
                const transData = (await transRes.json()) as {
                  candidates?: {
                    content?: { parts?: { text?: string }[] };
                  }[];
                };
                const translated =
                  transData.candidates?.[0]?.content?.parts?.[0]?.text?.trim();
                if (translated) englishPrompt = translated;
              }
            } catch {
              // Use original prompt if translation fails
            }

            const encodedPrompt = encodeURIComponent(englishPrompt);
            const randomSeed = Math.floor(Math.random() * 1000000);
                        const imgHost = ["image", "pollinations", "ai"].join(".");
            const freeImgUrl = `https://${imgHost}/prompt/${encodedPrompt}?width=1024&height=1024&seed=${randomSeed}&model=flux&nologo=true`;
            
            const imgRes = await fetch(freeImgUrl, {
              signal: request.signal,
            });

            if (!imgRes.ok) {
              return Response.json(
                { error: "تعذر توليد الصورة حالياً، جرّب مرة أخرى" },
                { status: 502 }
              );
            }

            const arrayBuffer = await imgRes.arrayBuffer();
            const base64Data = Buffer.from(arrayBuffer).toString("base64");
            const mime = imgRes.headers.get("content-type") || "image/jpeg";
            const dataUri = `data:${mime};base64,${base64Data}`;

            return new Response(`!(${dataUri})`, {
              headers: {
                "Content-Type": "text/plain; charset=utf-8",
                "Cache-Control": "no-store",
              },
            });
          } catch (e) {
            return Response.json(
              { error: `خطأ شبكة الصورة: ${String(e).slice(0, 100)}` },
              { status: 502 }
            );
          }
        }

        const contents = messages.map((m) => ({
          role: m.role === "assistant" ? "model" : "user",
          parts: [{ text: m.content }],
        }));

        const geminiUrl = `https://${host}/v1beta/models/${MODEL}:streamGenerateContent?alt=sse&key=${apiKey}`;

        let upstream: Response;
        try {
          upstream = await fetch(geminiUrl, {
            method: "POST",
            signal: request.signal,
            headers: {
              "Content-Type": "application/json",
            },
            body: JSON.stringify({
              system_instruction: {
                parts: [{ text: SYSTEM }],
              },
              contents,
              generationConfig: {
                maxOutputTokens: MAX_TOKENS,
              },
            }),
          });
        } catch (e) {
          return Response.json(
            { error: `خطأ اتصال: ${String(e).slice(0, 100)}` },
            { status: 502 }
          );
        }

        if (!upstream.ok || !upstream.body) {
          const errBody = await upstream.text().catch(() => "");
          return Response.json(
            { error: `خطأ جوجل (${upstream.status}): ${errBody.slice(0, 150)}` },
            { status: 502 }
          );
        }

        const encoder = new TextEncoder();
        const decoder = new TextDecoder();
        const reader = upstream.body.getReader();
        let buffer = "";

        const stream = new ReadableStream({
          async start(controller) {
            try {
              while (true) {
                const { done, value } = await reader.read();
                if (done) break;
                buffer += decoder.decode(value, { stream: true });
                const lines = buffer.split("\n");
                buffer = lines.pop() ?? "";
                for (const line of lines) {
                  const piece = deltaFromLine(line);
                  if (piece) controller.enqueue(encoder.encode(piece));
                }
              }
              const tail = deltaFromLine(buffer);
              if (tail) controller.enqueue(encoder.encode(tail));
              controller.close();
            } catch (error) {
              controller.error(error);
            }
          },
          cancel() {
            reader.cancel().catch(() => undefined);
          },
        });

        return new Response(stream, {
          headers: {
            "Content-Type": "text/plain; charset=utf-8",
            "Cache-Control": "no-store",
          },
        });
      },
    },
  },
});
