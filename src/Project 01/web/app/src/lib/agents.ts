import {
  Apple, BookOpenText, CalendarClock, ClipboardList, Dumbbell, Eye, Gavel, HeartPulse, PenLine, Pill, Route, ScanEye, ShieldCheck, Stethoscope,
  type LucideIcon,
} from "lucide-react";

export type AgentLook = { label: string; icon: LucideIcon };

/** Tên và biểu tượng của 14 tác tử, dùng chung cho mọi trang. */
export const AGENTS = {
  Supervisor: { label: "Điều phối", icon: Route },
  Intake: { label: "Tiếp nhận", icon: ClipboardList },
  Risk: { label: "Nguy cơ", icon: HeartPulse },
  Retina: { label: "Võng mạc", icon: ScanEye },
  Knowledge: { label: "Tri thức", icon: BookOpenText },
  Treatment: { label: "Phương án", icon: Stethoscope },
  RuleGuard: { label: "Soát luật", icon: ShieldCheck },
  Nutrition: { label: "Dinh dưỡng", icon: Apple },
  Lifestyle: { label: "Lối sống", icon: Dumbbell },
  Pharmacy: { label: "Nhà thuốc", icon: Pill },
  FollowUp: { label: "Tái khám", icon: CalendarClock },
  Monitor: { label: "Kiểm toán", icon: Eye },
  Advisor: { label: "Soạn trả lời", icon: PenLine },
  Critic: { label: "Phản biện", icon: Gavel },
} satisfies Record<string, AgentLook>;

export type AgentId = keyof typeof AGENTS;
const isAgent = (id: string): id is AgentId => id in AGENTS;
export const agentLook = (id: string): AgentLook => (isAgent(id) ? AGENTS[id] : { label: id, icon: Route });
