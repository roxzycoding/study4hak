'use client';

import { createClient } from '@/lib/supabase/client';
import type { Database } from '../../../types/database';

export type StudySetRow = Database['public']['Tables']['study_sets']['Row'];
export type FlashcardRow = Database['public']['Tables']['flashcards']['Row'];
export type ExerciseRow = Database['public']['Tables']['exercises']['Row'];

export interface FullStudySet {
  set: StudySetRow;
  flashcards: FlashcardRow[];
  exercises: ExerciseRow[];
}

export async function uploadAndGenerateStudySet(params: {
  file: File;
  subject: string;
  grade: number;
  isPublic?: boolean;
}): Promise<{ studySetId: string; title: string }> {
  const supabase = createClient();

  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    throw new Error('Bitte zuerst einloggen, um Quellen hochzuladen und Lernsets zu generieren.');
  }

  const safeName = params.file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
  const filePath = `${user.id}/${Date.now()}-${safeName}`;

  const { error: uploadError } = await supabase.storage
    .from('study-uploads')
    .upload(filePath, params.file, {
      cacheControl: '3600',
      upsert: false,
    });

  if (uploadError) {
    throw new Error(`Upload fehlgeschlagen: ${uploadError.message}`);
  }

  const response = await fetch('/api/generate-set', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      filePath,
      subject: params.subject,
      grade: params.grade,
      isPublic: params.isPublic ?? false,
    }),
  });

  const data = await response.json();
  if (!response.ok) {
    throw new Error(data?.error || 'Lernset konnte nicht generiert werden.');
  }

  return {
    studySetId: data.studySetId,
    title: data.title,
  };
}

export async function fetchUserStudySets(): Promise<StudySetRow[]> {
  const supabase = createClient();
  const { data, error } = await supabase
    .from('study_sets')
    .select('*')
    .order('created_at', { ascending: false });

  if (error) {
    throw new Error(`Lernsets konnten nicht geladen werden: ${error.message}`);
  }

  return data ?? [];
}

export async function fetchStudySetDetails(studySetId: string): Promise<FullStudySet> {
  const supabase = createClient();

  const [setRes, cardsRes, exRes] = await Promise.all([
    supabase.from('study_sets').select('*').eq('id', studySetId).single(),
    supabase
      .from('flashcards')
      .select('*')
      .eq('study_set_id', studySetId)
      .order('position', { ascending: true }),
    supabase.from('exercises').select('*').eq('study_set_id', studySetId),
  ]);

  if (setRes.error || !setRes.data) {
    throw new Error(setRes.error?.message || 'Lernset nicht gefunden.');
  }

  return {
    set: setRes.data,
    flashcards: cardsRes.data ?? [],
    exercises: exRes.data ?? [],
  };
}