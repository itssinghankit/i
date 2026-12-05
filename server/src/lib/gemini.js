// Gemini (Google AI Studio). Two jobs:
//   summarizeBook – what the book is about and who wrote it (looked up with Google Search), plus a summary
//                   of the learnings you saved from it
//   explainLearning – one learning: a short summary, an example, and where / for what it helps
//   readImage     – the text in a photo (book page, note, whiteboard), line by line
//   rewriteScript – 3 better, human, storytelling ways to say one line of a travel-video script, same language,
//                   written as the next sentence of the whole script (no re-describing what was already said)
// The key and models come from config (GEMINI_API_KEY, GEMINI_MODEL, GEMINI_FALLBACK_MODELS). Tests pass a fake
// instead (createApp options).
// Models: the "Lite" Flash models answer in ~2–4 s; the full Flash ones took 35–60 s+ (Dec 2026 tests), too slow to wait
// for in the app. When Gemini is busy (503 / 429) or slow, the next model in the list is tried, within one time budget.
const API = 'https://generativelanguage.googleapis.com/v1beta/models';

const fail = (status, msg) => Object.assign(new Error(msg), { status });
const BUSY = new Set([429, 500, 503]);

export function geminiClient({ geminiKey, geminiModel, geminiFallbackModels = [] }) {
  const models = [geminiModel, ...geminiFallbackModels.filter((m) => m && m !== geminiModel)];

  // One request to one model, with its own time limit. Returns { res, body } or throws (timeout / network).
  async function ask(model, payload, ms) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), ms);
    try {
      const res = await fetch(`${API}/${encodeURIComponent(model)}:generateContent`, {
        method: 'POST', signal: ctrl.signal,
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': geminiKey },
        body: JSON.stringify(payload),
      });
      return { res, body: await res.json().catch(() => ({})) };
    } finally { clearTimeout(timer); }
  }

  // json: ask Gemini to answer with JSON only (used for the 3 script variations).
  // timeoutMs is the whole budget across models; each try gets at most perTryMs of it.
  async function generate(parts, { search = false, json = false, timeoutMs = 45000, perTryMs = 20000 } = {}) {
    if (!geminiKey) throw fail(503, 'Gemini key not set: add GEMINI_API_KEY on the server');
    const payload = {
      contents: [{ role: 'user', parts }],
      ...(search ? { tools: [{ google_search: {} }] } : {}),
      ...(json ? { generationConfig: { responseMimeType: 'application/json', temperature: 1 } } : {}),
    };
    const deadline = Date.now() + timeoutMs;
    let lastProblem = 'Gemini is busy right now, try again in a minute';
    for (const model of models) {
      const left = deadline - Date.now();
      if (left < 3000) break;
      let res, body;
      try {
        ({ res, body } = await ask(model, payload, Math.min(perTryMs, left)));
      } catch (e) {
        lastProblem = e.name === 'AbortError' ? 'Gemini took too long, try again' : `Could not reach Gemini: ${e.message}`;
        continue; // slow or unreachable: try the next model
      }
      if (!res.ok) {
        if (BUSY.has(res.status) || res.status === 404) { lastProblem = `Gemini: ${body.error?.message || res.statusText}`; continue; }
        // Anything else (e.g. "API key not valid") won't get better with another model.
        throw fail(502, `Gemini: ${body.error?.message || res.statusText}`);
      }
      const cand = body.candidates?.[0];
      const text = (cand?.content?.parts || []).map((p) => p.text || '').join('').trim();
      const sources = (cand?.groundingMetadata?.groundingChunks || [])
        .map((c) => c.web).filter((w) => w?.uri)
        .map((w) => ({ title: w.title || w.uri, url: w.uri }));
      if (!text) { lastProblem = cand?.finishReason ? `Gemini returned no text (${cand.finishReason})` : 'Gemini returned no text'; continue; }
      return { text, sources, model };
    }
    throw fail(504, lastProblem);
  }

  return {
    model: geminiModel,

    async summarizeBook(book, learnings) {
      const mine = learnings.length
        ? learnings.map((l, i) => `${i + 1}. ${l.title}${l.description ? ` — ${l.description}` : ''}`).join('\n')
        : '(none saved yet)';
      const prompt = [
        `Book: "${book.title}"${book.author ? ` by ${book.author}` : ''}.`,
        book.category ? `The reader files it under: ${book.category}.` : '',
        book.about ? `The reader's own note on what it is about: ${book.about}` : '',
        '',
        'Learnings the reader saved while reading it:',
        mine,
        '',
        'Write a short, friendly summary in plain, easy English (short sentences), in four sections.',
        'Start each section with its heading line, written exactly like this and nothing else on that line:',
        '## Your learnings', '## What the book is about', '## About the author', '## More learnings from this book',
        'What goes in each section:',
        '- Your learnings: summarise the reader\'s saved learnings above in 3–6 bullet points (lines starting with "- "). If there are none, say so in one line.',
        '- What the book is about: 4–6 sentences, using Google Search for facts about this exact book.',
        '- About the author: 2–4 sentences (who they are, what else they wrote).',
        '- More learnings from this book: 4–6 bullet points, each one short lesson (one sentence) the book teaches that is NOT already in the reader\'s saved learnings above. Use Google Search to find what the book really teaches. Do not repeat or reword their saved learnings.',
        'No intro or outro text outside these sections. If you cannot identify the book, say so in "What the book is about".',
      ].filter((l) => l !== '').join('\n');
      // With Google Search for fresh facts. If search is refused (e.g. the free plan's search allowance is used up),
      // write it from Gemini's own knowledge instead, and say so (searched: false).
      try {
        return { ...(await generate([{ text: prompt }], { search: true, timeoutMs: 35000, perTryMs: 25000 })), searched: true };
      } catch (e) {
        if (!/quota|rate|limit|busy|too long/i.test(e.message)) throw e;
        const plain = prompt.replace('using Google Search for facts about this exact book', 'from what you know about this exact book');
        return { ...(await generate([{ text: plain }], { timeoutMs: 20000, perTryMs: 12000 })), sources: [], searched: false };
      }
    },

    async explainLearning(learning, { category, book } = {}) {
      const prompt = [
        `Something the reader wrote down as a life lesson: "${learning.title}"`,
        learning.description ? `Their own notes on it: ${learning.description}` : '',
        category ? `They filed it under: ${category.title}.` : '',
        book ? `They learned it from the book "${book.title}"${book.author ? ` by ${book.author}` : ''}.` : '',
        '',
        'Explain it back to them in plain, easy English (short sentences, friendly), in three sections.',
        'Start each section with its heading line, written exactly like this and nothing else on that line:',
        '## In short', '## Example', '## Where it helps',
        'What goes in each section:',
        '- In short: 2–3 sentences on what the learning really means.',
        '- Example: one concrete, everyday example (a short story of a real-life moment) that shows it in action.',
        '- Where it helps: 3–5 bullet points (lines starting with "- "): situations or parts of life where using it is beneficial, and what it gives you there.',
        'No intro or outro text outside these sections.',
      ].filter((l) => l !== '').join('\n');
      const { text } = await generate([{ text: prompt }]);
      return text;
    },

    // story: the script in order [{ kind: 'scene' | 'script', text, target }], the line being rewritten marked.
    // ask: the creator's own wish for these versions (optional).
    async rewriteScript(text, { title, story = [], ask = '' } = {}) {
      const shown = story.map((b) => (b.kind === 'scene' ? `[SCENE: ${b.text}]` : b.target ? `>>> ${b.text}` : `- ${b.text}`)).join('\n');
      const hasScene = story.some((b) => b.kind === 'scene');
      const prompt = [
        'You help a travel vlogger write the voice-over script for their video. The script is spoken in order, like one continuous story.',
        title ? `Video: "${title}"` : '',
        `THE LINE TO REWRITE (the creator's own words; every fact in it must stay true): "${text}"`,
        ...(shown ? [
          '',
          'The whole script, in order. [SCENE: …] lines are the creator\'s notes about what is on screen (never spoken). Lines starting with "- " are spoken. The line marked ">>>" is the one to rewrite:',
          shown,
        ] : []),
        ...(ask ? ['', `THE CREATOR'S WISH FOR THESE VERSIONS (follow it closely; it overrides the style rules below, but never the facts or the language of the line): "${ask}"`] : []),
        '',
        'Rules:',
        '- Keep every fact of the line exactly true (e.g. if it says it was crowded, it stays crowded). Do not add new events or facts.',
        '- Write in exactly the same language and the same script/alphabet as the line (e.g. Hindi in Devanagari stays Devanagari; Hinglish in English letters stays Hinglish; English stays English).',
        '- Use only everyday spoken words, the way young Indians actually talk on camera. For Hindi or Hinglish: no formal/shuddh Hindi words that people rarely say in conversation; use the common English word instead, written in the same alphabet as the line (e.g. say "enjoy kiya" not "anand liya", "full mazaa aaya" not "atyant aanand aaya", "finally pahunch gaye" not "antatah pahunche", "plan" not "yojana", "time" not "samay" when that is how people say it).',
        '- It must read as the next sentence of the same story: continue naturally from the spoken line just before it (a small connecting word is fine), and lead smoothly into the line after it.',
        '- Never repeat what earlier lines already said: no describing the place, time, weather, light or mood again if an earlier line already did, and do not reuse their phrases or openings (e.g. do not start again with "subah subah" or "jab hum pahuche" if that was already said).',
        ...(hasScene ? ['- Use the scene above the line only for a fresh detail that no earlier line under that same scene has mentioned yet, and only if it fits the line; otherwise just keep the mood. Do not describe the shot like a camera direction.'] : []),
        '- Make it sound like a real person telling a story to a friend on camera: warm, vivid, natural, easy to say out loud. Not robotic, no clichés like "breathtaking" or "hidden gem".',
        '- Keep it about the same length as the line.',
        '- Give exactly 3 clearly different versions (e.g. one calm, one excited, one with a small surprise or question).',
        'Answer with only a JSON array of 3 strings.',
      ].filter(Boolean).join('\n');
      const { text: raw } = await generate([{ text: prompt }], { json: true, timeoutMs: 30000, perTryMs: 14000 });
      let list;
      try { list = JSON.parse(raw.replace(/^```(?:json)?|```$/g, '').trim()); } catch { list = null; }
      if (!Array.isArray(list)) throw fail(502, 'Gemini answered in an unexpected format, try again');
      // Gemini sometimes copies the "- " / ">>>" markers of the script it was shown: drop them.
      const out = list.map((v) => (typeof v === 'string' ? v : v?.text || '')).map((v) => v.trim().replace(/^(>>>|[-*•])\s*/, '').trim()).filter(Boolean).slice(0, 3);
      if (!out.length) throw fail(502, 'Gemini gave no versions, try again');
      return out;
    },

    async readImage(base64, mimeType) {
      const { text } = await generate([
        { text: 'Read all the text in this photo exactly as written (it may be a book page, a note or a screen). Keep the original line breaks. Do not add, explain or translate anything. If there is no text, reply with nothing but: (no text found)' },
        { inline_data: { mime_type: mimeType, data: base64 } },
      ], { timeoutMs: 40000, perTryMs: 20000 });
      return text === '(no text found)' ? '' : text;
    },
  };
}
