# Hợp đồng làm lại báo cáo Tiểu luận (bản 2)

> Đã xong ngày 24/12/2026. Người dùng chốt thêm: cả tệp PDF không quá 200 trang (bản nộp 199 sau khi thêm phần thiếu so với tupv ngày 25/12/2026), nên các biểu đồ, bảng, ảnh và đoạn mã trùng lặp đã được bỏ. Thư mục nguồn tạm `_nguon/` và `kiemdu.py` đã xóa sau khi ghép xong.

Người dùng đã bác bản 1 và nói rõ (bản 3 của yêu cầu, thay mọi điều trái với nó):

- Báo cáo có **9 chương của người dùng, cấm cắt nội dung, không được thiếu sót gì**. Nền là bản 9 chương ở `T/_nguon/final/`.
- Dựa vào bài của tupv để **hiểu cần trình bày những gì và trình bày như thế nào**, không bắt chước y hệt.
- Thứ gì tupv trình bày mà bài người dùng chưa có thì bổ sung bằng nội dung thật của người dùng (Tiểu luận 01, 02, 03).
- Bỏ Kết luận, đã làm/chưa làm, hạn chế, hướng phát triển. Câu hỏi nền xanh, trả lời nền đỏ. Mục lục không dịch câu hỏi. Không nhắc vấn đáp, tệp trong máy, cấu hình máy. Không văn AI.

Gốc dự án: `D:\Python\Intelligent-System-Development`. Báo cáo: `Report/TieuLuan Thi/` (viết tắt `T/`).

## 0. Yêu cầu mới nhất của người dùng (ưu tiên cao nhất)

- **Trình bày, giọng văn và bố cục nội dung theo đúng kiểu tupv**: báo cáo học thuật nghiêm túc, câu khẳng định, đi thẳng vào nội dung; mục nào cũng có đoạn dẫn, danh sách nhãn đậm, bảng, hình, nhận xét như tupv. Chín chương và nội dung của người dùng vẫn giữ đủ.
- **Không chú thích thừa**: không câu kiểu "bài này chưa làm", "chỉ so sánh lý thuyết", "không tự huấn luyện", "phần này không đo", "để tham khảo", "lưu ý rằng...", không kể quá trình làm bài, không tự biện minh. Cách đo và cỡ mẫu ghi một lần ở mục thiết lập thực nghiệm; nhận xét kết quả vẫn phải đúng với số liệu.
- **Chương 5 phải có bảng so sánh LLM thuần, LLM + fine-tuning, LLM + KB và RAG** ở mục 5.1 như Bảng 5.1 của tupv. Đây là bảng đặc tính vận hành (định tính), không ghi số đo cho fine-tuning và không viết là đã huấn luyện. Nguồn nội dung: `_nguon/t2/01-mo-dau.tex` dòng 107, `_nguon/t3/ch5.tex` dòng 11. Câu hỏi thi nào hỏi về fine-tuning cũng trả lời đủ vế này, không kèm lời thanh minh.

## 1. Phải đọc trước khi viết

1. Bài mẫu tupv, đúng các trang của chương mình: chữ ở `tmp/tieuluan/tieuluanThi_CT_02_tupv.txt` (mỗi trang có dòng `#### PDFPAGE n`; trang in = n − 11), ảnh từng trang ở `C:\Users\Nghaiz\AppData\Local\t1k\cc\claude\s\139727961697\scratchpad\tupv\p-NNN.png` (NNN là số trang PDF). **Xem ảnh từng trang**, không chỉ đọc chữ.
2. Nguồn của người dùng đã đổi khóa sẵn, chép vào là chạy: `T/_nguon/` (`t1` = Tiểu luận 01, `t2` = 02, `t3` = 03, `final` = bản Final, `v1` = bản bị bác, chỉ lấy ví dụ tính và số liệu, không lấy văn hay bố cục).
3. `plans/261224-tieuluan-thi/van-phong.md` (quy tắc văn phong) và hai skill `humanizer`, `t1k-human-writing`.
4. Bài khoipv (`tmp/tieuluan/tieuluanThi_CT_03_khoipv.447.txt`) chỉ để kiểm xem câu trả lời có sót vế nào không.

