export type Profile = { id: string; email: string; name: string; role: string };
export type Capabilities = {
  ready: boolean; provider: "disabled" | "openai" | "whisper_cpp" | "whisper"; ai_cleanup: boolean;
  languages: Record<string, string>; max_seconds: number; max_bytes: number;
};
export type Transcript = {
  id: string | null; created_at: string; raw: string; formatted: string; language: string;
  style: string; provider: string; model: string; word_count: number; duration: number;
  favorite: boolean; format_status: string;
};
export type Term = { id: string; trigger: string; replacement: string; category: string };
export type Usage = {
  words: number; duration: number; today_seconds: number; daily_limit_seconds: number;
  estimated_minutes_saved: number; average_wpm: number; activity: { date: string; words: number }[];
};
