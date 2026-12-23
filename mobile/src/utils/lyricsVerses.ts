export interface LyricsVerse {
  text: string;
  number: string;
  isBismillah?: boolean;
}

const DIGITS = '0-9٠-٩۰-۹';
const ARABIC_DIGITS = '٠-٩۰-۹';

function normalizeNumber(value: string): string {
  return value.replace(/[٠-٩۰-۹]/g, (digit) =>
    String(digit.charCodeAt(0) - (digit >= '۰' ? 0x06f0 : 0x0660)),
  );
}

function isBismillahText(text: string): boolean {
  const normalizedArabic = text
    .replace(/[\u0640\u064B-\u065F\u0670\u06D6-\u06ED]/g, '')
    .replace(/[\u0622\u0623\u0625\u0671]/g, 'ا')
    .replace(/\s+/g, ' ')
    .trim();
  if (normalizedArabic === 'بسم الله الرحمن الرحيم') return true;

  const trimmed = text.trim();
  return trimmed.length <= 65 && /^bismill[aā]h(?:[\s-]+(?:ir|al|ar)[\s-]+ra[hḥ]m[aā]n[\s-]+(?:ir|al|ar)[\s-]+ra[hḥ][iī]m)?[.!]?$/i.test(trimmed);
}

function isArabicText(text: string): boolean {
  const arabic = (text.match(/[\u0620-\u064A\u066E-\u06D3\u0750-\u077F\u08A0-\u08FF]/g) ?? []).length;
  const latin = (text.match(/[A-Za-z]/g) ?? []).length;
  return arabic > 0 && arabic >= latin;
}

function splitByInlineMarkers(chunk: string): LyricsVerse[] | null {
  // 1. Explicit Quranic verse-end markers: ۝١, ۝ 1, ۝, ﴿١﴾, ﵟ١ﵞ
  const quranEndings = new RegExp(`(?:۝[ \\t]*[${DIGITS}]*|﴿[${DIGITS}]+﴾|ﵟ[${DIGITS}]+ﵞ)`, 'gu');
  const quranMatches = [...chunk.matchAll(quranEndings)];
  if (quranMatches.length > 0) {
    const out: LyricsVerse[] = [];
    let start = 0;
    for (const m of quranMatches) {
      const marker = m[0];
      const num = marker.replace(new RegExp(`[^${DIGITS}]`, 'gu'), '');
      const segment = chunk.slice(start, m.index).trim();
      if (segment) {
        out.push({ text: segment.replace(/\s*\n\s*/g, ' '), number: normalizeNumber(num || String(out.length + 1)) });
      }
      start = (m.index ?? 0) + marker.length;
    }
    const tail = chunk.slice(start).trim();
    if (tail) {
      // If the tail has multiple lines without markers, split them line-by-line
      for (const line of tail.split(/\r?\n+/)) {
        const sub = splitSingleChunk(line);
        out.push(...sub);
      }
    }
    return out;
  }

  // 2. Parenthesized / bracketed verse numbers: (1), (١), [1], [١]
  const parenRegex = new RegExp(`[(\\[【][ \\t]*([${DIGITS}]+)[ \\t]*[)\\]】]`, 'gu');
  const parenMatches = [...chunk.matchAll(parenRegex)];
  if (parenMatches.length >= 2 || (parenMatches.length === 1 && chunk.trim().length > 0)) {
    const trimmed = chunk.trim();
    const firstMatch = parenMatches[0];
    const isPrefix = firstMatch && firstMatch.index === chunk.indexOf(trimmed);

    const out: LyricsVerse[] = [];
    if (isPrefix) {
      for (let i = 0; i < parenMatches.length; i++) {
        const cur = parenMatches[i];
        const next = parenMatches[i + 1];
        const contentStart = (cur.index ?? 0) + cur[0].length;
        const contentEnd = next ? next.index : chunk.length;
        const text = chunk.slice(contentStart, contentEnd).trim();
        if (text) {
          out.push({ text: text.replace(/\s*\n\s*/g, ' '), number: normalizeNumber(cur[1]) });
        }
      }
    } else {
      let start = 0;
      for (const m of parenMatches) {
        const text = chunk.slice(start, m.index).trim();
        if (text) {
          out.push({ text: text.replace(/\s*\n\s*/g, ' '), number: normalizeNumber(m[1]) });
        }
        start = (m.index ?? 0) + m[0].length;
      }
      const tail = chunk.slice(start).trim();
      if (tail) {
        out.push({ text: tail.replace(/\s*\n\s*/g, ' '), number: String(out.length + 1) });
      }
    }
    if (out.length > 0) return out;
  }

  // 3. Standalone inline Arabic/Persian numerals in Arabic script (e.g. "... الرَّحِيمِ ١ الْحَمْدُ ... ٢")
  // or standalone Western digits between Arabic phrases (e.g. "... الرَّحِيمِ 1 الْحَمْدُ ... 2")
  if (isArabicText(chunk)) {
    const inlineNumRegex = new RegExp(`(?:^|\\s)([${ARABIC_DIGITS}]+|[0-9]{1,3})(?=\\s|$|[،؛.!؟])`, 'gu');
    const numMatches = [...chunk.matchAll(inlineNumRegex)];
    if (numMatches.length >= 2) {
      const trimmed = chunk.trim();
      const firstToken = numMatches[0][0].trim();
      const isPrefix = trimmed.startsWith(firstToken);
      const out: LyricsVerse[] = [];

      if (isPrefix) {
        for (let i = 0; i < numMatches.length; i++) {
          const cur = numMatches[i];
          const next = numMatches[i + 1];
          const contentStart = (cur.index ?? 0) + cur[0].length;
          const contentEnd = next ? next.index : chunk.length;
          const text = chunk.slice(contentStart, contentEnd).trim();
          if (text) {
            out.push({ text: text.replace(/\s*\n\s*/g, ' '), number: normalizeNumber(cur[1]) });
          }
        }
      } else {
        let start = 0;
        for (const m of numMatches) {
          const text = chunk.slice(start, m.index).trim();
          if (text) {
            out.push({ text: text.replace(/\s*\n\s*/g, ' '), number: normalizeNumber(m[1]) });
          }
          start = (m.index ?? 0) + m[0].length;
        }
        const tail = chunk.slice(start).trim();
        if (tail) {
          out.push({ text: tail.replace(/\s*\n\s*/g, ' '), number: String(out.length + 1) });
        }
      }
      if (out.length > 0) return out;
    }
  }

  return null;
}

