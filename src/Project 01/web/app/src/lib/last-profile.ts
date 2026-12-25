import { z } from "zod";
import { profileSchema } from "@/api/types";
import { createStored } from "./stored";

/** Hồ sơ gần nhất, chỉ lưu trên máy này. Trang nào cũng đọc được để khỏi hỏi lại chiều cao, cân nặng. */
export const lastProfile = createStored(
  "dnx.last-profile",
  z.object({ savedAt: z.string(), profile: profileSchema }).nullable(),
  null,
);
export const saveProfile = (profile: z.infer<typeof profileSchema>) =>
  lastProfile.set({ savedAt: new Date().toISOString(), profile });
