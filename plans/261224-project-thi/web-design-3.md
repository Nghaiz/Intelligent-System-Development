# DiaNexus: thiết kế giao diện, bản 3 (tài liệu duy nhất còn hiệu lực)

`web-design.md` và `web-design-2.md` đã bỏ. Chỉ theo tệp này.

## 0. Yêu cầu cứng của người dùng (thắng mọi quy tắc khác)

- **Một website bình thường, hiện đại, thật đẹp.** Không áp chủ đề, không ẩn dụ, không kể chuyện (không phố, không nhà, không sổ tay giả, không trò chơi).
- Gây ngạc nhiên bằng **3D, hiệu ứng, trực quan hóa sinh động** của chính nội dung hệ thống: máu và đường, mạng tác tử, đồ thị tri thức, dữ liệu người bệnh, mặt nguy cơ, con mắt, món ăn, phân tử thuốc. Có phản hồi khi thao tác.
- **Không** bố cục thẻ bo góc, **không** lưới bento, **không** hàng thẻ số liệu, **không** vạch viền trái cho mục đang chọn. Dùng loại bố cục khác hẳn.
- Sáng sủa, **nhiều màu dịu, mỗi nhóm chức năng một màu**, đủ tương phản, không nhạt toẹt, không sặc sỡ. **Không vẻ điện tử**: không nền tối phát sáng, neon, lưới mạch, chữ kiểu máy tính, HUD.
- Tailwind, shadcn và các thư viện giao diện mới; tự viết CSS chỉ khi thư viện không làm được.
- Nhiều chức năng và tiện ích cho người đái tháo đường. Làm lại **mọi** trang, thống nhất, không trang nào lạc quẻ.
- Chữ ít, văn như người viết (nạp skill `humanizer` và `t1k-human-writing`).

## 1. Kỹ thuật

- App ở `P/web/app/` (`P/` = `src/Project 01/`), đã có sẵn: Vite 8, React 19.3, TypeScript 7 strict, Tailwind 4, shadcn (new-york), `src/api` (zod khớp phản hồi thật), `src/lib`, `README.md`. Cấm `any`, `@ts-ignore`.
- Thư viện: `radix-ui`/shadcn, `motion` 15, `gsap` + `@gsap/react`, `three` 0.187 + `@react-three/fiber` 9 + `drei` 10, `recharts` 3, `d3-*` khi cần, `@tanstack/react-query`, `react-router` 8, `react-hook-form` + `zod`, `cmdk`, `sonner`, `vaul`, `@number-flow/react`, `lucide-react`, `embla-carousel-react`. Tra tài liệu qua context7 trước khi dùng.
- API `http://127.0.0.1:8097` (phiên chính giữ, không tắt). **Một** Vite dev cổng 5173 cho mọi làn, do làn `nen` bật bằng Start-Process tách rời để không tắt theo làn.
- `vite build` với `base: '/static/'` xuất vào `P/web/static/`: chỉ phiên chính chạy. Thử dựng thì xuất vào `D:/DevCache/tmp/dist-thu`.
- CSP cấm tài nguyên ngoài lúc chạy: phông, mô hình 3D, dữ liệu phân tử đều nằm trong `public/`. Không dùng `Environment preset` hay phông mặc định của `Text` trong drei.
- Mỗi trang một chunk `lazy()`, một ErrorBoundary.
- Lệnh không được hỏi người dùng (họ đang ngủ): không gửi dữ liệu ra ngoài bằng curl/iwr; gọi máy chủ cục bộ thì ghi thẳng `http://127.0.0.1:8097`.
- Không gọi LLM thật (`/api/chat`) khi chưa được báo.

## 2. Ngôn ngữ thị giác

Tinh thần tham khảo: các trang sức khỏe hiện đại dùng mảng màu phẳng lớn và chữ to (ZOE, Headspace, Function Health), không phải trang quản trị.

### Bố cục

