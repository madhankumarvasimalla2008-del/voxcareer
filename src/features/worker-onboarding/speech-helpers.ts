"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { EntryLang } from "@/features/worker-entry/translations";

export const SPEECH_LOCALE: Record<EntryLang, string> = {
  en: "en-IN",
  te: "te-IN",
  hi: "hi-IN",
};

type SRInstance = {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
};

/** Optional browser speech-to-text (never mandatory). */
export function useSpeechInput(lang: EntryLang, onText: (text: string) => void) {
  const [listening, setListening] = useState(false);
  const [unsupported, setUnsupported] = useState(false);
  const ref = useRef<SRInstance | null>(null);

  const stop = useCallback(() => {
    try { ref.current?.stop(); } catch { /* ignore */ }
    ref.current = null;
    setListening(false);
  }, []);

  useEffect(() => () => stop(), [stop]);

  const toggle = useCallback(() => {
    if (listening) return stop();
    const w = window as unknown as {
      SpeechRecognition?: new () => SRInstance;
      webkitSpeechRecognition?: new () => SRInstance;
    };
    const SR = w.SpeechRecognition ?? w.webkitSpeechRecognition;
    if (!SR) {
      setUnsupported(true);
      return;
    }
    setUnsupported(false);
    const rec = new SR();
    rec.lang = SPEECH_LOCALE[lang];
    rec.interimResults = false;
    rec.continuous = false;
    rec.onresult = (e) => {
      const text = e.results?.[0]?.[0]?.transcript?.trim();
      if (text) onText(text);
    };
    rec.onerror = () => setListening(false);
    rec.onend = () => {
      ref.current = null;
      setListening(false);
    };
    ref.current = rec;
    try {
      setListening(true);
      rec.start();
    } catch {
      setListening(false);
    }
  }, [lang, listening, onText, stop]);

  return { listening, unsupported, toggle, stop };
}

/** Optional browser read-aloud with a slower-speed toggle. */
export function useReadQuestion(lang: EntryLang) {
  const [speaking, setSpeaking] = useState(false);
  const [slower, setSlower] = useState(false);

  const stop = useCallback(() => {
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
    setSpeaking(false);
  }, []);

  useEffect(() => () => stop(), [stop]);

  const speak = useCallback(
    (text: string) => {
      if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
      if (speaking) return stop();
      window.speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(text);
      u.lang = SPEECH_LOCALE[lang];
      u.rate = slower ? 0.72 : 0.95;
      u.onend = () => setSpeaking(false);
      u.onerror = () => setSpeaking(false);
      setSpeaking(true);
      window.speechSynthesis.speak(u);
    },
    [lang, slower, speaking, stop],
  );

  return { speaking, slower, setSlower, speak, stop };
}

/** Compresses an uploaded image file to a compact JPEG data URL for safe client/JSON storage. */
export async function compressPhotoToDataUrl(file: File, maxDim = 640, quality = 0.7): Promise<string> {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((res, rej) => {
      const el = new Image();
      el.onload = () => res(el);
      el.onerror = () => rej(new Error("Could not read image."));
      el.src = url;
    });
    const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(img.width * scale));
    canvas.height = Math.max(1, Math.round(img.height * scale));
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Canvas unavailable.");
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL("image/jpeg", quality);
  } finally {
    URL.revokeObjectURL(url);
  }
}
