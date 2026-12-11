import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { createClient } from '@/lib/supabase/server';
import { getAnthropicClient, getCoachModel } from '@/lib/ai/anthropic';
import { HakSubjectSchema } from '@/lib/hak/hak-generator';

const CoachRequestSchema = z.object({
  message: z.string().min(1),
  subject: HakSubjectSchema.optional(),
  grade: z.number().int().min(1).max(5).optional(),
  studySetId: z.string().uuid().optional(),
});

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
    const parsed = CoachRequestSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Invalid request body', details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const { message, subject, grade, studySetId } = parsed.data;

    let setContext = '';
    let resolvedSubject = subject ?? 'UNCO';
    let resolvedGrade = grade ?? 3;

    if (studySetId) {
      const { data: studySet } = await supabase
        .from('study_sets')
        .select('title, subject, grade, summary, key_takeaways')
        .eq('id', studySetId)
        .single();

      if (studySet) {
        resolvedSubject = studySet.subject;
        resolvedGrade = studySet.grade;
        setContext = [
          `Aktives Lernset: ${studySet.title} (${studySet.grade}. HAK, ${studySet.subject})`,
          `Zusammenfassung: ${studySet.summary}`,
          `Kernaussagen: ${JSON.stringify(studySet.key_takeaways)}`,
        ].join('\n');
      }
    }

    const anthropic = getAnthropicClient();
    const completion = await anthropic.messages.create({
      model: getCoachModel(),
      max_tokens: 1200,
      system: [
        'Du bist der Lern-Coach für "study4hak" an österreichischen Handelsakademien (HAK).',
        `Kontext: ${resolvedGrade}. Jahrgang · Fach: ${resolvedSubject}.`,
        'Antworte auf Deutsch, klar, strukturiert und praxisnah nach österreichischem Standard (UGB, EStG, USt/Vorsteuer, Einheitskontenrahmen).',
        setContext ? `\n${setContext}` : '',
      ].join('\n'),
      messages: [{ role: 'user', content: message }],
    });

    const textBlock = completion.content.find((b) => b.type === 'text');
    const reply = textBlock && textBlock.type === 'text' ? textBlock.text : '';

    return NextResponse.json({ reply, model: completion.model });
  } catch (err) {
    console.error('POST /api/coach error:', err);
    return NextResponse.json({ error: 'Coach request failed' }, { status: 500 });
  }
}