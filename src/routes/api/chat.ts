import type { ReactNode } from "react";

function inline(text: string) {
  const re = /(\*\*[^*]+\*\*|`[^`]+`)/g;
  const nodes: ReactNode[] = [];
  let last = 0;
  let match: RegExpExecArray | null;
  let key = 0;
  while ((match = re.exec(text))) {
    if (match.index > last) nodes.push(text.slice(last, match.index));
    const token = match[0];
    if (token.startsWith("`")) {
      nodes.push(
        <code
          key={key}
          dir="ltr"
          className="rounded-xs bg-subtle px-1 font-mono text-sm text-fg"
        >
          {token.slice(1, -1)}
        </code>
      );
    } else {
      nodes.push(
        <strong key={key} className="font-semibold">
          {token.slice(2, -2)}
        </strong>
      );
    }
    last = match.index + token.length;
    key += 1;
  }
  if (last < text.length) nodes.push(text.slice(last));
  return <>{nodes}</>;
}

function TextBlocks({ source }: { source: string }) {
  const blocks = source.split(/\n{2,}/).filter((part) => part.trim().length > 0);
  return (
    <>
      {blocks.map((part, index) => {
        const lines = part.split("\n");
        const bullet = lines.every((line) => /^[-*]\s+/.test(line.trim()));
        const ordered = lines.every((line) => /^\d+[.)]\s+/.test(line.trim()));
        if (bullet || ordered) {
          const List = ordered ? "ol" : "ul";
          return (
            <List
              key={index}
              className={ordered ? "list-decimal space-y-1 pe-5" : "list-disc space-y-1 pe-5"}
            >
              {lines.map((line, lineIndex) => (
                <li key={lineIndex}>
                  {inline(line.replace(/^([-*]|\d+[.)])\s+/, ""))}
                </li>
              ))}
            </List>
          );
        }
        if (/^#{1,3}\s+/.test(lines[0] ?? "")) {
          return (
            <h2 key={index} className="font-display text-lg leading-snug text-fg">
              {inline((lines[0] ?? "").replace(/^#{1,3}\s+/, ""))}
            </h2>
          );
        }
        return (
          <p key={index}>
            {inline(part)}
          </p>
        );
      })}
    </>
  );
}

export function MarkdownText({ text }: { text: string }) {
  const imageMatch = text.match(/^!(?:\[([^\]]*)\])?\((data:image\/[^;]+;base64,[^)]+)\)\$/);
  if (imageMatch) {
    const alt = imageMatch[1] || "صورة من الغلام";
    const src = imageMatch[2];
    return (
      <div className="my-2 flex flex-col gap-2">
        <img
          src={src}
          alt={alt}
          className="max-h-96 w-auto rounded-lg border border-subtle object-contain"
        />
        <a
          href={src}
          download="ghoulam-image.png"
          className="w-fit rounded-md bg-subtle px-3 py-1.5 text-xs text-fg hover:opacity-80"
        >
          تحميل الصورة
        </a>
      </div>
    );
  }

  const parts = text.split("```");
  return (
    <div className="space-y-3 whitespace-pre-wrap text-base leading-relaxed">
      {parts.map((part, index) => {
        if (index % 2 === 1) {
          const newline = part.indexOf("\n");
          const code = newline === -1 ? part : part.slice(newline + 1);
          return (
            <pre
              key={index}
              dir="ltr"
              className="overflow-x-auto rounded-md bg-subtle p-4 font-mono text-sm leading-relaxed text-fg"
            >
              <code>{code.replace(/\n$/, "")}</code>
            </pre>
          );
        }
        if (!part.trim()) return null;
        return <TextBlocks key={index} source={part} />;
      })}
    </div>
  );
}
