# PHASE10_ACCEPTANCE_FAILED.md — Mục chưa đạt khi nghiệm thu Phase 10

> Nghiệm thu ngày 2026-12-11 trên commit `f9aef9c` (tag `phase-10-done`, đã có trên origin, `git status` sạch, không "ahead").
> Chỉ đọc và đo, không sửa code. Không có lỗi chặn (Nghiêm trọng). Các mục dưới đây là Lớn/Nhỏ, đề xuất xử lý trước hoặc trong Phase 11/12.

## Kết quả cổng

| Hạng mục | Kết quả |
|---|---|
| `npm run check` | ✅ typecheck + lint 0 lỗi; 74/74 file, 220/220 test (31.2 s) |
| `npm run test:e2e` | ✅ 29/29 (6.0 phút), 0 `console.error` |
| ID ROADMAP Phase 10 | ✅ đủ 11/11: P10-U01..U09, P10-E01, P10-E02 (không thiếu ID) |
| `src/shared` thuần | ✅ không `three`, `window.`, `document.`, `Math.random`, `Date.now`, `performance.now` |
| Fixture vật lý | ✅ `git diff` `tests/fixtures` rỗng |
| Trình duyệt | ✅ phần đo được bằng số; ⚠️ FPS, cảm nhận chơi chưa xác minh (xem C) |

## A. Test yếu hơn mô tả ROADMAP

| # | Mức | Vị trí | Vấn đề | Đề xuất |
|---|---|---|---|---|
| A1 | Nhỏ | `tests/unit/ai/aiStatsAndShuttle.test.ts` (P10-U07, test 1, dòng 185-247) | Comment ghi "verify bot controller applies thunder swingWindupS" nhưng assert cuối chỉ là `getDebugPlan().state === 'INTERCEPT'` cho cả hai bot. Không có assert nào chứng minh bot dùng `swingWindupS` của Vợt Sấm Sét (ví dụ thời điểm bấm vung lệch 0.01 s). Phần "Lan 5.5 vs Minh 5.0" được kiểm gián tiếp qua `resolveAiParamsOut` và `selectCandidate`, không qua bot chạy thật. | Thêm assert so sánh tick bấm vung của hai bot (`default` vs `thunder`) trong cùng kịch bản; hoặc bỏ comment gây hiểu nhầm. |
| A2 | Nhỏ | `tests/unit/match/shuttleTypeMode.test.ts` (P10-U06) | Chỉ kiểm chuẩn hóa `plastic → feather` ở `mode: 'pve'`. Code chuẩn hóa ở `resetForNewMatch` cho mọi mode nên Local cũng đúng, nhưng chưa có test. | Thêm một ca `mode: 'local'`. |
| A3 | Nhỏ | `tests/integration/characterBalance.test.ts` (P10-U08) | Đạt nhưng sát biên: Minh 10/30 = 33.3% (ngưỡng ≥ 30%, tức chỉ hơn 1 ván); Lan 66.7%. Lan thắng gấp đôi Minh ở bot Thường. Test tất định theo seed nên không chập chờn, nhưng đổi bất kỳ hằng số AI/solver nào cũng dễ làm Minh tụt dưới 30%. | Tăng mẫu (60 ván) hoặc nhích hệ số cân bằng; ghi D-xxx nếu đổi. Giữ nguyên nếu người dùng chấp nhận lệch nghiêng về Lan. |
| A4 | Nhỏ | P10-U06 | Chưa có ca cho `ruleset: 'fun'` (Phase 11), ghi để Phase 11 bổ sung. | Làm ở Phase 11. |

## B. Luật kiến trúc (AGENTS.md §5, §9)

