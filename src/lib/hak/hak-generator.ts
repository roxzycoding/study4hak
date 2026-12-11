import { z } from 'zod';

export const HAK_SUBJECT_VALUES = [
  'UNCO',
  'BW',
  'RECHT',
  'WOS',
  'OTHER',
] as const;

export const HakSubjectSchema = z.enum(HAK_SUBJECT_VALUES);
export type HakSubject = z.infer<typeof HakSubjectSchema>;

export const EXERCISE_TYPE_VALUES = [
  'BOOKING',
  'CASE',
  'MULTIPLE_CHOICE',
] as const;

export const ExerciseTypeSchema = z.enum(EXERCISE_TYPE_VALUES);
export type ExerciseType = z.infer<typeof ExerciseTypeSchema>;

export const ExerciseSolutionSchema = z.object({
  debit: z.string().nullable().optional(),
  credit: z.string().nullable().optional(),
  amount: z.number().nullable().optional(),
  options: z.array(z.string()).nullable().optional(),
  correctOption: z.string().nullable().optional(),
  sampleAnswer: z.string().nullable().optional(),
  explanation: z.string().min(1),
});

export const FlashcardItemSchema = z.object({
  front: z.string().min(1),
  back: z.string().min(1),
});

export const ExerciseItemSchema = z.object({
  type: ExerciseTypeSchema,
  prompt: z.string().min(1),
  solutionJson: ExerciseSolutionSchema,
});

export const GeneratedStudySetSchema = z.object({
  title: z.string().min(1),
  summary: z.string().min(1),
  keyTakeaways: z.array(z.string().min(1)).min(1),
  flashcards: z.array(FlashcardItemSchema).min(1),
  exercises: z.array(ExerciseItemSchema).min(1),
});

export type GeneratedStudySet = z.infer<typeof GeneratedStudySetSchema>;

const SUBJECT_CONTEXT: Record<HakSubject, string> = {
  UNCO: 'Unternehmensrechnung & Controlling (österreichischer Einheitskontenrahmen, UGB, EStG, USt/Vorsteuer, AfA, Kostenrechnung)',
  BW: 'Betriebswirtschaft (Unternehmensgründung, Beschaffung, Marketing, Finanzierung, Organisation nach HAK-Lehrplan)',
  RECHT: 'Wirtschaftsrecht (österreichisches Zivil-, Unternehmens-, Vertrags- und Arbeitsrecht)',
  WOS: 'Volkswirtschaft / Wirtschafts- und Sozialkunde (Markt, Preisbildung, Konjunktur, Geld- und Fiskalpolitik, EU/Österreich)',
  OTHER: 'Fachübergreifende oder sonstige HAK-Lerninhalte',
};

export function buildHakPrompt(subject: HakSubject, grade: number): string {
  const subjectDescription = SUBJECT_CONTEXT[subject];

  return [
    `Erstelle ein strukturiertes HAK-Lernset auf Deutsch für den ${grade}. Jahrgang einer österreichischen Handelsakademie (HAK).`,
    `Fachbereich (hak_subject): ${subject} — ${subjectDescription}.`,
    'Analysiere das beigefügte Dokument/Bild sorgfältig und leite daraus ab:',
    '1. title: Prägnanter, schularbeitsrelevanter Titel.',
    '2. summary: Klare, strukturierte Zusammenfassung des Stoffs.',
    '3. keyTakeaways: Liste der wichtigsten Kernaussagen und Prüfungs-Merksätze.',
    '4. flashcards: Lernfreundliche Karteikarten (Vorderseite/Frage und Rückseite/Antwort).',
    '5. exercises: Übungsaufgaben mit exakt einem der folgenden Typen (exercise_type):',
    '   - "BOOKING": Buchungsfall mit Soll-Konto (debit), Haben-Konto (credit), Betrag (amount) und Erklärung (explanation).',
    '   - "CASE": Praxis-/Fallbeispiel mit Musterlösung (sampleAnswer) und Erklärung (explanation).',
    '   - "MULTIPLE_CHOICE": Auswahlfrage mit options (Array von Antwortmöglichkeiten), correctOption und explanation.',
    'Halte dich strikt an österreichische Fachbegriffe und rechtliche/buchhalterische Standards.',
  ].join('\n');
}