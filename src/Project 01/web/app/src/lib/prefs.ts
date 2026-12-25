import { useEffect } from "react";
import { z } from "zod";
import { createStored } from "./stored";

const schema = z.object({
  theme: z.enum(["light", "dark"]).nullable(),
  largeText: z.boolean(),
  unit: z.enum(["mg", "mmol"]),
});
export type GlucoseUnit = z.infer<typeof schema>["unit"];

export const prefs = createStored("dnx.prefs", schema, { theme: null, largeText: false, unit: "mg" });

const systemDark = () => matchMedia("(prefers-color-scheme: dark)").matches;
export const useTheme = () => prefs.use().theme ?? (systemDark() ? "dark" : "light");
export const toggleTheme = () =>
  prefs.set((p) => ({ ...p, theme: (p.theme ?? (systemDark() ? "dark" : "light")) === "dark" ? "light" : "dark" }));

/** Gắn lựa chọn vào thẻ html; theme-boot.js đã đặt giá trị đầu trước khi React chạy. */
export function useApplyPrefs() {
  const { largeText } = prefs.use();
  const theme = useTheme();
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    document.documentElement.dataset.text = largeText ? "large" : "normal";
  }, [theme, largeText]);
}
