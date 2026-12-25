import { mix, TONES, type Tone } from "./palette";

/** Tên tiếng Việt và màu của từng loại nút trong đồ thị; `shade` dưới 0 là đậm hơn, trên 0 là nhạt hơn màu gốc. */
const KINDS: Record<string, { name: string; tone: Tone; shade?: number }> = {
  Drug: { name: "Hoạt chất", tone: "mint" }, DrugClass: { name: "Nhóm thuốc", tone: "mint", shade: -0.35 }, Product: { name: "Sản phẩm", tone: "mint", shade: 0.4 },
  Compound: { name: "Hợp chất", tone: "mint", shade: -0.15 }, PharmacologicClass: { name: "Lớp dược lý", tone: "mint", shade: -0.45 },
  Food: { name: "Thực phẩm", tone: "honey" }, Lifestyle: { name: "Lối sống", tone: "honey", shade: 0.35 },
  Condition: { name: "Tình trạng", tone: "coral" }, Disease: { name: "Bệnh", tone: "coral", shade: -0.2 }, Symptom: { name: "Triệu chứng", tone: "coral", shade: 0.3 },
  Complication: { name: "Biến chứng", tone: "coral", shade: -0.35 }, SideEffect: { name: "Tác dụng phụ", tone: "coral", shade: 0.45 },
  Guideline: { name: "Hướng dẫn", tone: "sky", shade: -0.35 }, GuidelineRule: { name: "Khuyến cáo", tone: "sky" }, Rule: { name: "Luật an toàn", tone: "sky", shade: -0.15 },
  Document: { name: "Tài liệu", tone: "sky", shade: 0.3 }, Chunk: { name: "Đoạn văn", tone: "sky", shade: 0.45 }, Article: { name: "Bài báo", tone: "sky", shade: 0.2 }, Source: { name: "Nguồn", tone: "sky", shade: -0.5 },
  Test: { name: "Xét nghiệm", tone: "violet" }, Threshold: { name: "Ngưỡng", tone: "violet", shade: -0.3 }, Feature: { name: "Chỉ số", tone: "violet", shade: 0.3 },
  RiskFactor: { name: "Yếu tố nguy cơ", tone: "violet", shade: -0.15 }, Device: { name: "Thiết bị", tone: "violet", shade: 0.4 },
  Gene: { name: "Gen", tone: "rose" }, Pathway: { name: "Con đường sinh học", tone: "rose", shade: -0.3 }, BiologicalProcess: { name: "Quá trình sinh học", tone: "rose", shade: 0.3 },
  MolecularFunction: { name: "Chức năng phân tử", tone: "rose", shade: 0.45 }, CellularComponent: { name: "Thành phần tế bào", tone: "rose", shade: -0.15 },
  Anatomy: { name: "Bộ phận cơ thể", tone: "leaf", shade: -0.25 }, MeshTerm: { name: "Thuật ngữ MeSH", tone: "leaf", shade: 0.2 }, Entity: { name: "Thực thể", tone: "leaf", shade: -0.4 },
};
export const kindName = (kind: string) => KINDS[kind]?.name ?? kind;
/** Màu dạng #rrggbb, dùng chung cho nút 3D và chú giải của trang. */
export function kindColor(kind: string) {
  const k = KINDS[kind];
  const tone = TONES[k?.tone ?? "leaf"]; const s = k?.shade ?? 0;
  return `#${mix(tone.strong, s < 0 ? tone.deep : "#ffffff", Math.abs(s)).getHexString()}`;
}
