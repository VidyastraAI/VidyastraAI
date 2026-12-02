import { Fragment } from 'react';
import './StudyNoteContent.css';

// Notes may include untrusted OCR or model output. Interpret a small Markdown
// subset as React elements; raw HTML, image loading, and links stay plain text.
const fence = /^\s*```([\w+-]*)\s*$/;
const heading = /^(#{1,6})\s+(.+)$/;
const rule = /^\s*(?:-{3,}|\*{3,}|_{3,})\s*$/;
const bullet = /^(\s*)([-*+]|\d+[.)])\s+(.*)$/;
const tableRule = /^\s*\|?\s*:?-{3,}:?\s*(?:\|\s*:?-{3,}:?\s*)+\|?\s*$/;
const cells = line => line.trim().replace(/^\||\|$/g, '').split(/\|/).map(cell => cell.trim());
const indentation = whitespace => whitespace.replace(/\t/g, '    ').length;

function mathText(value) {
  return value.replace(/\\mathcal\s*\{([^{}]+)\}/g, '$1')
    .replace(/\\(?:leq?|geq?|rightarrow|times|neq|cdot)(?![a-z])/g, command => ({
      '\\le': '\u2264', '\\leq': '\u2264', '\\ge': '\u2265', '\\geq': '\u2265', '\\rightarrow': '\u2192',
      '\\times': '\u00d7', '\\neq': '\u2260', '\\cdot': '\u00b7'
    })[command]);
}

function inline(value) {
  return value.split(/(`[^`\n]+`|\*\*[^*\n]+\*\*|__[^_\n]+__|\*[^*\n]+\*|\$[^$\n]+\$)/g)
    .map((part, index) => {
      if (part.startsWith('`') && part.endsWith('`') && part.length > 2) return <code key={index}>{part.slice(1, -1)}</code>;
      if ((part.startsWith('**') && part.endsWith('**') || part.startsWith('__') && part.endsWith('__')) && part.length > 4) {
        return <strong key={index}>{inline(part.slice(2, -2))}</strong>;
      }
      if (part.startsWith('*') && part.endsWith('*') && part.length > 2) return <em key={index}>{part.slice(1, -1)}</em>;
      if (part.startsWith('$') && part.endsWith('$') && part.length > 2) return <span key={index}>{mathText(part.slice(1, -1))}</span>;
      return <Fragment key={index}>{part}</Fragment>;
    });
}

function parseList(lines, start) {
  const items = [];
  const first = bullet.exec(lines[start]);
  const depth = indentation(first[1]);
  const ordered = /^\d/.test(first[2]);
  let end = start;
  while (end < lines.length) {
    const row = bullet.exec(lines[end]);
    if (!row || indentation(row[1]) < depth) break;
    if (indentation(row[1]) > depth) {
      const nested = parseList(lines, end);
      items.at(-1).nested.push(nested);
      end = nested.end;
    } else if (/^\d/.test(row[2]) !== ordered) break;
    else {
      items.push({ text: row[3], nested: [] });
      end += 1;
    }
  }
  return { ordered, items, end, first: ordered ? parseInt(first[2], 10) : undefined };
}

function listView(list, key) {
  const Tag = list.ordered ? 'ol' : 'ul';
  return (
    <Tag key={key} start={list.first}>
      {list.items.map((item, index) => (
        <li key={index}>{inline(item.text)}{item.nested.map((nested, pos) => listView(nested, pos))}</li>
      ))}
    </Tag>
  );
}

export default function StudyNoteContent({ value }) {
  const lines = value.replace(/\r\n?/g, '\n').split('\n');
  const blocks = [];
  let i = 0;
  const isTable = pos => lines[pos]?.includes('|') && tableRule.test(lines[pos + 1] || '');
  const newBlock = pos => heading.test(lines[pos]) || rule.test(lines[pos]) ||
    fence.test(lines[pos]) || bullet.test(lines[pos]) || isTable(pos);

  while (i < lines.length) {
    const start = i;
    const line = lines[i++];
    if (!line.trim()) continue;
    const codeFence = fence.exec(line);
    const title = heading.exec(line);
    if (codeFence) {
      const content = [];
      while (i < lines.length && !/^\s*```\s*$/.test(lines[i])) content.push(lines[i++]);
      if (i < lines.length) i++;
      blocks.push(<pre key={start}><code>{content.join('\n')}</code></pre>);
    } else if (title) {
      const H = 'h' + Math.min(title[1].length + 2, 6);
      blocks.push(<H key={start}>{inline(title[2])}</H>);
    } else if (rule.test(line)) {
      blocks.push(<hr key={start} />);
    } else if (isTable(start)) {
      const headers = cells(line);
      i++;
      const rows = [];
      while (i < lines.length && lines[i].includes('|') && cells(lines[i]).length === headers.length) {
        rows.push(cells(lines[i++]));
      }
      blocks.push(
        <div key={start} className="study-note-table">
          <table>
            <thead><tr>{headers.map((cell, n) => <th key={n} scope="col">{inline(cell)}</th>)}</tr></thead>
            <tbody>{rows.map((row, n) => <tr key={n}>{row.map((cell, pos) => <td key={pos}>{inline(cell)}</td>)}</tr>)}</tbody>
          </table>
        </div>
      );
    } else if (bullet.test(line)) {
      const list = parseList(lines, start);
      blocks.push(listView(list, start));
      i = list.end;
    } else {
      const paragraphs = [line];
      while (i < lines.length && lines[i].trim() && !newBlock(i)) paragraphs.push(lines[i++]);
      blocks.push(<p key={start}>{inline(paragraphs.join('\n'))}</p>);
    }
  }
  return <article className="study-note-content" aria-label="Generated lecture notes">{blocks}</article>;
}
