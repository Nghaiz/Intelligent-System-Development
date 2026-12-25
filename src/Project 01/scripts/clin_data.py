"""Bảng tri thức lâm sàng khai thác từ QĐ 5481/QĐ-BYT và vài nguồn bổ sung; mỗi dòng kèm trang in và câu trích nguyên văn.

clin_build.py đối chiếu từng câu trích với văn bản rồi mới ghi JSON, nên sửa bảng này mà trích sai thì bước dựng dừng.
"""
FDA = "https://dailymed.nlm.nih.gov/dailymed/drugInfo.cfm?setid="
SOURCES = {
    "qd5481": {"name": "QĐ 5481/QĐ-BYT ngày 30/12/2020, Bộ Y tế", "url": "https://hoatieu.vn/phap-luat/quyet-dinh-5481-qd-byt-huong-dan-chan-doan-va-dieu-tri-dai-thao-duong-tip-2-205232", "issuer": "Bộ Y tế"},
    "kdigo22": {"name": "Đồng thuận ADA/KDIGO 2022 về đái tháo đường và bệnh thận mạn", "url": "https://doi.org/10.2337/dci22-0027", "issuer": "ADA, KDIGO"},
    "fda_farxiga": {"name": "Nhãn thuốc FDA, Farxiga (dapagliflozin)", "url": FDA + "01f90c94-71cb-4a1f-81ff-8004b850529b", "issuer": "FDA"},
    "fda_metformin": {"name": "Nhãn thuốc FDA, metformin hydrochloride", "url": FDA + "011de1a5-1ac0-4831-9e8d-26ec79ba2205", "issuer": "FDA"},
    "fda_acarbose": {"name": "Nhãn thuốc FDA, acarbose", "url": FDA + "067c0adc-7322-489d-9baa-1d061b37be36", "issuer": "FDA"},
    "fda_glimepiride": {"name": "Nhãn thuốc FDA, glimepiride", "url": FDA + "0003458f-352a-46fa-9d99-230daa76ae29", "issuer": "FDA"},
    "fda_ibuprofen": {"name": "Nhãn thuốc FDA, ibuprofen (đại diện nhóm NSAID)", "url": FDA + "00872852-680a-41b3-901b-b991b12a176d", "issuer": "FDA"},
}

# drug_id: (tên hiển thị, nhóm thuốc, ghi chú liều, trang, câu trích, lợi ích, nguy cơ, hoạt chất)
DRUGS = {
    "metformin": ("Metformin", "Biguanid", "500 đến 2.000 mg/ngày; khởi đầu liều thấp, tăng dần mỗi 5 đến 7 ngày, uống sau ăn", 59,
                  "Liều thường dùng 500-2000 mg/ngày.", ["ascvd"], ["rối loạn tiêu hóa", "nhiễm toan lactic", "giảm hấp thu vitamin B12"], ["Metformin"]),
    "sulfonylurea": ("Sulfonylurea", "Sulfonylurea", "Glimepirid 1 đến 8 mg/ngày; gliclazid phóng thích chậm tối đa 120 mg/ngày; uống trước ăn 30 phút", 58,
                     "Liều thường được khuyến cáo 1mg-8mg /ngày.", [], ["hạ đường huyết", "tăng cân"],
                     ["Gliclazid", "Glimepirid", "Glibenclamid", "Glipizid"]),
    "sglt2": ("Ức chế SGLT2", "Ức chế kênh đồng vận chuyển natri-glucose 2", "Dapagliflozin 10 mg/ngày; empagliflozin khởi đầu 10 mg/ngày, tối đa 25 mg/ngày", 67,
              "10 mg/ngày, uống 1 lần.", ["ckd", "ascvd", "hf", "weight"], ["nhiễm nấm sinh dục", "nhiễm toan ceton", "giảm thể tích tuần hoàn"],
              ["Dapagliflozin", "Empagliflozin"]),
    "dpp4": ("Ức chế DPP-4", "Ức chế enzym dipeptidyl peptidase-4", "Sitagliptin 100 mg/ngày; linagliptin 5 mg/ngày, không chỉnh liều theo thận", 61,
             "Liều thường dùng 100 mg/ngày uống 1 lần", [], ["viêm hầu họng", "dị ứng", "viêm tụy cấp"], ["Sitagliptin", "Vildagliptin", "Linagliptin", "Saxagliptin"]),
    "glp1": ("Đồng vận thụ thể GLP-1", "Đồng vận thụ thể GLP-1", "Liraglutid 0,6 mg/ngày tiêm dưới da, tăng sau 1 tuần, tối đa 1,8 mg/ngày", 62,
             "Liều tối đa 1,8 mg/ngày.", ["ascvd", "ckd", "weight"], ["buồn nôn", "viêm tụy cấp"], ["Liraglutid", "Semaglutid"]),
    "tzd": ("Pioglitazon", "Thiazolidinedion", "15 đến 45 mg/ngày, uống 1 lần", 60, "Liều khuyến cáo pioglitazone 15-45 mg/ngày.", [],
            ["phù, tăng cân", "suy tim", "gãy xương"], ["Pioglitazon"]),
    "acarbose": ("Acarbose", "Ức chế enzym alpha-glucosidase", "25 đến 100 mg mỗi lần, 3 lần/ngày, uống ngay đầu bữa ăn", 60,
                 "Liều đầu có thể từ 25 mg uống ngay đầu bữa ăn, 3 lần/ngày.", [], ["đầy hơi, đi ngoài phân lỏng"], ["Acarbose"]),
    "insulin": ("Insulin", "Insulin", "Liều do bác sĩ quyết định và chỉnh theo đường huyết đo tại nhà", 71, "Insulin là thuốc có tác dụng hạ glucose máu mạnh nhất.", [],
                ["hạ đường huyết", "tăng cân"], ["Insulin glargin", "Insulin detemir", "Insulin degludec", "Insulin aspart", "Insulin NPH", "Insulin người"]),
    "acei_arb": ("Ức chế men chuyển hoặc chẹn thụ thể angiotensin", "Thuốc hạ huyết áp", "Không phối hợp hai nhóm với nhau", 33,
                 "Không phối hợp ức chế men chuyển với ức chế thụ thể.", ["ckd"], ["tăng kali máu"], []),
    "nsaid": ("Kháng viêm không steroid", "NSAID", "Thuốc giảm đau, không phải thuốc điều trị đái tháo đường", None, None, [], ["tổn thương thận"], []),
}

