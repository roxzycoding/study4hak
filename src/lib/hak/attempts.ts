import type { Json } from '../../../types/database';
import type { ErrorCategory, ExerciseRow } from '@/lib/hak/schema';

export interface EvaluatedAttempt {
  isCorrect: boolean;
  errorCategory: ErrorCategory;
  feedback: string;
  userAnswerJson: Record<string, Json>;
}

/**
 * Wertet eine Nutzerantwort gegen `exercise.solution_json` aus
 * und bestimmt die Fehlerkategorie für `attempts.error_category`.
 */
export function evaluateExerciseAttempt(
  exercise: ExerciseRow,
  rawAnswer: {
    debitAccount?: string;
    creditAccount?: string;
    amount?: string;
    selectedOption?: string;
    freeText?: string;
  }
): EvaluatedAttempt {
  const sol =
    exercise.solution_json && typeof exercise.solution_json === 'object' && !Array.isArray(exercise.solution_json)
      ? (exercise.solution_json as Record<string, unknown>)
      : {};

  if (exercise.type === 'BOOKING') {
    const expectedDebit = String(sol.debit ?? '').trim().toLowerCase();
    const expectedCredit = String(sol.credit ?? '').trim().toLowerCase();
    const expectedAmount = Number(sol.amount ?? NaN);

    const givenDebit = (rawAnswer.debitAccount ?? '').trim().toLowerCase();
    const givenCredit = (rawAnswer.creditAccount ?? '').trim().toLowerCase();
    const givenAmount = Number((rawAnswer.amount ?? '').replace(',', '.').trim());

    const debitMatchesExpected = !expectedDebit || givenDebit === expectedDebit;
    const creditMatchesExpected = !expectedCredit || givenCredit === expectedCredit;
    const swappedSides =
      Boolean(expectedDebit && expectedCredit) &&
      givenDebit === expectedCredit &&
      givenCredit === expectedDebit;

    const amountOk =
      Number.isNaN(expectedAmount) ||
      (!Number.isNaN(givenAmount) && Math.abs(givenAmount - expectedAmount) < 0.01);

    const explanation =
      typeof sol.explanation === 'string' && sol.explanation.trim()
        ? sol.explanation.trim()
        : `Soll: ${sol.debit ?? '-'} · Haben: ${sol.credit ?? '-'}${
            sol.amount !== undefined ? ` · Betrag: ${sol.amount}` : ''
          }.`;

    if (debitMatchesExpected && creditMatchesExpected && amountOk) {
      return {
        isCorrect: true,
        errorCategory: 'KEINER',
        feedback: `Richtig gebucht! ${explanation}`,
        userAnswerJson: {
          debit: rawAnswer.debitAccount ?? '',
          credit: rawAnswer.creditAccount ?? '',
          amount: Number.isNaN(givenAmount) ? (rawAnswer.amount ?? '') : givenAmount,
        },
      };
    }

    let category: ErrorCategory = 'KONTENWAHL';
    let detailHint = 'Prüfe die Kontennummern im Einheitskontenrahmen.';

    if (swappedSides) {
      category = 'KONTO_SEITE';
      detailHint = 'Soll- und Haben-Seite sind vertauscht.';
    } else if (!amountOk) {
      category = 'BETRAG';
      detailHint = 'Der Betrag stimmt nicht (prüfe Netto/Brutto oder 20 % USt/Vorsteuer).';
    } else if (
      String(sol.debit ?? '').includes('2500') ||
      String(sol.credit ?? '').includes('3500') ||
      String(sol.explanation ?? '').toLowerCase().includes('steuer')
    ) {
      category = 'STEUER';
      detailHint = 'Achte auf Steuerkonten (z. B. 2500 Vorsteuer / 3500 Umsatzsteuer).';
    }

    return {
      isCorrect: false,
      errorCategory: category,
      feedback: `${detailHint} ${explanation}`,
      userAnswerJson: {
        debit: rawAnswer.debitAccount ?? '',
        credit: rawAnswer.creditAccount ?? '',
        amount: Number.isNaN(givenAmount) ? (rawAnswer.amount ?? '') : givenAmount,
      },
    };
  }

  if (exercise.type === 'MULTIPLE_CHOICE') {
    const expected = String(sol.correctOption ?? sol.answer ?? '').trim();
    const chosen = (rawAnswer.selectedOption ?? '').trim();
    const explanation =
      typeof sol.explanation === 'string' && sol.explanation.trim()
        ? sol.explanation.trim()
        : `Richtige Antwort: ${expected}.`;

    const isCorrect = Boolean(expected) && chosen === expected;
    return {
      isCorrect,
      errorCategory: isCorrect ? 'KEINER' : 'KONTENWAHL',
      feedback: isCorrect ? `Richtig! ${explanation}` : `Nicht ganz. ${explanation}`,
      userAnswerJson: {
        selectedOption: chosen,
      },
    };
  }

  // CASE (Fallbeispiel)
  const text = (rawAnswer.freeText ?? '').trim();
  const sampleSolution =
    typeof sol.explanation === 'string'
      ? sol.explanation
      : typeof sol.sampleAnswer === 'string'
        ? sol.sampleAnswer
        : 'Vergleiche deine Argumentation mit den gesetzlichen/betriebswirtschaftlichen Kernaussagen.';

  const hasSubstantialAnswer = text.length >= 15;
  return {
    isCorrect: hasSubstantialAnswer,
    errorCategory: hasSubstantialAnswer ? 'KEINER' : 'KONTENWAHL',
    feedback: hasSubstantialAnswer
      ? `Antwort erfasst. Musterlösung / Hinweis: ${sampleSolution}`
      : `Bitte formuliere eine etwas genauere Begründung. Hinweis: ${sampleSolution}`,
    userAnswerJson: {
      freeText: text,
    },
  };
}