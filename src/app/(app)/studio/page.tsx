import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { signOut } from "../../(auth)/login/actions";

export default async function StudioPage() {
    const supabase = await createClient();
    const {
        data: { user },
    } = await supabase.auth.getUser();
    if (!user) redirect("/login");

    return (
        <main className="mx-auto flex w-full max-w-2x1 flex-1 flex-col justify-center gap-6 px-5">
            <h1 className="text-3x1 font-semibold tracking-tight">Studio</h1>
            <p className="text-zinc-500">Angemeldet als {user.email}</p>
            <form action={signOut}>
                <button type="submit" className="rounded-full border border-zinc-300 px-5 py-2.5 dark:border-zinc-700">
                    Abmelden
                </button>
            </form>
        </main>
    );
}