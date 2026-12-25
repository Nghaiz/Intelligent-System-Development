import { fold } from "./format";

/** Bộ lọc cho cmdk: bỏ dấu, đủ mọi từ đã gõ mới khớp, trùng đầu thì đứng trước. */
export const looseFilter = (value: string, query: string) => {
  const v = fold(value);
  const words = fold(query).split(/\s+/).filter(Boolean);
  if (!words.every((w) => v.includes(w))) return 0;
  return words[0] && v.startsWith(words[0]) ? 1 : 0.6;
};
