/** Tên quan hệ trong đồ thị, đọc xuôi: [nguồn] <câu> [đích]. */
const SAY: Record<string, string> = {
  MENTIONS: "nhắc đến", PART_OF: "thuộc", CITED_FROM: "trích từ", EVIDENCED_BY: "có bằng chứng ở", CAN_BE_REPLACED_BY: "thay được bằng", DISPENSED_AS: "bán dưới tên", CAUTION_IN: "cần thận trọng khi", MAPS_TO: "tương ứng với",
  IN_CLASS: "thuộc nhóm", SAME_AS: "cũng là", RECOMMENDED_FOR: "nên dùng khi", HAS_TARGET: "có mục tiêu", CONTRAINDICATED_IN: "chống chỉ định khi", RISK_OF: "có nguy cơ gây", FROM_SOURCE: "lấy từ", HAS_MESH: "gắn thuật ngữ",
  PARTICIPATES: "tham gia", INTERACTS: "tương tác với", EXPRESSES: "biểu hiện", CAUSES: "gây ra", DOWNREGULATES: "làm giảm", UPREGULATES: "làm tăng", REGULATES: "điều hòa", BINDS: "gắn vào", ASSOCIATES: "liên quan đến", CO_OCCURS: "hay đi cùng",
  RESEMBLES: "giống", LOCALIZES: "nằm ở", PRESENTS: "có biểu hiện", COVARIES: "biến đổi cùng", TREATS: "điều trị", INCLUDES: "gồm", RISK_FACTOR_FOR: "làm tăng nguy cơ", PALLIATES: "làm dịu", USES_FEATURE: "dùng chỉ số", HAS_THRESHOLD: "có ngưỡng",
  COMPLICATION_OF: "là biến chứng của", PREVENTS: "phòng ngừa", DIAGNOSED_BY: "chẩn đoán bằng", MONITORED_BY: "theo dõi bằng", AFFECTS: "ảnh hưởng đến", ASSOCIATED_WITH: "liên quan đến",
};
export const relationName = (type: string) => SAY[type] ?? type.toLowerCase().replaceAll("_", " ");
/** Đọc ngược từ [đích] về [nguồn]. */
const BACK: Record<string, string> = {
  MENTIONS: "được nhắc trong", PART_OF: "gồm", CITED_FROM: "là nguồn của", EVIDENCED_BY: "là bằng chứng cho", CAN_BE_REPLACED_BY: "thay được cho", DISPENSED_AS: "có hoạt chất", CAUTION_IN: "cần thận trọng với", IN_CLASS: "gồm", SAME_AS: "cũng là",
  RECOMMENDED_FOR: "nên dùng", HAS_TARGET: "là mục tiêu của", CONTRAINDICATED_IN: "không được dùng", RISK_OF: "có thể do", MAPS_TO: "tương ứng với", CAUSES: "có thể do", TREATS: "được điều trị bằng", PRESENTS: "là biểu hiện của", INTERACTS: "tương tác với",
  RESEMBLES: "giống", CO_OCCURS: "hay đi cùng", ASSOCIATES: "liên quan đến", RISK_FACTOR_FOR: "tăng nguy cơ khi có", COMPLICATION_OF: "có biến chứng", PREVENTS: "phòng được bằng", DIAGNOSED_BY: "giúp chẩn đoán", MONITORED_BY: "giúp theo dõi", INCLUDES: "thuộc",
};
export const relationBack = (type: string) => BACK[type] ?? `được nối tới: ${relationName(type)}`;
