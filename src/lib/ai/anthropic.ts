import "server-only";
import Anthropic from "@anthropic-ai/sdk";

let anthropicClient: Anthropic | null = null;

export function getAnthropicClient(): Anthropic {
    if (anthropicClient) return anthropicClient;

    const apiKey = process.env.ANTHROPIC_API_KEY;
    if (!apiKey) {
        throw new Error("Fehlende Umgebungsvariable: ANTHROPIC_API_KEY.")
    }

    anthropicClient = new Anthropic({ apiKey })
    return anthropicClient;
}

export function getCoachModel(): string {
    return process.env.ANTHROPIC_MODEL || "claude-sonnet-5-5"
}