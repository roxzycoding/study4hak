import type { Database, Json } from '../../../types/database';

export type ExerciseRow = Database['public']['Tables']['exercises']['Row'];
export type ErrorCategory =
  | 'KONTO_SEITE'
  | 'STEUER'
  | 'BETRAG'
  | 'KONTENWAHL'
  | 'KEINER';

export interface AttemptInputPayload {
  debitAccount?: string;
  creditAccount?: string;
  amount?: string | number;
  selectedOption?: string;
  freeText?: string;
}

export interface EvaluatedResult {
  userAnswer: Record<string, Json>;
  isCorrect: boolean;
  errorCategory: ErrorCategory;
  feedback: string;
}

function parseNumber(val: unknown): number {
  if (typeof val === 'number') return val;
  if (typeof val === 'string') {
    const normalized = val.replace(/\s+/g, '').replace(',', '.');
    return Number(normalized);
  }
  return NaN;
}

export function evaluateExercise(
  exercise: ExerciseRow,
  input: AttemptInputPayload
): EvaluatedResult {
  const sol =
    exercise.solution_json &&
    typeof exercise.solution_json === 'object' &&
    !Array.isArray(exercise.solution_json)
      ? (exercise.solution_json as Record<string, unknown>)
      : {};

  const explanation =
    typeof sol.explanation === 'string' && sol.explanation.trim().length > 0
      ? sol.explanation.trim()
      : 'Prüfe die Lösungsschritte im Skriptum.';

  if (exercise.type === 'BOOKING') {
    const expectedDebit = String(sol.debit ?? '').trim().toLowerCase();
    const expectedCredit = String(sol.credit ?? '').trim().toLowerCase();
    const expectedAmount = parseNumber(sol.amount);

    const givenDebit = String(input.debitAccount ?? '').trim().toLowerCase();
    const givenCredit = String(input.creditAccount ?? '').trim().toLowerCase();
    const givenAmount = parseNumber(input.amount);

    const debitOk = !expectedDebit || givenDebit === expectedDebit;
    const creditOk = !expectedCredit || givenCredit === expectedCredit;
    const amountOk =
      Number.isNaN(expectedAmount) ||
      (!Number.isNaN(givenAmount) && Math.abs(givenAmount - expectedAmount) < 0.01);

    const isSwapped =
      Boolean(expectedDebit && expectedCredit) &&
      givenDebit === expectedCredit &&
      givenCredit === expectedDebit;

    const userAnswer: Record<string, Json> = {
      debitAccount: input.debitAccount ?? '',
      creditAccount: input.creditAccount ?? '',
      amount: Number.isNaN(givenAmount) ? String(input.amount ?? '') : givenAmount,
    };

    if (debitOk && creditOk && amountOk) {
      return {
        userAnswer,
        isCorrect: true,
        errorCategory: 'KEINER',
        feedback: `Richtig! ${explanation}`,
      };
    }

    let errorCategory: ErrorCategory = 'KONTENWAHL';
    let hint = 'Kontenwahl prüfen.';

    if (isSwapped) {
      errorCategory = 'KONTO_SEITE';
      hint = 'Soll und Haben sind vertauscht.';
    } else if (!amountOk) {
      errorCategory = 'BETRAG';
      hint = 'Der Betrag stimmt nicht (Netto/Brutto bzw. 20 % USt/Vorsteuer prüfen).';
    } else if (
      expectedDebit.includes('2500') ||
      expectedCredit.includes('3500') ||
      explanation.toLowerCase().includes('steuer') ||
      explanation.toLowerCase().includes('ust')
    ) {
      errorCategory = 'STEUER';
      hint = 'Steuerkonto bzw. Umsatzsteuer/Vorsteuer prüfen.';
    }

    return {
      userAnswer,
      isCorrect: false,
      errorCategory,
      feedback: `${hint} ${explanation}`,
    };
  }

  if (exercise.type === 'MULTIPLE_CHOICE') {
    const expectedOption = String(sol.correctOption ?? sol.answer ?? '').trim();
    const chosenOption = String(input.selectedOption ?? '').trim();
    const isCorrect = Boolean(expectedOption) && chosenOption === expectedOption;

    return {
      userAnswer: { selectedOption: chosenOption },
      isCorrect,
      errorCategory: isCorrect ? 'KEINER' : 'KONTENWAHL',
      feedback: isCorrect ? `Richtig! ${explanation}` : `Nicht ganz. ${explanation}`,
    };
  }

  // CASE
  const freeText = String(input.freeText ?? '').trim();
  const sampleAnswer =
    typeof sol.sampleAnswer === 'string' && sol.sampleAnswer.trim().length > 0
      ? sol.sampleAnswer.trim()
      : explanation;
  const isCorrect = freeText.length >= 15;

  return {
    userAnswer: { freeText },
    isCorrect,
    errorCategory: isCorrect ? 'KEINER' : 'KONTENWAHL',
    feedback: isCorrect
      ? `Antwort gespeichert. Musterlösung: ${sampleAnswer}`
      : `Bitte etwas ausführlicher argumentieren. Musterlösung: ${sampleAnswer}`,
  };
}