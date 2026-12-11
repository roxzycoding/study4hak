import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const supabase = await createClient();

    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { data: studySet, error: setError } = await supabase
      .from('study_sets')
      .select('*')
      .eq('id', id)
      .single();

    if (setError || !studySet) {
      return NextResponse.json({ error: 'Study set not found' }, { status: 404 });
    }

    const [cardsRes, exRes] = await Promise.all([
      supabase
        .from('flashcards')
        .select('*')
        .eq('study_set_id', id)
        .order('position', { ascending: true }),
      supabase.from('exercises').select('*').eq('study_set_id', id),
    ]);

    return NextResponse.json({
      studySet,
      flashcards: cardsRes.data ?? [],
      exercises: exRes.data ?? [],
    });
  } catch (err) {
    console.error('GET /api/study-sets/[id] error:', err);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}

export async function DELETE(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const supabase = await createClient();

    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { error } = await supabase
      .from('study_sets')
      .delete()
      .eq('id', id)
      .eq('author_id', user.id);

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ deleted: true });
  } catch (err) {
    console.error('DELETE /api/study-sets/[id] error:', err);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}