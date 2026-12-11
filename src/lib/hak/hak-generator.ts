import { z } from 'zod';

export const HakSubjectSchema = z.enum([
  'UNCO',
  'BW',
  'RECHT',
  'WOS',
  'OTHER',
]);

export const GeneratedStudySetSchema = z.object({
    title: z.string().min(3).max(140),
    summary: z.string().min(20),
    keyTakeaways: z.array(z.string().min(3)).min(2).max(10),
    flashcards: z
        .array(
            z.object({
                front: z.string().min(2),
                back: z.string().min(2),
            })
        )
        .min(3)
        .max(20),
    exercises: z
        .array(
            z.object({
                type: z.enum(["BOOKING", "CASE", "MULTIPLE_CHOICE"]),
                prompt: z.string().min(5),
                solutionJson: z.object({
                    entries: z
                        .array(
                            z.object({
                                debit: z.string(),
                                credit: z.string(),
                                amount: z.number(),
                            })
                        )
                        .nullable(),
                    expectedPoints: z.array(z.string()).nullable(),
                    correctOption: z.string().nullable(),
                    explanation: z.string().min(5),
                }),
            })
        )
        .min(1)
        .max(10),
});

export type GeneratedStudyType = z.infer<typeof GeneratedStudySetSchema>;

export function buildHakPrompt(subject: string, grade: number): string {
    return `
        Du bist ein erfahrener HAK-Lernassistent in Österreich (Lehrplan Handlesakademie, 1. bis 5. Jahrgang).
        Erstelle aus den hochgeladenen Unterrichtsunterlagen (Mitschriften, Fotos, PDFs) ein strukturiertes Lernset für:
        - Fach: ${subject}
        - Jahrgang: ${grade}. Jahrgang HAK

        Regeln:
        1. Verwende konsequent österreichische Fachbegriffe, Gesetze (z. B. UGB, ABGB, KSchG, EStG, UStG) und den österreichischen Einheitskontenrahmen.
        2. Bei Rechnungswesen (UNCO): Berücksichtige österreichische Umsatzsteuersätze (20% Normalsteuersatz, 10% / 13% ermäßigt) und klare Soll-an-Haben-Logik.
        3. Schreibe "summary" und "keyTakeaways" präzise und schülergerecht auf Deutsch, zugeschnitten auf Schularbeiten an der HAK.
        4. Erstelle Karteikarten ("flashcards") für Begriffe, Formlen, Konten und typische Prüfungsfragen.
        5. Erstelle praxisnahe Übungsaufgaben ("exercises"):
            - Für BOOKING: Fülle "entries" mit Soll-Konto, Haben Konto und Betrag (sonst null).
            - Für CASE: Fülle "expectedPoints" mit den wichtigsten Bewertungskriterien (sonst null).
            - Für MULTIPLE_CHOICE: Fülle "correctOption" (sonst null).
            - Fülle "explanation" immer mit einer klaren Schritt-für-Schritt-Erklären.
    `.trim();
}