# Điều kiện: id -> (tên, dữ kiện trong hồ sơ, từ (gồm), đến (không gồm), giá trị so khớp, id nút sẵn có để nối)
CONDITIONS = {
    "egfr_lt15": ("eGFR < 15", "egfr", None, 15, None, "T:egfr"),
    "egfr_lt25": ("eGFR < 25", "egfr", None, 25, None, "T:egfr"),
    "egfr_lt30": ("eGFR < 30", "egfr", None, 30, None, "T:egfr"),
    "egfr_25_45": ("eGFR 25 đến < 45", "egfr", 25, 45, None, "T:egfr"),
    "egfr_30_45": ("eGFR 30 đến < 45", "egfr", 30, 45, None, "T:egfr"),
    "egfr_30_50": ("eGFR 30 đến < 50", "egfr", 30, 50, None, "T:egfr"),
    "egfr_30_60": ("eGFR 30 đến < 60", "egfr", 30, 60, None, "T:egfr"),
    "ckd": ("Bệnh thận mạn", "comorbidity", None, None, "ckd", "X:nephropathy"),
    "ascvd": ("Bệnh tim mạch do xơ vữa", "comorbidity", None, None, "ascvd", "R:heart"),
    "hf": ("Suy tim", "comorbidity", None, None, "hf", None),
    "liver": ("Suy gan hoặc bệnh gan tiến triển", "comorbidity", None, None, "liver", None),
    "alcohol": ("Uống rượu thường xuyên", "alcohol", None, None, "regular", "R:alcohol"),
    "pregnant": ("Mang thai", "pregnant", None, None, True, None),
    "weight": ("Cần giảm cân", "goal", None, None, "weight", "R:obesity"),
    "hypo_risk": ("Nguy cơ hạ đường huyết cao", "goal", None, None, "hypo", "X:hypo"),
    "cost": ("Chi phí là vấn đề chính", "goal", None, None, "cost", None),
    "hypertension": ("Tăng huyết áp", "goal", None, None, "hypertension", "R:hypertension"),
}

