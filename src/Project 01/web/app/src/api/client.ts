import type { z } from "zod";

/** Lỗi đã có câu tiếng Việt để hiện thẳng cho người dùng. */
export class ApiError extends Error {
  constructor(readonly status: number, message: string) { super(message); this.name = "ApiError"; }
  /** Dịch vụ phụ thuộc chưa chạy, thử lại là được. */
  get waiting() { return this.status === 503 || this.status === 0; }
}

export type Query = Record<string, string | number | boolean | null | undefined>;
type Options = { method?: "GET" | "POST"; query?: Query; json?: unknown; form?: FormData; signal?: AbortSignal };

export function url(path: string, query: Query = {}) {
  const q = new URLSearchParams();
  for (const [k, v] of Object.entries(query)) if (v !== null && v !== undefined && v !== "") q.set(k, String(v));
  const tail = q.toString();
  return `/api${path}${tail ? `?${tail}` : ""}`;
}

export async function request(path: string, { query, json, form, method, signal }: Options = {}) {
  let res: Response;
  try {
    res = await fetch(url(path, query), {
      method: method ?? (json !== undefined || form ? "POST" : "GET"),
      headers: json === undefined ? undefined : { "content-type": "application/json" },
      body: form ?? (json === undefined ? undefined : JSON.stringify(json)),
      signal,
    });
  } catch (e) {
    if (e instanceof DOMException && e.name === "AbortError") throw e;
    throw new ApiError(0, "Không kết nối được máy chủ.");
  }
  if (!res.ok) throw new ApiError(res.status, await reason(res));
  return res;
}

async function reason(res: Response) {
  try {
    const body: unknown = await res.json();
    if (body && typeof body === "object" && "error" in body && typeof body.error === "string") return body.error;
  } catch { /* thân không phải JSON: dùng câu chung bên dưới */ }
  return `Máy chủ trả lỗi ${res.status}.`;
}

/** Gọi API và kiểm phản hồi bằng zod. Lệch hợp đồng thì báo đúng trường nào lệch. */
export async function api<S extends z.ZodType>(schema: S, path: string, options?: Options): Promise<z.infer<S>> {
  const raw: unknown = await (await request(path, options)).json();
  const parsed = schema.safeParse(raw);
  if (parsed.success) return parsed.data;
  const first = parsed.error.issues[0];
  console.error(`Phản hồi ${path} lệch hợp đồng`, parsed.error.issues);
  throw new ApiError(200, `Dữ liệu nhận về không đúng dạng ở ${first?.path.join(".") || "gốc"}.`);
}