function splitSingleChunk(raw: string): LyricsVerse[] {
  const trimmed = raw.trim();
  if (!trimmed) return [];

  const inline = splitByInlineMarkers(trimmed);
  if (inline) return inline;

  let text = trimmed;
  const prefix = text.match(new RegExp(`^([${DIGITS}]+)[.۔)\\-:]\\s*`, 'u'));
  if (prefix) text = text.slice(prefix[0].length).trim();
  if (!text) return [];
  return [
    {
      text: text.replace(/\s*\n\s*/g, ' '),
      number: normalizeNumber(prefix?.[1] || ''),
    },
  ];
}

// Quran verse endings are often copied as ۝١, ﴿١﴾, (1), or standalone numerals.
// Split line-by-line first, and also split any line containing multiple inline verse markers.
export function splitLyricsVerses(value: string): LyricsVerse[] {
  const source = value.trim();
  if (!source) return [];

  const rawVerses: { text: string; explicitNumber: string }[] = [];
  const lines = source.split(/\r?\n+/);

  for (const line of lines) {
    const parsed = splitSingleChunk(line);
    for (const v of parsed) {
      rawVerses.push({
        text: v.text,
        explicitNumber: v.number,
      });
    }
  }

  const verses: LyricsVerse[] = [];
  let ayahCounter = 0;

  for (let i = 0; i < rawVerses.length; i++) {
    const item = rawVerses[i];
    if (i === 0 && rawVerses.length > 1 && isBismillahText(item.text)) {
      verses.push({
        text: item.text,
        number: '',
        isBismillah: true,
      });
      continue;
    }

    ayahCounter += 1;
    verses.push({
      text: item.text,
      number: item.explicitNumber || String(ayahCounter),
    });
  }

  return verses;
}