_PREG = ("Ở Việt Nam cũng như hầu hết các nơi khác trên thế giới insulin là duy nhất được chính thức chấp thuận cho điều trị tăng đường huyết ở phụ nữ mang thai mắc ĐTĐ.")
_ALC = "Rượu, bia: có nguy cơ làm hạ đường huyết."
C, W = "CONTRAINDICATED_IN", "CAUTION_IN"
# (mã, drug_id, quan hệ, điều kiện, hành động, trần mg/ngày, mức độ, thông điệp, nguồn, trang, câu trích)
SAFETY = [
    ("SAF-MET-01", "metformin", C, "egfr_lt30", "avoid", None, "urgent", "Metformin chống chỉ định khi eGFR dưới 30.", "qd5481", 59,
     "BN suy thận (độ lọc cầu thận ước tính eGFR < 30 mL/phút, giảm liều khi độ lọc cầu thận ước tính trong khoảng 30-45 mL/phút)"),
    ("SAF-MET-02", "metformin", W, "egfr_30_45", "reduce", 1000, "warning", "Metformin cần giảm liều khi eGFR từ 30 đến dưới 45, tối đa 1.000 mg/ngày.", "kdigo22", None,
     "the dose should be reduced to 1,000 mg daily in patients with eGFR 30–44 mL/min/1.73 m2"),
    ("SAF-MET-03", "metformin", W, "alcohol", "caution", None, "warning", "Uống rượu nhiều làm tăng nguy cơ nhiễm toan lactic khi dùng metformin.", "qd5481", 59,
     "Thận trọng khi dùng Metformin ở BN > 80 tuổi, những BN có nguy cơ nhiễm acid lactic như suy thận, nghiện rượu mạn."),
    ("SAF-MET-04", "metformin", W, "hf", "caution", None, "warning", "Metformin chống chỉ định khi suy tim nặng, cần bác sĩ đánh giá mức độ suy tim.", "qd5481", 59,
     "suy tim nặng, các tình huống giảm lượng máu đến tổ chức (mô)"),
    ("SAF-MET-05", "metformin", W, "liver", "caution", None, "warning", "Suy gan làm tăng nguy cơ nhiễm toan lactic khi dùng metformin.", "fda_metformin", None,
     "Risk factors include renal impairment, concomitant use of certain drugs, age >65 years old, radiological studies with contrast, surgery and other procedures, hypoxic states, excessive alcohol intake, and hepatic impairment."),
    ("SAF-SU-01", "sulfonylurea", W, "egfr_lt30", "avoid", None, "urgent", "Sulfonylurea cần giảm liều hoặc ngưng khi suy thận; glibenclamid chống chỉ định.", "qd5481", 59,
     "Đa số các thuốc thải qua thận nên cần chú ý giảm liều hay ngưng thuốc khi BN có suy thận."),
    ("SAF-SU-02", "sulfonylurea", W, "egfr_30_60", "caution", None, "warning", "Chức năng thận giảm làm tăng nguy cơ hạ đường huyết do sulfonylurea, cần khởi đầu liều thấp.", "fda_glimepiride", None,
     "Patients at increased risk for hypoglycemia (e.g., the elderly or patients with renal impairment) should be started on 1 mg once daily"),
    ("SAF-SU-03", "sulfonylurea", W, "alcohol", "caution", None, "warning", "Rượu bia làm tăng nguy cơ hạ đường huyết ở người dùng sulfonylurea.", "qd5481", 31, _ALC),
    ("SAF-SU-04", "sulfonylurea", W, "liver", "avoid", None, "warning", "Sulfonylurea chuyển hóa ở gan cần ngưng khi suy tế bào gan.", "qd5481", 59,
     "Nếu thuốc được chuyển hóa ở gan, cần ngưng khi có suy tế bào gan."),
    ("SAF-SGL-01", "sglt2", W, "egfr_lt25", "avoid", None, "warning", "Không khởi trị dapagliflozin khi eGFR dưới 25.", "fda_farxiga", None,
     "Initiation with FARXIGA is not recommended in patients with an eGFR less than 25 mL/min/1.73 m 2"),
    ("SAF-SGL-02", "sglt2", W, "egfr_25_45", "caution", None, "info",
     "Ở eGFR dưới 45, ức chế SGLT2 hạ đường huyết yếu, dùng vì lợi ích trên thận và tim; kiểm tra tờ kê toa từng hoạt chất.", "fda_farxiga", None,
     "FARXIGA is not recommended for use to improve glycemic control in patients with type 2 diabetes mellitus with an eGFR less than 45 mL/min/1.73 m 2"),
    ("SAF-SGL-03", "sglt2", W, "liver", "caution", None, "warning", "Suy gan nặng: dapagliflozin khởi trị 5 mg, empagliflozin không khuyến cáo.", "qd5481", 22,
     "Empagliflozin không khuyến cáo trên BN suy gan nặng."),
    ("SAF-DPP-01", "dpp4", W, "egfr_30_50", "reduce", 50, "warning", "Sitagliptin giảm còn 50 mg/ngày khi eGFR 30 đến 50; linagliptin không cần chỉnh liều.", "qd5481", 61,
     "giảm đến 50 mg/ngày khi độ lọc cầu thận ước tính còn 50-30mL/1 phút"),
    ("SAF-DPP-02", "dpp4", W, "egfr_lt30", "reduce", 25, "warning", "Sitagliptin giảm còn 25 mg/ngày khi eGFR dưới 30; linagliptin không cần chỉnh liều.", "qd5481", 61,
     "25 mg/ngày khi độ lọc cầu thận giảm còn 30 mL/1 phút"),
    ("SAF-DPP-03", "dpp4", W, "liver", "caution", None, "warning", "Vildagliptin chống chỉ định khi men gan tăng gấp 2,5 lần giới hạn trên.", "qd5481", 67, "AST/ALT tăng gấp 2,5"),
    ("SAF-DPP-04", "dpp4", W, "hf", "caution", None, "warning", "Khi có suy tim, tránh saxagliptin trong nhóm ức chế DPP-4.", "qd5481", 21, "DPP-4i (trừ saxagliptin) khi có suy tim"),
    ("SAF-GLP-01", "glp1", W, "egfr_lt15", "avoid", None, "warning", "Liraglutid chỉ có dữ liệu khi eGFR từ 15 trở lên.", "qd5481", 62,
     "Liraglutide có thể sử dụng khi mức lọc cầu thận ước tính eGFR≥15"),
    ("SAF-TZD-01", "tzd", C, "hf", "avoid", None, "urgent", "Pioglitazon chống chỉ định khi có suy tim.", "qd5481", 22, "Chống chỉ định dùng nhóm TZD do tăng suy tim sung huyết"),
    ("SAF-TZD-02", "tzd", C, "liver", "avoid", None, "urgent", "Pioglitazon chống chỉ định khi bệnh gan đang hoạt động.", "qd5481", 60, "bệnh gan đang hoạt động"),
    ("SAF-ACA-01", "acarbose", C, "liver", "avoid", None, "urgent", "Acarbose chống chỉ định khi xơ gan.", "fda_acarbose", None,
     "Acarbose tablets are contraindicated in patients with diabetic ketoacidosis or cirrhosis."),
    ("SAF-ACA-02", "acarbose", W, "egfr_lt25", "avoid", None, "warning", "Acarbose không khuyến cáo khi suy thận nặng (creatinin trên 2 mg/dL).", "fda_acarbose", None,
     "Therefore, treatment of these patients with acarbose tablets is not recommended."),
    ("SAF-INS-01", "insulin", W, "egfr_lt15", "caution", None, "warning", "Suy thận giai đoạn cuối: không nên dùng insulin tích cực vì dễ hạ đường huyết.", "qd5481", 72,
     "biến chứng nặng (suy thận mạn giai đoạn cuối, tai biến mạch máu não…)"),
    ("SAF-INS-02", "insulin", W, "alcohol", "caution", None, "warning", "Rượu bia làm tăng nguy cơ hạ đường huyết ở người dùng insulin.", "qd5481", 31, _ALC),
    ("SAF-ACE-01", "acei_arb", C, "pregnant", "avoid", None, "urgent", "Ức chế men chuyển và chẹn thụ thể chống chỉ định khi mang thai.", "qd5481", 33,
     "Chống chỉ định dùng ức chế men chuyển hoặc ức chế thụ thể ở phụ nữ có thai."),
    ("SAF-ACE-02", "acei_arb", W, "ckd", "caution", None, "info", "Theo dõi creatinin và kali máu định kỳ khi dùng ức chế men chuyển hoặc chẹn thụ thể.", "qd5481", 49,
     "Kiểm tra định kỳ creatinine huyết thanh và kali ở người bệnh có dùng ức chế men chuyển hay ức chế thụ thể angiotensin II."),
    ("SAF-NSA-01", "nsaid", W, "egfr_lt30", "avoid", None, "urgent", "Không khuyến cáo NSAID khi suy thận nặng.", "fda_ibuprofen", None,
     "Therefore, treatment with ibuprofen tablets is not recommended in these patients with advanced renal disease."),
    ("SAF-NSA-02", "nsaid", W, "egfr_30_60", "caution", None, "warning", "NSAID làm tăng nguy cơ tổn thương thận khi chức năng thận đã giảm.", "fda_ibuprofen", None,
     "Patients at greatest risk of this reaction are those with impaired renal function, heart failure, liver dysfunction, those taking diuretics and ACE inhibitors, and the elderly."),
    ("SAF-NSA-03", "nsaid", W, "hf", "caution", None, "warning", "NSAID dễ gây tổn thương thận ở người suy tim.", "fda_ibuprofen", None,
     "Patients at greatest risk of this reaction are those with impaired renal function, heart failure, liver dysfunction, those taking diuretics and ACE inhibitors, and the elderly."),
    ("SAF-NSA-04", "nsaid", W, "pregnant", "avoid", None, "warning", "Tránh NSAID từ khoảng tuần 20 của thai kỳ.", "fda_ibuprofen", None,
     "Use of NSAIDs, including ibuprofen tablets, at about 20 weeks gestation or later in pregnancy may cause fetal renal dysfunction leading to oligohydramnios and, in some cases, neonatal renal impairment."),
] + [(f"SAF-PRE-{i:02d}", d, W, "pregnant", "avoid", None, "urgent", f"{DRUGS[d][0]} chưa được chấp thuận cho thai phụ ở Việt Nam, insulin là lựa chọn duy nhất.", "qd5481", 53, _PREG)
     for i, d in enumerate(("metformin", "sulfonylurea", "sglt2", "dpp4", "glp1", "tzd", "acarbose"), 1)]