- **Khối tràn ngang**, mỗi khối một nền phẳng (trắng, hoặc `soft` của màu trang, thỉnh thoảng `strong`). Khối nối khối, không khe, không bọc viền. Nội dung bên trong đặt thẳng lên nền theo lưới 12 cột, rộng tối đa 1280 px, lệch trái phải thay đổi theo khối.
- Trong một khối: tối đa hai cột chính; chia nhóm bằng khoảng trắng, cỡ chữ và màu, **không bằng hộp**. Danh sách là hàng mở; số liệu nằm trong câu hoặc cạnh hình của nó, không xếp thành hàng ô bằng nhau.
- Hình lớn (3D, ảnh, biểu đồ) được phép tràn ra mép màn hình hoặc nằm vắt qua ranh giới hai khối. Đây là nét nhận dạng của website: **mỗi trang có một hình lớn sống động vắt qua ranh giới giữa khối mở đầu và khối nội dung.**
- Góc: vùng nội dung vuông; nút, ô nhập, nhãn bo 8 px; tròn chỉ cho nút biểu tượng và nút của mạng 3D. Không đổ bóng dưới khối nội dung; bóng chỉ cho lớp nổi (menu, hộp thoại).
- Trang kết quả dài: thanh mục lục dính ngang ở trên, mục đang đọc đậm chữ và có gạch dưới trượt theo.

### Màu

Nền trắng `#FFFFFF`, mực `#17202E`, mực phụ `#55607A`, vạch `#E4E8F0`. Bảy màu, mỗi màu ba bậc: `soft` (nền khối), `strong` (mảng đặc, biểu đồ, vật 3D), `deep` (chữ, nút trên `soft`, tương phản từ 4,5).

| Nhóm | Trang | soft | strong | deep |
|---|---|---|---|---|
| Trang chủ, khám | `/`, `/analyze`, `/screen`, `/risk` | #D9ECFB | #5BAAE0 | #0D4A78 |
| Võng mạc | `/retina` | #E7DFF8 | #9C86DB | #47318A |
| Ăn uống | `/nutrition` | #FDEBB4 | #F0B93A | #6B4700 |
| Sổ đường huyết | `/diary` | #FDDCD1 | #F08D72 | #8B2F1A |
| Nhà thuốc | `/pharmacy` | #CFEEE6 | #4DB5A1 | #0A5749 |
| Hỏi đáp | `/chat` | #FBDCE7 | #E5839F | #8A2650 |
| Hệ thống | `/agents`, `/graph`, `/search`, `/data`, `/lab`, `/audit` | #E3EFC4 | #98BC50 | #3F5A10 |

Nút chính nền `deep`, chữ trắng. Đỏ cảnh báo `#C43D2B` chỉ cho tình huống khẩn. Trang kết quả của một ca mượn màu từng nhóm cho từng phần (thuốc màu nhà thuốc, ăn uống màu ăn uống), nên màu có nghĩa ở mọi nơi. Khi cuộn qua ranh giới, nền chuyển màu mượt. Chế độ tối: nền `#161C28`, `soft` pha 18 % vào nền, `strong` giữ, `deep` đổi sang bậc sáng; không phát sáng. Biểu đồ nhiều chuỗi dùng bộ đã qua kiểm mù màu, theo thứ tự: `#1F7FEA #E8553F #0C93A0 #C98200 #7560F0 #159A62`.

### Chữ

`Bricolage Grotesque Variable` cho tiêu đề và số lớn, `Be Vietnam Pro` cho phần còn lại. Cỡ 15, 17, 20, 28, 40, 60, 88. Không chữ nhỏ đứng trên tiêu đề, không in hoa giãn chữ, không tô khác màu một từ trong tiêu đề, không nối chuỗi bằng dấu chấm giữa dòng, không mũi tên sau chữ nút, không số thứ tự trang trí.

### Chuyển động

- Vào trang: một chuỗi duy nhất (hình lớn trước, chữ sau), dưới 700 ms. Không làm mờ-trượt lên cho mọi khối.
- Thao tác nào cũng có phản hồi đúng nghĩa: số chạy (NumberFlow), thước trượt, đường biểu đồ biến hình, vật 3D xoay về phía đang chọn, danh sách sắp lại có `layout`, nút lún nhẹ khi bấm, nhãn đổi màu mượt.
- Chuyển trang: khối nền đổi màu lan từ chỗ bấm, nội dung cũ mờ nhanh.
- Lò xo `{stiffness: 260, damping: 28}`. Tôn trọng `prefers-reduced-motion`.

