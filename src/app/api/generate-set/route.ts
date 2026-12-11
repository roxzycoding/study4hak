import { NextRequest, NextResponse } from 'next/server';
import Anthropic from '@anthropic-ai/sdk';
import { zodOutputFormat } from '@anthropic-ai/sdk/helpers/zod';
import { z } from 'zod';
import { createClient } from '@/lib/supabase/server';
import {
  buildHakPrompt,
  GeneratedStudySetSchema,
  HakSubjectSchema,
} from '@/lib/hak/hak-generator';

const RequestBodySchema = z.object({
  filePath: z.string().min(1),
  subject: HakSubjectSchema,
  grade: z.number().int().min(1).max(5),
  isPublic: z.boolean().optional().default(false),
});

const IMAGE_MIME_TYPES = new Set([
  'image/png',
  'image/jpeg',
  'image/webp',
]);

const MIME_BY_EXTENSION: Record<string, string> = {
  pdf: 'application/pdf',
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  webp: 'image/webp',
};

function detectMimeType(filePath: string, blobType?: string): string | null {
  if (blobType && blobType !== 'application/octet-stream') {
    return blobType;
  }
  const ext = filePath.split('.').pop()?.toLowerCase() ?? '';
  return MIME_BY_EXTENSION[ext] ?? null;
}

export async function POST(request: NextRequest) {
  try {
    const supabase = await createClient();

    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    const rawBody = await request.json();
    const parsedRequest = RequestBodySchema.safeParse(rawBody);
    if (!parsedRequest.success) {
      return NextResponse.json(
        { error: 'Invalid request body', details: parsedRequest.error.flatten() },
        { status: 400 }
      );
    }

    const { filePath, subject, grade, isPublic } = parsedRequest.data;

    if (!filePath.startsWith(`${user.id}/`) || filePath.includes('..')) {
      return NextResponse.json({ error: 'Forbidden file path' }, { status: 403 });
    }

    const { data: fileBlob, error: downloadError } = await supabase.storage
      .from('study-uploads')
      .download(filePath);

    if (downloadError || !fileBlob) {
      return NextResponse.json(
        { error: 'Failed to download file from storage', details: downloadError?.message },
        { status: 404 }
      );
    }

    const mimeType = detectMimeType(filePath, fileBlob.type);
    if (!mimeType) {
      return NextResponse.json(
        { error: 'Unsupported file type. Upload a PDF or PNG/JPG/WEBP image.' },
        { status: 400 }
      );
    }

    const arrayBuffer = await fileBlob.arrayBuffer();
    const base64Data = Buffer.from(arrayBuffer).toString('base64');

    if (!process.env.ANTHROPIC_API_KEY) {
      return NextResponse.json(
        { error: 'Missing ANTHROPIC_API_KEY configuration' },
        { status: 500 }
      );
    }

    const anthropic = new Anthropic();

    const fileBlock: Anthropic.Messages.ContentBlockParam =
      mimeType === 'application/pdf'
        ? {
            type: 'document',
            source: {
              type: 'base64',
              media_type: 'application/pdf',
              data: base64Data,
            },
          }
        : IMAGE_MIME_TYPES.has(mimeType)
          ? {
              type: 'image',
              source: {
                type: 'base64',
                media_type: mimeType as 'image/png' | 'image/jpeg' | 'image/webp',
                data: base64Data,
              },
            }
          : (() => {
              throw new Error(`Unsupported MIME type: ${mimeType}`);
            })();

    const response = await anthropic.messages.parse({
      model: 'claude-sonnet-5-5',
      max_tokens: 4096,
      messages: [
        {
          role: 'user',
          content: [
            fileBlock,
            {
              type: 'text',
              text: buildHakPrompt(subject, grade),
            },
          ],
        },
      ],
      output_config: {
        format: zodOutputFormat(GeneratedStudySetSchema),
      },
    });

    const validatedSet = response.parsed_output;
    if (!validatedSet) {
      return NextResponse.json(
        { error: 'AI did not return structured study set output' },
        { status: 502 }
      );
    }

    const { data: createdSet, error: setError } = await supabase
      .from('study_sets')
      .insert({
        author_id: user.id,
        title: validatedSet.title,
        subject,
        grade,
        summary: validatedSet.summary,
        key_takeaways: validatedSet.keyTakeaways,
        source_file_path: filePath,
        is_public: isPublic,
      })
      .select('id')
      .single();

    if (setError || !createdSet) {
      return NextResponse.json(
        { error: 'Failed to save study set', details: setError?.message },
        { status: 500 }
      );
    }

    const studySetId = createdSet.id;

    const flashcardRows = validatedSet.flashcards.map((card, index) => ({
      study_set_id: studySetId,
      front: card.front,
      back: card.back,
      position: index,
    }));

    const { error: flashcardError } = await supabase
      .from('flashcards')
      .insert(flashcardRows);

    if (flashcardError) {
      await supabase.from('study_sets').delete().eq('id', studySetId);
      return NextResponse.json(
        { error: 'Failed to save flashcards', details: flashcardError.message },
        { status: 500 }
      );
    }

    const exerciseRows = validatedSet.exercises.map((ex) => ({
      study_set_id: studySetId,
      type: ex.type,
      prompt: ex.prompt,
      solution_json: ex.solutionJson,
    }));

    const { error: exerciseError } = await supabase
      .from('exercises')
      .insert(exerciseRows);

    if (exerciseError) {
      await supabase.from('study_sets').delete().eq('id', studySetId);
      return NextResponse.json(
        { error: 'Failed to save exercises', details: exerciseError.message },
        { status: 500 }
      );
    }

    return NextResponse.json(
      {
        studySetId,
        title: validatedSet.title,
        flashcardsCount: flashcardRows.length,
        exercisesCount: exerciseRows.length,
      },
      { status: 201 }
    );
  } catch (err) {
    console.error('Error in /api/generate-set:', err);
    return NextResponse.json(
      { error: 'Unexpected error generating study set' },
      { status: 500 }
    );
  }
}