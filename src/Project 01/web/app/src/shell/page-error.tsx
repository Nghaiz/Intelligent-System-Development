import { useRouteError } from "react-router";
import { Band } from "@/ui/band";
import { Failed } from "@/ui/states";

/** Một trang hỏng không kéo theo cả website: thanh điều hướng vẫn dùng được. */
export function PageError() {
  const error = useRouteError();
  console.error(error);
  return <Band fill="soft" className="grid min-h-[70dvh] place-items-center"><Failed error={error} onRetry={() => location.reload()} /></Band>;
}