| # | Mức | Vị trí | Vấn đề | Đề xuất |
|---|---|---|---|---|
| B1 | **Lớn** (cho Phase 12) | `src/shared/player/hitbox.ts:64-90` | Biến module có thể ghi `let activePredictLeadS`, được `predictSwingKind` đặt trước khi gọi `predictUntil` để callback `reachesSwingLead` đọc. Trạng thái toàn cục ẩn trong `src/shared`, trái §5.2 (mô phỏng là hàm thuần). Hiện an toàn vì đồng bộ và đơn luồng, nhưng server Phase 12 chạy nhiều phòng, và lời gọi lồng nhau sẽ ghi đè. | Dùng closure hoặc truyền `leadS` qua đối số thay cho biến module (tạo predicate theo lead, tái sử dụng object theo người chơi). Viết test hồi quy tất định trước khi sửa (AGENTS §7). |
| B2 | Nhỏ | `src/shared/player/stats.ts:162` | Magic number `60` làm giá trị dự phòng tốc độ smash, nằm ngoài `config.ts` (§5.4). | Dùng hằng `SMASH_BASE_SPEED` đọc từ `config.ts` (hoặc đổi nhánh dự phòng thành lỗi rõ ràng). |
| B3 | Nhỏ | `src/shared/items/equipment.ts:94-134` | `headScale` (1.0/1.12) và `soleHeightScale` (0.75/1.45) là số tạo hình nằm trong `shared`, ngoài `config.ts`; kèm mã màu hex. | Chuyển hệ số tạo hình sang `modelDimensions.ts` (client) hoặc `config.ts`; giữ `shared` chỉ chứa số liệu chơi. (Mã màu có tiền lệ ở `characters.ts`, chấp nhận được.) |
| B4 | Nhỏ | `src/client/render/shuttleMesh.ts` (`setShuttleType`) | Magic number hiển thị: `0.14`, `0.94`, `0.22`, `0.85`, `0xffffff`, `0xf8fafc`. | Đưa vào `config.ts` cạnh `SHUTTLE_PLASTIC_*_COLOR`. |
| B5 | Nhỏ | `src/client/main.ts:416` | `match.cfg.characters[0] = ch0;` client ghi thẳng vào cấu hình của mô phỏng khi vào Tập luyện (§5.2: code client chỉ đọc state). | Thêm hàm điều khiển qua `MatchSim` (như `setEquipment`, `setShuttleType`) thay vì ghi trực tiếp. |
| B6 | Nhỏ | `src/client/simHost.ts:460-461` | Sau `match.setShuttleType()` (đã tự đặt `rally.shuttle.type` và `physicsCfg.vt`, xem `P10-U06`), `simHost` ghi lại cùng hai giá trị trực tiếp lên `rally`. Thừa và vượt lớp bảo vệ. | Bỏ hai dòng ghi thừa. |
| B7 | Nhỏ | Kích thước file (§9: ~300 dòng) | File chạm trong Phase 10 vượt ngưỡng: `config.ts` 1229, `main.ts` 840 (tăng thêm ~147 dòng ở Phase 10), `predictor.ts` 635, `types.ts` 528, `simHost.ts` 497, `matchUi.ts` 497, `bot.ts` 484, `matchState.ts` 463, `hitbox.ts` 395, `playerSim.ts` 394, `shuttle.ts` 389, `vi.ts` 357, `rabbit.ts` 339, `shuttleMesh.ts` 328, `menu.ts` 327, `rigBuilders.ts` 309, `plushSwingClips.ts` 305, `rigTypes.ts` 302. Ba file cuối phase 9 vừa tách xuống dưới 300 (`rabbit` 310, `rigTypes` 226, `rigBuilders` 287 theo PROGRESS) nay lại vượt do Phase 10. | Tách `main.ts` và `predictor.ts` trước Phase 12 (đã nằm trong "Đề xuất refactor" cũ). Không làm trong nghiệm thu. |
| B8 | Thông tin | Vòng lặp nóng | Không phát hiện cấp phát mới trong `stepRally`, `stepPlayer`, `resolveShot`, `stepShuttle`. `main.ts` dùng scratch (`windupPairScratch`, `hitboxPlayersScratch`). Chỉ `predictor.ts` cấp phát ở lúc PLAN (đã chấp nhận ở D-049). | — |
| B9 | Thông tin | Logic trong render | Không phát hiện luật game trong render/HUD. `equipmentView` chỉ hiển thị giá trị từ `resolvePlayerParams`. | — |

