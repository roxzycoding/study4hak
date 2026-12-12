"use client";

import { useActionState, useState, type InputHTMLAttributes } from "react";
import { authenticate, type AuthState } from "./actions";

function Field({
  label,
  ...props
}: { label: string } & InputHTMLAttributes<HTMLInputElement>) {
  return (
    <label className="flex flex-col gap-2">
      <span className="text-small text-muted">{label}</span>
      <input {...props} className="field" />
    </label>
  );
}

export default function LoginPage() {
  const [mode, setMode] = useState<"signin" | "signup">("signin");
  const [state, action, pending] = useActionState<AuthState, FormData>(authenticate, {});
  const isSignup = mode === "signup";

  return (
    <main className="flex flex-1 items-center justify-center px-5 py-16">
      <div className="w-full max-w-sm">
        <div className="mb-12 flex items-center gap-3 font-display text-xl">
          <span
            aria-hidden="true"
            className="grid h-8 w-8 place-items-center rounded-[10px] bg-ink text-base text-bg"
          >
            s
          </span>
          study4hak
        </div>

        <h1 className="mb-3">{isSignup ? "Konto erstellen" : "Anmelden"}</h1>
        <p className="mb-10 text-muted">
          {isSignup
            ? "Mach aus deinen Mitschriften Lernsets."
            : "Schön, dass du wieder da bist."}
        </p>

        <form action={action} className="flex flex-col gap-5">
          <input type="hidden" name="mode" value={mode} />

          {isSignup && (
            <Field label="Vorname" name="name" autoComplete="given-name" />
          )}

          <Field
            label="E-Mail"
            name="email"
            type="email"
            required
            autoComplete="email"
          />

          <Field
            label="Passwort"
            name="password"
            type="password"
            required
            minLength={8}
            autoComplete={isSignup ? "new-password" : "current-password"}
          />

          {state.error && (
            <p
              role="alert"
              className="text-small flex gap-3 rounded-xl border border-error px-4 py-3"
            >
              <span
                aria-hidden="true"
                className="mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full bg-error"
              />
              {state.error}
            </p>
          )}

          {state.info && (
            <p className="text-small rounded-xl border border-line px-4 py-3">
              {state.info}
            </p>
          )}

          <button type="submit" disabled={pending} className="btn btn-primary mt-2 w-full">
            {pending ? "Einen Moment" : isSignup ? "Konto erstellen" : "Anmelden"}
          </button>
        </form>

        <button
          type="button"
          onClick={() => setMode(isSignup ? "signin" : "signup")}
          className="text-small mt-8 text-muted underline underline-offset-4 hover:text-ink"
        >
          {isSignup ? "Schon ein Konto? Anmelden" : "Noch kein Konto? Registrieren"}
        </button>
      </div>
    </main>
  );
}