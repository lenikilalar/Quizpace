import type { OptionKey } from '@/types/quiz';

export interface ParsedPdfQuestion {
  number: number;
  question_text: string;
  option_a: string;
  option_b: string;
  option_c: string;
  option_d: string;
  correct_option: OptionKey;
  hasDetectedAnswer: boolean;
  time_limit_seconds: number;
}

export interface PdfParseResult {
  questions: ParsedPdfQuestion[];
  warnings: string[];
}

interface TextItemLike {
  str: string;
  x: number;
  y: number;
  hasEOL?: boolean;
}

/**
 * Rekonstruksi baris teks rapi dari koordinat (x, y) item teks PDF per halaman.
 */
export function reconstructLinesFromPages(pages: TextItemLike[][]): string {
  const pageTexts: string[] = [];

  for (const items of pages) {
    if (!items || items.length === 0) continue;

    // Kelompokkan item yang berada pada baris Y yang sama (toleransi 3.5pt)
    const rows: Array<{ y: number; items: TextItemLike[] }> = [];

    for (const item of items) {
      if (!item.str) continue;
      let targetRow = rows.find((r) => Math.abs(r.y - item.y) <= 3.5);
      if (!targetRow) {
        targetRow = { y: item.y, items: [] };
        rows.push(targetRow);
      }
      targetRow.items.push(item);
    }

    // Urutkan baris dari atas ke bawah (Y besar -> Y kecil)
    rows.sort((a, b) => b.y - a.y);

    const lines = rows.map((row) => {
      row.items.sort((a, b) => a.x - b.x);
      let line = '';
      let prevEndX: number | null = null;
      for (const it of row.items) {
        const text = it.str;
        if (prevEndX !== null) {
          const gap = it.x - prevEndX;
          if (gap > 2 && !line.endsWith(' ') && !text.startsWith(' ')) {
            line += gap > 20 ? '   ' : ' ';
          }
        }
        line += text;
        prevEndX = it.x + text.length * 4;
      }
      return line.trim();
    });

    pageTexts.push(lines.filter(Boolean).join('\n'));
  }

  return pageTexts.join('\n\n');
}

/**
 * Pisahkan bagian "Kunci Jawaban" di akhir dokumen (jika ada) dan ekstrak peta nomor -> opsi.
 */
function extractTrailingAnswerKey(rawText: string): {
  bodyText: string;
  answerMap: Map<number, OptionKey>;
} {
  const answerMap = new Map<number, OptionKey>();

  // Cari heading kunci jawaban di paruh akhir dokumen
  const headingRegex =
    /(?:^|\n)\s*(?:kunci\s+jawaban|daftar\s+kunci|answer\s+key)\s*:?\s*(?:\n|$)/gi;
  let lastMatchIndex = -1;
  let match: RegExpExecArray | null;
  while ((match = headingRegex.exec(rawText)) !== null) {
    // Pastikan bukan bagian kunci inline satu baris ("Kunci Jawaban: A")
    const afterHeading = rawText.slice(match.index + match[0].length).trim();
    if (/^\d{1,3}\s*[.):\-]?\s*[A-Da-d]\b/.test(afterHeading)) {
      lastMatchIndex = match.index;
    }
  }

  if (lastMatchIndex === -1) {
    return { bodyText: rawText, answerMap };
  }

  const keySection = rawText.slice(lastMatchIndex);
  const pairRegex = /(\d{1,3})\s*[.):\-]\s*([A-Da-d])\b/g;
  let pairMatch: RegExpExecArray | null;
  while ((pairMatch = pairRegex.exec(keySection)) !== null) {
    const qNum = Number.parseInt(pairMatch[1], 10);
    const opt = pairMatch[2].toUpperCase() as OptionKey;
    if (!Number.isNaN(qNum)) {
      answerMap.set(qNum, opt);
    }
  }

  return {
    bodyText: rawText.slice(0, lastMatchIndex).trim(),
    answerMap,
  };
}

/**
 * Pecah blok satu soal menjadi teks pertanyaan, opsi A-D, dan kunci jawaban inline (jika ada).
 */