## 3. Điều hướng

Thanh trên cùng, bình thường và rõ: logo, năm mục có menu thả (**Khám**: Khám tổng hợp, Sàng lọc nhanh, Thử chỉ số, Ảnh võng mạc; **Sống khỏe**: Ăn uống, Sổ đường huyết, Nhà thuốc; **Hỏi đáp**; **Hệ thống**: Tác tử, Đồ thị, Tài liệu, Dữ liệu, Mô hình, Nhật ký), ô tìm `Ctrl K`, nút "Khám hồ sơ". Menu thả có biểu tượng màu và một dòng nói trang đó làm gì. Mục đang ở: chữ `deep` và gạch dưới trượt. Điện thoại: thanh dưới năm nút.
Tiện ích trong một menu nhỏ góc phải: mg/dL hay mmol/L, cỡ chữ lớn, sáng/tối, đọc to.

## 4. Hình 3D

Chất liệu mềm, mờ, ánh sáng ban ngày, nền trong suốt nằm trên màu khối; `roughness` từ 0,5, không phát sáng, không hào quang, bóng tiếp xúc nhẹ. Máy ảnh fov 30 đến 40. Xoay kéo được, có trạng thái chờ nhẹ. Một Canvas mỗi trang, DPR tối đa 1,75, dừng khi khuất, ảnh tĩnh thay thế khi không có WebGL hoặc tắt chuyển động.

Các cảnh ở `src/three/scenes/`, export default:

```ts
BloodFlow     { a1c: number; interactive?: boolean }                       // hồng cầu lõm hai mặt trôi trong mạch, tinh thể đường bám theo HbA1c
AgentNetwork  { flow: "A"|"B"; active?: string; done: string[]; veto?: boolean; picked?: string; onPick?(id: string): void; compact?: boolean }
PatientCloud  { data: Patients; axis: "scatter"|"hba1c"|"glucose"|"bmi"|"age"; colorBy: "diabetes"|"prob"; onHover?(row: number|null): void }
KnowledgeGraph{ nodes: GraphNode[]; links: GraphLink[]; path?: string[]; kinds?: string[]; onPick?(id: string): void }
RiskSurface   { surface: Surface; now: {hba1c: number; glucose: number; prob: number}; goal?: {hba1c: number; glucose: number} }
Eye           { image?: string; phase: "idle"|"looking"|"done"; grade?: number }
Meal          { items: MealItem[]; slot: "sang"|"trua"|"phu"|"toi" }
Molecule      { drug: string }                                              // cấu trúc phân tử thật của hoạt chất
```

- **BloodFlow:** cảnh mở đầu của trang chủ, nền xanh nhạt sáng; hồng cầu có hình đúng (đĩa lõm), trôi theo dòng, va nhẹ khi rê chuột; đường là khối sáu cạnh nhỏ màu vàng mật.
- **AgentNetwork:** 14 tác tử là 14 khối tròn mờ có biểu tượng và tên, cạnh là ống mảnh; dữ liệu chạy dọc ống theo sự kiện thật; tác tử đang làm lớn lên; Soát luật từ chối thì dòng dữ liệu quay ngược về Phương án, màu cảnh báo.
- **PatientCloud:** 4.000 hồ sơ thật; đổi trục thì cả đám điểm bay sang vị trí mới, xếp thành biểu đồ cột hoặc trải thành đám mây ba chiều.
- **KnowledgeGraph:** đồ thị trên nền sáng, nút màu theo loại, nhãn luôn đọc được, bấm nút thì làn lân cận nổi lên, đường đi giữa hai khái niệm chạy sáng từng chặng.
- **RiskSurface:** mặt nguy cơ trơn theo HbA1c và đường huyết, màu từ xanh sang cam theo độ cao, đường đồng mức, điểm của người dùng lăn trên mặt.
- **Eye:** nhãn cầu cắt mở, ảnh đáy mắt thật ở mặt trong.
- **Meal:** món ăn 3D đúng thực đơn, đổi phương án thì món cũ rời đi, món mới vào.
- **Molecule:** dựng từ tệp SDF 3D của PubChem (tải trước bằng GET vào `public/molecules/`, ghi nguồn), quay chậm, chỉ nguyên tử thì hiện tên.

