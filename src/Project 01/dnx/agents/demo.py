"""Ba ca mẫu tự soạn để trình diễn, không phải hồ sơ bệnh nhân thật."""
CASES = [
    {"id": "ca1", "title": "Ca 1: chưa xét nghiệm", "subtitle": "Nữ 47 tuổi, có triệu chứng, mẹ bị đái tháo đường",
     "profile": {"case_name": "Ca 1: chưa xét nghiệm", "age": 47, "sex": "female", "height_cm": 154, "weight_kg": 66, "waist_cm": 90, "family_history": 1,
                 "symptoms_text": "khát nước, tiểu đêm 2 lần, sụt 3kg trong một tháng"}},
    {"id": "ca2", "title": "Ca 2: đang điều trị, suy giảm chức năng thận", "subtitle": "Nam 62 tuổi, eGFR 38, metformin 2000 mg/ngày, uống rượu",
     "profile": {"case_name": "Ca 2: đang điều trị, suy giảm chức năng thận", "age": 62, "sex": "male", "height_cm": 165, "weight_kg": 71, "hba1c": 8.4,
                 "glucose": 168, "glucose_kind": "fasting", "egfr": 38, "meds": ["metformin"], "metformin_mg_day": 2000, "alcohol": "regular",
                 "hypertension": 1}},
    {"id": "ca3", "title": "Ca 3: tiền đái tháo đường", "subtitle": "Nữ 55 tuổi, HbA1c 6,1 %, hay ăn phở và cơm trắng",
     "profile": {"case_name": "Ca 3: tiền đái tháo đường", "age": 55, "sex": "female", "height_cm": 158, "weight_kg": 58, "hba1c": 6.1, "glucose": 112,
                 "glucose_kind": "fasting", "foods": ["phở", "cơm trắng"]}},
]
