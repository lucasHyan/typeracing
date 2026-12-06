import { useSyncExternalStore } from "react";

const TEXT_SIZE_STORAGE_KEY = "typeracing_text_size";
const listeners = new Set();

function readLargeText() {
  try {
    return localStorage.getItem(TEXT_SIZE_STORAGE_KEY) === "large";
  } catch {
    return false;
  }
}

let largeText = readLargeText();

function persistLargeText(value) {
  try {
    localStorage.setItem(TEXT_SIZE_STORAGE_KEY, value ? "large" : "normal");
    return true;
  } catch {
    return false;
  }
}

export function setLargeText(value) {
  largeText = Boolean(value);
  persistLargeText(largeText);
  listeners.forEach((listener) => listener());
}

function subscribe(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useLargeText() {
  const value = useSyncExternalStore(subscribe, () => largeText);
  return [value, setLargeText];
}