## C. Trình duyệt (checklist ROADMAP Phase 10)

Đo trên Chrome thật qua hook `?debug=1&test=1`, 0 `console.error`.

| Mục checklist | Kết quả |
|---|---|
| Từng món trang bị thấy trên mô hình, chỉ số trên màn Trang bị đổi đúng | ✅ Minh: Sấm Sét → Lực 10, Kiểm soát 5, "Vung vợt: 60 ms"; Lông Vũ → Lực 7, "Tầm vợt +15%"; Tốc Độ → 7; Bật Cao → 8; Băng Đầu → "Hồi thể lực +20%" và băng tím hiện trên đầu. Trong trận Lan+Lông Vũ+Tốc Độ+Băng Đầu = 5/9/6/8, Minh+Sấm Sét+Bật Cao = 10/6/8/5 |
| Cầu Nhựa Vàng bay chậm hơn ở Tập luyện | ✅ Vận tốc rơi tự do tối đa đo được: lông vũ 6.800 m/s, nhựa 6.120 m/s (khớp VT); cầu nhựa màu vàng hiện đúng trong Tập luyện; tung cầu cho `shuttle.type = 'plastic'` |
| Minh đập nhanh hơn Lan, Lan chạy nhanh hơn, cú nhẹ chính xác hơn | ⚠️ Chỉ xác minh bằng số (smash 64.8 vs 60, tốc độ 5.0 vs 5.5, σ ×1.08 vs ×0.84 từ unit test). **Chưa chơi tay** nên chưa ghi được cảm nhận cân bằng như checklist yêu cầu |
| FPS ≥ 55 | ⚠️ **Chưa xác minh**: overlay báo 28-30 FPS trong phiên này (tab do công cụ tự động điều khiển, có thể bị giới hạn khung hình; trước đó bước mô phỏng 0.0 ms). Cần thử tay trên máy có GPU thật, tab ở foreground |
| Ngân sách draw call (< 80) | ⚠️ Với `?debug=1`: trận 80 call (13.4k tri), Tập luyện 86 call (38.3k tri, có thêm wireframe hitbox). Số liệu không-debug lấy từ `P9-U06`/PROGRESS (74 < 80), chưa đo lại bằng GL thật trong lần này. PROGRESS Phase 9 đã cảnh báo chỉ dư 1 call, Phase 10 thêm giày/băng đầu/vợt |

## D. Tài liệu

| # | Mức | Vấn đề | Đề xuất |
|---|---|---|---|
| D1 | Nhỏ | Tên chế độ lệch: ROADMAP/GAME_SPEC §15.19 gọi là "**Luyện tập**", UI và PROGRESS dùng "**Tập luyện**" (`menu-practice`, "TẬP LUYỆN") | Thống nhất một tên; sửa chữ trong `vi.ts` hoặc spec |
| D2 | Nhỏ | Phím `T` tung cầu và chuyển camera `C` trong Tập luyện, bước kích hoạt luật `practiceActive` coi như `pve` cho camera/phím, không có mục D-xxx (AGENTS §6.7: mọi chỗ lệch spec ghi vào DECISIONS). Chỉ D-073 (luồng chọn trang bị) được ghi | Thêm D-074 mô tả Tập luyện (phím T, camera sau lưng khi `practiceActive`, mapping 'pve') |
| D3 | Nhỏ | PROGRESS Phase 10 chưa nêu nợ B1 (biến module), B5, B7 | Cập nhật "Đề xuất refactor" |

## Việc chưa làm trong nghiệm thu

- Không chạy `npm run build` (PROGRESS đã ghi 828.96 kB / 223.08 kB gzip).
- Không chơi tay nhiều phút bằng bàn phím thật (công cụ gửi phím trễ), chỉ dùng hook và `javascript_tool`.
