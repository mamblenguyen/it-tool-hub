"use client";

// localStorage-backed values for 365 Translate Studio (history, chosen engine).
// useSyncExternalStore keeps server render and hydration consistent (the server snapshot is the fallback).
import { useCallback, useSyncExternalStore } from "react";

const EVENT = "translate-studio-store-change";
const cache = new Map<string, { raw: string | null; value: unknown }>();

function read<T>(key: string, fallback: T): T {
  let raw: string | null = null;
  try {
    raw = localStorage.getItem(key);
  } catch {
    return fallback;
  }
  const hit = cache.get(key);
  if (hit && hit.raw === raw) return hit.value as T; // stable snapshot
  let value: T = fallback;
  try {
    value = raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    value = fallback;
  }
  cache.set(key, { raw, value });
  return value;
}

function subscribe(onChange: () => void) {
  window.addEventListener(EVENT, onChange);
  window.addEventListener("storage", onChange);
  return () => {
    window.removeEventListener(EVENT, onChange);
    window.removeEventListener("storage", onChange);
  };
}

export function useStoredValue<T>(key: string, fallback: T, validate: (value: unknown) => value is T) {
  const value = useSyncExternalStore(
    subscribe,
    () => {
      const v = read<unknown>(key, fallback);
      return validate(v) ? v : fallback;
    },
    () => fallback,
  );
  const set = useCallback(
    (next: T | ((prev: T) => T)) => {
      const prev = read<unknown>(key, fallback);
      const resolved = typeof next === "function" ? (next as (p: T) => T)(validate(prev) ? prev : fallback) : next;
      try {
        localStorage.setItem(key, JSON.stringify(resolved));
      } catch {
        // private mode / quota: these values are only a convenience
      }
      window.dispatchEvent(new Event(EVENT));
    },
    [fallback, key, validate],
  );
  return [value, set] as const;
}
