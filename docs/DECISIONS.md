# DECISIONS.md — Nhật ký quyết định

> Ghi lại mọi quyết định kỹ thuật, nhất là chỗ **lệch khỏi GAME_SPEC / ROADMAP** hoặc **đổi tham số trong config.ts**.
> Một quyết định = một mục. Không xóa mục cũ; nếu đổi ý thì thêm mục mới và ghi "thay thế D-xxx".

## Template

### D-XXX — <tiêu đề ngắn> — <YYYY-MM-DD> — Trạng thái: Đề xuất | Đã duyệt | Thay thế bởi D-yyy

- **Bối cảnh**: vì sao phải quyết định (kèm số liệu đo được nếu có).
- **Phương án đã cân nhắc**: A … / B … / C …
- **Quyết định**: …
- **Hệ quả**: file/test bị ảnh hưởng, tham số mới, rủi ro.
- **Người duyệt**: người dùng (trong chat ngày …) / chưa duyệt.

---

## Các quyết định ban đầu (đã duyệt cùng spec)

### D-001 — Render 3D, gameplay 2.5D ở MVP — Đã duyệt (từ Phase 7: thay thế bởi D-054)
- **Bối cảnh**: yêu cầu "3D trên web" nhưng điều khiển kiểu side view (*Stick Figure Badminton*) dễ chơi nhất.
- **Quyết định**: Three.js, camera nhìn ngang, nhân vật di chuyển theo trục X + nhảy, cầu bay trong mặt phẳng z = 0.
  Code dùng vector 3D để mở khóa trục Z ở Phase 8a.

### D-002 — Lực cản v², tham số hóa bằng vận tốc giới hạn — Đã duyệt
- **Quyết định**: `a = g − (g/VT²)|v|v`, VT = 6.8 m/s. Không cần khối lượng. Đáp án trong `tests/fixtures/shuttle_reference.json`.

### D-003 — RK4 @120 Hz, cấm Euler — Đã duyệt
- **Bối cảnh**: đo được semi-implicit Euler @120 Hz lệch điểm rơi 44–52 cm; RK4 lệch 0.01 cm.

### D-004 — Smash cần điểm chạm ≥ 2.2 m; giao cầu dùng luật 1.15 m — Đã duyệt
- **Bối cảnh**: yêu cầu "smash chỉ khi nhảy hoặc cầu ở trên cao" và "chỉ được giao khi cầu dưới thắt lưng".
  Luật BWF hiện hành dùng độ cao cố định 1.15 m thay cho thắt lưng.

### D-005 — Đưa luật/tính điểm lên Phase 4, trước AI — Đã duyệt
- **Bối cảnh**: AI cần biết giao cầu, khi nào pha cầu kết thúc; online cũng cần luồng trận hoàn chỉnh.

### D-006 — Colyseus, server-authoritative, cầu mô phỏng tất định ở client — Đã duyệt
- **Quyết định**: client nhận sự kiện `hit` (v0 + tick) rồi tự mô phỏng cầu; snapshot 30 Hz chỉ để hiệu chỉnh.
  Tầng mạng qua interface `NetTransport` để có thể đổi sang Socket.io.

### D-007 — Âm thanh tổng hợp bằng code làm mặc định — Đã duyệt
- **Bối cảnh**: không phụ thuộc file âm thanh và giấy phép; có thể thay file CC0 sau.

### D-008 — Tự push lên GitHub sau mỗi commit — Đã duyệt
- **Quyết định**: remote `origin` = https://github.com/PhuongLN28/badminton-3d.git, nhánh `main`. Commit xong là push ngay,
  chỉ commit khi typecheck + test xanh, tag cuối phase dạng annotated và push kèm `--follow-tags`.
- **Hệ quả**: không force push, không sửa lịch sử đã push; muốn bỏ thay đổi thì dùng `git revert`. Agent không tự xử lý thông tin đăng nhập.

### D-009 — Bổ sung 4 gói devDependencies kỹ thuật cho Vite, ESLint v9 và Node — 2026-11-27 — Trạng thái: Đã duyệt
- **Bối cảnh**: Danh sách thư viện tại `AGENTS.md` §9 chưa liệt kê 4 gói devDependency kỹ thuật cần thiết để chạy Vite bundler, kiểm tra kiểu Node cho các file cấu hình / test kiến trúc, và cấu hình ESLint v9 flat config cho TypeScript.
- **Phương án đã cân nhắc**: A: Cài thiếu gói kỹ thuật (lỗi build/lint) / B: Bổ sung 4 gói devDependencies chuẩn gồm `vite`, `@types/node`, `@eslint/js`, `typescript-eslint`.
- **Quyết định**: Chọn B — cài `vite`, `@types/node`, `@eslint/js`, `typescript-eslint` ở `devDependencies` (chỉ phục vụ phát triển/build/lint, không đưa vào bundle client).
- **Hệ quả**: `package.json` có đủ toolchain Vite + TypeScript + ESLint v9 + Vitest + Playwright.
- **Người duyệt**: người dùng (trong chat ngày 2026-11-27).

### D-010 — Dùng `THREE.PCFShadowMap` trên Three.js 0.187.0 thay cho `PCFSoftShadowMap` đã bị gỡ — 2026-11-27 — Trạng thái: Đã duyệt
- **Bối cảnh**: Kiểm tra API thật của bản Three.js vừa cài (`0.187.0`, theo `AGENTS.md` §9) cho thấy `PCFSoftShadowMap` đã bị `@deprecated since r186` và tự động fallback kèm cảnh báo `warn('WebGLShadowMap: PCFSoftShadowMap has been removed. Using PCFShadowMap instead.')`.
- **Phương án đã cân nhắc**: A: Giữ `PCFSoftShadowMap` (phát sinh warning runtime mỗi khi tạo renderer) / B: Dùng `THREE.PCFShadowMap` trực tiếp.
- **Quyết định**: Chọn B — cấu hình `renderer.shadowMap.type = THREE.PCFShadowMap` trong `src/client/render/scene.ts`.
- **Hệ quả**: Khử hoàn toàn deprecation warning từ Three.js `0.187.0` mà giữ nguyên chất lượng đổ bóng PCF.
- **Người duyệt**: Tự động áp dụng theo luật kiểm tra phiên bản API trong `AGENTS.md` §9.

### D-011 — Smash khi nhảy = 60 × 1.08 = 64.8 m/s — 2026-11-27 — Trạng thái: Đã duyệt
- **Bối cảnh**: GAME_SPEC §5.3 đặt `JUMP_SMASH_SPEED_MULT = 1.08`, còn bảng §5.4 ghi "nhảy 65 m/s". 60 × 1.08 = 64.8, lệch 0.2 m/s. ROADMAP P3-U18 kiểm tỷ lệ tốc độ nhảy/đứng đúng 1.08.
- **Phương án đã cân nhắc**: A: cố định 65 m/s (tỷ lệ 1.0833, không khớp P3-U18) / B: nhân hệ số 1.08 vào tốc độ smash (64.8 m/s).
- **Quyết định**: Chọn B. Con số 65 trong §5.4 coi là làm tròn của 64.8.
- **Hệ quả**: `JUMP_SMASH_SPEED_MULT = 1.08` trong `config.ts`; `shots/resolveShot.ts` nhân hệ số khi `airborne`. Số đo tham chiếu: smash nhảy 64.8 m/s từ (−4.0, 3.1) có đích tối thiểu còn qua lưới là 3.7 m.
- **Người duyệt**: người dùng (trong chat ngày 2026-11-27).

### D-012 — Hệ số tốc độ theo timing chỉ áp cho SMASH và DRIVE — 2026-11-27 — Trạng thái: Đã duyệt
- **Bối cảnh**: GAME_SPEC §5.6 ghi hệ số tốc độ 1.05 / 1.00 / 0.90 theo PERFECT / GOOD / OK, trong đó 1.05 "chỉ smash/drive", nhưng không nói 0.90 áp cho cú nào. Đo mô phỏng (RK4 @120 Hz): nếu nhân 0.90 cho mọi cú thì cú nhẹ đánh "OK" luôn vào lưới: net shot qua lưới 1.424 m, low serve 1.508 m, block 1.408 m, drop 1.273 m (đều < 1.524 m); clear rơi ngắn tới 0.39 m.
- **Phương án đã cân nhắc**: A: nhân hệ số cho mọi cú / B: chỉ SMASH và DRIVE.
- **Quyết định**: Chọn B. SMASH: hệ số nhân vào `speed` cố định trước khi giải lý tưởng. DRIVE: nhân vào tốc độ sau khi giải (×0.9 cho điểm rơi 5.03 m thay vì 5.50 m, qua lưới 1.56 m, vẫn bay qua được).
- **Hệ quả**: `TIMING_SPEED_FACTOR_SHOTS = ['SMASH', 'DRIVE']` và `TIMING_PARAMS` trong `config.ts`; `shots/timing.ts` (`timingSpeedFactor`) và `shots/resolveShot.ts`. Cú nhẹ chỉ mất độ chính xác theo σ, không bị phạt tốc độ.
- **Người duyệt**: người dùng (trong chat ngày 2026-11-27).

### D-013 — Cách cộng nhiễu timing theo chế độ giải — 2026-11-27 — Trạng thái: Đã duyệt
- **Bối cảnh**: §5.6 yêu cầu cộng nhiễu vào đích, góc, clearance rồi giải lại với `assist = false`, nhưng góc và clearance không phải tham số đầu vào của mọi chế độ giải (§5.4).
- **Phương án đã cân nhắc**: A: cộng cả ba đại lượng cho mọi chế độ / B: cộng đại lượng nào là đầu vào của chế độ đó / C: chỉ nhiễu đích.
- **Quyết định**: Chọn B. `FIXED_ELEV`: σ góc cộng vào góc bắn (sau assist), σ đích cộng vào đích, rồi giải lại tốc độ. `FIXED_SPEED`: σ đích cộng vào đích trước khi giải lại, σ góc xoay `v0` sau khi giải. `TWO_POINT`: σ clearance và σ đích, không dùng σ góc (góc là ẩn số). Đích sau nhiễu có thể ≤ 0 hoặc không đạt được: solver vẫn trả `v0` hữu hạn kèm `solved = false`, không NaN, không ném lỗi, và không kẹp lại sau nhiễu (timing kém có thể ra ngoài hoặc vào lưới thật). Mỗi cú rút đúng 3 số chuẩn (12 uniform) từ RNG có seed để chuỗi ngẫu nhiên tất định.
- **Hệ quả**: `shots/resolveShot.ts`, `shots/shotSolver.ts`; test P3-U13, P3-U14, P3-U17.
- **Người duyệt**: người dùng (trong chat ngày 2026-11-27).

### D-014 — Đích cách lưới tối thiểu 0.2 m — 2026-11-27 — Trạng thái: Đã duyệt
- **Bối cảnh**: §5.7 chỉ kẹp đích "cách biên ít nhất 0.2 m" ở phía biên cuối. Aim về phía lưới trừ 0.3–0.8 m khỏi đích, nên đích có thể về ≤ 0 (rơi sang sân của chính người đánh) khi đổi cấu hình hoặc đặt đích nông. Ví dụ NET_SHOT 0.5 m với aim +1 cho đúng 0.5 − 0.3 = 0.2 m.
- **Phương án đã cân nhắc**: A: chỉ kẹp biên cuối (đích ≤ 6.5 m) / B: kẹp cả hai đầu, đích trong [0.2, 6.5] m tính từ lưới.
- **Quyết định**: Chọn B. `TARGET_MIN_DEPTH = 0.2 m` đối xứng với `TARGET_EDGE_MARGIN = 0.2 m`; `TARGET_MAX_DEPTH = COURT_HALF_LENGTH − TARGET_EDGE_MARGIN = 6.5 m`. Kẹp áp dụng trước khi cộng nhiễu timing.
- **Hệ quả**: `config.ts`; `shots/timing.ts` (`aimTargetDepth`, `clampTargetDepth`); P3-U17 (CLEAR 6.0 aim −1 → 6.5 vì 6.6 bị kẹp; NET_SHOT 0.5 aim +1 → 0.2).
- **Người duyệt**: người dùng (trong chat ngày 2026-11-27).

### D-015 — DRIVE đánh thấp tay sát lưới vẫn có thể vào lưới (giữ đúng spec) — 2026-11-27 — Trạng thái: Đã duyệt
- **Bối cảnh**: §5.5 giới hạn assist ở +20° so với góc gốc. DRIVE gốc 3°, nên tối đa 23°. Đo từ (−1.5, 0.6) (underhand, sát lưới): ở 23° cầu qua lưới ở 1.169 m < 1.524 m, nên vẫn chạm lưới (`adjusted = true`). Từ (−3.0, 0.6) thì đủ (1.68 m ở 23°).
- **Phương án đã cân nhắc**: A: giữ +20° đúng spec, chấp nhận lỗi người chơi khi đánh DRIVE quá sát lưới và quá thấp / B: tăng `ASSIST_ELEV_MAX_DEG` (lệch spec).
- **Quyết định**: Chọn A. Đây là hệ quả vật lý và luật chơi, không phải lỗi. Người chơi có LIFT và NET_SHOT cho vị trí này.
- **Hệ quả**: không đổi code; P3-U08 và các test solver không phụ thuộc trường hợp này. Ghi để lưu ý khi cân bằng AI ở Phase 5 (AI không nên chọn DRIVE ở vị trí này).
- **Người duyệt**: Đã duyệt; đã báo người dùng trong chat ngày 2026-11-27.

### D-016 — TWO_POINT: đích không đạt được và góc ≥ 45° coi là "quá cao" — 2026-11-27 — Trạng thái: Đã duyệt
- **Bối cảnh**: §5.5 nói độ cao qua lưới tăng đơn điệu theo góc, nhưng ở đầu trên không đúng. Ví dụ BLOCK từ (−3.0, 0.8): độ cao qua lưới là 8.78 m ở 75° nhưng chỉ 1.96 m ở 80° (vòng trong không đạt đích ở 40 m/s), còn 85° thì cầu không tới được lưới. Bisection ngoài cần biết phải hạ hay nâng góc.
- **Phương án đã cân nhắc**: A: coi mọi trường hợp không đạt là "quá thấp" (bisection chạy sai hướng ở góc lớn) / B: vòng trong không đạt đích ở tốc độ tối đa thì θ ≥ `SOLVER_TP_UNREACHABLE_SPLIT_DEG` (45°) coi là "quá cao", còn lại coi là "quá thấp".
- **Quyết định**: Chọn B.
- **Hệ quả**: `SOLVER_TP_UNREACHABLE_SPLIT_DEG = 45` trong `config.ts`; `shots/shotSolver.ts`; kiểm bằng P3-U09, P3-U10, P3-U11.
- **Người duyệt**: Đã duyệt cùng plan Phase 3, người dùng duyệt ngày 2026-11-27.

### D-017 — Thời điểm chạm sub-tick, TIME_EPSILON_S, kiểu vung dự phòng, hitbox tính từ chân — 2026-11-27 — Trạng thái: Đã duyệt
- **Bối cảnh**: (1) `contactTime` quyết định PERFECT/GOOD/OK mà cầu 60 m/s đi 0.5 m mỗi tick, nên độ phân giải 1 tick (8.3 ms) là thô so với ngưỡng PERFECT 35 ms. (2) `t = n·dt` so với 0.15 s và δ so với 0.035 / 0.070 s sai số dấu phẩy động ở biên. (3) Cầu không bay (idle/grounded) thì `predictUntil` không có kết quả. (4) §5.2 nói "so với chân nhân vật".
- **Phương án đã cân nhắc**: A: chấm theo tick nguyên / B: chấm theo phân số vào cầu `f` của swept sphere, `contactTimeS = (elapsed − W + f)·dt`.
- **Quyết định**: Chọn B. So sánh ngưỡng bằng `δ ≤ ngưỡng + TIME_EPSILON_S` (1e-9 s), không phải nới test. Khi cầu không `flying` thì `SWING_FALLBACK_KIND = 'mid'`. Dự đoán thêm điều kiện `p.y ≤ 0` để không trả `null` khi cầu sắp chạm sàn trước 0.15 s. Offset hitbox tính từ chân (`y_chân + offsetY`, `x + facing·offsetX`).
- **Hệ quả**: `config.ts` (`TIME_EPSILON_S`, `SWING_FALLBACK_KIND`); `player/hitbox.ts`, `shots/timing.ts`; P3-U04, P3-U12.
- **Người duyệt**: Đã duyệt cùng plan Phase 3, người dùng duyệt ngày 2026-11-27.

