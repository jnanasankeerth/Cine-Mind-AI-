import type { ReactNode } from 'react';

function renderInline(text: string): ReactNode[] {
  // First normalize awkward markdown combos like "**Name*** as Role" or trailing lone asterisks
  const cleaned = text.replace(/\*{3,}/g, '**');
  const segments: ReactNode[] = [];
  const regex = /(\*\*[^*]+\*\*|\*[^*\n]+\*)/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let key = 0;

  while ((match = regex.exec(cleaned)) !== null) {
    if (match.index > lastIndex) {
      segments.push(cleaned.slice(lastIndex, match.index));
    }
    const token = match[0];
    if (token.startsWith('**') && token.endsWith('**') && token.length > 4) {
      segments.push(
        <strong key={key++} className="font-semibold text-white">
          {token.slice(2, -2)}
        </strong>
      );
    } else if (token.startsWith('*') && token.endsWith('*') && token.length > 2) {
      segments.push(
        <em key={key++} className="italic text-zinc-200">
          {token.slice(1, -1)}
        </em>
      );
    }
    lastIndex = match.index + token.length;
  }

  if (lastIndex < cleaned.length) {
    segments.push(cleaned.slice(lastIndex));
  }
  return segments;
}

export function MarkdownText({ content }: { content: string }) {
  const lines = content.replace(/\r\n/g, '\n').split('\n');
  const elements: ReactNode[] = [];
  let i = 0;
  let key = 0;

  while (i < lines.length) {
    const rawLine = lines[i];
    const line = rawLine.trim();

    if (!line) {
      i++;
      continue;
    }

    // Headings (#, ##, ###)
    const headingMatch = line.match(/^#{1,4}\s+(.+)$/);
    if (headingMatch) {
      elements.push(
        <h3
          key={key++}
          className="font-display text-[15px] font-semibold tracking-tight text-white pt-2 first:pt-0"
        >
          {renderInline(headingMatch[1].trim())}
        </h3>
      );
      i++;
      continue;
    }

    // Unordered list items (* item, - item, • item)
    if (/^[-*•]\s+/.test(line)) {
      const items: string[] = [];
      while (i < lines.length && /^[-*•]\s+/.test(lines[i].trim())) {
        items.push(lines[i].trim().replace(/^[-*•]\s+/, ''));
        i++;
      }
      elements.push(
        <ul key={key++} className="space-y-1.5 pl-4 list-disc marker:text-[#f062a2]/90">
          {items.map((item, idx) => (
            <li key={idx} className="leading-[1.6]">
              {renderInline(item)}
            </li>
          ))}
        </ul>
      );
      continue;
    }

    // Ordered list items (1. item)
    if (/^\d+\.\s+/.test(line)) {
      const items: string[] = [];
      while (i < lines.length && /^\d+\.\s+/.test(lines[i].trim())) {
        items.push(lines[i].trim().replace(/^\d+\.\s+/, ''));
        i++;
      }
      elements.push(
        <ol
          key={key++}
          className="space-y-1.5 pl-5 list-decimal marker:text-zinc-400 marker:font-mono marker:text-xs"
        >
          {items.map((item, idx) => (
            <li key={idx} className="leading-[1.6]">
              {renderInline(item)}
            </li>
          ))}
        </ol>
      );
      continue;
    }

    // Check if consecutive lines look like a cast/character block when they are short lines starting with ** or *
    const paragraphLines: string[] = [line];
    i++;
    while (i < lines.length) {
      const next = lines[i].trim();
      if (!next || /^#{1,4}\s+/.test(next) || /^[-*•]\s+/.test(next) || /^\d+\.\s+/.test(next)) {
        break;
      }
      paragraphLines.push(next);
      i++;
    }

    elements.push(
      <p key={key++} className="whitespace-pre-line leading-[1.65]">
        {renderInline(paragraphLines.join('\n'))}
      </p>
    );
  }

  return <div className="space-y-2.5 text-[15px] text-zinc-200">{elements}</div>;
}
