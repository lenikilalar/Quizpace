import { NextRequest, NextResponse } from 'next/server';
import { extractTextItems, extractText } from 'unpdf';
import { createClient } from '@/lib/supabase/server';
import {
  parseQuestionsFromText,
  reconstructLinesFromPages,
} from '@/lib/pdf-question-parser';

const MAX_PDF_BYTES = 10 * 1024 * 1024; // 10 MB

export async function POST(request: NextRequest) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json(
      { ok: false, message: 'Silakan masuk sebagai guru terlebih dahulu.' },
      { status: 401 }
    );
  }

  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return NextResponse.json(
      { ok: false, message: 'Gagal membaca file yang diunggah.' },
      { status: 400 }
    );
  }

  const file = formData.get('file');
  if (!(file instanceof File)) {
    return NextResponse.json(
      { ok: false, message: 'Pilih file PDF terlebih dahulu.' },
      { status: 400 }
    );
  }

  const isPdfName = file.name.toLowerCase().endsWith('.pdf');
  const isPdfMime =
    file.type === 'application/pdf' || file.type === '' || isPdfName;
  if (!isPdfMime && !isPdfName) {
    return NextResponse.json(
      { ok: false, message: 'Format file harus berupa PDF (.pdf).' },
      { status: 400 }
    );
  }

  if (file.size === 0) {
    return NextResponse.json(
      { ok: false, message: 'File PDF kosong.' },
      { status: 400 }
    );
  }

  if (file.size > MAX_PDF_BYTES) {
    return NextResponse.json(
      { ok: false, message: 'Ukuran file PDF maksimal 10 MB.' },
      { status: 400 }
    );
  }

  try {
    const arrayBuffer = await file.arrayBuffer();
    const bytes = new Uint8Array(arrayBuffer);

    // Validasi header magic %PDF-
    const header = new TextDecoder('ascii').decode(bytes.slice(0, 5));
    if (header !== '%PDF-') {
      return NextResponse.json(
        {
          ok: false,
          message: 'File yang dipilih bukan dokumen PDF yang valid.',
        },
        { status: 400 }
      );
    }

    let extractedText = '';
    let totalPages = 0;

    try {
      const itemsResult = await extractTextItems(bytes.slice());
      totalPages = itemsResult.totalPages;
      extractedText = reconstructLinesFromPages(itemsResult.items);
    } catch {
      const fallback = await extractText(bytes.slice(), { mergePages: true });
      totalPages = fallback.totalPages;
      extractedText = fallback.text;
    }

    if (!extractedText.trim()) {
      return NextResponse.json(
        {
          ok: false,
          message:
            'Tidak ada teks yang bisa dibaca dari PDF ini (kemungkinan berupa gambar hasil scan). Gunakan PDF berisi teks dari Word atau Google Docs.',
        },
        { status: 422 }
      );
    }

    const parsed = parseQuestionsFromText(extractedText);

    return NextResponse.json({
      ok: true,
      totalPages,
      questions: parsed.questions,
      warnings: parsed.warnings,
    });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : 'Gagal memproses file PDF.';
    return NextResponse.json(
      {
        ok: false,
        message: `Gagal membaca PDF: ${message}`,
      },
      { status: 500 }
    );
  }
}