### D-018 — Hook test mới và trường `hit.timingOffsetS` — 2026-11-27 — Trạng thái: Đã duyệt
- **Bối cảnh**: HUD cần phân biệt "SỚM" và "MUỘN" khi timing là OK, nhưng client không được tự tính luật. E2E P3-E01 và P3-E02 cần tung cầu từ tay người chơi và đặt vị trí người nhận mà không phụ thuộc thời gian thực; thiếu hook này E2E dễ chập chờn. GAME_SPEC §13.2 chưa có hai hook này.
- **Phương án đã cân nhắc**: A: client tự suy ra sớm/muộn từ thời điểm bấm (vi phạm AGENTS §5) / B: thêm trường vào sự kiện `hit` và thêm hook test.
- **Quyết định**: Chọn B. `hit` thêm `timingOffsetS` (s, = thời điểm chạm − tâm cửa sổ ACTIVE; âm là sớm). `BadmintonTestHooks` thêm `tossShuttle(player)` và `setPlayerX(player, x)`; chỉ bật khi DEV hoặc `?test=1` như các hook khác. `testHooks.ts` chỉ chuyển tiếp tới callback tùy chọn, thiếu callback thì `console.warn`.
- **Hệ quả**: `types.ts`, `client/testHooks.ts` (WP1); `main.ts` nối callback ở gói sau. Cần cập nhật GAME_SPEC §13.2 khi chốt phase nếu người dùng muốn.
- **Người duyệt**: Đã duyệt cùng plan Phase 3, người dùng duyệt ngày 2026-11-27.

### D-019 — Kẹp tốc độ solver về 120 m/s; assist FIXED_SPEED tìm nhị phân trên số nguyên k — 2026-11-27 — Trạng thái: Đã duyệt
- **Bối cảnh**: §5.5 cho phép tìm tốc độ trong [1, 150] m/s nhưng `SHUTTLE_MAX_SPEED = 120` kẹp vận tốc khi mô phỏng, nên `v0` báo ra trên 120 sẽ không khớp vật lý. Về hiệu năng (P3-U20): TWO_POINT cần khoảng 112 lần bay thử (~16 000 bước RK4), ước tính 3–4.5 ms (ngưỡng 6 ms); FIXED_SPEED có assist khoảng 9 000 bước, ước tính 2–2.6 ms (ngưỡng 3 ms). Assist tuyến tính cần khoảng 15 lần giải, tìm nhị phân chỉ khoảng 6.
- **Phương án đã cân nhắc**: A: giữ [1, 150], không kẹp / B: kẹp cận trên về `min(150, SHUTTLE_MAX_SPEED)` và tìm nhị phân trên k.
- **Quyết định**: Chọn B. Đích assist tính bằng `base + k·ASSIST_DEPTH_STEP` (k nguyên, không cộng dồn sai số). Vì độ cao qua lưới đơn điệu theo đích nên nghiệm nhị phân trùng nghiệm của vòng lặp tuyến tính §5.5. Không nới ngưỡng P3-U20.
- **Hệ quả**: `config.ts` (`SOLVER_SPEED_MAX`, `ASSIST_DEPTH_STEP`); `shots/shotSolver.ts`, `shots/flightProbe.ts`.
- **Người duyệt**: Đã duyệt cùng plan Phase 3, người dùng duyệt ngày 2026-11-27.

### D-020 — Tung cầu tập bằng phím T với vy = 10 m/s; tách `rallySim.ts` và `simHost.ts` — 2026-11-27 — Trạng thái: Đã duyệt
- **Bối cảnh**: ROADMAP Phase 3 mục 8 yêu cầu phím `T` tung cầu từ tay P1 để tập. Tung lên với vy = 7 m/s có đỉnh 2.70 m nằm ngay trong hitbox overhead (đỉnh 2.78 m), nên cầu luôn vào hitbox khi mới bắt đầu ACTIVE và timing luôn "SỚM". Với vy = 10 m/s đỉnh ≈ 3.71 m và cầu rơi lại vào hitbox overhead sau khoảng 136 tick. `main.ts` đang 444 dòng và sẽ phình thêm nếu ghép luôn vung vợt/hit.
- **Phương án đã cân nhắc**: A: vy = 7 m/s, giữ nguyên `main.ts` / B: vy = 10 m/s, đưa lõi pha cầu về `src/shared/match/rallySim.ts` (tiền thân `matchSim` của Phase 4) và phần giữ state phía client về `src/client/simHost.ts`.
- **Quyết định**: Chọn B. `PRACTICE_TOSS_VY = 10 m/s` là tạm thời, sẽ thay bằng giao cầu ở Phase 4.
- **Hệ quả**: `config.ts`; file mới `rallySim.ts`, `simHost.ts`; `main.ts` thu gọn về render và phản ứng sự kiện. Ghi vào PROGRESS.md khi chốt phase.
- **Người duyệt**: Đã duyệt cùng plan Phase 3, người dùng duyệt ngày 2026-11-27.

### D-021 — P2-U18 đo giá trị nhỏ nhất của 5 mẫu (best-of-N) thay cho 1 mẫu — 2026-11-27 — Trạng thái: Đã duyệt
- **Bối cảnh**: P2-U18 đo một mẫu duy nhất 10 000 lần `stepShuttle` và yêu cầu `< 20` ms. Bình thường mẫu này đo được 1.9–2.9 ms, nhưng khi máy tải nặng (nhiều agent cùng chạy `npm ci` / vitest, vitest chạy song song nhiều file) đã có lần đo ra 31.77 ms, làm test đỏ ngẫu nhiên khoảng 1/3 số lần chạy. `shuttle.ts` không đổi kể từ Phase 2, nên nguyên nhân là nhiễu lập lịch CPU chứ không phải hồi quy hiệu năng. Phương án trung vị 5 mẫu đã được thử và chưa đủ: khi tải kéo dài thì cả 5 mẫu trong cùng một lần chạy đều chậm, nên trung vị chậm theo. Số liệu: chạy riêng `-t "P2-U18"` 8/10 xanh, chạy toàn bộ 4/5 xanh, các trung vị đỏ là 25.48 / 22.05 / 20.25 ms (có lần 19.68 ms sát ngưỡng). Trong cùng 16 lần chạy, giá trị nhỏ nhất của 5 mẫu chỉ nằm trong 3.00–9.51 ms.
- **Phương án đã cân nhắc**: A: giữ nguyên một mẫu và chỉ cho phép một tiến trình test chạy tại một thời điểm / B: trung vị 5 mẫu (đã thử, chưa đủ dưới tải kéo dài) / C: giá trị nhỏ nhất của 5 mẫu (best-of-N).
- **Quyết định**: Chọn C. Đo 5 mẫu, mỗi mẫu 10 000 bước, lấy `Math.min` rồi so với ngưỡng 20 ms. Giữ nguyên ngưỡng, số bước mỗi mẫu và phần làm nóng; không `retry`, không skip. Nhiễu lập lịch CPU chỉ cộng thêm thời gian nên mẫu nhanh nhất gần với chi phí thật nhất. Test vẫn bắt được hồi quy thật, vì khi code chậm đi thì mọi mẫu đều chậm, kể cả mẫu nhỏ nhất.
- **Hệ quả**: chỉ `tests/unit/physics/shuttle.test.ts` (khối P2-U18) đổi; tên test và ID giữ nguyên. Với số đo hiện tại, giá trị nhỏ nhất còn dư ít nhất 2 lần so với ngưỡng 20 ms.
- **Người duyệt**: người dùng (trong chat ngày 2026-11-27, hai lần: duyệt trung vị 5 mẫu, rồi duyệt đổi sang giá trị nhỏ nhất).

### D-022 — Cú PERFECT dùng nguyên nghiệm lý tưởng, không giải lại không-assist (bổ sung D-013) — 2026-11-27 — Trạng thái: Đã duyệt
- **Bối cảnh**: GAME_SPEC §5.6 mô tả quy trình (1) giải lý tưởng với `assist = true`, (2) cộng nhiễu, (3) giải lại với `assist = false`. Hạng PERFECT có σ = 0 ở cả đích, góc và clearance, nên bước (2) cộng 0 và bước (3) chỉ lặp lại đúng bài toán đã giải. Giải lại là thừa, mà lại tốn thêm một lần giải đắt ngay trên tick `hit` (TWO_POINT là chế độ đắt nhất, ngân sách 6 ms ở GAME_SPEC §14).
- **Phương án đã cân nhắc**: A: luôn giải lại cho mọi hạng timing đúng từng chữ của §5.6 / B: hạng không có nhiễu (PERFECT) dùng nguyên nghiệm lý tưởng, bỏ qua bước giải lại, nhưng vẫn rút đủ số mẫu RNG.
- **Quyết định**: Chọn B. Mỗi cú vẫn rút đúng 3 số chuẩn (12 uniform) từ RNG kể cả khi PERFECT, nên chuỗi ngẫu nhiên giữa các hạng timing luôn thẳng hàng (giữ nguyên ràng buộc của D-013). Ngữ nghĩa §5.6 không đổi: PERFECT vẫn chính xác tuyệt đối, vì σ = 0 thì nghiệm giải lại trùng nghiệm lý tưởng.
- **Hệ quả**: `shots/resolveShot.ts` (ghi chú trong hàm: hạng không nhiễu bỏ qua bước giải lại); P3-U14 (100 cú PERFECT cùng đầu vào cho `land.x` và `v0` giống hệt từng bit, đối chứng GOOD cho ít nhất 2 giá trị khác nhau). Không đổi hằng số hay tolerance.
- **Người duyệt**: điều phối viên và Reviewer (Reviewer xác nhận đúng ngữ nghĩa §5.6); thuộc phạm vi plan Phase 3 mà người dùng đã duyệt ngày 2026-11-27.

