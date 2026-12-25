# Văn phong báo cáo (bắt buộc)

> Bản 2: khi mâu thuẫn với `contract.md` thì theo `contract.md`. Phần Examination dùng đúng dạng của tupv (danh sách có nhãn đậm), nên quy tắc 7 dưới đây không áp cho phần đó.

Người dùng yêu cầu dùng hai skill `humanizer` và `t1k-human-writing`, học cách làm báo cáo của hai bạn học, và **không chấp nhận văn AI**.
Trước khi viết: nạp cả hai skill bằng công cụ Skill (nếu không có công cụ đó, đọc `C:/Users/Nghaiz/.claude/skills/humanizer/SKILL.md` và
`C:/Users/Nghaiz/.claude/skills/t1k-human-writing/SKILL.md`). Viết xong: soát từng tệp theo chế độ file của humanizer, chỉ sửa lời văn, không đổi số, mã, `\ref`, `\SL`.

## Học gì từ hai bài

- **Khung của tupv:** lý thuyết ngắn, khảo sát dữ liệu có mẫu thật, mã, bảng kết quả, phân tích, giao diện web, rồi Examination in nguyên văn câu hỏi và trả lời đủ từng vế.
- **Giọng của khoipv:** câu đầu trả lời luôn câu hỏi. Sau đó một ví dụ tính được đến con số cuối, lấy từ chính bài của mình, rồi nói con số ấy nghĩa là gì.
  Ví dụ kiểu đó: đưa TP, FP, FN, TN thật, tính ra precision và recall, rồi chỉ ra mô hình "luôn đoán không bệnh" cũng đạt accuracy gần bằng.
- **Không học:** chữ tô vẽ trong bài tupv (chí mạng, phi thường, toàn diện, vượt xa, cách mạng, hoàn chỉnh), và danh sách nào cũng in đậm nhãn ở đầu mục.
- Lấy cách làm, không lấy câu chữ và số liệu.

## Viết thế nào

1. Vào thẳng ý. Bỏ câu dẫn kiểu "Trong bối cảnh...", "Có thể thấy rằng...", "Cần lưu ý rằng...", "Để hiểu rõ...", "Sau đây là...".
2. Mỗi câu thêm một thông tin. Không có câu chốt lặp lại ý đoạn trên ("Đây chính là điểm mấu chốt", "Điều này cho thấy tầm quan trọng của...", "Tóm lại...").
3. Không dùng khuôn "không chỉ X mà còn Y", "không phải X mà là Y", trừ khi vế phủ định sửa một hiểu lầm có thật (như accuracy cao thì tưởng là tốt).
4. Không gom ba cho đủ bộ. Có hai ý thì viết hai, có năm thì viết năm. Không mở nhiều câu liền nhau bằng cùng một chủ ngữ.
5. Không dùng dấu — hay – trong câu văn. Thay bằng phẩy, chấm, hai chấm, ngoặc. (Dấu trừ trong công thức và khoảng số trong bảng thì được.)
6. Từ cần tránh: then chốt, cốt lõi, mấu chốt, đột phá, mạnh mẽ, vượt trội, toàn diện, triệt để, tối ưu (khi không nói về bài toán tối ưu), đáng kể (khi không kèm số),
   đóng vai trò quan trọng, bức tranh, hành trình, nền tảng vững chắc, mở ra, hệ sinh thái, liền mạch, minh chứng.
7. In đậm: tối đa vài thuật ngữ khi định nghĩa lần đầu. Danh sách gạch đầu dòng chỉ dùng khi các mục thật sự song song; giải thích, so sánh, lập luận thì viết thành đoạn.
   Các câu trả lời không được cùng một khuôn: câu này là đoạn văn với công thức, câu kia là bảng, câu khác là ví dụ chạy từng bước, tùy câu hỏi.
8. Câu dài câu ngắn xen nhau. Dùng động từ thường: "là", "có", "dùng", "chia", "đo".
9. Có chính kiến kèm lý do từ số đo: mô hình nào em chọn, vì sao, thua ở đâu. Kết quả xấu thì nói thẳng.
   Xưng hô: theo giọng các báo cáo trước của người dùng (trung tính, "bài này", "chương này"); đọc vài đoạn trong `Report/TieuLuan 01/chapters/` và `Report/TieuLuan Final/chapters/` để khớp.
10. Thuật ngữ tiếng Anh thông dụng (dropout, batch, recall, embedding, hidden state) giữ nguyên, giải nghĩa một lần khi cần. Không dịch gượng.
11. Phép thử cuối: đọc to đoạn văn. Nếu một sinh viên không thể nói câu đó khi trả lời thầy ở bàn thi thì viết lại.