## 2. Cách làm một chương

- **Nền: `T/_nguon/final/chN.tex`, giữ trọn nội dung.** Mọi bộ dữ liệu, hình, bảng, đoạn mã, công thức, phân tích, số đo của nó phải còn trong chương mới. Được viết lại lời cho rõ, đổi thứ tự, ghép hình, chuyển câu cảnh báo vào đúng chỗ; không được bỏ. Cổng kiểm: `kiemdu.py N` phải báo **0 thành phần bị thiếu**; các dòng `xem` (số liệu, trích dẫn) phải đọc và chỉ chấp nhận khi ý đó vẫn còn ở dạng khác.
- **Bổ sung phần tupv có mà nền chưa có**, lấy từ `T/_nguon/t1`, `t2`, `t3` (đã nêu theo chương ở mục 6). Phần bổ sung hòa vào mạch của chương như một phần bình thường, không để thành mục "Bổ sung" hay "Đối chiếu" ở cuối. Bộ dữ liệu có ở cả hai nơi (giá nhà, SVHN, EuroSAT, VN30, Cora) thì dùng số của nền, không trình bày hai lần.
- **Trình bày theo cách của tupv:** mạch lý thuyết, khảo sát và tiền xử lý dữ liệu, mã nguồn, đánh giá và đối chuẩn, triển khai web, Examination. Mỗi bộ dữ liệu có gạch đầu dòng **Nguồn gốc dữ liệu**, **Quy mô và đặc trưng**, bảng mẫu dữ liệu thật, hình EDA ghép đôi, đoạn **Nhận xét EDA**, tiền xử lý. Trước mỗi đoạn mã có câu nói nó làm gì. Sau bảng kết quả có phần **thảo luận** bằng danh sách nhãn đậm có thông tin thật. Mục có tên đầy đủ, dễ hiểu; mục con chia rõ như tupv.
- Cây mục ở mục 6 là khung gợi ý theo tupv: được thêm mục con cho phần riêng của người dùng, được gộp khi hợp lý.
- Không chép câu của tupv, không dùng số của họ. Mọi con số lấy từ macro `\SL{...}` hoặc bảng có sẵn. Kết quả khác nhận định của tupv thì viết theo kết quả của mình.
- Báo cáo là tài liệu độc lập. Được trỏ sang "Chương 5", không nhắc "Tiểu luận 01", "DiaNexus", "Project 01", "Agent 02", "bản Final".

## 3. Cấm xuất hiện trong báo cáo

vấn đáp, buổi thi, notebook, tên tệp hay thư mục trong máy (`src/`, `outputs/`, `*.json`, `*.py` trong lời văn), localhost, 127.0.0.1, tên hay cấu hình máy (RTX, Ryzen, VRAM, số luồng, RAM, Windows), kho mã, tên các bài khác của người dùng, gạch ngang dài (—, `---`, ` -- ` giữa câu), mục Kết luận / Hạn chế / Hướng phát triển / Đã làm chưa làm. "Chạy trên CPU", "trên GPU" thì được. Endpoint như `/api/diabetes` được phép trong mục Web.
Hình TikZ, bảng sinh sẵn hay chú thích có các từ trên cũng phải sửa.

Văn phong: viết như sinh viên giỏi giải thích cho người học cùng ngành. Không "vượt trội", "hoàn hảo", "đột phá", "mạnh mẽ", "tối ưu tuyệt đối", "minh chứng cho", "đóng vai trò then chốt"; không câu chốt lặp lại ý; không "không chỉ... mà còn"; không ba vế gượng ép. Danh sách có nhãn đậm rồi hai chấm là dạng của tupv nên **được dùng**, miễn sau nhãn có thông tin thật.

## 4. Phần Examination (giống hệt dạng của tupv)