# Khuyến cáo ưu tiên: (drug_id, điều kiện, lời, trang, câu trích)
RECOMMENDED = [
    ("sglt2", "hf", "Giảm nhập viện do suy tim.", 23, "Đối tượng mắc kèm suy tim hoặc bệnh thận mạn: cân nhắc dùng Ức chế SGLT2"),
    ("sglt2", "ckd", "Giảm tiến triển bệnh thận mạn khi eGFR từ 30 trở lên.", 49, "cân nhắc sử dụng Ức chế SGLT2 ở BN có độ lọc cầu thận ≥30 mL/phút/1,73m2"),
    ("sglt2", "ascvd", "Giảm biến cố tim mạch nếu mức lọc cầu thận phù hợp.", 23, "(Ức chế SGLT2) với mức lọc cầu thận phù hợp."),
    ("sglt2", "weight", "Giảm cân.", 23, "Nếu người bệnh cần giảm cân: ưu tiên chọn SGLT-2i, GLP-1"),
    ("glp1", "ascvd", "Lợi ích rõ trên tim mạch.", 23, "Nếu BN có bệnh ĐMDVX hoặc nguy cơ cao ưu tiên lựa chọn thuốc đồng vận thụ thể GLP-1"),
    ("glp1", "ckd", "Giảm tiến triển albumin niệu, dùng khi không dùng được SGLT2.", 49, "sử dụng GLP-1 RA có thể giảm nguy cơ tiến triển"),
    ("glp1", "weight", "Giảm cân.", 23, "Nếu người bệnh cần giảm cân: ưu tiên chọn SGLT-2i, GLP-1"),
    ("dpp4", "hypo_risk", "Ít gây hạ đường huyết.", 23, "Nếu người bệnh có nguy cơ cao hạ glucose máu: ưu tiên chọn DPP-4i, SGLT-2i, GLP-1, TZD"),
    ("sulfonylurea", "cost", "Chi phí thấp.", 23, "Nếu chi phí điều trị là vấn đề chính: ưu tiên chọn SU, TZD"),
    ("tzd", "cost", "Chi phí thấp.", 23, "Nếu chi phí điều trị là vấn đề chính: ưu tiên chọn SU, TZD"),
    ("insulin", "pregnant", "Thuốc duy nhất được chấp thuận cho thai phụ.", 53, _PREG),
    ("acei_arb", "hypertension", "Lựa chọn đầu ở người đái tháo đường có tăng huyết áp.", 33,
     "Thuốc điều trị hạ áp ở BN tăng huyết áp có đái tháo đường phải bao gồm thuốc ức chế men chuyển hay ức chế thụ thể."),
]
# Nguy cơ gắn với thực thể biến chứng sẵn có
RISKS = [("sulfonylurea", "X:hypo", 58, "tác dụng phụ chính của thuốc là hạ glucose máu và tăng cân"), ("insulin", "X:hypo", 72, "Hạ glucose máu là biến chứng thường gặp nhất khi tiêm insulin."),
         ("sglt2", "X:dka", 64, "nhiễm toan ceton (hiếm gặp ở ĐTĐ típ 2)")]
