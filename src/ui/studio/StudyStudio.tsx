'use client';

import React, { useEffect, useState } from 'react';
import { createClient } from '@/lib/supabase/client';
import {
  EXERCISE_TYPE_LABELS,
  HAK_SUBJECTS,
  parseKeyTakeaways,
  type AttemptRow,
  type ExerciseRow,
  type FlashcardRow,
  type HakSubject,
  type StudySetRow,
} from '@/lib/hak/schema';

interface ActiveSetBundle {
  set: StudySetRow;
  flashcards: FlashcardRow[];
  exercises: ExerciseRow[];
}

export default function StudyStudio() {
  const [theme, setTheme] = useState<'dark' | 'light'>('dark');
  const [selectedSubjectFilter, setSelectedSubjectFilter] = useState<HakSubject | 'ALL'>('ALL');
  const [sets, setSets] = useState<StudySetRow[]>([]);
  const [activeSet, setActiveSet] = useState<ActiveSetBundle | null>(null);
  const [mistakes, setMistakes] = useState<AttemptRow[]>([]);

  // Upload & Generierung
  const [file, setFile] = useState<File | null>(null);
  const [subject, setSubject] = useState<HakSubject>('UNCO');
  const [grade, setGrade] = useState<number>(3);
  const [isPublic, setIsPublic] = useState<boolean>(false);
  const [generating, setGenerating] = useState<boolean>(false);

  // UI-Zustände
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [revealedCards, setRevealedCards] = useState<Record<string, boolean>>({});
  const [attemptInputs, setAttemptInputs] = useState<
    Record<string, { debitAccount: string; creditAccount: string; amount: string; selectedOption: string; freeText: string }>
  >({});
  const [attemptResults, setAttemptResults] = useState<Record<string, AttemptRow>>({});

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
  }, [theme]);

  async function loadDashboardData() {
    try {
      const supabase = createClient();

      let setsQuery = supabase
        .from('study_sets')
        .select('*')
        .order('created_at', { ascending: false });

      if (selectedSubjectFilter !== 'ALL') {
        setsQuery = setsQuery.eq('subject', selectedSubjectFilter);
      }

      const [setsRes, mistakesRes] = await Promise.all([
        setsQuery,
        supabase
          .from('attempts')
          .select('*')
          .eq('is_correct', false)
          .order('created_at', { ascending: false })
          .limit(10),
      ]);

      if (setsRes.error) {
        setErrorMsg(`Lernsets konnten nicht geladen werden: ${setsRes.error.message}`);
      } else {
        const list = setsRes.data ?? [];
        setSets(list);
        if (list.length > 0 && !activeSet) {
          await openStudySet(list[0].id);
        }
      }

      if (!mistakesRes.error) {
        setMistakes(mistakesRes.data ?? []);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Fehler beim Laden der Daten.');
    }
  }

  useEffect(() => {
    void loadDashboardData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedSubjectFilter]);

  async function openStudySet(studySetId: string) {
    setErrorMsg(null);
    try {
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
        setErrorMsg(setRes.error?.message || 'Lernset nicht gefunden.');
        return;
      }

      setActiveSet({
        set: setRes.data,
        flashcards: cardsRes.data ?? [],
        exercises: exRes.data ?? [],
      });
      setRevealedCards({});
      setAttemptResults({});
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Fehler beim Öffnen des Lernsets.');
    }
  }

  async function handleGenerateSet(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg(null);
    setStatusMsg(null);

    if (!file) {
      setErrorMsg('Bitte wähle eine PDF- oder Bilddatei (PNG, JPG, WEBP) aus.');
      return;
    }

    setGenerating(true);
    setStatusMsg('Datei wird hochgeladen und mit Claude ausgewertet...');
    try {
      const supabase = createClient();
      const {
        data: { user },
        error: authError,
      } = await supabase.auth.getUser();

      if (authError || !user) {
        throw new Error('Bitte zuerst einloggen, um Quellen hochzuladen.');
      }

      const safeFileName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
      const filePath = `${user.id}/${Date.now()}-${safeFileName}`;

      const { error: uploadError } = await supabase.storage
        .from('study-uploads')
        .upload(filePath, file, { cacheControl: '3600', upsert: false });

      if (uploadError) {
        throw new Error(`Upload fehlgeschlagen: ${uploadError.message}`);
      }

      const res = await fetch('/api/generate-set', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          filePath,
          subject,
          grade,
          isPublic,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data?.error || 'Generierung fehlgeschlagen.');
      }

      setFile(null);
      setStatusMsg(`Lernset „${data.title}“ gespeichert.`);
      await loadDashboardData();
      if (data.studySetId) {
        await openStudySet(data.studySetId);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unbekannter Fehler.');
    } finally {
      setGenerating(false);
    }
  }

  function updateAttemptField(
    exerciseId: string,
    field: 'debitAccount' | 'creditAccount' | 'amount' | 'selectedOption' | 'freeText',
    value: string
  ) {
    setAttemptInputs((prev) => ({
      ...prev,
      [exerciseId]: {
        debitAccount: prev[exerciseId]?.debitAccount ?? '',
        creditAccount: prev[exerciseId]?.creditAccount ?? '',
        amount: prev[exerciseId]?.amount ?? '',
        selectedOption: prev[exerciseId]?.selectedOption ?? '',
        freeText: prev[exerciseId]?.freeText ?? '',
        [field]: value,
      },
    }));
  }

  async function submitExerciseAttempt(exercise: ExerciseRow) {
    setErrorMsg(null);
    const input = attemptInputs[exercise.id] ?? {
      debitAccount: '',
      creditAccount: '',
      amount: '',
      selectedOption: '',
      freeText: '',
    };

    try {
      const res = await fetch('/api/attempts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          exerciseId: exercise.id,
          ...input,
        }),
      });

      const data = await res.json();
      if (!res.ok || !data.attempt) {
        throw new Error(data?.error || 'Versuch konnte nicht ausgewertet werden.');
      }

      const savedAttempt: AttemptRow = data.attempt;
      setAttemptResults((prev) => ({ ...prev, [exercise.id]: savedAttempt }));

      if (!savedAttempt.is_correct) {
        setMistakes((prev) => [savedAttempt, ...prev.slice(0, 9)]);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Fehler bei der Auswertung.');
    }
  }

  return (
    <div className="min-h-screen bg-[var(--bg)] text-[var(--text)] flex flex-col">
      <header className="sticky top-0 z-20 flex items-center justify-between gap-4 px-5 py-3 border-b border-[var(--border)] bg-[var(--bg)]">
        <div className="flex items-center gap-3">
          <span className="w-9 h-9 rounded-[10px] bg-[var(--accent)] text-[#111111] font-extrabold flex items-center justify-center">
            S4
          </span>
          <span className="font-bold text-lg tracking-tight">study4hak</span>
          <span className="hidden sm:inline-flex items-center gap-2 px-3 py-1 rounded-full text-xs font-medium bg-[var(--surface)] border border-[var(--border)]">
            <span className="w-2 h-2 rounded-full bg-[var(--accent)]" />
            {grade}. HAK · {subject}
          </span>
        </div>

        <button
          type="button"
          onClick={() => setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'))}
          className="px-3.5 py-1.5 rounded-full text-xs font-semibold bg-[var(--surface)] border border-[var(--border)] hover:border-[var(--accent)]"
        >
          {theme === 'dark' ? 'Light-Mode' : 'Dark-Mode'}
        </button>
      </header>

      <main className="flex-1 grid grid-cols-1 lg:grid-cols-12 gap-4 p-4 md:p-6">
        {/* Linke Spalte: Upload, Lernsets & Stolperfallen */}
        <aside className="lg:col-span-4 bg-[var(--surface)] border border-[var(--border)] rounded-[20px] p-5 flex flex-col gap-5">
          <form onSubmit={handleGenerateSet} className="flex flex-col gap-3">
            <h2 className="text-xl font-bold">Neues Lernset erstellen</h2>

            <div className="grid grid-cols-2 gap-2.5">
              <label className="flex flex-col gap-1 text-xs font-medium">
                <span>HAK-Fach</span>
                <select
                  value={subject}
                  onChange={(e) => setSubject(e.target.value as HakSubject)}
                  className="px-3 py-2 rounded-xl bg-[var(--bg)] border border-[var(--border)] text-sm"
                >
                  {HAK_SUBJECTS.map((s) => (
                    <option key={s.value} value={s.value}>
                      {s.shortLabel}
                    </option>
                  ))}
                </select>
              </label>

              <label className="flex flex-col gap-1 text-xs font-medium">
                <span>Jahrgang</span>
                <select
                  value={grade}
                  onChange={(e) => setGrade(Number(e.target.value))}
                  className="px-3 py-2 rounded-xl bg-[var(--bg)] border border-[var(--border)] text-sm"
                >
                  {[1, 2, 3, 4, 5].map((g) => (
                    <option key={g} value={g}>
                      {g}. Jahrgang
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <label className="flex flex-col gap-1 text-xs font-medium">
              <span>Quelle (PDF, PNG, JPG, WEBP)</span>
              <input
                type="file"
                accept=".pdf,image/png,image/jpeg,image/webp"
                onChange={(e) => setFile(e.target.files?.[0] ?? null)}
                className="px-3 py-2 rounded-xl bg-[var(--bg)] border border-[var(--border)] text-xs file:mr-3 file:px-3 file:py-1 file:rounded-full file:border-0 file:bg-[var(--primary)] file:text-[var(--primary-text)] file:font-semibold"
              />
            </label>

            <label className="inline-flex items-center gap-2 text-xs text-[var(--text-secondary)] cursor-pointer">
              <input
                type="checkbox"
                checked={isPublic}
                onChange={(e) => setIsPublic(e.target.checked)}
                className="accent-[var(--accent)]"
              />
              <span>Öffentlich freigeben</span>
            </label>

            <button
              type="submit"
              disabled={generating}
              className="py-2.5 px-4 rounded-full bg-[var(--primary)] text-[var(--primary-text)] text-sm font-semibold disabled:opacity-50"
            >
              {generating ? 'Wird generiert...' : 'Lernset generieren'}
            </button>
          </form>

          {statusMsg && (
            <div className="p-3 rounded-xl text-xs bg-[var(--accent-soft)] border border-[var(--accent-border)]">
              {statusMsg}
            </div>
          )}

          {errorMsg && (
            <div className="p-3 rounded-xl text-xs bg-[var(--error-soft)] border border-[var(--error-border)] text-[var(--error)]">
              {errorMsg}
            </div>
          )}

          {/* Lernsets mit Fachfilter */}
          <div className="border-t border-[var(--border)] pt-4 flex flex-col gap-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
                Lernsets ({sets.length})
              </span>
              <select
                value={selectedSubjectFilter}
                onChange={(e) => setSelectedSubjectFilter(e.target.value as HakSubject | 'ALL')}
                className="px-2.5 py-1 rounded-lg bg-[var(--bg)] border border-[var(--border)] text-xs"
              >
                <option value="ALL">Alle Fächer</option>
                {HAK_SUBJECTS.map((s) => (
                  <option key={s.value} value={s.value}>
                    {s.shortLabel}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex flex-col gap-2 max-h-52 overflow-y-auto">
              {sets.map((s) => {
                const isSelected = activeSet?.set.id === s.id;
                return (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => void openStudySet(s.id)}
                    className={`text-left p-3 rounded-xl border transition ${
                      isSelected
                        ? 'bg-[var(--accent-soft)] border-[var(--accent-border)]'
                        : 'bg-[var(--bg)] border-[var(--border)] hover:border-[var(--text-secondary)]'
                    }`}
                  >
                    <div className="text-sm font-semibold truncate">{s.title}</div>
                    <div className="text-xs text-[var(--text-secondary)] mt-0.5">
                      {s.grade}. HAK · {s.subject}
                      {s.is_public ? ' · Öffentlich' : ''}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Meine Stolperfallen aus `attempts` */}
          <div className="border-t border-[var(--border)] pt-4 flex flex-col gap-2">
            <span className="text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
              Meine Stolperfallen ({mistakes.length})
            </span>
            {mistakes.length === 0 ? (
              <p className="text-xs text-[var(--text-secondary)]">Keine offenen Fehlerversuche.</p>
            ) : (
              <div className="flex flex-col gap-2 max-h-44 overflow-y-auto">
                {mistakes.map((m) => (
                  <div
                    key={m.id}
                    className="p-2.5 rounded-xl text-xs bg-[var(--error-soft)] border border-[var(--error-border)] text-[var(--error)]"
                  >
                    <div className="font-semibold">{m.error_category ?? 'FEHLER'}</div>
                    <div className="mt-0.5">{m.feedback}</div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </aside>

        {/* Rechte Spalte: Zusammenfassung, Karteikarten & Übungen */}
        <section className="lg:col-span-8 bg-[var(--surface)] border border-[var(--border)] rounded-[20px] p-5 md:p-6 flex flex-col gap-6">
          {!activeSet ? (
            <div className="my-auto py-12 max-w-xl">
              <div className="text-xs font-medium text-[var(--text-secondary)] mb-2">
                study4hak · Strukturierter HAK-Lernraum
              </div>
              <h1 className="text-3xl md:text-4xl font-bold">
                Lernsets, Karteikarten &amp; Stolperfallen an einem Ort.
              </h1>
              <p className="text-sm md:text-base text-[var(--text-secondary)] mt-3">
                Wähle links ein Lernset aus oder lade eine Mitschrift hoch, um automatisch Karteikarten und Übungen zu erzeugen.
              </p>
            </div>
          ) : (
            <>
              <div>
                <div className="text-xs font-medium text-[var(--text-secondary)]">
                  {activeSet.set.grade}. HAK · {activeSet.set.subject}
                </div>
                <h1 className="text-2xl md:text-3xl font-bold mt-1">{activeSet.set.title}</h1>
                <p className="text-sm text-[var(--text-secondary)] mt-3 whitespace-pre-line">
                  {activeSet.set.summary}
                </p>

                {parseKeyTakeaways(activeSet.set.key_takeaways).length > 0 && (
                  <div className="mt-4 p-4 rounded-2xl bg-[var(--bg)] border border-[var(--border)]">
                    <div className="text-xs font-semibold mb-2">Kernaussagen</div>
                    <ul className="list-disc pl-5 space-y-1 text-sm">
                      {parseKeyTakeaways(activeSet.set.key_takeaways).map((point, idx) => (
                        <li key={idx}>{point}</li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>

              {/* Karteikarten */}
              <div className="flex flex-col gap-3">
                <h2 className="text-xl font-bold">Karteikarten ({activeSet.flashcards.length})</h2>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {activeSet.flashcards.map((card, i) => {
                    const open = !!revealedCards[card.id];
                    return (
                      <div
                        key={card.id}
                        className="p-4 rounded-2xl bg-[var(--bg)] border border-[var(--border)] flex flex-col justify-between gap-3"
                      >
                        <div>
                          <div className="text-xs text-[var(--text-secondary)] mb-1">Karte #{i + 1}</div>
                          <div className="text-sm font-semibold">{card.front}</div>
                          {open && (
                            <div className="mt-2.5 pt-2.5 border-t border-[var(--border)] text-xs text-[var(--text-secondary)] whitespace-pre-line">
                              {card.back}
                            </div>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            setRevealedCards((prev) => ({ ...prev, [card.id]: !prev[card.id] }))
                          }
                          className="self-start px-3 py-1.5 rounded-full text-xs font-medium border border-[var(--border)] hover:border-[var(--accent)]"
                        >
                          {open ? 'Antwort verbergen' : 'Antwort zeigen'}
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Übungen mit Auswertung über /api/attempts */}
              <div className="flex flex-col gap-3">
                <h2 className="text-xl font-bold">Übungen ({activeSet.exercises.length})</h2>
                <div className="flex flex-col gap-3">
                  {activeSet.exercises.map((ex, idx) => {
                    const currentInput = attemptInputs[ex.id] ?? {
                      debitAccount: '',
                      creditAccount: '',
                      amount: '',
                      selectedOption: '',
                      freeText: '',
                    };
                    const result = attemptResults[ex.id];
                    const solObj =
                      ex.solution_json && typeof ex.solution_json === 'object' && !Array.isArray(ex.solution_json)
                        ? (ex.solution_json as Record<string, unknown>)
                        : {};
                    const options = Array.isArray(solObj.options)
                      ? solObj.options.filter((o): o is string => typeof o === 'string')
                      : [];

                    return (
                      <div
                        key={ex.id}
                        className="p-4 rounded-2xl bg-[var(--bg)] border border-[var(--border)] flex flex-col gap-3"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-semibold">Aufgabe #{idx + 1}</span>
                          <span className="px-2.5 py-0.5 rounded-full text-[11px] bg-[var(--accent-soft)] border border-[var(--accent-border)]">
                            {EXERCISE_TYPE_LABELS[ex.type]}
                          </span>
                        </div>

                        <p className="text-sm whitespace-pre-line">{ex.prompt}</p>

                        {ex.type === 'BOOKING' && (
                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                            <input
                              value={currentInput.debitAccount}
                              onChange={(e) => updateAttemptField(ex.id, 'debitAccount', e.target.value)}
                              placeholder="Soll-Konto (z. B. 0660)"
                              className="px-3 py-2 rounded-xl bg-[var(--surface)] border border-[var(--border)] text-xs"
                            />
                            <input
                              value={currentInput.creditAccount}
                              onChange={(e) => updateAttemptField(ex.id, 'creditAccount', e.target.value)}
                              placeholder="Haben-Konto (z. B. 3300)"
                              className="px-3 py-2 rounded-xl bg-[var(--surface)] border border-[var(--border)] text-xs"
                            />
                            <input
                              value={currentInput.amount}
                              onChange={(e) => updateAttemptField(ex.id, 'amount', e.target.value)}
                              placeholder="Betrag (z. B. 2160.00)"
                              className="px-3 py-2 rounded-xl bg-[var(--surface)] border border-[var(--border)] text-xs"
                            />
                          </div>
                        )}

                        {ex.type === 'MULTIPLE_CHOICE' && (
                          <div className="flex flex-col gap-1.5">
                            {options.length > 0 ? (
                              options.map((opt) => (
                                <label
                                  key={opt}
                                  className="inline-flex items-center gap-2 text-xs p-2 rounded-xl bg-[var(--surface)] border border-[var(--border)] cursor-pointer"
                                >
                                  <input
                                    type="radio"
                                    name={`mc_${ex.id}`}
                                    checked={currentInput.selectedOption === opt}
                                    onChange={() => updateAttemptField(ex.id, 'selectedOption', opt)}
                                  />
                                  <span>{opt}</span>
                                </label>
                              ))
                            ) : (
                              <input
                                value={currentInput.selectedOption}
                                onChange={(e) => updateAttemptField(ex.id, 'selectedOption', e.target.value)}
                                placeholder="Antwort eingeben"
                                className="px-3 py-2 rounded-xl bg-[var(--surface)] border border-[var(--border)] text-xs"
                              />
                            )}
                          </div>
                        )}

                        {ex.type === 'CASE' && (
                          <textarea
                            rows={3}
                            value={currentInput.freeText}
                            onChange={(e) => updateAttemptField(ex.id, 'freeText', e.target.value)}
                            placeholder="Deine Lösung / Argumentation zum Fallbeispiel..."
                            className="px-3 py-2 rounded-xl bg-[var(--surface)] border border-[var(--border)] text-xs"
                          />
                        )}

                        <div>
                          <button
                            type="button"
                            onClick={() => void submitExerciseAttempt(ex)}
                            className="px-4 py-2 rounded-full text-xs font-semibold bg-[var(--primary)] text-[var(--primary-text)]"
                          >
                            Antwort prüfen &amp; speichern
                          </button>
                        </div>

                        {result && (
                          <div
                            className={`p-3 rounded-xl text-xs border ${
                              result.is_correct
                                ? 'bg-[var(--accent-soft)] border-[var(--accent-border)]'
                                : 'bg-[var(--error-soft)] border-[var(--error-border)] text-[var(--error)]'
                            }`}
                          >
                            <div className="font-semibold">
                              {result.is_correct
                                ? 'Richtig gelöst'
                                : `Fehlerkategorie: ${result.error_category ?? 'PRÜFEN'}`}
                            </div>
                            <div className="mt-1">{result.feedback}</div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            </>
          )}
        </section>
      </main>
    </div>
  );
}