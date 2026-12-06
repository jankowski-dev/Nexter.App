import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { useRef, type ClipboardEvent, type ReactNode } from 'react';
import { useLineSnapScroll } from '@/lib/use-line-snap-scroll';
import { htmlToMarkdown } from './note-format';

const INLINE_PATTERN =
  /(\*\*[^*]+\*\*)|(\*[^*]+\*)|(`[^`]+`)|(\[[^\]]+\]\((?:https?:\/\/)[^)\s]+\))/g;

function inlineNodes(text: string): ReactNode[] {
  const nodes: ReactNode[] = [];
  let last = 0;
  let index = 0;

  for (const match of text.matchAll(INLINE_PATTERN)) {
    const position = match.index ?? 0;
    if (position > last) nodes.push(text.slice(last, position));
    const token = match[0];

    if (token.startsWith('**')) {
      nodes.push(<strong key={`b-${index}`}>{token.slice(2, -2)}</strong>);
    } else if (token.startsWith('`')) {
      nodes.push(
        <code key={`c-${index}`} className="rounded bg-zinc-100 px-1 py-0.5 text-[0.9em]">
          {token.slice(1, -1)}
        </code>,
      );
    } else if (token.startsWith('[')) {
      const link = /^\[([^\]]+)\]\(([^)]+)\)$/.exec(token);
      nodes.push(
        link ? (
          <a
            key={`l-${index}`}
            href={link[2]}
            target="_blank"
            rel="noreferrer noopener"
            className="text-emerald-700 underline underline-offset-2"
          >
            {link[1]}
          </a>
        ) : (
          token
        ),
      );
    } else {
      nodes.push(<em key={`i-${index}`}>{token.slice(1, -1)}</em>);
    }

    last = position + token.length;
    index += 1;
  }

  if (last < text.length) nodes.push(text.slice(last));
  return nodes;
}

export function parseListLine(
  line: string,
): { ordered: boolean; marker: string; depth: number; text: string } | null {
  const match = /^(\s*)(- |\d+\.\s)(.*)$/.exec(line);
  if (!match) return null;
  const indentation = match[1] ?? '';
  const marker = match[2] ?? '';
  return {
    ordered: /^\d/.test(marker),
    marker: marker.trim(),
    depth: Math.floor(indentation.length / 2),
    text: match[3] ?? '',
  };
}

function lineNodes(line: string, index: number): ReactNode {
  if (line.startsWith('### ')) {
    return (
      <h3 key={index} className="mt-4 text-base font-semibold text-zinc-900">
        {inlineNodes(line.slice(4))}
      </h3>
    );
  }
  if (line.startsWith('## ')) {
    return (
      <h2 key={index} className="mt-4 text-lg font-semibold text-zinc-900">
        {inlineNodes(line.slice(3))}
      </h2>
    );
  }
  if (line.startsWith('# ')) {
    return (
      <h1 key={index} className="mt-4 text-xl font-semibold text-zinc-900">
        {inlineNodes(line.slice(2))}
      </h1>
    );
  }
  if (line.startsWith('> ')) {
    return (
      <blockquote key={index} className="border-l-2 border-emerald-300 pl-3 text-zinc-600 italic">
        {inlineNodes(line.slice(2))}
      </blockquote>
    );
  }
  const listLine = parseListLine(line);
  if (listLine) {
    return (
      <div
        key={index}
        className="flex gap-2 text-zinc-700"
        style={{ paddingLeft: `${listLine.depth * 16}px` }}
      >
        <span className={listLine.ordered ? 'text-zinc-400' : 'text-emerald-600'}>
          {listLine.ordered ? listLine.marker : '•'}
        </span>
        <span>{inlineNodes(listLine.text)}</span>
      </div>
    );
  }
  if (!line.trim()) return <div key={index} className="h-2" />;
  return (
    <p key={index} className="whitespace-pre-wrap text-zinc-700">
      {inlineNodes(line)}
    </p>
  );
}

export function NoteMarkdown({ value }: { value: string }) {
  if (!value.trim()) return <p className="text-[15px] text-zinc-500">Заметка пока пустая.</p>;

  return (
    <div className="space-y-1 text-[15px] leading-relaxed">
      {value.split(/\r?\n/).map((line, index) => lineNodes(line, index))}
    </div>
  );
}

export function NoteEditor({
  value,
  onChange,
  onRevert,
  canRevert = false,
}: {
  value: string;
  onChange: (value: string) => void;
  onRevert?: () => void;
  canRevert?: boolean;
}) {
  const ref = useRef<HTMLTextAreaElement>(null);
  useLineSnapScroll(ref);

  function handlePaste(event: ClipboardEvent<HTMLTextAreaElement>): void {
    const html = event.clipboardData.getData('text/html');
    if (!html.trim()) return;
    const markdown = htmlToMarkdown(html);
    if (!markdown) return;
    const textarea = event.currentTarget;
    event.preventDefault();
    const start = textarea.selectionStart;
    const end = textarea.selectionEnd;
    const next = `${value.slice(0, start)}${markdown}${value.slice(end)}`;
    onChange(next);
    requestAnimationFrame(() => {
      textarea.focus();
      const position = start + markdown.length;
      textarea.setSelectionRange(position, position);
    });
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-2">
      {canRevert && onRevert ? (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-emerald-200 bg-emerald-50/60 px-3 py-1.5 text-xs text-emerald-800">
          <span>
            ИИ отредактировал текст. Проверьте его и оставьте или верните исходный вариант.
          </span>
          <Button type="button" variant="ghost" className="h-7 px-2 text-xs" onClick={onRevert}>
            Вернуть исходный
          </Button>
        </div>
      ) : null}
      <Textarea
        ref={ref}
        className="drawer-scroll-hidden min-h-[160px] w-full flex-1 resize-none overflow-y-auto border-0 bg-transparent px-3 pb-8 font-sans text-[15px] leading-relaxed shadow-none focus:border-0 focus:ring-0"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        onPaste={handlePaste}
        placeholder="Пиши как в журнале: мысли, наблюдения, ссылки, списки…"
        aria-label="Текст заметки"
      />
    </div>
  );
}