- Mở bằng `\section{Examination}` rồi vào ngay câu hỏi, không có đoạn dẫn.
- Mỗi câu: `\cauhoi{N}` rồi `\begin{traloi} ... \end{traloi}`. Khung xanh, khung đỏ, chữ "Question N", "Trả lời:" đã có trong macro; không thêm tiêu đề tiếng Việt, không `\addcontentsline`.
- Cấu trúc câu trả lời như tupv: một đến ba câu định nghĩa hoặc dẫn vào (từ khóa chính in đậm, kèm thuật ngữ tiếng Anh), rồi danh sách gạch đầu dòng hoặc đánh số; mỗi ý bắt đầu bằng **nhãn đậm (thuật ngữ tiếng Anh):**, giải thích một đến ba câu, có công thức khi cần, có *ví dụ trong báo cáo* với số của mình. Có thể thêm một đoạn cuối trả lời vế "vì sao" bằng nhãn đậm.
- Trả lời đủ mọi vế trong câu hỏi, đúng thứ tự hỏi. Dài khoảng 0,3 đến 0,6 trang một câu, như tupv. Không bảng to, tối đa một hình cho cả mục.
- Truy vấn Cypher viết trong khung bằng `\begin{minted}[linenos=false,fontsize=\footnotesize]{cypher}` hoặc `\texttt`; phải là truy vấn đã chạy thật.

### 4.1. Bắt buộc với từng câu (người dùng nhấn mạnh: phần này không được sai)

1. Mở trang của tupv có đúng câu đó, đọc câu trả lời của họ, liệt kê các ý. Câu của mình phải có **đủ mọi ý đó** (diễn đạt riêng, ví dụ và số của mình) và đủ mọi vế trong đề, theo thứ tự đề hỏi.
2. Cùng dạng trình bày với câu tương ứng của tupv: tupv dùng danh sách đánh số thì mình đánh số, dùng gạch đầu dòng thì gạch đầu dòng, có công thức thì có công thức. *Ưu điểm:* và *Nhược điểm:* viết nghiêng, nối ngay trong ý đó, không tách danh sách lồng nhau.
3. Độ dài từ 1 đến khoảng 1,6 lần câu của tupv. Dài hơn thì cắt ví dụ thừa, không cắt ý.
4. Toàn bộ câu trả lời nằm trong một khung `traloi`. Không có chữ, hình hay bảng nằm giữa khung hỏi và khung trả lời hay sau khung trả lời. Hình trong khung dùng `\taicho{\hinhtikz{...}}`.
5. Kiến thức phải đúng: kiểm lại công thức, định nghĩa, chiều so sánh, tên thuật ngữ tiếng Anh. Câu nào tupv viết sai hoặc nói quá thì viết cho đúng.
6. Chạy `PYTHONIOENCODING=utf8 .venv/Scripts/python.exe plans/261224-tieuluan-thi/kiemcauhoi.py N` ở gốc dự án: phải 0 lỗi, và xem lại các dòng có `<- xem lại`.

## 5. Lệnh và macro