function parseSingleQuestionBlock(
  number: number,
  blockText: string,
  fallbackAnswer?: OptionKey
): ParsedPdfQuestion | null {
  let text = blockText.trim();
  if (!text) return null;

  let detectedAnswer: OptionKey | null = null;

  // 1. Cek baris/bagian kunci jawaban inline: "Kunci: A", "Jawaban: B", "Kunci Jawaban: C"
  const inlineAnswerRegex =
    /(?:^|\n|\s)(?:kunci\s*jawaban|jawaban\s*benar|kunci|jawaban|answer)\s*[:=\-]?\s*\(?([A-Da-d])\)?(?:\s|$|\.)/i;
  const inlineMatch = text.match(inlineAnswerRegex);
  if (inlineMatch) {
    detectedAnswer = inlineMatch[1].toUpperCase() as OptionKey;
    text = text.replace(inlineAnswerRegex, ' ').trim();
  }

  // 2. Normalisasi opsi yang mungkin sejajar di satu baris (misal "A. 10   B. 20")
  // Tambahkan newline sebelum penanda opsi B., C., D. yang didahului spasi ganda atau awal baris
  const normalized = text.replace(
    /(?:^|\n|\s{2,})(\*?\s*\(?([A-Da-d])(?:\)|\.|\s*[\-\:])\s+)/g,
    '\n$1'
  );

  // Temukan posisi setiap opsi A, B, C, D secara berurutan
  const optionPattern = /(?:^|\n)\s*(\*?)\s*\(?([A-Da-d])(?:\)|\.)\s+/g;
  const matches: Array<{
    key: OptionKey;
    starred: boolean;
    index: number;
    contentStart: number;
  }> = [];

  let m: RegExpExecArray | null;
  while ((m = optionPattern.exec(normalized)) !== null) {
    const key = m[2].toUpperCase() as OptionKey;
    const expectedOrder: OptionKey[] = ['A', 'B', 'C', 'D'];
    const expectedNext = expectedOrder[matches.length];
    if (key === expectedNext) {
      matches.push({
        key,
        starred: m[1] === '*',
        index: m.index,
        contentStart: m.index + m[0].length,
      });
      if (matches.length === 4) break;
    }
  }

  // Fallback jika opsi dipisahkan satu spasi dalam 1 baris (misal "A. Ya B. Tidak C. Mungkin D. Pasti")
  if (matches.length < 4) {
    matches.length = 0;
    const inlineOptPattern = /(?:^|\s)(\*?)\(?([A-Da-d])(?:\)|\.)\s+/g;
    while ((m = inlineOptPattern.exec(text)) !== null) {
      const key = m[2].toUpperCase() as OptionKey;
      const expectedOrder: OptionKey[] = ['A', 'B', 'C', 'D'];
      const expectedNext = expectedOrder[matches.length];
      if (key === expectedNext) {
        matches.push({
          key,
          starred: m[1] === '*',
          index: m.index,
          contentStart: m.index + m[0].length,
        });
        if (matches.length === 4) break;
      }
    }
    if (matches.length === 4) {
      return buildQuestionFromMatches(
        number,
        text,
        matches,
        detectedAnswer,
        fallbackAnswer
      );
    }
    return null;
  }

  return buildQuestionFromMatches(
    number,
    normalized,
    matches,
    detectedAnswer,
    fallbackAnswer
  );
}

