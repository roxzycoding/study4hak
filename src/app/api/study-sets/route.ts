import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { createClient } from '@/lib/supabase/server';
import { ExerciseTypeSchema, HakSubjectSchema } from '@/lib/hak/hak-generator';

const CreateStudySetSchema = z.object({
  title: z.string().min(1).max(200),
  subject: HakSubjectSchema,
  grade: z.number().int().min(1).max(5),
  summary: z.string().min(1),
  keyTakeaways: z.array(z.string()).optional().default([]),
  sourceFilePath: z.string().nullable().optional(),
  isPublic: z.boolean().optional().default(false),
  flashcards: z
    .array(
      z.object({
        front: z.string().min(1),
        back: z.string().min(1),
      })
    )
    .optional()
    .default([]),
  exercises: z
    .array(
      z.object({
        type: ExerciseTypeSchema,
        prompt: z.string().min(1),
        solutionJson: z.record(z.string(), z.unknown()),
      })
    )
    .optional()
    .default([]),
});

export async function GET(request: NextRequest) {
  try {
    const supabase = await createClient();
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const subjectParam = request.nextUrl.searchParams.get('subject');
    const gradeParam = request.nextUrl.searchParams.get('grade');

    let query = supabase
      .from('study_sets')
      .select('*')
      .order('updated_at', { ascending: false });

    if (subjectParam && subjectParam !== 'ALL') {
      const parsedSubject = HakSubjectSchema.safeParse(subjectParam);
      if (parsedSubject.success) {
        query = query.eq('subject', parsedSubject.data);
      }
    }

    if (gradeParam) {
      const gradeNum = Number(gradeParam);
      if (Number.isInteger(gradeNum) && gradeNum >= 1 && gradeNum <= 5) {
        query = query.eq('grade', gradeNum);
      }
    }

    const { data, error } = await query;
    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ studySets: data ?? [] });
  } catch (err) {
    console.error('GET /api/study-sets error:', err);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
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

    const body = await request.json();
    const parsed = CreateStudySetSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Invalid study set payload', details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const input = parsed.data;
    const { data: created, error: insertError } = await supabase
      .from('study_sets')
      .insert({
        author_id: user.id,
        title: input.title,
        subject: input.subject,
        grade: input.grade,
        summary: input.summary,
        key_takeaways: input.keyTakeaways,
        source_file_path: input.sourceFilePath ?? null,
        is_public: input.isPublic,
      })
      .select('*')
      .single();

    if (insertError || !created) {
      return NextResponse.json(
        { error: 'Failed to create study set', details: insertError?.message },
        { status: 500 }
      );
    }

    if (input.flashcards.length > 0) {
      const { error: cardErr } = await supabase.from('flashcards').insert(
        input.flashcards.map((c, idx) => ({
          study_set_id: created.id,
          front: c.front,
          back: c.back,
          position: idx,
        }))
      );
      if (cardErr) {
        await supabase.from('study_sets').delete().eq('id', created.id);
        return NextResponse.json({ error: cardErr.message }, { status: 500 });
      }
    }

    if (input.exercises.length > 0) {
      const { error: exErr } = await supabase.from('exercises').insert(
        input.exercises.map((ex) => ({
          study_set_id: created.id,
          type: ex.type,
          prompt: ex.prompt,
          solution_json: ex.solutionJson as never,
        }))
      );
      if (exErr) {
        await supabase.from('study_sets').delete().eq('id', created.id);
        return NextResponse.json({ error: exErr.message }, { status: 500 });
      }
    }

    return NextResponse.json({ studySet: created }, { status: 201 });
  } catch (err) {
    console.error('POST /api/study-sets error:', err);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}