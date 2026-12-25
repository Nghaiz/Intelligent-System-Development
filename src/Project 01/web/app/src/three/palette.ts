import { Color } from "three";
import { TONE_HEX } from "@/lib/tone";

export { TONE_HEX as TONES };
export type { Tone } from "@/lib/tone";

export const INK = "#17202E";
export const ALERT = "#C43D2B";
/** Màu cho vật chưa chạy hoặc đang nhường chỗ. */
export const REST = "#C9D2DF";

export const mix = (a: string, b: string, t: number) => new Color(a).lerp(new Color(b), t);
