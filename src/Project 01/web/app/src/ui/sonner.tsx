import { Toaster as Sonner, type ToasterProps } from "sonner";
import { useTheme } from "@/lib/prefs";

export function Toaster(props: ToasterProps) {
  const vars: Record<string, string> = { "--normal-bg": "var(--ink)", "--normal-text": "var(--paper)", "--normal-border": "transparent", "--border-radius": "8px" };
  return <Sonner theme={useTheme()} position="bottom-center" offset={24} mobileOffset={{ bottom: 88 }} style={vars} toastOptions={{ style: { fontFamily: "inherit", fontSize: "0.9375rem" } }} {...props} />;
}
