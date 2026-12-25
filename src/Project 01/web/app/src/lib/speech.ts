import { useCallback, useEffect, useState } from "react";

export const canSpeak = () => typeof window !== "undefined" && "speechSynthesis" in window;

/** Đọc to tiếng Việt bằng giọng của trình duyệt. Bấm lần nữa thì dừng. */
export function useSpeech() {
  const [speaking, setSpeaking] = useState(false);
  const stop = useCallback(() => { if (canSpeak()) speechSynthesis.cancel(); setSpeaking(false); }, []);
  const speak = useCallback((text: string) => {
    if (!canSpeak()) return;
    speechSynthesis.cancel();
    const line = new SpeechSynthesisUtterance(text);
    line.lang = "vi-VN";
    line.rate = 0.95;
    const voice = speechSynthesis.getVoices().find((v) => v.lang.toLowerCase().startsWith("vi"));
    if (voice) line.voice = voice;
    line.onend = () => setSpeaking(false);
    line.onerror = () => setSpeaking(false);
    setSpeaking(true);
    speechSynthesis.speak(line);
  }, []);
  useEffect(() => stop, [stop]);
  return { speaking, speak, stop, toggle: (text: string) => (speaking ? stop() : speak(text)) };
}
