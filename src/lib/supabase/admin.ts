import "server-only";
import { createClient } from "@supabase/supabase-js";
import type { Database } from "../../../types/database";

let adminClient: ReturnType<typeof createClient<Database>> | null = null;

export function getSecretClient() {
    if (adminClient) return adminClient;

    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const secretKey = process.env.SUPABASE_SECRET_KEY;

    if (!url || !secretKey) {
        throw new Error(
            'Fehlende Umgebungsvariablen: NEXT_PUBLIC_SUPABASE_URL oder SUPABASE_SECRET_KEY'
        );
    }

    adminClient = createClient<Database>(url, secretKey, {
        auth: {
            persistSession: false,
            autoRefreshToken: false,
        },
    });

    return adminClient;
}