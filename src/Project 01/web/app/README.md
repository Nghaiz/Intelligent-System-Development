# Giao diện DiaNexus

Vite 8, React 19, TypeScript 7 strict, Tailwind 4, shadcn (kiểu new-york, biến CSS trong `src/styles`).

| Lệnh | Việc |
|---|---|
| `npm run dev` | cổng 5173, chuyển `/api` và `/static` sang máy chủ 8097; chỉ chạy một tiến trình |
| `npm run typecheck` | kiểm kiểu |
| `npm run check:api` | đối chiếu lược đồ zod với API thật; mỗi lần chạy lưu thêm 6 ca vào nhật ký |
| `npm run test:build` | dựng thử ra `D:/DevCache/tmp/dist-thu` |
| `npm run build` | dựng đè lên `web/static/` |
| `npx shadcn@latest add <tên>` | thêm thành phần vào `src/ui` |

## Tầng dữ liệu (`src/api`)

- `hooks.ts`: mỗi API một hook react-query (`useDemoCases`, `useCase(id)`, `useAnalyze`, `useAgents`, `usePharmacy`, `useMenu`, `useSurface`, `useGraphPath`, ...). `useMetric(tên, lược đồ)` cho tệp số đo.
- `stream.ts`: `analyzeStream({profile}, onAgent, signal)` trả kết quả đủ; `chatStream({query, session_id, case_id}, onEvent, signal)` trả `{sessionId, result}`, câu trả lời từng câu ở `kind = "sentence"`.
- `types.ts`: lược đồ và kiểu. Đổi API thì sửa ở đây rồi chạy `check:api`.
- `client.ts`: `api(lược đồ, đường dẫn, {query, json, form, signal})`. Lỗi là `ApiError` có câu tiếng Việt; `error.waiting` nghĩa là dịch vụ chưa chạy.

## Tiện ích (`src/lib`)

- `health.ts`: `SCALES` (vùng tham chiếu, mức `low|good|watch|high`), `zoneOf`, `eag`, `a1cFromMean`, `bmiOf`.
- `use-glucose.ts`: đường huyết trong mã luôn là mg/dL; `useGlucose()` đổi khi hiện (`withUnit`) và khi nhập (`toMg`).
- `format.ts`: `num`, `fixed`, `pct`, `vnd`, `compact`, `ms`, `date`, `dateTime`, `fold` (bỏ dấu để tìm).
- `prefs.ts`: đơn vị, chữ lớn, sáng tối; gọi `useApplyPrefs()` một lần ở khung ngoài cùng.
- `stored.ts`: `createStored(khóa, lược đồ, mặc định)` cho dữ liệu lưu trên máy; `last-profile.ts`: hồ sơ gần nhất.
- `speech.ts`: `useSpeech()` đọc to tiếng Việt. `agents.ts`: tên và biểu tượng 14 tác tử.

## Dựng một trang

`src/pages/<tên>/index.tsx`, `export default` một component. Trang đã đăng ký sẵn trong `shell/pages.ts`; màu của trang đặt tự động theo `shell/sections.ts`. Mẫu mọi thành phần ở `/kit`, từng cảnh 3D ở `/kit/<Cảnh>`.

```tsx
<PageHero title="Nhà thuốc" lead="Một câu, tối đa 16 từ." shot="pharmacy" figure={<SceneSlot label="Phân tử metformin"><Molecule drug={id} /></SceneSlot>}>thao tác chính</PageHero>
<Band under="beside"><div className="wrap"><Heading title="Tên khối">Một câu.</Heading> ... </div></Band>
<Band tone="mint" fill="soft" data-shot="..."> ... </Band>
```

