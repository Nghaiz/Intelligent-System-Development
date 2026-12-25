/** Bảy màu của website, mỗi nhóm chức năng một màu. Gắn bằng data-tone rồi dùng lớp bg-soft, bg-strong, text-deep. */
export const TONES = ["sky", "violet", "honey", "coral", "mint", "rose", "leaf"] as const;
export type Tone = (typeof TONES)[number];

/** Màu đặc cho cảnh 3D và canvas, nơi không đọc được biến CSS. */
export const TONE_HEX: Record<Tone, { soft: string; strong: string; deep: string }> = {
  sky: { soft: "#D9ECFB", strong: "#5BAAE0", deep: "#0D4A78" },
  violet: { soft: "#E7DFF8", strong: "#9C86DB", deep: "#47318A" },
  honey: { soft: "#FDEBB4", strong: "#F0B93A", deep: "#6B4700" },
  coral: { soft: "#FDDCD1", strong: "#F08D72", deep: "#8B2F1A" },
  mint: { soft: "#CFEEE6", strong: "#4DB5A1", deep: "#0A5749" },
  rose: { soft: "#FBDCE7", strong: "#E5839F", deep: "#8A2650" },
  leaf: { soft: "#E3EFC4", strong: "#98BC50", deep: "#3F5A10" },
};

/** Biểu đồ nhiều chuỗi, theo đúng thứ tự (đã kiểm mù màu). */
export const SERIES = ["var(--s1)", "var(--s2)", "var(--s3)", "var(--s4)", "var(--s5)", "var(--s6)"] as const;
export const seriesColor = (i: number) => SERIES[i] ?? "var(--ink-2)";

export const SPRING = { type: "spring", stiffness: 260, damping: 28 } as const;
