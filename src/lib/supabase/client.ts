'use client';

import { createBrowserClient } from '@supabase/ssr';
import type { Database } from '../../../types/database';

let clientInstance: ReturnType<typeof createBrowserClient<Database>> | null = null;

export function createClient() {
  if (clientInstance) return clientInstance;

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const publishableKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

  if (!supabaseUrl || !publishableKey) {
    throw new Error(
      'Fehlende Umgebungsvariablen: NEXT_PUBLIC_SUPABASE_URL und NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY.'
    );
  }

  clientInstance = createBrowserClient<Database>(supabaseUrl, publishableKey);
  return clientInstance;
}