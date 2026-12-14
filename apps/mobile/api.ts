import * as SecureStore from "expo-secure-store";
import { fetch } from "expo/fetch";

type Session = { access_token: string; refresh_token: string };
const KEY = "voiceflow.session.v1";
const storeOptions = { keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY };
let session: Session | null = null;
let refreshing: Promise<void> | null = null;

export function apiOrigin() {
  const value = process.env.EXPO_PUBLIC_API_ORIGIN?.trim();
  if (!value) throw new Error("Set EXPO_PUBLIC_API_ORIGIN to your HTTPS workspace URL.");
  const url = new URL(value);
  if (url.protocol !== "https:" || url.pathname !== "/" || url.search || url.hash || url.username || url.password) {
    throw new Error("Use an HTTPS workspace origin without a path.");
  }
  return url.origin;
}

export class RequestError extends Error {
  constructor(public readonly status: number, message: string) { super(message); }
}

export function payload(method: string, fields: object) {
  return { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(fields) };
}

async function request<T>(path: string, options: RequestInit, access?: string): Promise<T> {
  const headers = new Headers(options.headers);
  if (access) headers.set("Authorization", `Bearer ${access}`);
  const response = await fetch(`${apiOrigin()}/api/v1${path}`, { ...options, headers, redirect: "error" });
  if (!response.ok) {
    const data = await response.json().catch(() => null);
    const description = typeof data?.detail === "string" ? data.detail : data?.detail?.[0]?.msg;
    throw new RequestError(response.status, description || `Request failed (${response.status}).`);
  }
  return response.status === 204 ? undefined as T : response.json();
}

async function save(value: Session) {
  await SecureStore.setItemAsync(KEY, JSON.stringify({ origin: apiOrigin(), ...value }), storeOptions);
  session = value;
}

export async function restore() {
  const stored = await SecureStore.getItemAsync(KEY);
  if (!stored) return false;
  const token = JSON.parse(stored);
  if (token.origin !== apiOrigin()) {
    await SecureStore.deleteItemAsync(KEY);
    return false;
  }
  session = token;
  return true;
}

export async function signIn(email: string, password: string) {
  await save(await request<Session>("/auth/native/login", payload("POST", { email, password })));
}

export async function signOut() {
  try {
    if (refreshing) await refreshing;
    if (session) await request("/auth/native/logout", payload("POST", { refresh_token: session.refresh_token }));
  } finally {
    session = null;
    await SecureStore.deleteItemAsync(KEY);
  }
}

export async function api<T>(path: string, options: RequestInit = {}): Promise<T> {
  const access = session?.access_token;
  if (!access) throw new RequestError(401, "Sign in to continue.");
  try {
    return await request<T>(path, options, access);
  } catch (error) {
    if (!(error instanceof RequestError) || error.status !== 401 || !session) throw error;
    if (access === session.access_token) {
      refreshing ||= request<Session>("/auth/native/refresh", payload("POST", {
        refresh_token: session.refresh_token,
      })).then(save).finally(() => { refreshing = null; });
      await refreshing;
    }
    return request<T>(path, options, session?.access_token);
  }
}
