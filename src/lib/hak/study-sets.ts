import { array } from "zod";
import type { Database, Json } from "../../../types/database";

export type HakSubject = Database['public']['Enums']['hak_subject'];
export type StudySetRow = Database['public']['Tables']['study_sets']['Row'];
export type StudySetInsert = Database['public']['Tables']['study_sets']['Insert'];
export type StudySetUpdate = Database['public']['Tables']['study_sets']['Update'];

export function parseKeyTakeaways(value: Json | null | undefined): string[] {
  if (!Array.isArray(value)) return [];
  return value.filter((entry): entry is string => typeof entry === 'string');
}

export function formatHakSubjectLabel(subject: string): string {
  const labels: Record<string, string> = {
    UNCO: 'UNCO',
    CRW: 'CRW',
    BW: 'Betriebswirtschaft (BW)',
    BWL: 'Betriebswirtschaft',
    WR: 'Wirtschaftsrecht (WR)',
    WIR: 'Wirtschaftsrecht',
    VWL: 'Volkswirtschaft (VWL)',
    WINF: 'Wirtschaftsinformatik',
  };

  return labels[subject] ?? subject;
}