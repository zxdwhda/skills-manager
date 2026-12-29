import { getSettings } from "./tauri";

export const models = ["deepseek-flash", "deepseek-v4-pro"] as const;
export type Engine = typeof models[number] | "apple";
export const engineSetting = "reading_engine";

export async function loadEngine(): Promise<Engine> {
  const value = await getSettings(engineSetting);
  if (value === null) return models[0];
  if (value === "apple" || value === models[0] || value === models[1]) return value;
  throw new Error("Invalid translation setting");
}

export function translationError(error: unknown) {
  const codes = ["missing", "unsupported", "auth", "noKey", "invalidKey", "keychain", "network",
    "rate", "balance", "format", "invalid", "cache"];
  return typeof error === "string" && codes.includes(error) ? error : "failed";
}
