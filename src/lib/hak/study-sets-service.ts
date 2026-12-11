"use client";

import { createClient } from "../supabase/client";
import type { HakSubject, StudySetRow } from "./study-sets";

export async function createManualStudySet(input: {
    title: string;
    subject: HakSubject;
    grade: number;
    summary: string;
    keyTakeaways?: string[];
    sourceFilePath?: string | null;
    isPublic?: boolean;
}): Promise<StudySetRow> {
    const supabase = createClient();

    const {
        data: { user },
        error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
        throw new Error("Du musst eingeloggt sein, um ein Lernset in study-sets zu speichern.");
    }

    const { data, error } = await supabase
        .from("study_sets")
        .insert({
            author_id: user.id,
            title: input.title.trim(),
            subject: input.subject,
            grade: input.grade,
            summary: input.summary.trim(),
            key_takeaways: input.keyTakeaways ?? [],
            source_file_path: input.sourceFilePath ?? null,
            is_public: input.isPublic ?? false,
        })
        .select("*")
        .single();

    if (error || !data) {
        throw new Error(`Fehler beim Speichern des Lernsets: ${error?.message ?? 'Unbekannt'}`);
    }

    return data;
}

export async function listStudySets(options?:{
    subject?: HakSubject;
    grade?: number;
}): Promise<StudySetRow[]> {
    const supabase = createClient();

    let query = supabase
        .from("study_sets")
        .select("*")
        .order("updated_at", { ascending: false });

    if (options?.subject) {
        query = query.eq("subject", options.subject);
    }
    if (typeof options?.grade === "number") {
        query = query.eq("grade", options.grade);
    }

    const { data, error } = await query;

    if (error) {
        throw new Error(`Fehler beim Laden der Lernsets: ${error.message}`);
    }

    return data ?? [];
}

export async function deleteStudySetById(id: string): Promise<void> {
    const supabase = createClient();

    const { error } = await supabase.from("study_sets").delete().eq("id", id);

    if (error) {
        throw new Error(`Fehler beim Löschen des Lernsets: ${error.message}`);
    }
}