function buildQuestionFromMatches(
  number: number,
  source: string,
  matches: Array<{
    key: OptionKey;
    starred: boolean;
    index: number;
    contentStart: number;
  }>,
  inlineAnswer: OptionKey | null,
  fallbackAnswer?: OptionKey
): ParsedPdfQuestion | null {
  const questionText = source
    .slice(0, matches[0].index)
    .replace(/\s*\n\s*/g, ' ')
    .replace(/\s{2,}/g, ' ')
    .trim();

  if (!questionText) return null;

  const opts: Record<OptionKey, string> = { A: '', B: '', C: '', D: '' };
  let detected = inlineAnswer;

  for (let i = 0; i < 4; i++) {
    const cur = matches[i];
    const nextIdx = i < 3 ? matches[i + 1].index : source.length;
    let optVal = source
      .slice(cur.contentStart, nextIdx)
      .replace(/\s*\n\s*/g, ' ')
      .replace(/\s{2,}/g, ' ')
      .trim();

    if (cur.starred) {
      detected = cur.key;
    } else if (/\s*\*+$/.test(optVal)) {
      detected = cur.key;
      optVal = optVal.replace(/\s*\*+$/, '').trim();
    } else if (/\((?:benar|kunci|correct)\)\s*$/i.test(optVal)) {
      detected = cur.key;
      optVal = optVal.replace(/\((?:benar|kunci|correct)\)\s*$/i, '').trim();
    }

    opts[cur.key] = optVal;
  }

  if (!opts.A || !opts.B || !opts.C || !opts.D) return null;

  const finalAnswer = detected ?? fallbackAnswer ?? null;

  return {
    number,
    question_text: questionText,
    option_a: opts.A,
    option_b: opts.B,
    option_c: opts.C,
    option_d: opts.D,
    correct_option: finalAnswer ?? 'A',
    hasDetectedAnswer: finalAnswer !== null,
    time_limit_seconds: 30,
  };
}

/**
 * Parse teks PDF soal pilihan ganda Indonesia menjadi daftar soal terstruktur.
 */
export function parseQuestionsFromText(rawText: string): PdfParseResult {
  const warnings: string[] = [];
  const cleaned = rawText
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .replace(/\u00A0/g, ' ')
    .trim();

  if (!cleaned || cleaned.length < 15) {
    return {
      questions: [],
      warnings: [
        'Teks pada PDF kosong atau terlalu sedikit. Pastikan file bukan hasil scan gambar.',
      ],
    };
  }

  const { bodyText, answerMap } = extractTrailingAnswerKey(cleaned);

  // Deteksi awal setiap soal bernomor (misal: "1. ", "2) ", "Soal 3.", "No. 4.")
  const qStartRegex =
    /(?:^|\n)\s*(?:(?:soal|no\.?)\s*)?(\d{1,3})\s*(?:\.|\))\s+/gi;

  const starts: Array<{ num: number; start: number; contentStart: number }> = [];
  let match: RegExpExecArray | null;
  while ((match = qStartRegex.exec(bodyText)) !== null) {
    const num = Number.parseInt(match[1], 10);
    // Cegah angka tahun (misal 1945.) dianggap nomor soal
    if (num >= 1 && num <= 200) {
      // Pastikan urutan nomor wajar (tidak melompat liar dari 1 ke 190)
      if (starts.length === 0 || num === starts[starts.length - 1].num + 1 || num > starts[starts.length - 1].num) {
        starts.push({
          num,
          start: match.index,
          contentStart: match.index + match[0].length,
        });
      }
    }
  }

  const questions: ParsedPdfQuestion[] = [];
  let skippedCount = 0;

  for (let i = 0; i < starts.length; i++) {
    const cur = starts[i];
    const nextStart = i + 1 < starts.length ? starts[i + 1].start : bodyText.length;
    const block = bodyText.slice(cur.contentStart, nextStart);
    const parsed = parseSingleQuestionBlock(
      cur.num,
      block,
      answerMap.get(cur.num)
    );
    if (parsed) {
      questions.push(parsed);
    } else {
      skippedCount++;
    }
  }

  if (questions.length === 0) {
    warnings.push(
      'Tidak ditemukan soal pilihan ganda berformat A–D. Pastikan setiap soal bernomor (1., 2., dst.) dan memiliki 4 pilihan (A., B., C., D.).'
    );
  } else {
    const missingKeyCount = questions.filter((q) => !q.hasDetectedAnswer).length;
    if (missingKeyCount > 0) {
      warnings.push(
        `${missingKeyCount} soal tidak memiliki kunci jawaban terdeteksi di PDF (sementara disetel ke Opsi A — silakan periksa di pratinjau).`
      );
    }
    if (skippedCount > 0) {
      warnings.push(
        `${skippedCount} bagian bernomor dilewati karena tidak memiliki 4 pilihan jawaban A–D yang lengkap.`
      );
    }
  }

  return { questions, warnings };
}
