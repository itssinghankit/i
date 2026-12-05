

// Turns Gemini's plain text (## headings, - bullets, **bold**) into elements. Never injects HTML.
export function RichText({ text }) {
  const inline = (s, key) => s.split(/(\*\*[^*]+\*\*)/g).map((part, i) =>
    part.startsWith('**') && part.endsWith('**') ? <strong key={`${key}-${i}`}>{part.slice(2, -2)}</strong> : part);
  const out = [];
  let list = [];
  const flush = () => { if (list.length) { out.push(<ul key={`ul${out.length}`}>{list}</ul>); list = []; } };
  text.split('\n').forEach((raw, i) => {
    const line = raw.trim();
    if (!line) { flush(); return; }
    const h = line.match(/^#{1,4}\s+(.*)$/);
    const b = line.match(/^[-*•]\s+(.*)$/);
    if (h) { flush(); out.push(<h3 key={i}>{inline(h[1], i)}</h3>); }
    else if (b) list.push(<li key={i}>{inline(b[1], i)}</li>);
    else { flush(); out.push(<p key={i}>{inline(line, i)}</p>); }
  });
  flush();
  return <div className="summary">{out}</div>;
}