- **Màu:** `data-tone="sky|violet|honey|coral|mint|rose|leaf"` ở bất cứ đâu, rồi dùng `bg-soft` (nền), `bg-strong` + `text-on-strong` (mảng đặc), `text-deep`, `bg-deep` + `text-on-deep`. Trung tính: `paper ink ink-2 line field`. Không viết mã màu trong trang. Biểu đồ nhiều chuỗi: `SERIES` trong `lib/tone.ts`; canvas và 3D: `TONE_HEX`.
- **Chữ:** chỉ có `text-sm` 15, `text-base` 17, `text-lg` 20, `text-xl` 28, `text-2xl` 40, `text-3xl` 60, `text-4xl` 88. Tiêu đề dùng thẻ `h1..h3`; số lớn thêm `font-display font-bold`.
- **Bố cục:** `.wrap` rộng 1280; `lg:bleed-r`, `lg:bleed-l` kéo một cột ra mép màn hình; `--hang` là đoạn hình thò xuống. Góc vuông cho nội dung, `rounded-lg` cho nút và ô nhập. Không hộp, không bóng dưới nội dung.
- **Chuyển động:** `SPRING` trong `lib/tone.ts` với `motion/react`; danh sách đổi thứ tự thì `layout`. Vào trang đã có trong PageHero, đừng thêm hiệu ứng trượt lên cho từng khối. Tắt chuyển động đã xử lý ở CSS; animation bằng `motion` lặp vô hạn thì tự kiểm `useReducedMotion`.
- **Liên kết:** `AppLink`, `LinkButton` từ `@/shell/link` (tải trước trang đích). Tham số đã hẹn: `/analyze?case=ca1`, `/chat?q=...` (điền sẵn), `/chat?q=...&gui=1` (gửi luôn), `/nutrition?food=...`, `/pharmacy?drug=<drug_id>`, `/graph?id=<node id>`.

### `src/ui`

| Thành phần | Dùng |
|---|---|
| `PageHero` | `layout="split"` (hình một bên, `figureSide`) hoặc `"stage"` (hình phủ cả khối, chữ trên hình); `figureClassName` đổi chiều cao |
| `Band`, `Heading` | `tone`, `fill="paper|soft|strong|solid"`; khối ngay dưới PageHero phải có `under="beside"` (chữ nằm cạnh hình) hoặc `"clear"` (xuống hẳn dưới hình) |
| `SceneSlot` | bọc cảnh 3D: `label`, `fallback`; cảnh hỏng thì trang vẫn chạy |
| `RangeRuler` | `scale={SCALES.hba1c} value onChange? goal? previous?`; đường huyết thêm `show={g.fromMg} unit={g.label} digits={g.digits}` |
| `RiskBar` | `prob threshold votes?` (0 đến 1) |
| `SumBar` | `parts=[{id,label,value,tone}] unit`, tổng tự tính |
| `Rows`, `Row` | danh sách hàng; `Row` có `children` thì bấm mở được, `value` nằm bên phải |
| `ChangeList` | `changes=[{id,text,note,state:"kept"|"removed"|"added"}]`, đổi qua lại hai bản |
| `CompareSlider` | kéo màn so hai ảnh cùng khung |
| `Cited`, `SourceDot` | nguồn ở lề phải theo đoạn; nút nhỏ bấm mới hiện nguồn |
| `PathLine` | `nodes=[{id,name,kind,tone}] links=["quan hệ"] onPick?`, hiện từng chặng |
| `SectionNav` | `items=[{id,label,tone}] end?`, `id` là id của Band |
| `Load` | `<Load query={q} label="...">{(data) => ...}</Load>`, tự lo tải, lỗi, `empty` + `isEmpty` |
| `Loading`, `Empty`, `Failed`, `Skeleton` | trạng thái đứng riêng |
| `Num` | số chạy: `value digits unit` |
| `sceneByName`, `NearScene` | cảnh 3D giữa trang dài: `sceneByName("Meal")` trả null khi chưa có tệp; `NearScene` chỉ dựng cảnh khi cuộn gần tới |
| `Segmented`, `Tabs` | chọn 2 đến 5 mục; đổi nội dung tại chỗ (gạch dưới trượt) |
| `NumberField` | ô số có tăng giảm, báo ngoài khoảng, rỗng là `null` |
| `Combobox` | chọn trong danh sách dài, `onSearch` thì tìm ở máy chủ |
| `Chip`, `Tag` | nhãn bật tắt; nhãn chỉ đọc |
| `Alert` | `severity title`, xếp dọc, đỏ chỉ khi `urgent` |
| `DataTable` | `rows columns=[{key,head,cell,sort?,right?}] caption rowKey` |
| `useSettled` | `useSettled(value, 90)` trong `ui/use-settled.ts`: giá trị sau khi ngừng kéo, để thanh trượt không gọi dồn máy chủ |
| `AgentSteps` | các bước của một ca từ trên xuống, chỗ bị trả lại rẽ nhánh: `steps at? onPick?`; `steps` lấy từ `stepsOf(analysis)` (`ui/step-text.ts`) hoặc `stepsOfSession(session)` (`ui/session.ts`); `agentTone(id)` là màu của tác tử |
| `Button` | `variant` default, strong, secondary, outline, ghost, link; `size` sm, default, lg, icon |
| shadcn | `Slider` (cần `label`), `Switch`, `Checkbox`, `Input`, `Textarea`, `Label`, `Select`, `Dialog`, `Drawer`, `Popover`, `Tooltip`, `Command`; báo nhỏ: `toast()` của sonner |

