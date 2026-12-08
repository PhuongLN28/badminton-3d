# Cầu lông 3D: thiết kế nhân vật, vật phẩm, camera (v0.1)

Tài liệu đi kèm bản vẽ `thiet-ke-nhan-vat-vat-pham.pdf`. Mục đích: làm đầu vào để lập plan chuyển game từ người que nhìn ngang sân (2.5D) sang 3D góc nhìn thứ 3.

## 1. Định hướng chung

- Thể loại: cầu lông đơn 1v1, 3D, camera sau lưng (góc nhìn thứ 3).
- Phong cách: thú bông chibi mặc đồ thi đấu. Đầu to khoảng 2/5 chiều cao, bề mặt vải nhung, đường chỉ khâu, má hồng. Màu phẳng, đổ bóng 2 tông, ít polygon để chạy nhẹ trên trình duyệt.
- Giữ nguyên từ game hiện tại: vật lý cầu (RK4, lực cản bậc 2), kích thước sân, luật tính điểm, AI 3 cấp độ.
- Thay đổi lớn: nhân vật di chuyển 2 chiều trên sân (dọc và ngang), nên cầu phải bay trong không gian 3D (hiện tại cầu bay trong mặt phẳng z = 0).

## 2. Nhân vật

Cả hai dùng chung cấu trúc xương với rig người que hiện tại (đầu, thân, 2 tay 2 khớp, 2 chân 2 khớp). Tay chân ngắn hơn nên phải chỉnh lại keyframe vung vợt và vùng chạm cầu (hitbox). Vợt gắn vào xương `hand_R`.

| | Minh (nam) | Lan (nữ) |
|---|---|---|
| Con vật | Gấu bông nâu | Thỏ bông trắng kem |
| Chiều cao vùng chạm (tính cả tai) | 1,75 m | 1,65 m |
| Lối chơi | Đập lực, tấn công | Kỹ thuật, bỏ nhỏ, chặn lưới, di chuyển nhanh |
| Lực đập / Tốc độ / Bật nhảy / Kiểm soát | 8 / 6 / 7 / 5 | 6 / 8 / 6 / 8 |
| Áo | Áo đấu xanh `#257DE0`, số 07, tên in lưng | Áo đấu cam `#F47230`, số 12, tên in lưng |
| Dưới | Quần short `#1B2A41` | Váy quần trắng xếp ly, viền cam |
| Phụ kiện | Băng đầu xanh giữa hai tai | Nơ cam trên tai, băng cổ tay trắng |
| Lông | `#B07A4F`, mõm `#EBCDA6` | `#F4ECE2`, lót tai `#F6B8C4` |
| Vợt | Khung `#14202E` | Khung `#5B2A86` |
| Màu áo đổi được | Xanh, lá, đen, vàng | Cam, hồng, tím, ngọc |
| Chi tiết riêng | Đuôi tròn nhỏ, vỗ bụng khi ăn mừng | Đuôi bông, tai dựng khi tập trung, cụp khi mất điểm (2 xương tai) |

Giày cả hai: trắng, to tròn, đế viền màu đội.

### Animation

Dùng lại: đứng thở, chạy tới, chạy lùi, nhảy, vung trên đầu, vung ngang, vung thấp, giao cầu, lao bắt cầu, ăn mừng, thất vọng.
Mới: chạy ngang (vì di chuyển 2 chiều), vẫy tai.
Giữ quy tắc hiện tại: khung hình vợt chạm cầu phải trùng tâm cửa sổ ACTIVE.

## 3. Vật phẩm

**Trang bị** (chọn trước trận, gắn lên mô hình):

| Tên | Mô tả | Hiệu ứng |
|---|---|---|
| Vợt Gió Nhẹ | Cân bằng, vợt khởi đầu | Kiểm soát +1 |
| Vợt Sấm Sét | Nặng đầu | Lực đập +2, tốc độ vung −1 |
| Vợt Lông Vũ | Khung rộng, rất nhẹ | Vùng chạm +15%, lực −1 |
| Giày Tốc Độ | Đế mỏng, bám sân | Tốc độ chạy +1 |
| Giày Bật Cao | Đế đệm dày | Bật nhảy +1 |
| Băng Đầu Bền Bỉ | Giảm mệt khi rally dài | Hồi thể lực +20% |

**Vật phẩm trong trận** (chỉ ở chế độ Vui: hộp quà rơi ngẫu nhiên xuống sân, chạy tới để nhặt; chế độ Thi đấu tắt):

| Tên | Hiệu ứng | Thời gian |
|---|---|---|
| Cầu Lửa | Cú đập kế tiếp nhanh hơn 20%, vệt lửa | 1 cú |
| Đồng Hồ Chậm | Thời gian chậm còn 0,6 lần | 2 giây |
| Khiên Lưới | Lần chạm lưới kế tiếp vẫn rơi sang sân đối thủ | 1 lần |
| Nam Châm Vợt | Vùng chạm cầu lớn hơn 25% | 8 giây |

**Quả cầu:**
- Cầu Lông Vũ: mặc định, đúng vật lý hiện tại (vận tốc giới hạn 6,8 m/s).
- Cầu Nhựa Vàng: chế độ luyện tập, bay chậm hơn, vận tốc giới hạn −10%.

Lưu ý: hệ thống chỉ số (lực, tốc độ, bật nhảy, kiểm soát, thể lực) chưa có trong game, cần thiết kế cách quy đổi sang các hằng số trong `config.ts`.

## 4. Camera góc nhìn thứ 3

- Đặt sau lưng nhân vật 4,2 m, cao 2,6 m, lệch sang vai phải 0,4 m, nghiêng xuống 12°, FOV 60°.
- Luôn hướng về phía lưới, không xoay tự do theo chuột, để người chơi luôn thấy sân đối thủ.
- Cầu bay cao hơn 6 m: camera lùi thêm 1,5 m và ngẩng lên.
- Luôn hiện vòng tròn điểm rơi dự đoán và bóng dưới cầu (góc sau lưng khó ước lượng độ sâu).
- Chuyển động camera làm mượt (damping), rung nhẹ 0,08 s khi đập.

## 5. Điều khiển (bàn phím)

| Phím | Hành động |
|---|---|
| ↑ ↓ ← → | Di chuyển theo hướng camera, ↑ chạy về phía lưới |
| Space | Nhảy |
| A | Đánh cao: phông cuối sân, lốp, giao cao. Bấm khi đang nhảy thành cú đập |
| S | Đánh sát lưới: bỏ nhỏ, chặn lưới, giao thấp |
| Shift | Giữ để tăng tốc chạy |
| Q / E | Xoay camera lệch ±30°, thả ra tự về giữa |
| C | Đổi camera: sau lưng hoặc ngang sân kiểu cũ |

Thay cho bộ phím cũ (A/D chạy, W nhảy, J/K/L đánh). Không còn phím đập riêng.

## 6. Việc cần quyết khi lập plan

1. Chế độ 2 người 1 bàn phím: bộ phím mới chiếm cả mũi tên lẫn A/S, cần bộ phím thứ hai (hoặc bỏ chế độ này ở bản 3D).
2. Có giữ camera ngang sân kiểu cũ (phím C) hay bỏ hẳn.
3. Cách làm mô hình: dựng bằng khối hình học trong Three.js (nhanh, giống rig hiện tại) hay làm model GLTF trong Blender.
4. Quy đổi chỉ số nhân vật và vật phẩm sang hằng số vật lý, và cập nhật AI để dùng được chỉ số.
5. Mở rộng vật lý cầu, shot solver và rallyJudge sang 3D (trục z), kéo theo sửa test.
