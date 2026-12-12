"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

export type AuthState = { error?: string; info?: string };

export async function authenticate(
    _prev: AuthState,
    formData: FormData,
): Promise<AuthState> {
    const mode = formData.get("mode") === "signup" ? "signup" : "singin";
    const email = String(formData.get("email") ?? "").trim();
    const password = String(formData.get("password") ?? "");

    if (!email || !password) {
        return { error: "Bitte gib E-Mail und Passwort ein" };
    }

    const supabase = await createClient();

    if (mode === "singin") {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) {
            return {
                error:
                    error.code === "email_not_confirmed"
                        ? "Bitte bestätige zuerst deine E-Mail-Addresse über den Link in deinem Postfach."
                        : "Email oder Passwort stimmt nicht.",
            };
        }

        redirect("/studio");
    }

    if (password.length < 8) {
        return { error: "Das Passwort brauch mindestens 8 Zeichen."};
    }

    const origin =
        process.env.NEXT_PUBLIC_APP_URL ??
        (await headers()).get("origin") ??
        "http://localhost:3000";

    const { data, error } = await supabase.auth.signUp({
        email,
        password,
        options: {
            data: { full_name: String(formData.get("name") ?? "").trim() },
            emailRedirectTo: `${origin}/auth/callback`,
        },
    });

    if (error) {
        return { error: "Die Registrierung hat nicht geklappt. versuch es später noch einmal."};
    }

    if (data.user && data.user.identities?.length === 0) {
        return { error: "Mit dieser E-Mail gibt es schon ein Konto. Medle dich stattdessen an." };
    }
    if (!data.session) {
        return { info: "Fast geschafft: Klick auf den Link in der E-Mail, die wir dir geschickt haben." };
    }
    redirect("/studio")
}

export async function signOut() {
    const supabase = await createClient();
    await supabase.auth.signOut();
    redirect("/login");
}