- Hình: `\hinhpdf{tệp}{rộng}{chú thích}{nhãn}`, `\haihinh{t1}{ct1}{t2}{ct2}{chú thích chung}{nhãn}` (mặc định mỗi hình 0,49 trang), `\hinhtikz{tệp}{chú thích}{nhãn}`, `\anhUI{tệp}{chú thích}{nhãn}`, `\haiUI{...}`, `\taicho{...}` ghim tại chỗ. Bảng sinh sẵn: `\bang{tệp}{chú thích}{nhãn}`. Bảng tự viết: `table` + `booktabs`, cột `L{} C{} R{}`.
- Mã: `\maNguon{t1.module__ten}{chú thích}` (trích thẳng từ mã đã chạy, tiền tố `t1. t2. t3. th.`, bản Final không tiền tố). `\maTep{cypher}{tệp trong code/}{chú thích}{nhãn}`. Chú thích không ghi tên tệp.
- Số: `\SL{t1:khóa}`, `\SL{t2:khóa}`, `\SL{t3:khóa}` (khóa của ba bài), `\SL{khóa}` (Final), `\SL{th_...}` (tính thêm). Tra khóa bằng `grep "defSL{t1:eda" T/generated/so_lieu.tex`.
- Tệp hình, sơ đồ, bảng, ảnh web của TL03 mang tiền tố `t3_`; ảnh tổng quan của TL02 là `t2_ui_overview`.
- Nhãn phải duy nhất toàn báo cáo: thêm tiền tố chương (`fig:c2-...`, `tab:c5-...`) khi nhãn cũ dễ trùng.
- Trích dẫn: mọi khóa cũ vẫn dùng được trong `refs/refs.bib`. Cần nguồn mới thì báo lại, đừng sửa tệp chung.
- Nội dung có dấu `\` thì ghi bằng Write/Edit hoặc tệp script Python, không heredoc.
- Kiểm: `cd T && ../../.venv/Scripts/python.exe build.py --chapter N` (khoảng 30 đến 60 giây, chạy nền nếu lâu), rồi `pdftoppm -r 60 -png kiemtra_chN.pdf <scratch>/...` và **xem ảnh từng trang** để bắt chữ tràn, hình đè, trang trống quá nửa. Rồi `../../.venv/Scripts/python.exe ../../plans/261224-tieuluan-thi/kiemvan.py N` phải ra 0 lỗi và `kiemdu.py N` (cùng thư mục) phải ra 0 thành phần bị thiếu. Lượt kiểm một chương đánh số chương là 1, tham chiếu sang chương khác báo thiếu là bình thường.

Tệp dùng chung **không ai trong các làn được sửa**: `main.tex`, `build.py`, `preamble/`, `refs/`, `chapters/ch0.tex`. Thiếu macro thì báo lại. Mỗi làn chỉ ghi tệp của mình ở mục 6, cộng hình/sơ đồ/bảng mà chỉ chương mình dùng. Không đụng `Report/TieuLuan 01..03`, `Report/TieuLuan Final`, `src/TieuLuan 01..Final`, `src/Project 01`, các tệp HTML, và không commit.

## 6. Khung mục, phần phải bổ sung, độ dài (trang PDF của tupv)

Độ dài là mức dự kiến; vượt vài trang được, cắt nội dung thì không.

**ch1** (làn A, 11 đến 14 trang; tupv PDF 15 đến 26). Nền `final/ch1.tex` và bản đã mở rộng `v1/ch1.tex`; bổ sung độ chi tiết từ `t1/01-lich-su.tex`. Khung: 1.1 Tổng quan · 1.2 Khởi nguồn (Turing; nơ-ron hình thức, Dartmouth; Perceptron, hệ suy diễn ký hiệu) · 1.3 Các trường phái (của người dùng) và mùa đông thứ nhất (XOR, Lighthill, DARPA) · 1.4 Hệ chuyên gia, lan truyền ngược, mùa đông thứ hai · 1.5 Học máy thống kê (SVM, cây và ensemble, LeNet-5) · 1.6 Học sâu (ImageNet; VGG, ResNet, MobileNet; RNN đến Transformer) · 1.7 AI tạo sinh và tác tử (LLM, scaling laws; giới hạn, KG, RAG; đa tác tử).

**ch2 + ex2** (làn B, khoảng 34 trang, trong đó Examination khoảng 7; tupv PDF 27 đến 53). Nền `final/ch2.tex` (CDC Diabetes, Vietnam Housing, UIT-VSFC, sáu mô hình, MLP ba nền tảng). Bổ sung từ `t1/02-hoc-may.tex`: bộ tiểu đường 100.000 hồ sơ có HbA1c và đường huyết, bộ đánh giá thương mại điện tử 22.641 nhận xét, SVM nhân RBF, thời gian huấn luyện và dung lượng mô hình, giao diện web ba phân hệ. Khung: 2.1 Lý thuyết · 2.2 Khảo sát và tiền xử lý dữ liệu (y tế, bất động sản, văn bản) · 2.3 Mã nguồn và kết quả các mô hình học máy cơ bản · 2.4 MLP trên ba nền tảng · 2.5 Đối chuẩn và phân tích lỗi · 2.6 Triển khai web · 2.7 Examination: 1 đến 10, 39, 40, 42.

**ch3 + ex3** (làn A, khoảng 24 trang; tupv PDF 54 đến 70). Nền `final/ch3.tex` (SVHN, EuroSAT, PathMNIST, bốn kiến trúc, Grad-CAM, ba nền tảng). Bổ sung từ `t1/03-cnn.tex`: 1D CNN trên hồ sơ tiểu đường, mã Keras kiểu VGG và ResNet-18, tích chập viết tay, giao diện web thị giác. Khung: 3.1 Lý thuyết · 3.2 Các bộ dữ liệu · 3.3 Mã trên ba nền tảng · 3.4 Đánh giá và đối chuẩn · 3.5 Web App · 3.6 Examination: 11 đến 14.

**ch4 + ex4** (làn C, khoảng 24 trang; tupv PDF 71 đến 86). Nền `final/ch4.tex` (VN30, thời tiết Hà Nội, điện hộ gia đình, bốn ô hồi quy, nhiều bước, độ nhạy gradient). Bổ sung từ `t1/04-rnn.tex`: phân loại chuỗi KKBox, mục cắt gradient riêng, tế bào LSTM viết tay, so PyTorch với Keras, giao diện web. Khung: 4.1 Lý thuyết · 4.2 Các bộ dữ liệu chuỗi · 4.3 Mã trên ba nền tảng · 4.4 Đánh giá và đối chuẩn · 4.5 Web App · 4.6 Examination: 15 đến 18, 41.

**ch5 + ex5** (làn D, khoảng 32 trang, Examination khoảng 7; tupv PDF 87 đến 105). Nền `final/ch5.tex` (Neo4j, Hetionet, VN30, HotpotQA, truy xuất, ba LLM, tác tử ReAct). Bổ sung từ `t2/`: giới hạn của LLM và bảng LLM, fine-tuning, KB + RAG; bảng Graph DB và Vector DB; năm chiến lược chia đoạn có số đo; KG y tế theo phác đồ Bộ Y tế, bảng thực phẩm GI/GL; KG tài chính VN30 và vàng SJC; giao diện web; các điểm nghẽn của tác tử đơn lẻ. Khung: 5.1 Tổng quan và giới hạn của LLM · 5.2 Kiến trúc KG và mô hình biểu diễn · 5.3 RAG, phân mảnh, GraphRAG · 5.4 Mô hình hóa tri thức (Neo4j với ba miền, KG y tế và tài chính Việt Nam) · 5.5 Đánh giá truy xuất và sinh · 5.6 Tác tử ReAct · 5.7 Giao diện web và điểm nghẽn · 5.8 Examination: 19 đến 30, 37.

**ch6 + ex6** (làn E, khoảng 24 trang; tupv PDF 106 đến 121). Nền `final/ch6.tex` (Dec-POMDP, Nash, BDI, bốn cấu trúc, FIPA-ACL, framework, GSM8K, PubMedQA, ca lâm sàng, McNemar, hội chẩn). Bổ sung: từ tác tử đơn sang đa tác tử, Theory of Mind, MetaGPT trong bảng framework, hội đồng tranh luận đầu tư (`v1/sup6.tex`), Web App. Khung: 6.1 Lý thuyết · 6.2 Phối hợp và giao thức · 6.3 So sánh framework · 6.4 Phân hệ hội chẩn y tế · 6.5 Phân hệ đầu tư · 6.6 Web App · 6.7 So sánh định lượng · 6.8 Tóm tắt · 6.9 Examination: 31 đến 36, 38.

**ch7** (làn C, khoảng 18 trang; tupv PDF 122 đến 134). Nền `final/ch7.tex` (Cora, Photo, Elliptic, rò rỉ, dự đoán liên kết Hetionet). Bổ sung từ `t3/ch6.tex`: tích chập phổ đến xấp xỉ bậc một, renormalization trick, bảng so ba kiến trúc, ba dạng bài toán, JK-Net, CiteSeer, giao diện web; cộng ứng dụng VN30. Khung: 7.1 Cơ sở toán học · 7.2 GCN · 7.3 MPNN và các biến thể, oversmoothing · 7.4 Ba dạng bài toán và rò rỉ dữ liệu · 7.5 Mã · 7.6 Thực nghiệm và ứng dụng · 7.7 Web App · 7.8 Tóm tắt.

**ch8, ch9, ch0**: phiên chính tự làm.

## 7. Khi xong, báo lại

Tệp đã viết, số trang chương (thân + Examination), dòng kết quả `build.py --chapter`, `kiemvan.py`, `kiemdu.py`, thứ gì tupv trình bày mà chưa đáp ứng được và lý do, số nào của tupv trái với số của mình. Dưới 25 dòng.
