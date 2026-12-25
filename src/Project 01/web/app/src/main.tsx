import "./styles/index.css";
import { MutationCache, QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { RouterProvider } from "react-router";
import { toast } from "sonner";
import { ApiError } from "./api/client";
import { router } from "./routes";

const queries = new QueryClient({
  defaultOptions: { queries: { refetchOnWindowFocus: false, retry: (count, e) => count < 2 && e instanceof ApiError && e.waiting } },
  mutationCache: new MutationCache({ onError: (e) => { toast.error(e.message); } }),
});

const root = document.getElementById("root");
if (!root) throw new Error("Thiếu #root");
createRoot(root).render(
  <StrictMode>
    <QueryClientProvider client={queries}><RouterProvider router={router} /></QueryClientProvider>
  </StrictMode>,
);