### `src/viz` (bọc trong `Figure`: `title note keys table shot`)

| Biểu đồ | Dùng |
|---|---|
| `TargetLine` | đường theo thời gian, `target=[thấp,cao] alarm` |
| `Bars` | thanh ngang, `rows=[{id,label,value,note,tone}] onPick?` |
| `RunDots` | mỗi hàng nhiều lần chạy, `rows=[{id,label,runs}] domain axis` |
| `CurvePlot` | ROC, PR, hiệu chỉnh, đường học: `curves=[{id,label,color,points,dots?}] diagonal?` |
| `Confusion` | `matrix labels`, màu theo tỉ lệ trong hàng |
| `Waterfall` | SHAP: `base steps=[{id,label,value,contribution}] keep` |
| `person.tsx` (3D, dùng `lazy`) | người đất nặn đổi vóc theo `cm kg sex age`, `marks=[{id,at,side,label,note,level}]` chỉ vào từng chỗ trên người |
| `IntervalRows` | giá trị và khoảng tin cậy: `rows=[{id,label,value,lo,hi,tone}] domain onPick?` |
| `SwarmRows` | bản lớn của RunDots cho hình mở đầu, đổi bộ số thì chấm trượt |
| `TrialPlot` | dò siêu tham số: từng lần thử và bậc thang tốt nhất |
| `DiscGrid` | lưới tỉ lệ đạt, phần khuyết màu đỏ |
| `LogTrack` | vật có biểu tượng trên trục lôgarit |
| `RankFlow` | nhiều bảng xếp hạng cạnh nhau, dải nối cùng một mục |
| `Threads` | mỗi lượt là một sợi qua các trạm, vòm cam khi bị trả lại |
| `DotField` | kho lớn vẽ thành đĩa chấm, mục trúng nổi lên có số |
| `Histogram` | phân bố một cột: `bins=[{x0,x1,n}] mean unit` |
| `FlatGraph`, `FlatCloud`, `hasWebGL()` | hình phẳng thay cảnh 3D |

Biểu đồ mới: dùng `useWidth`, `Tip`, chữ 15, vạch lưới `var(--line)`, cùng thư mục.

Cảnh 3D dùng `Stage` thì khai `flat` (hình phẳng đúng số liệu) hoặc `still` (ảnh trong `public/models/still`) cho máy không có WebGL.

## Ràng buộc

- CSP chỉ cho tài nguyên cùng máy chủ: không CDN, không script nội tuyến, không phông `data:`, không `Environment preset` hay `Text` của drei.
- Ảnh võng mạc mẫu nằm ở `public/img/retina`; bản dựng xóa sạch `web/static/` trước khi ghi.