### D-023 — Cầu cắt lưới trong hitbox: nhận phần ở sân mình và đẩy điểm chạm 1 mm vào sân (bổ sung D-017) — 2026-11-27 — Trạng thái: Đã duyệt
- **Bối cảnh**: GAME_SPEC §5.2 chỉ cho đánh cầu ở phía sân mình (`shuttle.x · facing ≤ 0`). Cầu chậm hoặc cầu nhanh có thể đi qua mặt lưới giữa hai tick trong lúc người đứng sát lưới đang ACTIVE, khi đó đoạn `p_prev → p_new` nằm vắt qua lưới. Hai vấn đề liên tiếp. (1) Kiểm phía sân theo đầu mút làm bỏ sót cú đánh hợp lệ ở phần đoạn thuộc sân mình (Reviewer báo lỗi Nhỏ #1, sửa ở `e44abe5`). (2) Sau sửa đó điểm chạm có thể nằm đúng mặt lưới `x = 0`, mà `flightProbe` và `flight` coi `x = 0` là cầu chưa cắt lưới, nên solver coi cú bay không qua lưới và cho kết quả hỏng (Reviewer báo lỗi Lớn khi review `e44abe5`, thoái lùi do chính bản sửa gây ra).
- **Phương án đã cân nhắc**: A: nhận phần đoạn ở sân mình (phân số chạm `fraction = fNet + t·(1 − fNet)`, với `fNet` là phân số tại mặt lưới) và đẩy điểm chạm nằm sát mặt lưới vào sân mình đúng 1 mm / B: giữ kiểm phía sân theo đầu mút như trước `e44abe5`, chấp nhận bỏ sót các cú đánh khi đoạn cầu cắt lưới.
- **Quyết định**: Chọn A. Điểm chạm có `x · facing > −0.001` được dời (chỉ theo trục x) tới `x = −facing · HIT_NET_CONTACT_INSET_M`, với `HIT_NET_CONTACT_INSET_M = 0.001 m`, để solver luôn thấy cầu cắt lưới. Một assertion phụ của P3-U15 phải đổi từ "không có hit (`null`)" sang "có hit tại `x = −facing·0.001`" vì hành vi mới nhận cú đánh đó.
- **Hệ quả**: `config.ts` (`HIT_NET_CONTACT_INSET_M`); `player/hitbox.ts`; `tests/unit/player/hitbox.test.ts`, `tests/unit/match/rallySim.test.ts` (P3-U02 ca D, P3-U15: từ điểm chạm đó `solveShot` cho CLEAR / DRIVE / LIFT / DROP / SMASH đều `solved = true`). Commit `e44abe5`, `008f95c`. Rủi ro: BLOCK đánh sát lưới (cách 1 mm) phải vượt `NET + 0.20` nên ra gần như lốp thẳng đứng, xem nợ kỹ thuật trong PROGRESS.md.
- **Người duyệt**: người dùng (trong chat ngày 2026-11-27, chọn phương án A: sửa ngay).

### D-024 — Chốt Phase 3 khi e2e còn chập chờn dưới tải nặng, ghi vào nợ kỹ thuật (lệch Phase Gate) — 2026-11-27 — Trạng thái: Đã duyệt
- **Bối cảnh**: Phase Gate (`AGENTS.md` §6 bước 5) đòi `npm run test:e2e` xanh, còn `AGENTS.md` §7 coi test chập chờn là bug phải tìm nguyên nhân, không chạy lại cho tới khi may mắn xanh. Số đo e2e (9 test) của Phase 3: audit trên `7affca3`, máy rảnh, dùng lại dev server: 9/9 ba lần liên tiếp (25.5 / 24.6 / 22.9 s). Agent WP4b (cổng phụ): 9/9 ba lần, nhưng hai lần đầu fail 7/9 và 4/9 do timeout. Audit trên `e44abe5`, máy bận (Reviewer chạy song song, còn sót một tiến trình Vite): 8/9 (P1-E02 timeout lúc dựng trang), 9/9, 6/9 (P0-E01 `waitForTimeout` vượt 30 s, P2-E02 "Target page closed", P3-E02 `page.evaluate` timeout). Mọi lỗi đều là timeout 30 s, không có assertion sai, không có `console.error`; thời gian chạy cùng một test dao động từ 1.8 đến 47 s. Chưa chạy lại e2e trên `008f95c` (commit này chỉ đổi hitbox, config và unit test). Chẩn đoán đã bị dừng giữa chừng theo yêu cầu người dùng nên chưa có kết luận nguyên nhân.
- **Phương án đã cân nhắc**: A: tiếp tục chẩn đoán cho tới khi tìm ra nguyên nhân rồi mới chốt Phase 3 / B: chốt Phase 3 với e2e chập chờn dưới tải, ghi vào nợ kỹ thuật, chẩn đoán sau khi máy rảnh.
- **Quyết định**: Chọn B. Không sửa, skip hay nới timeout của test để ép xanh. Giả thuyết chưa kiểm: Vite khởi động lạnh, 4 worker Chromium WebGL tranh CPU, test chờ thời gian thực (`waitForTimeout`), test nặng chiếm worker.
- **Hệ quả**: PROGRESS.md ghi e2e chập chờn đứng đầu mục nợ kỹ thuật và ghi rõ chưa chạy lại e2e trên `008f95c`. Hướng xử lý sau (chưa làm): chẩn đoán khi máy rảnh và không chạy agent song song; cân nhắc `workers` cố định, làm nóng Vite, bỏ chờ thời gian thực; nên làm trước khi thêm e2e của Phase 4.
- **Người duyệt**: người dùng (trong chat ngày 2026-11-27, quyết chốt phase và ghi nợ).

### D-025 — MENU là sân tập tự do không luật; hook sân tập chỉ chạy ở MENU; bỏ phím T — 2026-11-30 — Trạng thái: Đã duyệt
- **Bối cảnh**: Phase 3 để trang chạy thẳng vào chế độ tập (`phase: 'RALLY'` và `score` viết cứng trong `src/client/simHost.ts`, phím `T` tung cầu). Phase 4 có máy trạng thái thật, trang phải mở vào MENU (GAME_SPEC §7.4). Các e2e cũ (P0-E01/E02, P1-E01..E03, P2-E01/E02, P3-E01/E02: 9 test) gọi `setInput`, `spawnShuttle`, `tossShuttle`, `setPlayerX` ngay sau khi tải trang và không kiểm `phase`. Nếu MENU đứng yên thì 9 e2e này phải sửa.
- **Phương án đã cân nhắc**: A: ở MENU sim chạy sân tập như Phase 3 (`stepRally` với input thật, có `hit`, không có luật, nhân vật ở ∓2.6, nhảy được); hook sân tập (`spawnShuttle`, `tossShuttle`, `setPlayerX`, `setSeed`) chỉ hoạt động ở MENU, phase khác thì `console.warn` và bỏ qua; bỏ phím `T` (hook `tossShuttle` giữ lại) / B: MENU đứng yên, mọi e2e cũ phải `startMatch` trước rồi giao cầu mới dùng được hook.
- **Quyết định**: Chọn A.
- **Hệ quả**: `src/shared/match/matchState.ts` (`resetSandbox`), `src/shared/match/matchSim.ts` (guard phase cho hook sân tập), `src/client/main.ts` (bỏ phím `T`). 9 e2e cũ không phải sửa. Người chơi muốn tập đánh thì vào MENU; tung cầu tập chỉ còn qua hook.
- **Người duyệt**: người dùng (trong chat ngày 2026-11-30).

### D-026 — Thêm hai chuyển PAUSED → MENU và PAUSED → MATCH_INTRO — 2026-11-30 — Trạng thái: Đã duyệt
- **Bối cảnh**: GAME_SPEC §7.4 chỉ cho `MATCH_END → MENU | MATCH_INTRO` và PAUSED "vào/ra từ MATCH_INTRO..GAME_END". Nhưng menu tạm dừng (§11) có "Chơi lại" và "Về menu" ngay giữa trận; theo bảng §7.4 thì giữa trận không có đường nào tới MENU hay MATCH_INTRO (và ROADMAP P4-U11 đòi `RALLY → MENU` bị từ chối).
- **Phương án đã cân nhắc**: A: thêm đúng hai chuyển `PAUSED → MENU` và `PAUSED → MATCH_INTRO`; mọi chuyển khác từ PAUSED ngoài `pausedFrom` vẫn bị từ chối / B: bắt người chơi tiếp tục rồi chơi tới MATCH_END mới được về menu (không dùng được).
- **Quyết định**: Chọn A. `RALLY → MENU` và các chuyển không có trong bảng vẫn bị từ chối, trả `false` và `console.warn` một lần (P4-U11).
- **Hệ quả**: `src/shared/match/stateMachine.ts` (bảng chuyển), `src/shared/match/matchSim.ts` (`restart`, `quitToMenu`), `tests/unit/match/stateMachine.test.ts`.
- **Người duyệt**: người dùng (trong chat ngày 2026-11-30).

### D-027 — RALLY bắt đầu lúc chạm cầu (nhấn + 18 tick); giao cầu chấm PERFECT, offset 0; phát swing, serve, hit — 2026-11-30 — Trạng thái: Đã duyệt
- **Bối cảnh**: GAME_SPEC §7.3: `SERVE_WINDUP = 0.15 s`, rồi tự động chạm cầu ở độ cao 1.00 m; nhấn High hoặc Power → `HIGH_SERVE`, Soft → `LOW_SERVE` (`classifyShot('serve', btn)` đã có). Giao cầu không có cửa sổ ACTIVE để chấm timing (§5.6) vì chạm cầu là tự động; `detectSwingHit` bỏ qua kiểu vung `serve`. 0.15 s tương ứng 18 tick ở 120 Hz, gameSpeed 1.
- **Phương án đã cân nhắc**: A: AWAIT_SERVE kéo dài đến lúc chạm cầu; step nhấn nút là step p thì cầu được đánh ở step p + 18, cũng là lúc phase thành RALLY (cầu luôn `flying` trong RALLY) / B: chuyển RALLY ngay lúc nhấn nút, cầu còn nằm trong tay 18 tick (RALLY phải xử lý cầu `idle`, lỗi `SERVE_TOO_HIGH` và luật quả giao lẫn lộn).
- **Quyết định**: Chọn A. Hạng timing cố định `SERVE_TIMING_GRADE = 'PERFECT'` (σ = 0, `airborne = false`), `timingOffsetS = 0`. Sự kiện: `swing { kind: 'serve' }` ở step nhấn, rồi `serve { server, shot }` và `hit { swing: 'serve' }` ở step chạm cầu. Giao cầu có `contactY = SERVE_CONTACT_Y = 1.00`, hợp lệ vì `1.00 ≤ SERVE_MAX_CONTACT_Y = 1.15`; `judgeServeContact` vẫn chạy làm lưới an toàn (`SERVE_TOO_HIGH`).
- **Hệ quả**: `config.ts` (`SERVE_WINDUP`, `SERVE_TIMING_GRADE`, `SERVE_MAX_CONTACT_Y`), `src/shared/match/servePhase.ts`, `tests/unit/match/matchFlow.test.ts` (windup đúng 18 tick; Soft → LOW_SERVE, Power → HIGH_SERVE; chạm y = 1.00), P4-E01.
- **Người duyệt**: người dùng (trong chat ngày 2026-11-30).

### D-028 — Cầu theo tay người giao mỗi tick; cờ `shuttleHeld`, `ShuttleState` vẫn là `'idle'` — 2026-11-30 — Trạng thái: Đã duyệt
- **Bối cảnh**: Ở MATCH_INTRO, SERVE_SETUP, AWAIT_SERVE cầu nằm ở tay người giao tại `(x + f·0.35, y + 1.00, 0)` (§7.3) và phải đi theo khi người giao di chuyển trong vùng `1.98 ≤ |x| ≤ 6.7`. `ShuttleSnapshot.state` (test hook, render, e2e cũ) hiện là `'idle' | 'flying' | 'grounded'`; `stepRally` chỉ tích hợp cầu khi `state === 'flying'`, nên cầu `idle` đứng yên đúng ý muốn.
- **Phương án đã cân nhắc**: A: thêm trạng thái `'held'` vào `ShuttleState` (đụng `stepShuttle`, snapshot, render, e2e cũ) / B: giữ `state = 'idle'`, thêm cờ `shuttleHeld` ở `MatchState`; mỗi tick ở các phase trên đặt `pos = (x + f·0.35, y + 1.00, 0)`, `vel = 0`.
- **Quyết định**: Chọn B. Client hiện mesh cầu khi `shuttleHeld` (kể cả lúc `state === 'idle'`).
- **Hệ quả**: `src/shared/match/matchState.ts`, `src/shared/match/servePhase.ts`, `src/client/main.ts` (hiện cầu). `ShuttleSnapshot` và e2e cũ không đổi.
- **Người duyệt**: người dùng (trong chat ngày 2026-11-30).

### D-029 — SERVE_SETUP dịch chuyển tức thì lúc vào phase rồi đứng yên 0.8 s — 2026-11-30 — Trạng thái: Đã duyệt
- **Bối cảnh**: GAME_SPEC §7.4 ghi "SERVE_SETUP (0.8 s, nhân vật về vị trí giao)" và §7.3 đặt người giao ở `x = ∓2.6` (0.6 m sau vạch giao cầu ngắn), người nhận ở `±3.0`. Người chơi có thể đang ở tận `x = ∓8.0` (giới hạn lùi), tức cách điểm giao 5.4 m: chạy ở 5 m/s mất khoảng 1.08 s cộng 0.17 s tăng tốc, vượt 0.8 s.
- **Phương án đã cân nhắc**: A: dịch chuyển tức thì lúc vào SERVE_SETUP (`vx = 0`, `y = 0`, chạm đất, swing về READY), rồi đứng yên 96 tick (0.8 s) / B: tự chạy về bằng `stepPlayer` trong 0.8 s (không kịp từ cuối sân, cần đường dẫn và xử lý khi hai người ở vị trí lạ).
- **Quyết định**: Chọn A. `SERVER_X = 2.6` viết thành hằng riêng, không dùng chung `PLAYER_INITIAL_X` dù cùng giá trị; `RECEIVER_X = 3.0`. Người thắng pha cầu giao tiếp, nên người giao có thể đổi bên giữa các pha cầu.
- **Hệ quả**: `config.ts` (`SERVER_X`, `RECEIVER_X`), `src/shared/match/matchState.ts` (`placeForServe`), P4-U12 (sau 180 + 96 = 276 step từ lúc vào MATCH_INTRO: AWAIT_SERVE, người giao `x = ∓2.6`, người nhận `±3.0`).
- **Người duyệt**: người dùng (trong chat ngày 2026-11-30).

### D-030 — AWAIT_SERVE không có thời hạn — 2026-11-30 — Trạng thái: Đã duyệt
- **Bối cảnh**: GAME_SPEC §7.3: "Người chơi không giới hạn thời gian ở MVP"; riêng máy giao sau 0.8–1.5 s là việc của Phase 5.
- **Phương án đã cân nhắc**: A: không có thời hạn, `phaseDurationTicks = 0`; AWAIT_SERVE chỉ thoát khi người giao nhấn nút giao / B: thêm thời hạn (ví dụ 10 s) rồi tự xử lỗi giao cầu (thêm luật ngoài spec, và e2e phải xử lý thêm trường hợp timeout).
- **Quyết định**: Chọn A. e2e giao cầu bằng `setInput(server, { swing })` rồi `step`. Phase 5: bot sinh `InputFrame` giao trong 2 s (P5-U10).
- **Hệ quả**: `src/shared/match/stateMachine.ts` (`phaseDurationTicks` trả 0 cho AWAIT_SERVE), `servePhase.ts`.
- **Người duyệt**: người dùng (trong chat ngày 2026-11-30).

### D-031 — `forceLanding` chỉ chạy trong RALLY, áp dụng ở step kế tiếp như một sự kiện `land` giả — 2026-11-30 — Trạng thái: Đã duyệt
- **Bối cảnh**: Hook GAME_SPEC §13.2 "ép cầu rơi tại x để test luật"; P4-E02 và P4-E04 gọi `forceLanding(x)` rồi `step(1)`. Ngoài RALLY không có pha cầu nào để phân xử.
- **Phương án đã cân nhắc**: A: ngoài RALLY `console.warn` và bỏ qua; trong RALLY lưu `pendingForcedLandX`, step kế tiếp đặt cầu `grounded` tại `(x, 0, 0)` rồi bơm `land { x, z: 0, subTickFraction: 0 }` đi qua đúng đường xử lý `land` thật (`judgeLanding`) / B: gọi thẳng `endRally` với kết quả cho trước, bỏ qua `judgeLanding` (e2e không kiểm được luật phân xử).
- **Quyết định**: Chọn A. `forceLanding(loser === 0 ? -3 : 3)` luôn làm người đó thua: người nhận → IN nên người giao được điểm; người giao → SERVE_FAULT khi cầu còn là quả giao (cầu rơi sân người giao).
- **Hệ quả**: `src/shared/match/matchControl.ts` (`forceLanding`), `src/shared/match/matchSim.ts` (`takeForcedLanding`), `src/client/testHooks.ts`, P4-E02, P4-E04. Ghi chú: cầu rơi đúng `x = 0` (chỉ tạo được bằng `forceLanding(0)`) được tính là sân P2, vì `judgeLanding` đặt `owner = x < 0 ? P1 : P2` (`src/shared/rules/rallyJudge.ts`).
- **Người duyệt**: người dùng (trong chat ngày 2026-11-30). Ghi chú `x = 0` bổ sung sau Reviewer (`94f9bef`), điều phối viên duyệt.

### D-032 — Tắt hit ngoài MENU và RALLY; lọc nút vung ở POINT_END, GAME_END, MATCH_END; `land` sau `rallyEnd` bị bỏ qua — 2026-11-30 — Trạng thái: Đã duyệt
- **Bối cảnh**: Sau `rallyEnd` (kể cả lỗi tức thời như DOUBLE_HIT, cầu vẫn đang bay) người chơi còn bấm nút đánh. Không được phát thêm `hit`, thêm `land` hay thêm điểm trong cùng pha cầu. Ở SERVE_SETUP và AWAIT_SERVE cầu nằm trong tay, vợt không được đánh.
- **Phương án đã cân nhắc**: A: `RallyState` có cờ `hitsEnabled` (mặc định `true` để test Phase 3 không đổi); `MatchSim` đặt `false` khi vào mọi phase ngoài MENU và RALLY, xóa `swing` của input ở POINT_END, GAME_END, MATCH_END, và bỏ qua `land` đến sau khi phase đã là POINT_END / B: để `rallySim` tự biết luật chơi (trộn luật vào mô phỏng vật lý, trái AGENTS §5).
- **Quyết định**: Chọn A. `rallySim` không biết luật; `MatchSim` quyết định.
- **Hệ quả**: `src/shared/match/rallyState.ts` (`hitsEnabled`, `canJump`), `src/shared/match/rallySim.ts`, `src/shared/match/matchSim.ts`, `tests/unit/match/rallySimPhase4.test.ts`.
- **Người duyệt**: người dùng (trong chat ngày 2026-11-30).

### D-033 — DOUBLE_HIT và REACH_OVER giữ làm lưới an toàn; `judgeHit` chạy cho mọi `hit` của cú đánh trong RALLY — 2026-11-30 — Trạng thái: Đã duyệt
- **Bối cảnh**: GAME_SPEC §7.2 nói cả hai lỗi "lẽ ra đã bị chặn, đây là lưới an toàn": hitbox chỉ nhận cầu ở sân mình (P3-U15) và khóa chạm hai lần (P3-U16) đã ngăn chúng. ROADMAP P4-U13 vẫn đòi kiểm chúng bằng cách giả lập.
- **Phương án đã cân nhắc**: A: giữ `judgeHit(hitter, lastHitter, contactX, facing)` chạy cho mọi `hit` trong RALLY; test bằng cách phá khóa (`rally.lastHitter = null` còn `MatchState.lastHitter` là bản sao luật không bị xóa khi cầu chạm sàn, rồi thả cầu vào hitbox) và gọi `applyRallyEvents(m, [hit giả])` / B: bỏ cả hai nhánh vì không thể xảy ra (mất lưới an toàn cho Phase 7, khi server nhận input lạ).
- **Quyết định**: Chọn A. Lỗi kết thúc pha cầu ngay trong tick đó, người đánh thua. `hit` của cú giao thì không đi qua `judgeHit`: nó phát ở AWAIT_SERVE lúc `launchServe` (không qua `applyRallyEvents`), vì cầu nằm trong tay người giao nên không thể là chạm hai lần hay chạm quá lưới; `launchServe` tự đặt `lastHitter` và `serveInPlay`.
- **Hệ quả**: `src/shared/rules/rallyJudge.ts` (`judgeHit`), `src/shared/match/matchSim.ts` (`applyRallyEvents`, export, đánh dấu `@internal`), P4-U13.
- **Người duyệt**: người dùng (trong chat ngày 2026-11-30). Câu về `hit` của cú giao không qua `judgeHit` bổ sung sau Reviewer (`94f9bef`), điều phối viên duyệt.

### D-034 — Giữ đúng công thức NET của §7.2; `netTouched` đặt lại sau mỗi cú đánh — 2026-11-30 — Trạng thái: Đã duyệt
- **Bối cảnh**: §7.2: ngoài quả giao, cầu rơi trong sân thì "owner thua, reason = netHit && owner == người vừa đánh ? NET : IN"; ở nhánh quả giao chưa được đỡ, cầu rơi bên người giao thì người giao thua với reason = `netHit ? NET : SERVE_FAULT`. Vật lý (§4.4) phản hồi chạm lưới bằng cách bật cầu về sân người vừa đánh, nên NET gần như luôn đi với cầu rơi bên người đánh.
- **Phương án đã cân nhắc**: A: `MatchState.netTouched` bật khi nhận `netHit`, tắt ở mỗi `hit` hợp lệ (thuộc về cú đánh gần nhất, giao cầu cũng tắt lúc cầu được đánh); `judgeLanding` nhận cờ này đúng như pseudo-code của §7.2 / B: cờ cộng dồn cả pha cầu (chạm lưới ở cú trước sẽ đổi lý do ở cú sau thành NET, sai nghĩa).
- **Quyết định**: Chọn A. Giao cầu chạm lưới rồi rơi bên người giao → NET (người giao thua); không chạm lưới mà rơi bên mình → SERVE_FAULT.
- **Hệ quả**: `src/shared/rules/rallyJudge.ts` (`judgeLanding`), `src/shared/match/matchSim.ts`, P4-U04, P4-U05, test NET thật bằng fixture `smash_into_net` ở RALLY.
- **Người duyệt**: người dùng (trong chat ngày 2026-11-30).

### D-035 — Thời điểm phát `score`, `gameEnd`, `matchEnd`; người thắng ván giao đầu ván sau; không đổi sân — 2026-11-30 — Trạng thái: Đã duyệt
- **Bối cảnh**: §7.1 chỉ nói "thắng pha cầu được +1 và giao cầu tiếp"; §7.4 vẽ luồng nhưng không nói khi nào phát các sự kiện điểm, ai giao đầu ván hai, và không nhắc đổi sân (mặt người chơi cố định: P1 trái, `facing = +1`).
- **Phương án đã cân nhắc**: A: `score` phát cùng tick với `rallyEnd` (sau khi cộng điểm, `server` = người thắng); `gameEnd` phát khi vào GAME_END (hết POINT_END, ván đã đủ điều kiện thắng); `matchEnd` phát khi vào MATCH_END; sang ván mới thì phát `score` `[0, 0]` khi vào SERVE_SETUP; người thắng ván trước giao đầu ván sau (như BWF); không đổi sân / B: phát tất cả ở tick `rallyEnd` (HUD hiện kết quả ván trước khi POINT_END kết thúc) và đổi sân giữa ván (phải đổi nhãn, camera, phím).
- **Quyết định**: Chọn A. Bất biến `score[0] + score[1] === ralliesInGame` trong ván (P4-U14).
- **Hệ quả**: `src/shared/match/matchSim.ts` (entry action), `src/shared/rules/scoring.ts`, HUD (`matchUi.ts`).
- **Người duyệt**: người dùng (trong chat ngày 2026-11-30).

### D-036 — Thời lượng phase tính bằng tick: `max(1, round(S / (DT·gameSpeed)))` lúc vào phase — 2026-11-30 — Trạng thái: Đã duyệt
- **Bối cảnh**: GAME_SPEC §3: thời gian trong `src/shared` tính bằng tick, `gameSpeed` nhân vào mỗi tick. Các thời lượng §7.4 và §7.3 ở 120 Hz, gameSpeed 1: MATCH_INTRO 1.5 s = 180 tick, SERVE_SETUP 0.8 s = 96 tick, POINT_END 1.5 s = 180 tick, GAME_END 3.0 s = 360 tick, `SERVE_WINDUP` 0.15 s = 18 tick.
- **Phương án đã cân nhắc**: A: đổi giây ra số tick nguyên một lần khi vào phase (`stepDtS = DT·gameSpeed`), `phaseTicks >= phaseDurationTicks` thì chuyển phase / B: so `phaseTicks·stepDtS` với `S` mỗi tick (đổi `gameSpeed` giữa phase làm đổi hạn ngay, dấu phẩy động ở biên).
- **Quyết định**: Chọn A. Hết POINT_END: có người thắng ván thì sang GAME_END, không thì SERVE_SETUP; hết GAME_END: có người thắng trận thì MATCH_END, không thì SERVE_SETUP. POINT_END hiện ở state sau đúng 180 step liên tiếp, gồm cả step phát `rallyEnd`. Độ dài wind-up của cú giao cũng chốt lúc nhấn nút (`serve.windupTotalTicks`): đổi `gameSpeed` giữa lúc wind-up không đổi nó.
- **Hệ quả**: `src/shared/match/stateMachine.ts` (`phaseDurationTicks`), `config.ts` (`MATCH_INTRO_S`, `SERVE_SETUP_S`, `POINT_END_S`, `GAME_END_S`), P4-U11 (POINT_END đúng 180 step), P4-U12 (276 step).
- **Người duyệt**: người dùng (trong chat ngày 2026-11-30). Câu chốt wind-up lúc nhấn (`serve.windupTotalTicks`) bổ sung sau Reviewer (`94f9bef`), điều phối viên duyệt.

### D-037 — `drawFirstServer(seed)` dùng RNG riêng, rút một lần; client sinh seed mỗi trận trừ khi test đã đặt — 2026-11-30 — Trạng thái: Đã duyệt
- **Bối cảnh**: §7.1 "Người giao đầu tiên: bốc thăm bằng RNG có seed". Nếu bốc thăm bằng `rally.rng` (RNG của nhiễu timing) thì số lần rút trước đó làm đổi kết quả bốc thăm và đổi cả chuỗi nhiễu về sau. Test phải tìm được seed cho trước người giao (P4-E01, P4-E02, P4-U12).
- **Phương án đã cân nhắc**: A: `drawFirstServer(seed)` tạo RNG mới từ `seed`, rút đúng một số, `< FIRST_SERVER_P1_PROBABILITY (0.5)` → P1 giao; client sinh seed ngẫu nhiên mỗi trận (phía client được phép dùng `Math.random`, không nằm trong `src/shared`), trừ khi test đã gọi `setSeed` / B: dùng chung `rally.rng`.
- **Quyết định**: Chọn A. `setRallySeed(cfg.seed)` vẫn đặt RNG của nhiễu timing ở MATCH_INTRO; hai RNG độc lập.
- **Hệ quả**: `src/shared/rules/serve.ts` (`drawFirstServer`), `config.ts` (`FIRST_SERVER_P1_PROBABILITY`), `src/client/simHost.ts` (`nextSeed()`), e2e tìm seed `s` có `drawFirstServer(s) === 0`.
- **Người duyệt**: người dùng (trong chat ngày 2026-11-30).

### D-038 — Sửa dò hit ở tick cầu chạm sàn trong `rallySim`, có test hồi quy — 2026-11-30 — Trạng thái: Đã duyệt
- **Bối cảnh**: PROGRESS Phase 3 (nợ kỹ thuật): `rallySim.ts` chỉ dò hit khi cầu còn `flying`, nên ở tick cầu chạm sàn (đã `grounded`) bước dò hit bị bỏ qua. Cầu 60 m/s đi 0.5 m mỗi tick, nên vợt có thể chạm cầu trên đoạn `prevPos → điểm rơi` đúng tick đó. Ở Phase 3 ảnh hưởng gần 0; Phase 4 cần một pha cầu đúng luật, và cú cứu cầu sát sàn (hitbox underhand chạm xuống tới 0.6 − 0.55 = 0.05 m) không được mất.
- **Phương án đã cân nhắc**: A: dò hit khi `hitsEnabled && (state === 'flying' || landedThisTick)`; `land` bị hoãn: nếu có hit trên đoạn `prevPos → điểm rơi` thì bỏ `land`, `applyHit` đặt lại `state = 'flying'`; nếu không có hit thì đẩy `land` vào danh sách sự kiện như cũ (và nhả khóa chạm hai lần như cũ). Viết test tái hiện (đỏ) trước khi sửa / B: để nguyên, giữ trong nợ kỹ thuật.
- **Quyết định**: Chọn A. Test Phase 3 không đổi hành vi (`hitsEnabled` mặc định `true`).
- **Hệ quả**: `src/shared/match/rallySim.ts` (204 → 223 dòng), `src/shared/match/rallyState.ts`, `tests/unit/match/rallySimPhase4.test.ts` (hồi quy hit tick chạm sàn; `airborne = !grounded` qua `stepRally`, tỷ lệ `|v0|` nhảy/đứng = 1.08).
- **Người duyệt**: người dùng (trong chat ngày 2026-11-30).

### D-039 — Ẩn tab thì match chuyển PAUSED và hiện menu tạm dừng; tắt `autoPauseOnHide` của `GameLoop` — 2026-11-30 — Trạng thái: Đã duyệt
- **Bối cảnh**: GAME_SPEC §3: ẩn tab thì tự pause ở PvE/local. `GameLoop.autoPauseOnHide` (`src/client/loop.ts`) chỉ dừng vòng lặp và không bao giờ tự chạy lại, nên quay về tab thì game đứng, không có menu để tiếp tục. Phase 4 có phase PAUSED và menu tạm dừng.
- **Phương án đã cân nhắc**: A: `GameLoop({ autoPauseOnHide: false })`; sự kiện ẩn tab gọi `host.pause()` (chỉ ở phase cho phép tạm dừng và `mode !== 'online'`), người chơi tiếp tục bằng nút trong menu tạm dừng; khi tab hiện lại, delta khung hình vẫn bị kẹp ở `MAX_FRAME_DELTA = 0.1 s` / B: giữ cơ chế pause của vòng lặp, thêm tự resume khi tab hiện lại (game chạy tiếp ngay khi người chơi chưa sẵn sàng).
- **Quyết định**: Chọn A. `Escape` (không tính phím lặp) gọi `host.togglePause()`.
- **Hệ quả**: `src/client/appWiring.ts` (mới), `src/client/main.ts`, P4-E03.
- **Người duyệt**: người dùng (trong chat ngày 2026-11-30).

### D-040 — Ổn định e2e: workers 1, làm nóng Vite — 2026-11-30 — Trạng thái: Đã duyệt
- **Bối cảnh**: D-024 ghi e2e chập chờn (timeout 30 s) khi máy tải nặng và để lại việc chẩn đoán. Đo lại trên máy rảnh (8 luồng, không agent nào chạy song song, cổng 5173 trống trước mỗi lần chạy, Playwright tự khởi động và tắt Vite). Mặc định Playwright dùng 4 worker (`fullyParallel: false` nên 4 file spec chạy song song, mỗi worker một Chromium WebGL). Trước khi sửa, mặc định 4 worker, 3 lần: 9/9 (48.3 s), 9/9 (30.2 s), **7/9 (55.4 s)**; lần đỏ là P3-E02 (37.0 s) và P2-E02 (38.2 s), cả hai `page.evaluate: Test timeout of 30000ms exceeded`, không có assertion sai. Cùng một test chạy rất khác nhau giữa các lần: P0-E01 29.8 / 13.4 / 12.5 s, P3-E01 29.8 / 8.3 / 10.7 s, P3-E02 12.1 / 14.3 / 37.0 s. Với `--workers=1`, 3 lần: 9/9 cả ba (34.7 / 44.3 / 31.0 s), test chậm nhất P0-E01 `6.5 / 6.0 / 5.2 s` (có 3 s `waitForTimeout` theo spec), P3-E02 `5.3–5.8 s`, P2-E02 `4.8–6.4 s`. Nguyên nhân gần nhất (suy ra từ số đo, chưa đo riêng từng thành phần): các worker tranh CPU với nhau. Mỗi lần gọi hook `step(n)` chạy n tick rồi render đồng bộ một lần (`GameLoop.stepManual` trong `src/client/loop.ts`), nên P3-E02 (vòng `step(1)` lặp lại) và P2-E02 (20 lần bắn, xen `step(60)` / `step(360)`) tốn nhiều CPU trong `page.evaluate` và vượt 30 s khi 4 Chromium WebGL cùng chạy; chưa kiểm Chromium trên máy này dùng GPU hay render phần mềm. Tổng thời gian cả bộ khi 1 worker (31.0–44.3 s) không dài hơn khi 4 worker (30.2–55.4 s).
- **Phương án đã cân nhắc**: A: giữ 4 worker, tăng timeout (nới tolerance, trái AGENTS.md §7) / B: `retries` (chạy lại cho tới khi may mắn xanh, trái §7) / C: `workers: 1` trong `playwright.config.ts`, thêm làm nóng Vite để lần tải trang đầu của dev server lạnh không bị chậm.
- **Quyết định**: Chọn C. `playwright.config.ts`: `workers: 1`. `vite.config.ts`: `server.warmup.clientFiles = ['./src/client/main.ts']` và `optimizeDeps.include = ['three', 'lil-gui']`. Không đổi timeout, `retries`, assertion hay `waitForTimeout` nào trong test, không đổi hành vi test hook.
- **Hệ quả**: sau khi sửa, `npx playwright test` 3 lần liên tiếp đều 9/9 (31.2 / 30.4 / 32.3 s), test chậm nhất P0-E01 `5.3–5.8 s` (P2-E02 6.1 s ở lần 3), cổng 5173 trống sau mỗi lần; `npm run check` 52/52 xanh. Giới hạn của số đo: mỗi nhóm chỉ 3 lần; nhóm "chỉ `workers=1`" và nhóm "workers=1 + làm nóng Vite" không khác biệt rõ (31.0–44.3 s so với 30.4–32.3 s), nên tác dụng riêng của phần làm nóng Vite chưa tách ra được, chủ yếu `workers: 1` loại bỏ lỗi. Chạy e2e tuần tự khiến `npm run test:e2e` không còn tăng tốc theo số luồng; chấp nhận vì bộ e2e nhỏ. Nếu e2e Phase 4 trở lên đủ lớn để chậm, cân nhắc chia theo `shard` thay vì nhiều worker trên cùng một máy. Thay thế cách xử lý tạm của D-024 (D-024 vẫn giữ nguyên làm lịch sử).
- **Người duyệt**: người dùng (trong chat ngày 2026-11-30).

### D-041 — Màn kết quả Phase 4 chỉ có người thắng và tỷ số từng ván; thống kê để Phase 6 — 2026-11-30 — Trạng thái: Đã duyệt
- **Bối cảnh**: GAME_SPEC §11 mô tả màn kết quả đầy đủ: Thắng/Thua, thống kê (số smash, smash nhanh nhất km/h, pha cầu dài nhất, tỷ lệ PERFECT), nút Chơi lại / Về menu. ROADMAP Phase 4 chỉ đòi "màn kết quả với người thắng đúng" (P4-E04); UI đầy đủ là việc của Phase 6 (ROADMAP Phase 6 việc số 4).
- **Phương án đã cân nhắc**: A: Phase 4 chỉ hiện người thắng, tỷ số từng ván (ví dụ "2–5"), nút Chơi lại / Về menu; thống kê để Phase 6 / B: làm cả thống kê ngay (phải thu thập số smash, tốc độ, độ dài pha cầu, tỷ lệ PERFECT trong sim và thêm vào state, vượt phạm vi Phase 4).
- **Quyết định**: Chọn A.
- **Hệ quả**: `src/client/ui/resultScreen.ts`, `data-testid` `result-winner` (`data-winner`), `result-score`, `result-rematch`, `result-to-menu`. PROGRESS.md ghi "thống kê kết quả" vào mục chuyển sang Phase 6.
- **Người duyệt**: người dùng (trong chat ngày 2026-11-30).

### D-042 — Hằng số Phase 4 thêm vào cuối `config.ts`, chưa tách file — 2026-11-30 — Trạng thái: Đã duyệt
- **Bối cảnh**: `AGENTS.md` §9 khuyên mỗi file dưới khoảng 300 dòng; `src/shared/config.ts` đã 578 dòng sau Phase 3 và PROGRESS đã ghi đề xuất tách. Phase 4 cần thêm khoảng 70 dòng (mục "Phase 4: rules, match flow, HUD").
- **Phương án đã cân nhắc**: A: thêm vào cuối `config.ts`, tách file sau / B: tách `config.ts` thành nhiều file con (re-export) ngay trong Phase 4 (đụng đường import của mọi file, trái `AGENTS.md` §10: không dọn dẹp code phase trước nếu không cần).
- **Quyết định**: Chọn A. `config.ts` từ 578 lên 647 dòng. Đề xuất refactor (tách bảng cú, solver, timing, luật sang file con, vẫn re-export từ `config.ts`) giữ trong PROGRESS.md.
- **Hệ quả**: `src/shared/config.ts`, `src/shared/types.ts` (thêm `PointsToWin`, `GamesToWin`, `ServiceCourt`, `ScoringPreset`, `ScoringRules`; `TestSnapshot` thêm `pausedFrom`, `matchWinner`, `gameNumber`).
- **Người duyệt**: người dùng (trong chat ngày 2026-11-30).

### D-043 — Ba điều cảm giác chơi của Phase 3: chỉ sửa nhãn SỚM/MUỘN trong Phase 4 — 2026-11-30 — Trạng thái: Đã duyệt
- **Bối cảnh**: PROGRESS Phase 3, mục "Cảm giác chơi chưa ổn", nêu ba điều. (1) Nhãn SỚM/MUỘN ngược với hành động của người chơi: bấm muộn (cầu đã nằm trong hitbox khi ACTIVE bắt đầu) thì `contactTime = 0`, `timingOffsetS = −0.100 s` và popup hiện "SỚM" (4/4 lần bấm phím thật); bấm sớm 8 tick (lead 26) ra `+0.060 s`. Nhãn mô tả vị trí điểm chạm trong cửa sổ ACTIVE, không mô tả việc người chơi bấm sớm hay muộn. (2) NET_SHOT không thể PERFECT với cầu rơi từ cao: bấm đúng nhịp (lead 18) thì độ cao dự đoán ≥ 1.0 m nên vung `mid` ra BLOCK OK (contact 1.63 m). (3) Cú thấp tay lỗi nhiều: DRIVE contact 0.47 m ở `x = −2.25` vào lưới dù assist +20°; khoảng 16% NET_SHOT OK có đích sau nhiễu ≤ 0; giải lại TWO_POINT có lúc 8–9 ms, vượt ngân sách 6 ms.
- **Phương án đã cân nhắc**: A: sửa cả ba điều trong Phase 4 / B: chỉ sửa điều (1), vì chỉ là đổi nhãn ở client; điều (2) và (3) đụng solver, hitbox và cân bằng AI nên để Phase 5 / C: không sửa gì.
- **Quyết định**: Chọn B. Đảo nhãn trong `src/client/ui/shotPopup.ts`: `timingOffsetS < 0` nghĩa là người chơi bấm MUỘN (cầu đã ở trong hitbox khi ACTIVE bắt đầu) nên hiện "MUỘN"; `timingOffsetS > 0` nghĩa là bấm SỚM nên hiện "SỚM". Không đổi `timingOffsetS`, sự kiện `hit` hay chuỗi trong `vi.ts` (chỉ đổi phép ánh xạ). Điều (2) và (3) ghi vào PROGRESS.md mục chuyển sang Phase 5 (AI cần biết hành vi thật của cú thấp tay, D-015).
- **Hệ quả**: `src/client/ui/shotPopup.ts` (hàm ánh xạ nhãn timing), kiểm bằng test hàm ánh xạ nếu tách được, nếu không thì ở checklist trình duyệt của phase. Hành vi sân đánh không đổi.
- **Người duyệt**: người dùng (trong chat ngày 2026-11-30, chọn chỉ sửa điều 1).

### D-044 — Cập nhật GAME_SPEC §13.2: thêm hook `tossShuttle` và `setPlayerX` — 2026-11-30 — Trạng thái: Đã duyệt
- **Bối cảnh**: D-018 thêm hai hook test `tossShuttle(player)` và `setPlayerX(player, x)` ở Phase 3 và để ngỏ việc cập nhật GAME_SPEC §13.2; PROGRESS Phase 3 ghi "chờ người dùng quyết". `BadmintonTestHooks` trong `src/shared/types.ts` đã có cả hai.
- **Phương án đã cân nhắc**: A: cập nhật GAME_SPEC §13.2 khi chốt Phase 4 / B: giữ spec nguyên, hai hook chỉ nằm trong `types.ts` và D-018.
- **Quyết định**: Chọn A. Thêm vào danh sách §13.2 hai dòng: `tossShuttle(player: 0 | 1): void` (tung cầu tập khỏi tay `player`) và `setPlayerX(player: 0 | 1, x: number): void` (đặt nhân vật tại `x` m, đứng yên trên đất, kẹp trong giới hạn hợp lệ), kèm ghi chú: các hook sân tập (`spawnShuttle`, `tossShuttle`, `setPlayerX`, `setSeed`) chỉ hoạt động ở MENU (D-025), `forceLanding` chỉ hoạt động trong RALLY (D-031).
- **Hệ quả**: `docs/GAME_SPEC.md` §13.2 (làm ở WP5, cổng chốt phase). Không đổi code.
- **Người duyệt**: người dùng (trong chat ngày 2026-11-30).

### D-045 — Phím game nghe ở pha capture; bỏ qua phím game và `Escape` khi đang gõ vào ô nhập; `F3` hoạt động mọi nơi — 2026-11-30 — Trạng thái: Đã duyệt
- **Bối cảnh**: Kiểm trình duyệt thật (Chrome) phát hiện `Esc` không tạm dừng trận khi focus đang ở một nút của bảng debug lil-gui. Nguyên nhân: lil-gui 0.21.0 (`lil-gui.esm.js:89-90`) gọi `stopPropagation` cho `keydown` và `keyup` trên từng controller, và `stopKeyPropagation` của dự án (`src/client/ui/shuttleLabGui.ts`) cũng chặn nổi bọt trên `gui.domElement`, nên mọi listener ở pha nổi bọt trên `window` không nhận được phím. Hậu quả: `Esc`, phím người chơi (`A`, `J`...) và `F3` (nhánh `main`) bị nuốt khi focus nằm trong bảng. E2E hồi quy mới ("phím game, Esc và F3 vẫn hoạt động khi focus ở bảng debug lil-gui, trừ khi đang gõ vào ô nhập") đỏ 6 assertion trên code cũ: `A` không chạy khi focus ở nút tiêu đề hoặc control, `F3` không ẩn lil-gui, `Esc` không pause.
- **Phương án đã cân nhắc**: A: nghe `keydown` / `keyup` ở pha capture trên `window`, bỏ qua `keydown` nhắm vào ô nhập chữ (input chữ/số, `textarea`, `select`, `contenteditable`) và với `Escape`, để `F3` chạy ở mọi nơi, bỏ `stopKeyPropagation` / B: giữ pha nổi bọt và `stopKeyPropagation` như cũ (lỗi còn nguyên khi focus ở bảng debug).
- **Quyết định**: Chọn A. `keyup` luôn được xử lý để phím đang giữ không bao giờ bị kẹt khi focus đổi chỗ; `blur` giữ ở pha thường (ở pha capture nó bắn cho mọi phần tử mất focus và sẽ thả hết phím). Nút bấm, checkbox, slider không tính là ô nhập nên vẫn nhận phím game.
- **Hệ quả**: `src/client/input/keyboard.ts` (`attachKeyboardListeners` nghe ở pha capture; `isTextEntryTarget` mới), `src/client/appWiring.ts` (`attachGlobalInput` nghe `F3` và `Escape` ở pha capture, gắn sau `createDebugOverlay` để `onToggleDebug` thấy trạng thái mới), `src/client/ui/shuttleLabGui.ts` (bỏ `stopKeyPropagation`), test e2e mới trong `tests/e2e/phase4.spec.ts` (không ID). Gõ số vào ô nhập của bảng debug không còn làm nhân vật chạy hay tạm dừng trận.
- **Người duyệt**: điều phối viên, trong phạm vi tính năng `Esc` tạm dừng của Phase 4 (GAME_SPEC §6.2) mà người dùng đã duyệt ngày 2026-11-30; báo người dùng trong báo cáo cuối phase.

### D-046 — P3-U20 (hiệu năng solver) đỏ thoáng qua khi CPU bị tranh — 2026-11-30 — Trạng thái: Đã duyệt (giữ nguyên)
- **Bối cảnh**: Trong Phase 4, `P3-U20` đỏ 3 lần khi nhiều agent chạy song song trên máy: trung vị FIXED_SPEED `4.015`, `3.85` và `4.815 ms` (ngưỡng 3 ms); chạy lại ngay thì xanh. Khi máy rảnh: `npm run check` xanh 5/5 lần và `P3-U20` chạy riêng xanh 5/5 (Audit trên `c631986`). Code solver và vật lý không đổi từ `phase-3-done` (`git diff --stat phase-3-done..HEAD -- src/shared/shots src/shared/physics src/shared/math` rỗng), nên không phải hồi quy code. Phase 3 đo FIXED_SPEED `0.76–1.48 ms` kể cả khi máy bận. Giả thuyết chưa kiểm: vitest chạy song song nhiều file, test nặng mới `P4-U14` (khoảng 2 s CPU) trùng lúc với phép đo thời gian thực của `P3-U20`; nếu đúng, test có thể đỏ trên máy yếu mà không cần agent nào chạy cùng, và Phase 5 (AI) sẽ thêm test nặng. Cùng cơ chế với D-021 (P2-U18). AGENTS §7 coi test chập chờn là bug; đổi cách đo cần người dùng duyệt.
- **Phương án đã cân nhắc**: A: đo giá trị nhỏ nhất của N mẫu trung vị (như D-021), giữ ngưỡng 3 / 6 ms / B: cho các test hiệu năng chạy tuần tự, không song song với file khác (vd `fileParallelism` hoặc pool riêng trong `vitest.config.ts`), giữ nguyên cách đo / C: giữ nguyên, chỉ ghi nợ.
- **Quyết định**: Chọn C (giữ nguyên `vitest.config.ts` và `shotSolver.test.ts` theo xác nhận của người dùng ngày 2026-12-01). Đề xuất A/B không áp dụng.
- **Hệ quả**: Không đổi `vitest.config.ts` và `tests/unit/shots/shotSolver.test.ts`; lưu ý tránh chạy nhiều tác vụ nặng song song khi đo cổng.
- **Người duyệt**: người dùng (trong chat ngày 2026-12-01, xác nhận giữ nguyên).

### D-047 — Điểm chạm mục tiêu của bot kẹp trong vùng cao của `SwingKind` và PLAN #2 chờ hết `reactionMs` — 2026-12-01 — Trạng thái: Đã duyệt
- **Bối cảnh**: (1) Trong `src/shared/player/hitbox.ts` và `swing.ts`, cú vung `mid` đòi độ cao điểm chạm `< 1.78 m` và `underhand` đòi `< 0.98 m` để phân loại đúng; nếu bot nhắm đúng tâm hay mép trên không kẹp, nhiều pha Clear/Net dễ bị ép lệch sang OK thay vì đạt PERFECT/GOOD tự nhiên. (2) Nếu PLAN #2 khi cầu qua lưới bỏ qua bộ đếm `reactionMs`, các cú Smash tốc độ cao qua lưới rất nhanh sẽ kích hoạt phản xạ sớm hơn `reactionMs` (vi phạm `P5-U06`).
- **Phương án đã cân nhắc**: A: kẹp thời điểm chạm mục tiêu vào vùng vào hình cầu hitbox nằm bên trong dải cao của `SwingKind` dự kiến (`AI_KIND_HEIGHT_MARGIN_M = 0.02` m), đồng thời PLAN #2 khi cầu qua lưới chỉ chạy sau khi đã qua `reactionMs` / B: nhắm cứng tâm hitbox và cho phép PLAN #2 bỏ qua `reactionMs`.
- **Quyết định**: Chọn A.
- **Hệ quả**: `src/shared/config.ts` (`AI_KIND_HEIGHT_MARGIN_M`), `src/shared/ai/predictor.ts`, `src/shared/ai/bot.ts`, giúp các cú Clear và Net của bot đạt phân hạng PERFECT/GOOD tự nhiên và giữ đúng độ trễ phản xạ `reactionMs` với smash (`P5-U06`).
- **Người duyệt**: người dùng (duyệt triển khai Phase 5 ngày 2026-12-01).

### D-048 — Mở rộng `TestSnapshot` thêm `mode`, `difficulty` và thêm `MatchSim.setDifficulty()` — 2026-12-01 — Trạng thái: Đã duyệt
- **Bối cảnh**: Test `P5-E02` cần kiểm tra chế độ chơi và độ khó hiện hành qua `window.__BADMINTON__.getState()`, đồng thời cần đổi độ khó hợp lệ từ sandbox MENU trước khi vào trận.
- **Phương án đã cân nhắc**: A: thêm `mode: GameMode` và `difficulty: DifficultyPreset` vào `TestSnapshot` (`src/shared/types.ts` và `src/client/simHost.ts`) và thêm `setDifficulty(difficulty)` (chỉ MENU) vào `MatchSim` (`matchControl.ts`, `matchSim.ts`) / B: chỉ đọc từ DOM ở e2e và truyền qua `startMatch`.
- **Quyết định**: Chọn A.
- **Hệ quả**: `src/shared/types.ts`, `src/client/simHost.ts`, `src/shared/match/matchControl.ts`, `src/shared/match/matchSim.ts`; giữ tương thích ngược mọi field cũ của `TestSnapshot`.
- **Người duyệt**: người dùng (duyệt triển khai Phase 5 ngày 2026-12-01).

### D-049 — Các mở rộng hành vi bot so với GAME_SPEC §8.2 (ghi nhận hồi tố) — 2026-12-01 — Trạng thái: Đã duyệt

- **Bối cảnh**: GAME_SPEC §8.2 và §8.4 mô tả vòng quyết định của bot khá gọn. Code Phase 5 có sáu hành vi vượt ngoài chữ của spec, chưa được ghi ở đâu (số dòng tính trên `15d62eb`):
  1. **Điều khiển di chuyển** (`steerMoveX`, `src/shared/ai/bot.ts:26-37`). Spec: `moveX = clamp((standX − x) / 0.25, −1, 1)` với vùng chết 0.05 m. Code: (a) kẹp `moveX` vào `±speedFactor` (dòng 34-35), để `speedFactor` của §8.4 thành giới hạn tốc độ thật; (b) phanh dự báo: trả 0 khi `vx · diff > 0` và quãng phanh `vx·|vx| / (2·PLAYER_DECEL) ≥ |diff| − AI_BRAKE_SLACK_M` (dòng 32-33, `AI_BRAKE_SLACK_M = 0.01 m`, `config.ts:668`); (c) vùng chết `AI_MOVE_DEADZONE_M = 0.05 m` (`config.ts:662`) chỉ áp khi `|vx| ≤ AI_MOVE_STOP_SPEED_MS = 0.25 m/s` (dòng 31, `config.ts:665`). Lý do: chống rung lắc quanh điểm đứng (P5-U11).
  2. **Điều kiện nhảy smash** (`bot.ts:254`). Spec: nhảy tại `t_contact − JUMP_V0 / PLAYER_GRAVITY`. Code thêm điều kiện `|x − standX| ≤ AI_JUMP_COMMIT_TOL_M = 0.35 m` (`config.ts:689`): chưa tới điểm đứng thì không nhảy.
  3. **Chọn ứng viên** (`src/shared/ai/predictor.ts`). (a) Ứng viên khẩn cấp `underhand` khi cầu đã ở sân bot, `vy ≤ 0`, `0.05 m < y ≤ 0.6 m` mà không tìm được ứng viên underhand nào (dòng 221-229, `AI_EMERGENCY_MIN_Y = 0.05 m`, `config.ts:677`). (b) Lọc tầm với (`isReachable`, dòng 236-240, `AI_REACH_RADIUS_FACTOR = 0.85`, `config.ts:692`): ứng viên chỉ hợp lệ khi khoảng cách theo trục x giữa tâm hitbox (tính từ điểm đứng đã kẹp bởi `clampBotStandX`) và điểm cầu ≤ 0.85 × bán kính. Khi điểm đứng không bị kẹp thì khoảng cách này bằng 0, nên thực tế chỉ loại ứng viên mà điểm đứng bị kẹp ở lưới (`PLAYER_NET_MARGIN`) hoặc ở biên sau (`PLAYER_BACK_LIMIT`) quá 0.85 × bán kính. (c) Khi không có ứng viên "khả thi" (kịp chạy tới), lấy ứng viên với tới được có `tContact` muộn nhất và `≥ SWING_WINDUP` thay vì bỏ cầu (dòng 283-290). Spec chỉ nói thứ tự ưu tiên và điều kiện khả thi.
  4. **Giao cao hay thấp** (`bot.ts:193`, `AI_SERVE_LOW_PROB` ở `config.ts:704`): xác suất giao thấp `LOW_SERVE` là Dễ 0.30, Thường 0.50, Khó 0.55, còn lại `HIGH_SERVE`. Spec §7.3 và §8 không nói bot chọn kiểu giao thế nào.
  5. **Kích hoạt phản xạ không cần sự kiện `hit`** (`bot.ts:230`): khi cầu đang bay về phía bot (`vx · facing < 0`) hoặc đã ở sân bot mà bot chưa có kế hoạch và không đang chờ đối thủ đánh, bot vẫn bắt đầu phản xạ (ví dụ cầu bắn bằng hook `spawnShuttle` không có sự kiện `hit`). Spec: "Khi đối thủ đánh (sự kiện hit)".
  6. **Tiếp tục về vị trí cơ sở trong lúc phản xạ** (`bot.ts:225, 231, 237`): nếu bot đang về base lúc đối thủ đánh thì trong `reactionMs` vẫn tiếp tục `steerMoveX` về base thay vì đứng yên. Spec: "chờ reactionMs".
- **Phương án đã cân nhắc**: A: giữ các hành vi, ghi nhận ở đây, rồi cập nhật GAME_SPEC §8.2 cho khớp (C bên dưới) / B: bỏ từng hành vi để đúng chữ spec (mất chống rung, P5-U11 và P5-U09 có thể không đạt; bot Dễ/Thường đứng yên suốt phản xạ) / C: chỉ sửa GAME_SPEC §8.2, không đổi code.
- **Quyết định**: Chọn A kèm C. Giữ nguyên code và hằng số; `docs/GAME_SPEC.md` §8.2 đã được cập nhật với sáu ý trên.
- **Hệ quả**: `docs/GAME_SPEC.md` §8.2 (vòng quyết định, chọn ứng viên, di chuyển, nhảy smash, giao cầu); không đổi code hay hằng số. Test liên quan: P5-U03..U07, P5-U09..U11.
- **Người duyệt**: người dùng (trong chat ngày 2026-12-01).

### D-050 — Sửa hai lỗi nghiệm thu Phase 5: seed bot XOR hai lần; bot chiếm P2 ở sân tập MENU — 2026-12-01 — Trạng thái: Đã duyệt

- **Bối cảnh**: Reviewer tìm ra hai lỗi ở `src/client/simHost.ts` (số dòng tính trên `15d62eb`).
  1. **Seed bot bị XOR hai lần.** `simHost.ts:194, 271, 346` truyền `(cfg.seed ^ AI_RNG_SEED_XOR_P2) >>> 0` vào `createBotController` và `bot.reset`, trong khi `bot.ts:58, 288` XOR thêm `seedXor` (= `AI_RNG_SEED_XOR_P2` với P2). Hai lần XOR cùng mặt nạ triệt tiêu nhau, nên RNG của bot là `createRng(cfg.seed)`: cùng chuỗi với RNG bốc thăm người giao đầu (`drawFirstServer`, `src/shared/rules/serve.ts:27`) và RNG nhiễu timing của sim (`rallyState.ts:106`). Hệ quả: khi bot (P2) được bốc giao đầu thì số rút đầu `u1 ≥ 0.5`, nên độ trễ giao đầu `0.8 + 0.7·u1 ≥ 1.15 s`, không phủ [0.8, 1.5) s như GAME_SPEC §7.3. Đo trên 150 seed có `drawFirstServer(s) = 1` (Thường, từ bước AWAIT_SERVE đầu tiên tới lúc bấm nút, trừ wind-up 18 tick): trước sửa nhỏ nhất 1.1500 s, lớn nhất 1.5000 s, trung bình 1.3143 s; test hồi quy đỏ với `expected 1.15 to be less than 1.15`. Sau sửa: nhỏ nhất 0.8000 s, lớn nhất 1.5000 s, trung bình 1.1697 s.
  2. **Bot chiếm P2 ở sân tập MENU.** `simHost.ts:301` chỉ xét `cfg.mode === 'pve'`; `quitToMenu` không đổi `cfg.mode`, nên sau một trận PvE, ở MENU (sân tập tự do, D-025) phím P2 bị bỏ qua. Đã tái hiện trên Chrome. Test hồi quy: sau PvE → tạm dừng → về MENU, giữ `moveX = −1` cho cả hai người chơi 60 tick: P2 đi 0 m (kỳ vọng ≥ 0.5 m), đỏ với `expected 0 to be greater than or equal to 0.5`. Sau sửa P2 đi từ x = 2.6 tới 0.517 (2.08 m), P1 từ −2.6 tới −4.683.
- **Phương án đã cân nhắc**: 1: A: truyền thẳng `cfg.seed`, để bot tự XOR theo người chơi / B: bỏ XOR trong `bot.ts` (đổi hợp đồng của `createBotController`, đụng `botVsBot.test.ts` và `bot.test.ts`). 2: A: bot chỉ chạy khi `mode === 'pve' && phase !== 'MENU'` / B: đặt lại `cfg.mode` khi về MENU (đụng `matchControl` ở `src/shared`, và HUD/menu đọc `mode`).
- **Quyết định**: Chọn A cho cả hai. `simHost.ts` truyền `match.state.cfg.seed`, bỏ import `AI_RNG_SEED_XOR_P2`; điều kiện bot thêm `match.state.phase !== 'MENU'`.
- **Hệ quả**: chuỗi RNG của bot trong client đổi, nên trận PvE với cùng seed sẽ khác trước khi sửa (độ trễ giao, nhiễu phản xạ, chọn cú). `bot.ts`, `bot.test.ts` và `botVsBot.test.ts` không đổi hành vi (hai bên đó đã dùng seed riêng). Test mới `tests/unit/client/simHost.test.ts` (3 test: `P5-U10 hồi quy` ở mức SimHost, sân tập MENU sau PvE, đối chứng P2 bị bỏ qua trong RALLY PvE). `P5-E01` và `P5-E02` vẫn xanh.
- **Người duyệt**: điều phối viên, trong phạm vi nghiệm thu người dùng yêu cầu ngày 2026-12-01.


### D-051 — Bổ sung `getAudioState()` tùy chọn vào `BadmintonTestHooks` — 2026-12-01 — Trạng thái: Đã duyệt

- **Bối cảnh**: Test `P6-E03` cần xác nhận `AudioContext.state === 'running'` sau thao tác bấm nút đầu tiên trên trình duyệt Chromium mà không monkey-patch `window.AudioContext`.
- **Phương án đã cân nhắc**: A: monkey-patch `AudioContext` từ script Playwright / B: thêm phương thức tùy chọn `getAudioState(): AudioContextStatus` vào `BadmintonTestHooks` đọc trực tiếp từ `AudioManager`.
- **Quyết định**: Chọn B. `BadmintonTestHooks` chỉ bật khi `DEV` hoặc `?test=1` (`AGENTS.md §5.8`).
- **Hệ quả**: `src/shared/types.ts` (`AudioContextStatus`, `BadmintonTestHooks.getAudioState`), `src/client/testHooks.ts`, `src/client/appWiring.ts`, `tests/e2e/phase6.spec.ts` (`P6-E03`).
- **Người duyệt**: người dùng (trong chat ngày 2026-12-01).

### D-052 — Giữ thời điểm sự kiện `swing`, dời lịch SFX `swing` 0.05 s ở `AudioManager`; để slow-motion sang Phase 8f — 2026-12-01 — Trạng thái: Đã duyệt

- **Bối cảnh**: (1) `P3-U02` kiểm chứng sự kiện `swing` phát ở đầu `WINDUP`, trong khi `GAME_SPEC §12` yêu cầu SFX `swing` vang lên khi bắt đầu `ACTIVE` (`+0.05 s`). (2) `GAME_SPEC §10.6` ghi slow-motion 0.5× ở điểm quyết định ván là tùy chọn, nhưng thay đổi bước thời gian ở `POINT_END` có thể làm lệch nhịp tick của e2e Phase 4/5, và `ROADMAP.md` xếp slow-motion vào Phase 8f.
- **Phương án đã cân nhắc**: A: giữ nguyên phát `swing` ở đầu `WINDUP` trong `rallySim`, dời lịch phát SFX trong `AudioManager` bằng `delayS = SWING_WINDUP`; hoãn slow-motion sang Phase 8f / B: đổi thời điểm `swing` trong sim (làm gãy `P3-U02`) và thêm slow-motion vào `MatchSim`.
- **Quyết định**: Chọn A.
- **Hệ quả**: `src/client/audio/soundMap.ts` trả `delayS: SWING_WINDUP` cho `swing`; giữ nguyên toàn bộ test Phase 3–5.
- **Người duyệt**: người dùng (trong chat ngày 2026-12-01).

### D-053 — Màn hình giữ chỗ "Chơi online" trên menu chính trước Phase 7 — 2026-12-01 — Trạng thái: Đã duyệt

- **Bối cảnh**: `GAME_SPEC §11` và `P6-E02` yêu cầu điều hướng đầy đủ mọi màn hình từ menu chính (gồm mục Chơi online với Tạo phòng, Nhập mã phòng, Ghép ngẫu nhiên), trong khi backend/mạng online thuộc Phase 7.
- **Phương án đã cân nhắc**: A: thêm nút `menu-online` dẫn tới màn hình `online-screen` hiển thị 3 nút ở trạng thái vô hiệu kèm thông báo mở ở Phase 7 và nút Quay lại / B: bỏ nút `Chơi online` khỏi menu ở Phase 6.
- **Quyết định**: Chọn A.
- **Hệ quả**: `src/client/ui/onlineScreen.ts`, `src/client/ui/menu.ts`, `src/client/ui/matchUi.ts`, `tests/e2e/phase6.spec.ts` (`P6-E02`).
- **Người duyệt**: người dùng (trong chat ngày 2026-12-01).

---

## Chuyển hướng 3D góc nhìn thứ 3 (từ Phase 7) — đã duyệt ngày 2026-12-08

> Nguồn: `docs/DESIGN_CONCEPT.md` §6 "Việc cần quyết khi lập plan" và bản vẽ `docs/thiet-ke-nhan-vat-vat-pham.pdf`. Mỗi mục dưới đây chọn phương án được đề xuất (đã viết vào GAME_SPEC §15 và ROADMAP Phase 7–13). Người dùng duyệt toàn bộ D-054..D-064 trong chat ngày 2026-12-08.

### D-054 — Chuyển sang 3D góc nhìn thứ 3, làm 3D trước online, đánh số lại phase — 2026-12-08 — Trạng thái: Đã duyệt (thay thế D-001)

- **Bối cảnh**: D-001 chốt camera ngang và gameplay 2.5D cho MVP. Bản thiết kế v0.1 chuyển sang camera sau lưng, nhân vật đi 2 chiều, cầu bay 3D, thêm nhân vật thú bông, chỉ số, trang bị, vật phẩm. ROADMAP cũ đặt Phase 7 = online, 3D đầy đủ là mục tùy chọn 8a. Giao thức online (`input`, `snap`) và reconciliation phụ thuộc trục z, thể lực, nhân vật và vật phẩm.
- **Phương án đã cân nhắc**: A: làm online (Phase 7 cũ) trước, 3D sau (phải viết lại giao thức, validate, reconciliation và test P7 khi mở trục z) / B: làm 3D và nội dung thiết kế trước (Phase 7–11), online thành Phase 12 / C: chỉ đổi camera, giữ gameplay 2.5D (không đúng thiết kế: "nhân vật di chuyển 2 chiều, cầu phải bay 3D").
- **Quyết định**: B. Phase 7 mô phỏng 3D (camera ngang), Phase 8 camera sau lưng và điều khiển, Phase 9 nhân vật Minh/Lan, Phase 10 chỉ số/trang bị/cầu, Phase 11 chế độ Vui, Phase 12 online, Phase 13 tùy chọn (8b–8f cũ). Giữ nguyên vật lý cầu, sân, luật tính điểm, AI 3 cấp độ.
- **Hệ quả**: `AGENTS.md` §3 (góc nhìn), §4 (thư mục), §11 (`InputFrame`); `GAME_SPEC.md` §15 mới và ghi chú dẫn ở §1, §5.3, §6, §7.2, §8, §9, §10.4, §10.5, §13.2; `ROADMAP.md` Phase 7–13; test ID online đổi `P7-*` → `P12-*` (chưa có test nào được viết).
- **Người duyệt**: người dùng (trong chat ngày 2026-12-08).

### D-055 — Hai nút đánh (A cao, S sát lưới), bỏ `'power'`, smash chỉ khi nhảy; cập nhật test cũ giữ nguyên ID — 2026-12-08 — Trạng thái: Đã duyệt

- **Bối cảnh**: thiết kế §5 thay `J`/`K`/`L` bằng `A` (đánh cao; bấm khi đang nhảy thành cú đập) và `S` (sát lưới), "không còn phím đập riêng". GAME_SPEC §5.3 có 3 nút, smash đứng được nếu điểm chạm ≥ 2.2 m, `DRIVE` đến từ nút Power.
- **Phương án đã cân nhắc**: A: `SwingButton = 'high' | 'soft'`; (overhead, cao) → SMASH nếu đang nhảy và chạm ≥ 2.2 m, ngược lại CLEAR; (mid, cao) → **DRIVE**; (underhand, cao) → LIFT; cột sát lưới như cột Soft cũ / B: như A nhưng (mid, cao) → LIFT, người chơi không còn DRIVE / C: giữ 3 giá trị trong sim, bàn phím tự đổi A thành `power` khi đang nhảy (giữ test cũ nhưng client phải đoán kiểu vung, trái AGENTS §5).
- **Quyết định**: A (GAME_SPEC §15.3). Bot dùng cùng bảng 2 nút, bảng trọng số mới §15.10, `jumpSmashChance` tăng (Dễ 0.10, Thường 0.40, Khó 0.70) để bù việc bỏ smash đứng.
- **Hệ quả**: test cũ mô tả hành vi đã đổi được cập nhật, **giữ nguyên ID**, không nới tolerance, ghi số đo mới trong PROGRESS. Danh sách dự kiến: `P1-E02` (nhảy bằng `Space`), `P3-U05` (bảng phân loại), `P3-U18` (smash nhảy bằng nút cao), `P3-E01`, `P3-E02` (input `'high'` khi nhảy), `P4-E01` (giao bằng `F`), `P5-U07` (trọng số mới), `P6-E02` (bảng phím trong Hướng dẫn). Kiến trúc sư rà danh sách đầy đủ trong Implementation Plan Phase 7; mọi test khác phải xanh không sửa. Giao thức online bỏ `'power'`.
- **Người duyệt**: người dùng (trong chat ngày 2026-12-08).

### D-056 — Giữ Local 2P: camera ngang bắt buộc, hai bộ phím riêng — 2026-12-08 — Trạng thái: Đã duyệt

- **Bối cảnh**: thiết kế §6.1: bộ phím mới chiếm cả mũi tên lẫn A/S, cần bộ phím thứ hai hoặc bỏ chế độ 2 người 1 bàn phím ở bản 3D. AGENTS §1 nêu Local 2P là một trong ba chế độ (dùng để test và chơi vui); sân tập MENU (D-025) cho cả hai người điều khiển. Camera sau lưng không dùng chung một màn hình cho hai người được.
- **Phương án đã cân nhắc**: A: giữ Local 2P, luôn dùng camera ngang; P1 `WASD` + `Space` nhảy + `F` cao + `G` sát lưới + `Left Shift`; P2 mũi tên + `Numpad 0`/`Right Ctrl` nhảy + `Numpad 1`/`,` cao + `Numpad 2`/`.` sát lưới + `Right Shift` / B: chia đôi màn hình, mỗi người một camera sau lưng (gấp đôi chi phí render, khó đạt 60 FPS) / C: bỏ Local 2P ở bản 3D (mất công cụ test, phải sửa AGENTS §1, các e2e Phase 1, 4 dùng Local).
- **Quyết định**: A (GAME_SPEC §15.11). P1-E01 (`D`) và P1-E03 (`←`) giữ nguyên không sửa.
- **Hệ quả**: `keyboard.ts` có 3 bảng phím (chính, Local P1, Local P2); Hướng dẫn ghi cả hai; lưu ý ghosting bàn phím.
- **Người duyệt**: người dùng (trong chat ngày 2026-12-08).

### D-057 — Giữ camera ngang (phím C); "khóa theo cầu" chỉ là độ ngẩng — 2026-12-08 — Trạng thái: Đã duyệt

- **Bối cảnh**: thiết kế §6.2 hỏi có giữ camera ngang kiểu cũ (phím `C`) không. Thẻ 04 của bản vẽ ghi "điều khiển và khóa theo cầu", nhưng quy tắc camera lại ghi "luôn hướng về lưới, không xoay tự do".
- **Phương án đã cân nhắc**: A: giữ camera ngang làm chế độ `side` (code Phase 6 có sẵn, Local 2P cần, so sánh khi cân bằng); camera sau lưng giữ hướng ngang về lưới, chỉ ngẩng theo độ cao cầu / B: bỏ camera ngang (phải bỏ hoặc chia màn hình Local 2P) / C: camera sau lưng xoay theo cầu (trái quy tắc "luôn thấy sân đối thủ").
- **Quyết định**: A (GAME_SPEC §15.12).
- **Hệ quả**: `camera.ts` hai chế độ, cài đặt lưu camera mặc định, hook `getCameraMode()`.
- **Người duyệt**: người dùng (trong chat ngày 2026-12-08).

### D-058 — Mô hình nhân vật dựng bằng khối hình học Three.js + vật liệu toon — 2026-12-08 — Trạng thái: Đã duyệt

- **Bối cảnh**: thiết kế §6.3: dựng bằng khối hình học trong Three.js (nhanh, giống rig hiện tại) hay làm model GLTF trong Blender. AGENTS §9: tài nguyên phải CC0 hoặc tự tạo. Rig người que Phase 6 (`stickFigure.ts`) là khối hình học có xương và keyframe tự viết, đã có test FK (P6-U02).
- **Phương án đã cân nhắc**: A: khối hình học (sphere, capsule, lathe) + `MeshToonMaterial` 2 tông, `CanvasTexture` cho số áo và tên; dùng lại hệ keyframe và FK / B: GLTF Blender (đẹp hơn, nhưng cần người làm model, thêm bước xuất và nạp, đổi sang `AnimationMixer` hoặc ánh xạ xương, khó test FK trong Node) / C: GLTF CC0 có sẵn (khó tìm đúng gấu/thỏ chibi theo bản vẽ).
- **Quyết định**: A ở Phase 9; giữ tên xương để có thể thay bằng GLTF ở Phase 13f nếu người dùng cung cấp model.
- **Hệ quả**: `client/render/characters/*`; ngân sách ≤ 12 000 tam giác và ≤ 20 mesh mỗi nhân vật (P9-U06).
- **Người duyệt**: người dùng (trong chat ngày 2026-12-08).

### D-059 — Hitbox capsule nằm ngang; tâm overhead theo chiều cao nhân vật — 2026-12-08 — Trạng thái: Đã duyệt

- **Bối cảnh**: hitbox hình cầu bán kính 0.5 m (§5.2) chỉ đủ khi cầu luôn ở z = 0. Ở 3D, cầu lệch ngang khỏi thân là chuyện thường; với camera sau lưng, người chơi khó căn ngang chính xác ±0.5 m. Thiết kế ghi "tay chân ngắn hơn nên phải chỉnh lại vùng chạm" và chiều cao vùng chạm Minh 1.75 m, Lan 1.65 m.
- **Phương án đã cân nhắc**: A: capsule ngang dọc trục vai, nửa chiều dài 0.45 m, bán kính như cũ (tầm với ngang 0.95–1.00 m); tâm overhead × chiều cao / 1.75 / B: giữ hình cầu, tăng bán kính (vùng chạm phình cả theo chiều cao và chiều sâu, làm lệch phân loại kiểu vung và timing) / C: giữ hình cầu 0.5 m (khó chơi).
- **Quyết định**: A (GAME_SPEC §15.8, §15.14).
- **Hệ quả**: `player/hitbox.ts` (khoảng cách đoạn–đoạn), P7-U10, P9-U07; animation cần thuận tay/trái tay theo độ lệch ngang.
- **Người duyệt**: người dùng (trong chat ngày 2026-12-08).

### D-060 — Quy đổi chỉ số tuyến tính quanh chỉ số trung tính 6 — 2026-12-08 — Trạng thái: Đã duyệt

- **Bối cảnh**: thiết kế §6.4: chỉ số (lực, tốc độ, bật nhảy, kiểm soát, thể lực) chưa có trong game, cần quy đổi sang hằng số `config.ts` và cập nhật AI. Toàn bộ test và cân bằng AI Phase 1–6 dựa trên hằng số hiện tại.
- **Phương án đã cân nhắc**: A: tuyến tính quanh `S_REF = 6`: lực × (1 + 0.04·Δ) cho tốc độ smash/drive, tốc độ × (1 + 0.05·Δ) cho tốc độ/gia tốc/giảm tốc, bật nhảy × (1 + 0.04·Δ) cho `JUMP_V0`, kiểm soát × (1 − 0.08·Δ) cho σ nhiễu; chỉ số trung tính trả đúng hằng số cũ / B: `S_REF = 5` (Minh và Lan đều mạnh hơn hằng số đã cân bằng, phải cân bằng lại AI) / C: bảng tra rời rạc 1..10 (nhiều số hơn, khó giải thích).
- **Quyết định**: A (GAME_SPEC §15.15). Hệ số là điểm khởi đầu để cân bằng; P10-U08 yêu cầu bot Thường cầm Minh và cầm Lan thắng nhau trong [30%, 70%].
- **Hệ quả**: `player/stats.ts`, `PlayerParams` trong state; mọi chỗ đọc thẳng hằng số chuyển sang đọc tham số của người chơi; AI dùng tham số của nhân vật nó cầm.
- **Người duyệt**: người dùng (trong chat ngày 2026-12-08).

### D-061 — Chạy nhanh bằng Shift có thể lực — 2026-12-08 — Trạng thái: Đã duyệt

- **Bối cảnh**: thiết kế có phím `Shift` "giữ để tăng tốc chạy" và Băng Đầu Bền Bỉ "giảm mệt khi rally dài, hồi thể lực +20%", nhưng không cho số. Nếu chạy nhanh không tốn gì thì người chơi giữ Shift suốt trận.
- **Phương án đã cân nhắc**: A: tốc độ thường giữ 5.0 m/s (test Phase 1 không đổi), Shift × 1.2, tiêu thể lực 0.25/s, hồi 0.15/s, phải hồi tới 0.2 mới chạy nhanh lại / B: tốc độ thường hạ xuống, Shift mới đạt 5.0 m/s (đổi cảm giác chơi đã nghiệm thu, phải cân bằng lại AI) / C: thể lực giảm cả tốc độ thường khi rally dài (phức tạp, khó đoán cho người mới).
- **Quyết định**: A (GAME_SPEC §15.13), làm ở Phase 8.
- **Hệ quả**: `player/stamina.ts`, thể lực trong state và `snap` online, thanh thể lực trên HUD, bot Thường/Khó biết chạy nhanh.
- **Người duyệt**: người dùng (trong chat ngày 2026-12-08).

### D-062 — Vật phẩm trong trận tự kích hoạt khi nhặt; Đồng Hồ Chậm chỉ làm chậm quả cầu — 2026-12-08 — Trạng thái: Đã duyệt

- **Bối cảnh**: thiết kế liệt kê 4 vật phẩm nhưng không có phím dùng vật phẩm. "Thời gian chậm còn 0,6 lần trong 2 giây để kịp chạy tới cầu": nếu làm chậm cả mô phỏng thì người chơi cũng chậm theo, không kịp hơn. "Khiên Lưới: lần chạm lưới kế tiếp vẫn rơi sang sân đối thủ" cần phản hồi va chạm cụ thể.
- **Phương án đã cân nhắc**: A: tự kích hoạt khi nhặt; Đồng Hồ Chậm nhân dt của quả cầu × 0.6 (người chơi bình thường); Khiên Lưới đặt cầu sang mép lưới phía đối thủ, vận tốc nhỏ hướng sang đối thủ (§15.17) / B: thêm phím dùng vật phẩm (thiết kế không có phím, bàn phím Local 2P đã chật) / C: Đồng Hồ Chậm làm chậm cả trận (không đạt mục đích "kịp chạy tới cầu").
- **Quyết định**: A. Hộp quà dùng RNG có seed riêng; số lượng, thời hạn, bán kính nhặt là đề xuất trong §15.17.
- **Hệ quả**: `items/giftBox.ts`, `items/powerups.ts`, sự kiện vật phẩm, AI nhặt hộp (Thường, Khó), P11-U01..U09.
- **Người duyệt**: người dùng (trong chat ngày 2026-12-08).

### D-063 — Cầu Nhựa Vàng chỉ ở Luyện tập (và Vui); thêm mục Luyện tập dùng sân tập MENU — 2026-12-08 — Trạng thái: Đã duyệt

- **Bối cảnh**: thiết kế: Cầu Nhựa Vàng "dành cho chế độ luyện tập", nhưng game chưa có chế độ Luyện tập; MENU là sân tập tự do không luật (D-025).
- **Phương án đã cân nhắc**: A: thêm nút Luyện tập trên menu: vào sân tập MENU, ẩn menu, có nút tung cầu và chọn loại cầu; Thi đấu luôn Cầu Lông Vũ; Vui cho chọn cả hai / B: chế độ Luyện tập mới có bot và tính điểm (nhiều việc hơn, trùng với PvE Dễ) / C: cho chọn loại cầu ở mọi chế độ (lệch "Thi đấu giữ luật chuẩn").
- **Quyết định**: A (GAME_SPEC §15.18, §15.19), làm ở Phase 10.
- **Hệ quả**: `ShuttleType`, `PhysicsConfig.vt` theo loại cầu, solver và AI dùng VT đang chơi (P10-U05..U07).
- **Người duyệt**: người dùng (trong chat ngày 2026-12-08).

### D-064 — Mở rộng mô phỏng sang 3D: `InputFrame` trục thế giới, solver theo mặt phẳng đứng, giao cầu chéo, không sinh lại fixture — 2026-12-08 — Trạng thái: Đã duyệt

- **Bối cảnh**: thiết kế §6.5: mở rộng vật lý cầu, shot solver và rallyJudge sang 3D, kéo theo sửa test. Hiện `stepShuttle`, va chạm sàn/lưới, `isInBounds(x, z)` và `serviceCourt` đã hỗ trợ z; còn thiếu điều kiện `|z|` của lưới, đích (x, z) cho solver, ô giao chéo, di chuyển và AI 2D. Fixture `shuttle_reference.json` chỉ có case trong mặt z = 0 và không được sửa tay.
- **Phương án đã cân nhắc**: A: `InputFrame` thêm `moveZ` (trục thế giới, bàn phím tự đổi theo camera), `aimSide`, `sprint`; solver giải trong mặt phẳng đứng chứa điểm chạm và đích (lực cản đẳng hướng nên quỹ đạo không rời mặt phẳng đó); kiểm 3D bằng bất biến khi quay các case fixture (P7-U06), không sinh lại fixture; lý do mới `SERVE_WRONG_COURT`; mỗi cú rút 4 số chuẩn (thêm nhiễu ngang) / B: `InputFrame` theo hệ trục của người chơi (tiến/phải): đối xứng hơn nhưng đổi nghĩa `moveX`, phải sửa nhiều test Phase 1, 5 / C: sinh lại fixture với case 3D (cần người dùng yêu cầu chạy `npm run ref:physics` và sửa `tools/shuttle_reference.py`).
- **Quyết định**: A (GAME_SPEC §15.2, §15.5–§15.9). Đích z = 0 và điểm chạm z = 0 phải cho kết quả trùng từng bit với Phase 2–3.
- **Hệ quả**: `types.ts`, `playerSim.ts`, `collision.ts`, `shotSolver.ts`, `timing.ts`, `hitbox.ts`, `rallyJudge.ts`, `serve.ts`, `match/*`, `ai/*`, `testHooks.ts`; chuỗi RNG nhiễu timing đổi (D-013 thành 16 số uniform mỗi cú).
- **Người duyệt**: người dùng (trong chat ngày 2026-12-08).

### D-065 — Vòng báo điểm rơi xuất hiện trong gameplay ngay sau khi cầu qua lưới 0.25 m — 2026-12-09 — Trạng thái: Đã duyệt

- **Bối cảnh**: Vòng `DebugPredictedLandingRing` trước đây chỉ hiện khi bật `?debug=1` / `F3`. Khi chơi bình thường góc nhìn 3D, người chơi yêu cầu vòng tròn dự đoán điểm rơi xuất hiện ngay trong gameplay và báo sớm từ lúc cầu vừa qua lưới một chút.
- **Phương án đã cân nhắc**: A: hiển thị `GameplayLandingIndicator` trong mọi chế độ ngay từ lúc cầu đi quá mặt lưới `LANDING_INDICATOR_NET_PAST_M = 0.25 m` sang nửa sân đích (thu gọn thành `min(0.25, 0.5 · |land.x|)` cho cú bỏ nhỏ cực sát lưới, ẩn với cầu bay cùng sân), màu xanh trung tính `0x38bdf8` không lộ IN/OUT trước khi chạm sàn, đồng thời tạm ẩn vòng trùng của `debugDraw` khi `?debug=1` đang bật để tránh z-fighting / B: giữ ẩn tới khi bật camera sau lưng Phase 8.
- **Quyết định**: Chọn A theo yêu cầu người dùng trong chat ngày 2026-12-09.
- **Hệ quả**: `src/shared/config.ts` (`LANDING_INDICATOR_*`), `src/client/render/landingIndicator.ts`, `debugDraw.ts`, `main.ts`, `tests/unit/client/landingIndicator.test.ts`; giữ nguyên khả năng tương thích với mục `P8-U09` của Phase 8.
- **Người duyệt**: người dùng (yêu cầu trực tiếp trong chat ngày 2026-12-09).

### D-066 — Làm rõ D-065 về vòng báo điểm rơi: chỉ hiện sau khi cầu qua lưới 0.25 m (đồng bộ ROADMAP P8-U09 và GAME_SPEC §15.12) — 2026-12-09 — Trạng thái: Đã duyệt

- **Bối cảnh**: Mục `D-065` giữ rule hiển thị `GameplayLandingIndicator` chỉ sau khi cầu bay qua lưới `LANDING_INDICATOR_NET_PAST_M = 0.25 m` sang nửa sân đích (thu gọn `0.5 · |land.x|` với bỏ nhỏ sát lưới, ẩn với cầu cùng phía), nhưng phần Hệ quả của `D-065` lại ghi "giữ nguyên khả năng tương thích với mục `P8-U09`" trong khi chữ gốc của `ROADMAP.md` (`P8-U09`, việc số 6) và `GAME_SPEC.md` §15.12 ghi "luôn hiện khi cầu bay / `flying`". Không sửa nội dung cũ của `D-065` (theo quy tắc chỉ thêm quyết định mới).
- **Phương án đã cân nhắc**: A: giữ nguyên hành vi đã duyệt ở `D-065` (chỉ hiện sau khi cầu qua lưới 0.25 m sang nửa sân đích; bóng dưới cầu luôn hiện khi cầu bay) và cập nhật chữ `ROADMAP.md` + `GAME_SPEC.md` §15.12 cho khớp / B: hoàn nguyên vòng điểm rơi về "luôn hiện ngay khi `flying`".
- **Quyết định**: Chọn A (theo duyệt của người dùng ngày 2026-12-09 trong đợt nâng cấp sau nghiệm thu Phase 8).
- **Hệ quả**: Cập nhật `docs/ROADMAP.md` (Phase 8 mục tiêu, việc số 6, bảng `P8-U09`), `docs/GAME_SPEC.md` §15.12, và bổ sung assertion ẩn trước khi qua lưới + cầu cùng phía ngay trong `P8-U09` (`tests/unit/client/landingIndicator.test.ts`).
- **Người duyệt**: người dùng (duyệt gói C trong chat ngày 2026-12-09).

### D-067 — `P8-E01` kiểm tra đập nhảy bằng giao cầu cao PvE thay vì hook `tossShuttle` — 2026-12-09 — Trạng thái: Đã duyệt

- **Bối cảnh**: Bảng test Phase 8 trong `ROADMAP.md` ghi `P8-E01` là "tung cầu cao (hook) + `Space` rồi `A` đúng lúc → `hit` SMASH". Tuy nhiên theo `D-025`, các hook sân tập (`tossShuttle`, `spawnShuttle`) chỉ chạy ở phase `MENU` (gọi trong `RALLY` sẽ `console.warn` và bỏ qua), đồng thời camera sau lưng và bộ phím điều khiển chính của Phase 8 chạy trong chế độ `pve`.
- **Phương án đã cân nhắc**: A: giữ nguyên khóa `D-025`; `P8-E01` tạo trận `pve` tất định để P2 thực hiện `HIGH_SERVE` rồi điều khiển P1 bằng phím mũi tên thật, `Space`, và `KeyA` để đánh ra sự kiện `hit` `SMASH` thật / B: mở khóa `tossShuttle` trong `RALLY` của PvE (nới rào `D-025`).
- **Quyết định**: Chọn A (theo duyệt của người dùng ngày 2026-12-09 trong đợt nâng cấp sau nghiệm thu Phase 8).
- **Hệ quả**: Giữ nguyên `D-025`; `tests/e2e/phase8.spec.ts` (`P8-E01`) kiểm tra đầy đủ di chuyển `↑`/`→`, nhảy `Space`, và đập nhảy `KeyA` trên nền trận PvE thực tế.
- **Người duyệt**: người dùng (duyệt gói C trong chat ngày 2026-12-09).

### D-068 — Luồng điều hướng qua màn Chọn nhân vật trước trận PvE/Local và bước click tương ứng trong E2E cũ — 2026-12-10 — Trạng thái: Đã duyệt

- **Bối cảnh**: Phase 9 bổ sung màn **Chọn nhân vật** (`GAME_SPEC §15.19`) giữa Menu chính (`menu-pve` / `menu-local`) và khi trận đấu bắt đầu. 5 test E2E của các phase trước (`P4-E01`, `P5-E01`, `P5-E02`, `P6-E02`, `P7-E02`) trước đây bấm `menu-local` hoặc `menu-pve` và kỳ vọng `HUD` / `MATCH_INTRO` hiện ngay lập tức.
- **Phương án đã cân nhắc**: A: bấm `Chơi với máy` (`menu-pve`) hoặc `2 người 1 máy` (`menu-local`) mở màn `Chọn nhân vật` (`character-select-screen`), bấm `Bắt đầu trận` (`character-select-start`) mới bắt đầu trận; cập nhật 5 test E2E cũ bằng đúng một bước `click('character-select-start')` giữ nguyên toàn bộ ID, assertion và dung sai / B: giữ bấm menu vào thẳng trận và đặt chọn nhân vật ở nút phụ.
- **Quyết định**: Chọn A (đúng trải nghiệm `GAME_SPEC §15.19` và checklist `ROADMAP` Phase 9).
- **Hệ quả**: `src/client/ui/matchUi.ts`, `characterSelectScreen.ts`, cập nhật `tests/e2e/phase4.spec.ts`, `phase5.spec.ts`, `phase6.spec.ts`, `phase7.spec.ts`.
- **Người duyệt**: người dùng (xác nhận phương án A trong chat ngày 2026-12-10).

### D-069 — Mã hex bảng màu áo đấu phụ của Minh và Lan lấy mẫu từ bản thiết kế PDF — 2026-12-10 — Trạng thái: Đã duyệt

- **Bối cảnh**: `GAME_SPEC §15.14` và `docs/thiet-ke-nhan-vat-vat-pham.pdf` (trang 2–3) quy định mỗi nhân vật có 4 màu áo đấu (màu đầu là mặc định), trong đó tài liệu chỉ ghi mã hex của màu chính (`#257DE0` cho Minh, `#F47230` cho Lan), 3 ô màu phụ chỉ có mẫu tròn trên bản vẽ PDF.
- **Phương án đã cân nhắc**: A: lấy mẫu trực tiếp từ các ô màu trên trang 2–3 của `docs/thiet-ke-nhan-vat-vat-pham.pdf` và chốt vào `src/shared/characters.ts`: Minh `['#257DE0', '#2E7D4E', '#14202E', '#FACC15']` (Xanh, Lá, Đen, Vàng; kèm `hudAccentHex: '#94A3B8'` cho áo đen trên nền HUD tối), Lan `['#F47230', '#DB2777', '#7C3AED', '#0F766E']` (Cam, Hồng, Tím, Ngọc) / B: đặt mã màu tùy chọn khác.
- **Quyết định**: Chọn A theo mẫu màu PDF đã trình trong Implementation Plan.
- **Hệ quả**: `src/shared/characters.ts` (`MINH_SPEC.jerseys`, `LAN_SPEC.jerseys`, `hudAccentHex`), `tests/unit/characters.test.ts` (`P9-U01`).
- **Người duyệt**: người dùng (duyệt Implementation Plan Phase 9 trong chat ngày 2026-12-10).

### D-070 — Dung sai chạm cầu của clip `serve` và nguồn màu `earInner` của Minh (nghiệm thu Phase 9, F3, F8) — 2026-12-10 — Trạng thái: Đã duyệt

- **Bối cảnh**: GAME_SPEC §5.2 không cho bán kính hitbox cho kiểu `serve` (tự động chạm cầu), nên test `P9-U03` dùng ngưỡng 0.35 m đặt tay trong file test. Màu lót tai `earInner` của Minh (`#D5A77B`) không có trong spec, PDF hay D-069.
- **Quyết định**: đưa ngưỡng vào `config.ts` là `ANIM_SERVE_REACH_M = 0.35` (giá trị không đổi, test đọc từ config); `#D5A77B` là màu lót tai của Minh do bản dựng chọn (tông giữa lông `#B07A4F` và mõm `#EBCDA6`), chưa có trong bản vẽ. `ANIM_RUN_SPEED_RATIO_MIN = 0.35` cũng chuyển từ `animController.ts` vào `config.ts`. Sửa JSDoc `getCharacterSpec` (không có hành vi mặc định).
- **Hệ quả**: `src/shared/config.ts`, `animController.ts`, `tests/unit/anim/plushKeyframes.test.ts`, `src/shared/characters.ts`. Không đổi hành vi.
- **Người duyệt**: người dùng (duyệt đợt nâng cấp sau nghiệm thu Phase 9, chat 2026-12-10).

### D-071 — AI nhảy smash theo chiều cao nhân vật — 2026-12-10 — Trạng thái: Đã duyệt

- **Bối cảnh**: từ Phase 9 `predictor.ts` tính độ cao điểm chạm khi nhảy là `overheadOffsetY(nhân vật) + AI_JUMP_APEX_HEIGHT_M` (Lan 2.72 m, Minh và nhân vật trung tính 2.85 m). GAME_SPEC §8.2 ghi cứng 2.85 m, D-059 chỉ nói về hitbox.
- **Quyết định**: giữ hành vi (khớp hitbox thật của từng nhân vật), cập nhật GAME_SPEC §8.2.
- **Hệ quả**: `docs/GAME_SPEC.md` §8.2. Không đổi code.
- **Người duyệt**: người dùng (chat 2026-12-10).

### D-072 — Bỏ đổ bóng ở chi tiết nhỏ và đo draw call có tính pass đổ bóng (nghiệm thu Phase 9, F1, F2) — 2026-12-10 — Trạng thái: Đã duyệt

- **Bối cảnh**: `P9-U06` chỉ đếm 63 draw call, bỏ qua pass đổ bóng. Đo thật trên Chrome: 89 call (MENU) và 92–100 (trong trận) khi bật bóng, vượt ngân sách 80 của GAME_SPEC §14. Ngoài ra `resolveEarAnimState` giữ `ears_down` qua `GAME_END`, `MATCH_END` trong khi ROADMAP ghi "đến hết POINT_END".
- **Quyết định**: (1) `measureRigGeometryStats` trả thêm `shadowPassCalls`; `P9-U06` yêu cầu `drawCalls + shadowPassCalls < 80` (cảnh có cả nhóm debug). (2) Tắt `castShadow` ở tai, xương chậu/váy, cẳng tay, giày của hai nhân vật và dây đáy lưới; giữ thân, đầu, cẳng chân, khung vợt, băng lưới, cột. Số call đổ bóng từ 28 xuống 14. (3) `ears_down` chỉ trong `POINT_END` theo ROADMAP; test `P9-U04` đổi cho khớp (GAME_END, MATCH_END → `ears_idle`).
- **Hệ quả**: `geomUtil.ts`, `bear.ts`, `rabbit.ts`, `net.ts`, `stateMachine.ts`, `characterBudget.test.ts`, `plushStateMachine.test.ts`. Bóng của tai, tay, giày không còn trên sân (chỉ ảnh hưởng hình ảnh).
- **Người duyệt**: người dùng (chat 2026-12-10).

### D-073 — Luồng chọn trang bị tuần tự sau Chọn nhân vật (`character-select-next` -> `equipment-start`) và tối ưu preview 3D — 2026-12-10 — Trạng thái: Đã duyệt

- **Bối cảnh**: Phase 10 bổ sung màn **Chọn trang bị** (`GAME_SPEC §15.16`, `ROADMAP` Phase 10 việc số 7) nằm sau màn **Chọn nhân vật** trước khi vào trận PvE hoặc Local 2P. 6 test E2E cũ (`P4-E01`, `P5-E01`, `P5-E02`, `P6-E02`, `P7-E02`, `P9-E01`) trước đó bấm `character-select-start` để vào trận ngay. Ngoài ra, tạo 2 `WebGLRenderer` preview riêng cho 2 màn và tiếp tục render sân nền phía sau modal che phủ làm SwiftShader headless chậm khi mở liên tiếp hai màn.
- **Phương án đã cân nhắc**: A: đổi nút xác nhận ở Chọn nhân vật thành `Tiếp: Chọn trang bị` (`character-select-next`) mở `equipment-screen` rồi bấm `Bắt đầu trận` (`equipment-start`); cập nhật 6 test E2E cũ thêm 1 thao tác click `equipment-start` và giữ nguyên toàn bộ ID, assertion, dung sai; dùng chung một `CharacterPreview` WebGL context giữa hai màn và tạm bỏ qua `arena.renderer.render` khi có modal `MENU` toàn màn che phủ (giữ 1 frame nền đầu) / B: gộp Trang bị vào chung màn Chọn nhân vật.
- **Quyết định**: Chọn A (đúng thiết kế màn Trang bị tách sau Chọn nhân vật của `ROADMAP` Phase 10 và bản vẽ v0.1).
- **Hệ quả**: `src/client/ui/characterSelectView.ts`, `equipmentView.ts`, `equipmentScreen.ts`, `matchUi.ts`, `main.ts`, và 6 file E2E (`phase4.spec.ts`, `phase5.spec.ts`, `phase6.spec.ts`, `phase7.spec.ts`, `phase9.spec.ts`). Không đổi hành vi vật lý hay luật chơi.
- **Người duyệt**: người dùng (duyệt Implementation Plan Phase 10 trong chat 2026-12-10).

### D-074 — Chế độ Luyện tập: phím T tung cầu, camera sau lưng / phím C, ánh xạ 'pve' và chọn loại cầu — 2026-12-11 — Trạng thái: Đã duyệt

- **Bối cảnh**: Phase 10 bổ sung chế độ **Luyện tập** (`ROADMAP` Phase 10, `GAME_SPEC §15.19`, nút `data-testid="menu-practice"`) để người chơi thử cảm giác bay của hai loại cầu và nhân vật/trang bị mà không vào trận đấu tính điểm. Các chi tiết điều khiển và camera của chế độ này (phím `T`, kích hoạt camera sau lưng và phím `C` khi `practiceActive`, ánh xạ điều khiển `'pve'`, tự đặt lại loại cầu khi thoát) chưa được ghi thành mục `D-xxx`.
- **Quyết định**:
  - Chế độ **Luyện tập** (chuẩn hóa tên hiển thị `"Luyện tập"` / `"LUYỆN TẬP"` trên UI theo `GAME_SPEC §15.19`, giữ nguyên `data-testid="menu-practice"` và `practice-*`) chạy trên sandbox `MENU` cùng thanh điều khiển nổi (`src/client/ui/practiceToolbar.ts`).
  - Phím `T` (`KeyT` trong `src/client/appWiring.ts`) hoặc nút `Tung cầu (T)` gọi hành động tung cầu khi `practiceActive && match.phase === 'MENU'`.
  - Khi `practiceActive` là `true`: bật camera sau lưng (`rear`) mặc định và cho phép chuyển đổi camera bằng phím `C` (`canToggleCameraMode`, `effectiveCameraMode`, `toggleCameraMode` trong `src/client/render/chaseCamera.ts`), đồng thời ánh xạ điều khiển bàn phím và camera theo chế độ `'pve'` (`src/client/main.ts`).
  - Cho phép chuyển đổi `'feather'` (Cầu Lông Vũ) và `'plastic'` (Cầu Nhựa Vàng) qua `host.setShuttleType` khi đang ở `Luyện tập`; tự động đặt lại `'feather'` khi rời `Luyện tập` về menu chính hoặc khi bắt đầu chế độ thi đấu (`pve` / `local`).
- **Hệ quả**: `src/client/ui/i18n/vi.ts`, `src/client/ui/practiceToolbar.ts`, `src/client/appWiring.ts`, `src/client/render/chaseCamera.ts`, `src/client/main.ts`, `src/client/simHost.ts`, `docs/GAME_SPEC.md` (§15.19).
- **Người duyệt**: người dùng (chat 2026-12-11).

### D-075 — Vòng đời hiệu ứng Chế độ Vui, lưu luật tách biệt và gộp nan lưới giữ ngân sách < 80 draw call — 2026-12-11 — Trạng thái: Đã duyệt (theo kế hoạch Phase 11)

- **Bối cảnh**:
  1. `GAME_SPEC §15.17` và `ROADMAP` Phase 11 chưa nêu chi tiết việc giữ hay xóa các hiệu ứng còn dư qua ranh giới giữa hai pha cầu (`SERVE_SETUP`) trong cùng một ván, cũng như nơi lưu lựa chọn `ruleset` mà không làm đổi cấu trúc `settingsStore.ts` (`P6-U06`).
  2. Khi dựng đủ trang bị Phase 10 (`2× Lan`) kèm cả 4 hiệu ứng đồ họa Phase 11 (`itemVisuals`: hộp quà, vòng sàn, màn `Khiên Lưới`, 2 vòng `Nam Châm Vợt` `InstancedMesh`) cùng vệt cầu lửa + 3 loại hạt VFX, tổng lệnh vẽ (`drawCalls + shadowPassCalls`) chạm đúng ngưỡng `80` (`67 + 13 = 80`), vi phạm điều kiện `< 80` của `GAME_SPEC §14`.
- **Quyết định**:
  - **Vòng đời hiệu ứng theo pha/ván**: `slowmo` xóa ngay tại `SERVE_SETUP` để không làm chậm lượt giao cầu kế tiếp; `fireball`, `net_shield` và phần thời gian `magnet` còn lại giữ qua các pha trong cùng 1 ván và xóa toàn bộ khi `startNextGame`, `MATCH_INTRO` hoặc về `MENU`.
  - **Lưu bền tách biệt**: tạo `src/client/ui/rulesetStore.ts` (`badminton3d.ruleset.v1`) tách khỏi `GameSettings` (`settingsStore.ts`, giữ nguyên `P6-U06`).
  - **Gộp nan lưới bằng `InstancedMesh`**: chuyển `NET_MESH_RIB_COUNT` (`9` mesh riêng lẻ) trong `src/client/render/net.ts` sang `1` `THREE.InstancedMesh` (`castShadow = false`), giảm `8` draw call trên toàn bộ cảnh để cảnh Vui đầy đủ hiệu ứng đạt `61 + 13 = 74 < 80` call.
  - **Giữ nguyên hằng số §15.17**: chưa sửa các giá trị khởi đầu của 4 vật phẩm; ghi nhận 3 quan sát đo được trong `docs/PROGRESS.md` để người dùng quyết định tinh chỉnh sau khi thử tay.
- **Hệ quả**: `src/shared/items/powerups.ts`, `src/shared/match/matchFlow.ts`, `src/client/ui/rulesetStore.ts`, `src/client/render/net.ts`, `tests/unit/render/characterBudget.test.ts`. Chế độ `competitive` giữ nguyên từng bit (`P4-U15`, `P7-U20` không đổi).
- **Người duyệt**: người dùng (duyệt Implementation Plan Phase 11 trong chat 2026-12-11).