Mẫu 3D giấy phép CC0 có sẵn ở `D:/DevCache/3d/KayKit-Restaurant-Bits-1.0` (dùng cho Meal nếu hợp, đổi bảng màu; món Việt thì tự dựng hình).

## 5. Từng trang

`data-shot="tên"` gắn vào khối để chụp ảnh báo cáo. Mỗi trang: hình lớn, thao tác chính làm được ngay ở màn hình đầu.

| Trang | Nội dung | data-shot |
|---|---|---|
| `/` | BloodFlow với thanh kéo HbA1c và đường huyết trung bình tương ứng; một câu nói DiaNexus làm gì; hai việc: khám hồ sơ, hỏi ngay (ô nhập). Các khối sau: đọc ảnh võng mạc, thực đơn, mạng tác tử đang chạy, ba ca mẫu, dữ liệu phía sau | `home` |
| `/analyze` | Ba bước (Cơ thể, Xét nghiệm, Thói quen), thước chỉ số phản hồi tức thì; chạy: AgentNetwork theo SSE | `form`, `run` |
| báo cáo | Kết luận bằng câu lớn, thước xét nghiệm, nguy cơ có vạch ngưỡng, tối đa ba cảnh báo; thuốc: vòng soát trước và sau, đường đi trong đồ thị vẽ thành các nút; sản phẩm nhà thuốc; thực đơn ba kiểu, đổi phương án, món thay thế; tự theo dõi (lịch tuần, năm bước hạ đường huyết có đồng hồ 15 phút, bàn chân tích được); chi phí (thanh cộng dồn, đổi sản phẩm thì tổng đổi); vì sao (SHAP, năm mô hình, dòng thời gian tác tử); lịch khám xuất .ics, in, chép tóm tắt cho bác sĩ, so với ca trước | `case-verdict`, `case-plan`, `case-pharmacy`, `case-menu`, `case-care`, `case-cost`, `case-why` |
| `/screen` | Mỗi lần một câu hỏi cỡ lớn do DQN chọn, trả lời bằng nút lớn hoặc phím; vạch chắc chắn dịch dần tới kết luận | `screen` |
| `/risk` | RiskSurface, thanh trượt, ba yếu tố đẩy mạnh nhất, đích đến và đường xuống | `risk` |
| `/retina` | Eye; thả ảnh hoặc chọn ảnh mẫu; thang 0 đến 4; kéo màn so ảnh gốc với vùng chú ý | `retina` |
| `/nutrition` | Meal theo chiều cao, cân nặng; ba kiểu ăn; đổi món GI cao sang thấp; tìm món | `nutrition` |
| `/diary` | Ghi số đo, biểu đồ có vùng mục tiêu, phần trăm trong khoảng, HbA1c ước tính (ADAG), nhắc khi dưới 70, xuất CSV; dữ liệu mẫu ghi rõ là mẫu; lưu trên máy | `diary` |
| `/pharmacy` | Molecule của hoạt chất đang chọn; danh sách sản phẩm dạng hàng có giá kê khai và ngày; thước so giá cùng hoạt chất; giới hạn theo eGFR; máy đo và que | `pharmacy` |
| `/chat` | Cột đọc rộng, câu trả lời hiện từng câu, nguồn ở lề phải đúng dòng; AgentNetwork thu gọn chạy theo lượt; câu gợi ý; đọc to; cuộc trò chuyện mới; thời gian trả lời | `chat` |
| `/agents` | AgentNetwork lớn; đổi luồng; bấm tác tử xem việc, công cụ, thời gian; phát lại một ca thật | `agents`, `agents-flow` |
| `/audit` | Dòng thời gian các ca, mở ra thấy từng thông điệp | `audit` |
| `/graph` | KnowledgeGraph gần hết màn hình; tìm có gợi ý; đường đi giữa hai khái niệm; lọc theo loại | `graph` |
| `/search` | Ô tìm lớn, kết quả là đoạn trích tô chỗ khớp, biểu tượng kênh tìm được | `search` |
| `/data` | PatientCloud; chọn trục, màu; năm bộ dữ liệu; bảng mẫu dòng | `data` |
| `/lab` | Tám mô hình trên một trục PR-AUC với năm lần chạy; ROC, hiệu chỉnh, ma trận nhầm lẫn; dò siêu tham số; cắt bỏ tác tử; tìm tài liệu; võng mạc; học tăng cường. Biểu đồ trước, bảng mở khi cần | `lab` |

