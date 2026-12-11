import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { createClient } from '@/lib/supabase/server';
import { evaluateExercise } from '@/lib/hak/evaluator';

const CreateAttemptSchema = z.object({
  exerciseId: z.string().uuid(),
  debitAccount: z.string().optional(),
  creditAccount: z.string().optional(),
  amount: z.union([z.string(), z.number()]).optional(),
  selectedOption: z.string().optional(),
  freeText: z.string().optional(),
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

    const onlyMistakes = request.nextUrl.searchParams.get('mistakesOnly') === 'true';

    let query = supabase
      .from('attempts')
      .select('*')
      .eq('user_id', user.id)
      .order('created_at', { ascending: false })
      .limit(50);

    if (onlyMistakes) {
      query = query.eq('is_correct', false);
    }

    const { data, error } = await query;
    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ attempts: data ?? [] });
  } catch (err) {
    console.error('GET /api/attempts error:', err);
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
    const parsed = CreateAttemptSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Invalid request payload', details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const { data: exercise, error: exError } = await supabase
      .from('exercises')
      .select('*')
      .eq('id', parsed.data.exerciseId)
      .single();

    if (exError || !exercise) {
      return NextResponse.json({ error: 'Exercise not found' }, { status: 404 });
    }

    const evaluated = evaluateExercise(exercise, parsed.data);

    const { data: attempt, error: insertError } = await supabase
      .from('attempts')
      .insert({
        user_id: user.id,
        exercise_id: exercise.id,
        user_answer: evaluated.userAnswer,
        is_correct: evaluated.isCorrect,
        error_category: evaluated.errorCategory,
        feedback: evaluated.feedback,
      })
      .select('*')
      .single();

    if (insertError || !attempt) {
      return NextResponse.json(
        { error: 'Failed to save attempt', details: insertError?.message },
        { status: 500 }
      );
    }

    return NextResponse.json({ attempt }, { status: 201 });
  } catch (err) {
    console.error('POST /api/attempts error:', err);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}