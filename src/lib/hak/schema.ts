import type { Database, Json } from '../../../types/database';

export type HakSubject = Database['public']['Enums']['hak_subject'];
export type ExerciseType = Database['public']['Enums']['exercise_type'];

export type ProfileRow = Database['public']['Tables']['profiles']['Row'];
export type StudySetRow = Database['public']['Tables']['study_sets']['Row'];
export type FlashcardRow = Database['public']['Tables']['flashcards']['Row'];
export type ExerciseRow = Database['public']['Tables']['exercises']['Row'];
export type AttemptRow = Database['public']['Tables']['attempts']['Row'];

export type ErrorCategory =
  | 'KONTO_SEITE'
  | 'STEUER'
  | 'BETRAG'
  | 'KONTENWAHL'
  | 'KEINER';

export const HAK_SUBJECTS: { value: HakSubject; label: string; shortLabel: string }[] = [
  { value: 'UNCO', label: 'Unternehmensrechnung & Controlling (UNCO)', shortLabel: 'UNCO' },
  { value: 'BW', label: 'Betriebswirtschaft (BW)', shortLabel: 'BW' },
  { value: 'RECHT', label: 'Wirtschaftsrecht (RECHT)', shortLabel: 'RECHT' },
  { value: 'WOS', label: 'Volkswirtschaft (WOS)', shortLabel: 'WOS' },
  { value: 'OTHER', label: 'Sonstiges (OTHER)', shortLabel: 'OTHER' },
];

export const EXERCISE_TYPE_LABELS: Record<ExerciseType, string> = {
  BOOKING: 'CRW Buchungssatz',
  CASE: 'Fallbeispiel',
  MULTIPLE_CHOICE: 'Multiple Choice',
};

export function parseKeyTakeaways(value: Json | null | undefined): string[] {
  if (!Array.isArray(value)) return [];
  return value.filter((item): item is string => typeof item === 'string');
}

export function formatSubject(subject: HakSubject): string {
  return HAK_SUBJECTS.find((s) => s.value === subject)?.shortLabel ?? subject;
}