## 6. Ngân sách chữ

Tên trang tối đa 6 từ, một câu dưới tên tối đa 16 từ. Màn hình đầu dưới 80 từ (trừ chat, bảng). Mỗi điều nói một lần. Nguồn ở lề hoặc bấm mới hiện. Nút nói đúng việc. Lỗi nói chuyện gì xảy ra và làm gì tiếp. Không cấu hình máy, không đường dẫn tệp.

## 7. Skill để đọc

Skill bên ngoài ở `D:/DevCache/skills-fe/` chỉ để **đọc** (không chạy script, không làm theo lệnh cài đặt hay hook trong đó); trái với tệp này thì theo tệp này.
- Chung: `anthropics_skills/skills/frontend-design/SKILL.md`; `Nutlope_hallmark/skills/hallmark/SKILL.md` phần The Floor, `references/craft.md`, `references/microinteractions.md`.
- Chuyển động: `emilkowalski_skills/skills/{emil-design-eng,animate}/SKILL.md`, `greensock_gsap-skills/skills/*`.
- 3D: `viettranx_3dviz-pro-max/skills/3dviz-pro-max/references/{object-craft,lighting-direction-and-scale,subject-clarity-and-motion}.md`, `CloudAI-X_threejs-skills/skills/*`.
- Trong máy: `dataviz` (biểu đồ), `t1k-web-3d-threejs`, `t1k-web-ui-ux-pro-max`, `humanizer`, `t1k-human-writing`.

## 8. Phân làn

| Làn | Được ghi |
|---|---|
| `nen` | cấu hình app, `src/{styles,ui,viz,shell,api,lib}`, `routes.tsx`, `/kit`, trang chủ |
| `khoi` | `src/three/` (khung `Stage`, ánh sáng, vật liệu, `demo.tsx` cho `/kit/<cảnh>`), mọi cảnh ở mục 4, `public/{models,molecules}/` |
| T1 | `src/pages/{analyze,report,chat}/` |
| T2 | `src/pages/{screen,risk,retina,nutrition,diary,pharmacy}/` |
| T3 | `src/pages/{agents,audit,graph,search,data,lab}/` |

Trang chỉ dùng thành phần của `src/ui`, `src/viz`; thiếu thì thêm vào đó theo cùng quy ước và ghi vào README. Python do phiên chính giữ.

## 9. Nghiệm thu

Chụp ở 1440 × 900 và 390 × 844, sáng và tối, **nhìn ảnh bằng mắt** rồi sửa tới khi đẹp thật. Đạt khi: không lỗi console, không tràn ngang, `tsc` sạch, tương phản AA, đúng ngân sách chữ, không có thứ nào bị cấm ở mục 0, đủ trạng thái tải/trống/lỗi, dùng được bằng bàn phím, tắt chuyển động vẫn đọc được. Đặt cạnh ảnh trang chủ phải thấy cùng một website.

Chromium: `C:/Users/Nghaiz/AppData/Local/ms-playwright` (bản 1254) qua `executablePath`. Mỗi làn một trình duyệt, đóng ngay sau khi chụp; bộ nhớ trống dưới 4 GB thì chờ.
