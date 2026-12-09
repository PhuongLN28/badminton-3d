# ROADMAP.md — Lộ trình theo phase, test case và Definition of Done

> Quy ước ID test: `P<phase>-U<nn>` = unit, `P<phase>-I<nn>` = integration, `P<phase>-E<nn>` = e2e (Playwright).
> Mỗi ID phải xuất hiện trong tên một test. Giá trị kỳ vọng vật lý **đọc từ `tests/fixtures/shuttle_reference.json`**, không chép tay.
> Kết thúc mỗi phase: làm đủ **Phase Gate** trong `AGENTS.md` §6 rồi **dừng**.

## Tổng quan

| Phase | Tên | Tương ứng lộ trình MVP gốc | Kết quả chơi được |
|---|---|---|---|
| 0 | Khởi tạo dự án | — | Trang trắng có cảnh 3D, vòng lặp, bộ test chạy |
| 1 | Sân + 2 khối hộp | Bước 1 | Hai hộp chạy tới/lui, nhảy trên sân 3D |
| 2 | Vật lý quả cầu | Bước 2 | Bắn cầu thử, thấy quỹ đạo thật, cầu nảy lại khi chạm hộp |
| 3 | Vung vợt và cú đánh | Bước 3 | Đánh qua lại bằng 3 nút, có smash, drop, net shot |
| 4 | Luật, tính điểm, luồng trận | một phần Bước 5 (đưa lên sớm vì AI và online đều cần) | Chơi hết một trận 2 người 1 máy |
| 5 | AI | Bước 4 | Đấu máy 3 mức độ |
| 6 | Nhân vật, animation, âm thanh, UI | Bước 5 | Trông và nghe như một game thật |
| 7 | Mô phỏng 3D, 2 nút đánh | DESIGN_CONCEPT §1, §5, §6.5 | Đi dọc và ngang sân, đánh chéo sân, giao cầu chéo (camera ngang) |
| 8 | Camera sau lưng, điều khiển mới | DESIGN_CONCEPT §4, §5 | Chơi PvE ở góc nhìn thứ 3, chạy nhanh có thể lực |
| 9 | Nhân vật thú bông Minh và Lan | DESIGN_CONCEPT §2 | Gấu Minh, thỏ Lan có animation riêng, chọn nhân vật và màu áo |
| 10 | Chỉ số, trang bị, hai loại cầu | DESIGN_CONCEPT §2, §3 | Nhân vật khác nhau thật sự, chọn trang bị, Luyện tập với Cầu Nhựa Vàng |
| 11 | Chế độ Vui, vật phẩm trong trận | DESIGN_CONCEPT §3 | Hộp quà, 4 vật phẩm |
| 12 | PvP online (Phase 7 cũ) | — | 2 người chơi qua mạng, bản 3D |
| 13 | Hoàn thiện và mở rộng (tùy chọn, Phase 8 cũ) | — | Cảm ứng, triển khai, nội dung thêm |

> Từ Phase 7 lộ trình theo bản thiết kế 3D góc nhìn thứ 3 (`docs/DESIGN_CONCEPT.md`, D-054, đã duyệt 2026-12-08). Xem mục "Ghi chú chuyển hướng 3D" trước Phase 7.

---

## Phase 0 — Khởi tạo dự án

**Mục tiêu**: bộ khung chạy được, công cụ test sẵn sàng, luật kiến trúc được kiểm tra tự động.

**Việc cần làm**
0. **Kết nối GitHub** (AGENTS.md §13): `git init -b main`, tạo `.gitignore`, `git remote add origin https://github.com/PhuongLN28/badminton-3d.git`.
   Nếu `git ls-remote origin` cho thấy remote đã có commit (README/LICENSE tạo trên GitHub) thì chạy
   `git pull origin main --allow-unrelated-histories --no-edit` trước. Commit đầu tiên là bộ tài liệu kit (`chore: add agent kit docs`), rồi `git push -u origin main`.
1. Vite + TypeScript (vanilla). Cài `three`, `@types/three`, `lil-gui`, `vitest`, `@playwright/test`, `eslint`, `prettier`, `tsx`, `concurrently`. Chạy `npx playwright install chromium`.
2. Tạo cấu trúc thư mục theo `AGENTS.md` §4, `tsconfig` strict, alias `@shared/*` → `src/shared/*`.
3. `src/shared/config.ts` (khung, có hằng số Phase 0–1), `types.ts`, `math/vec3.ts`, `math/rng.ts` (mulberry32).
4. `src/client/loop.ts`: fixed timestep 120 Hz, accumulator, `MAX_FRAME_DELTA = 0.1 s`, `alpha` nội suy. Logic tính số tick là hàm thuần để test được.
5. Cảnh Three.js: nền, mặt phẳng sàn, ánh sáng, camera side view. Xử lý resize.
6. Debug overlay hiện FPS và tick (`?debug=1`, phím `F3`).
7. `src/client/testHooks.ts` (khung): `getState`, `pause`, `resume`, `step`.
8. Scripts `package.json` theo `AGENTS.md` §8. `playwright.config.ts` có `webServer` chạy `npm run dev`.
9. Tạo `docs/PROGRESS.md` và `docs/DECISIONS.md` nếu chưa có (đã có template sẵn).

**Test tự động**

| ID | Kiểm tra | Kỳ vọng |
|---|---|---|
| P0-U01 | Loop: 60 frame, mỗi frame 1/60 s | đúng 120 tick |
| P0-U02 | Loop: 1 frame 0.5 s (tab bị treo) | kẹp còn 0.1 s → đúng 12 tick, không hơn |
| P0-U03 | Loop: alpha nội suy | luôn trong [0, 1) |
| P0-U04 | RNG seed | cùng seed → cùng dãy 1000 số; khác seed → khác; mọi giá trị trong [0, 1) |
| P0-U05 | Kiến trúc | không file nào trong `src/shared` chứa `from 'three'`, `window.`, `document.`, `Math.random`, `Date.now`, `performance.now` |
| P0-U06 | vec3 | add, sub, scale, dot, length, normalize (vector 0 → trả 0, không NaN) |
| P0-E01 | Tải trang | có `<canvas>`, không có `console.error` trong 3 s |
| P0-E02 | `?test=1` | `window.__BADMINTON__` tồn tại, `getState().tick` tăng theo thời gian |

**Kiểm tra trên trình duyệt**
- [ ] Mở `/?debug=1`: thấy sàn, ánh sáng, FPS khoảng 60. Chụp ảnh.
- [ ] Thu nhỏ/phóng to cửa sổ: hình không méo.

**Definition of Done**: `npm run check` và `npm run test:e2e` xanh. PROGRESS.md đã cập nhật. Tag `phase-0-done`.
Code và tag đã có trên GitHub (`git ls-remote --tags origin` thấy `phase-0-done`), `git status -sb` không còn "ahead".
Từ Phase 1 trở đi, "Definition of Done: như trên" cũng bao gồm điều kiện đã push này.

---

## Phase 1 — Sân 3D và hai khối hộp (Bước 1)

**Mục tiêu**: sân đúng kích thước, lưới, 2 người chơi dạng hộp chạy tới/lui và nhảy.

**Việc cần làm**
1. Hằng số sân và người chơi trong `config.ts` (GAME_SPEC §2, §6.1).
2. Vẽ sân: thảm, vạch (đơn + đôi, vạch giao cầu ngắn, vạch giao cầu dài đánh đôi), lưới, 2 cột.
3. `src/shared/player/playerSim.ts`: gia tốc, giảm tốc, tốc độ tối đa, nhảy, trọng lực riêng, giới hạn biên (không qua lưới).
4. `src/client/input/keyboard.ts`: ánh xạ phím P1 / P2 theo `KeyboardEvent.code`, xử lý phím đối nhau, `blur` thả phím. Tạo `InputFrame`.
5. Hai hộp màu (P1 xanh dương bên trái, P2 cam bên phải), nội suy vị trí khi render.
6. Chế độ tạm `local` (chưa có luật): cả hai người điều khiển được.

**Test tự động**

| ID | Kiểm tra | Kỳ vọng |
|---|---|---|
| P1-U01 | Hằng số sân | nửa sân 6.70, nửa rộng sân đơn 2.59, lưới 1.524, vạch giao cầu ngắn 1.98 |
| P1-U02 | Giữ phím tiến 1 s từ đứng yên | vận tốc = 5.0 m/s (±1%). Thời điểm đạt tốc độ tối đa ≈ 0.167 s (±1 tick) |
| P1-U03 | Thả phím khi đang 5 m/s | dừng sau 0.3125 m (±0.03 m) |
| P1-U04 | Nhảy | đỉnh = 0.551 m (±0.01), thời gian bay = 0.525 s (±1 tick). Nhấn nhảy lần 2 khi đang bay: không có tác dụng |
| P1-U05 | Biên | P1 không vượt x > −0.35; P2 không vượt x < 0.35; không lùi quá 8.0 m |
| P1-U06 | Input | trái + phải cùng lúc → `moveX = 0`; sự kiện `blur` → mọi phím thả |
| P1-U07 | Tất định | cùng chuỗi input 600 tick chạy 2 lần → state giống hệt (so sánh hash) |
| P1-U08 | Trên không | gia tốc ngang khi đang bay = 50% gia tốc mặt đất |
| P1-E01 | Nhấn `D` 500 ms | `getState().players[0].x` tăng |
| P1-E02 | Nhấn `W` | có thời điểm `y > 0`, sau đó quay về 0 |
| P1-E03 | P2 nhấn `←` 500 ms | `players[1].x` giảm (tiến về lưới) |

**Kiểm tra trên trình duyệt**
- [ ] Ảnh chụp side view: lưới ở giữa, vạch trắng rõ, P1 trái, P2 phải.
- [ ] Chạy hết cỡ về phía lưới: dừng trước lưới, không xuyên qua.
- [ ] Giữ cả `A` và `D`: đứng yên. Chuyển tab rồi quay lại: không bị kẹt phím.

**Definition of Done**: như Phase 0, tag `phase-1-done`.

---

## Phase 2 — Vật lý quả cầu (Bước 2)

**Mục tiêu**: quả cầu chịu trọng lực + lực cản v², RK4 120 Hz, va chạm sàn/lưới, mũi cầu hướng theo vận tốc. Cầu nảy lại khi chạm hộp người chơi (tạm thời).

**Việc cần làm**
1. `physics/shuttle.ts`: `accel`, `stepShuttle` (RK4, scratch vector), cờ `gravityEnabled`, `dragEnabled` cho test.
2. `physics/collision.ts`: swept test sàn (nội suy điểm chạm) và lưới (GAME_SPEC §4.4). Phát `land`, `netHit`.
3. `physics/orientation.ts`: quaternion mũi cầu, slerp làm mượt (GAME_SPEC §4.5).
4. `physics/flight.ts`: `simulateFlight`, `predictUntil`.
5. Đọc `tests/fixtures/shuttle_reference.json` trong test (import JSON).
6. Mesh quả cầu (nút bần + váy), `SHUTTLE_VISUAL_SCALE`, blob shadow, trail, vòng đánh dấu điểm rơi.
7. Bảng `lil-gui` "Bắn thử": chọn case trong fixture hoặc nhập p0, tốc độ, góc → bắn.
8. **Tạm thời** (cờ `DEBUG_AUTO_RETURN`, sẽ tắt ở Phase 3): cầu đi vào hộp thân người chơi thì bật ngược về phía đối phương với v0 cố định (30 m/s, góc 50°).
9. Hook test `spawnShuttle(p, v)`.

**Test tự động**

| ID | Kiểm tra | Kỳ vọng |
|---|---|---|
| P2-U01 | Case `fall_from_rest` | tại t = 0.5 / 1 / 2 / 3 s: vận tốc và vị trí khớp `samples` (sai số tương đối ≤ 0.5%). Đồng thời khớp công thức `v = VT·tanh(g t/VT)` |
| P2-U02 | Case `horizontal_decay_no_gravity` | khớp `samples`; công thức `v = v0/(1 + v0 t/L)`, `s = L ln(1 + v0 t/L)`, L = 4.714 m |
| P2-U03 | Case `parabola_no_drag` | tầm xa 10.194 m (±1 cm), tỷ lệ xuống/lên ≈ 1.00 (±0.03). Chứng minh bất đối xứng là do lực cản |
| P2-U04 | Case `clear_from_back` | điểm rơi, đỉnh, thời gian bay khớp fixture. **Tỷ lệ quãng xuống/quãng lên < 0.6** (fixture 0.486). **Góc rơi ≥ 80°** (fixture 85°). Vận tốc chạm sàn trong 5% của VT |
| P2-U05 | Tất cả case bay tự do trong fixture (`collideNet: false`) | `t_land`, `land.x`, `apex`, `net_cross.y` trong dung sai của fixture |
| P2-U06 | Case `smash_fast_reference` | tốc độ khi qua lưới < 45% tốc độ đầu (giảm tốc mạnh) |
| P2-U07 | Độ chính xác bộ tích phân | RK4 @120 Hz so với fixture: lệch điểm rơi < 1 cm. Thêm test chứng minh semi-implicit Euler @120 Hz lệch > 20 cm (để không ai "tối ưu" nhầm) |
| P2-U08 | Độc lập timestep | RK4 @60 Hz và @240 Hz cho điểm rơi lệch nhau < 1 cm |
| P2-U09 | Hướng mũi cầu (ORIENT_RATE = 40) | các case clear, smash, drop trong fixture: mọi tick có \|v\| > 3 m/s (sau 0.05 s đầu) thì `dot(nose, v̂) > 0.99`. Đảo chiều vận tốc 180°: sau 0.1 s `dot > 0.98`. \|v\| < 0.05: giữ hướng cũ, không NaN |
| P2-U10 | Case `smash_into_net` với `collideNet: true` | phát `netHit` đúng 1 lần ở độ cao ≈ 1.296 m (±1 cm), cầu rơi xuống phía x < 0 trong [−1.0, 0) (với phản hồi va chạm ở GAME_SPEC §4.4, mô phỏng tham chiếu cho x ≈ −0.78 m) |
| P2-U11 | Chống xuyên lưới | cầu 65 m/s bắn thẳng vào lưới (0.54 m/tick) vẫn phát `netHit` |
| P2-U12 | Case `net_shot` với `collideNet: true` | không có `netHit` (qua lưới 1.60 > 1.524) |
| P2-U13 | Chạm sàn | điểm rơi nội suy lệch < 1 cm so với fixture. Sự kiện `land` phát đúng 1 lần, sau đó `state = 'grounded'` và cầu đứng yên |
| P2-U14 | Chống NaN | v = 0, v = 500 m/s (bị kẹp về 120), p rất lớn: không NaN/Infinity |
| P2-U15 | `GAME_SPEED = 1.2` | cùng điểm rơi (±1 cm), thời gian bay tính bằng tick giảm theo tỷ lệ 1/1.2 (±1 tick) |
| P2-U16 | Tất định | chạy cùng case 2 lần → mọi vị trí giống hệt từng bit |
| P2-U17 | Nảy tạm thời | cầu bay vào hộp P2 → vận tốc đổi sang hướng −x, vẫn đúng 1 lần mỗi lần chạm |
| P2-U18 | Hiệu năng | 10 000 lần `stepShuttle` < 20 ms (Node) |
| P2-E01 | `spawnShuttle` theo case `clear_from_back` | sau `step(360)`: `shuttle.state === 'grounded'`, có đúng 1 sự kiện `land` |
| P2-E02 | Không lỗi console khi bắn 20 quả liên tiếp | 0 `console.error` |

**Kiểm tra trên trình duyệt**
- [ ] Bắn Clear: cầu lao nhanh, chậm dần, **rơi gần như thẳng đứng**. Chấm trail (debug) dày dần về cuối. So sánh với `docs/img/trajectories.png`. Chụp ảnh.
- [ ] Bắn Smash: cầu cắm xuống nhanh. Bắn `smash_into_net`: cầu đập lưới, rơi về phía người đánh.
- [ ] Nhìn gần (debug camera): **nút bần luôn đi trước**, lật nhanh khi đổi hướng.
- [ ] Bóng tròn dưới cầu giúp đoán điểm rơi.
- [ ] Đứng hộp P2 chắn đường cầu: cầu bật lại.

**Definition of Done**: như trên, tag `phase-2-done`. Ghi vào PROGRESS.md bảng so sánh số liệu fixture và kết quả đo.

---

## Phase 3 — Vung vợt và các kiểu đánh (Bước 3)

**Mục tiêu**: 3 nút đánh, hitbox bật 0.2 s, phân loại cú, shot solver, timing, aim. Tắt `DEBUG_AUTO_RETURN`.

**Việc cần làm**
1. `player/swing.ts`: state machine READY → WINDUP → ACTIVE → RECOVERY (GAME_SPEC §5.1).
2. `player/hitbox.ts`: chọn kiểu vung bằng dự đoán độ cao, hitbox swept sphere, chỉ đánh phía sân mình, khóa chạm 2 lần.
3. `shots/shotTypes.ts`: bảng phân loại (§5.3) và bảng thông số (§5.4) đặt trong config.
4. `shots/shotSolver.ts`: 3 chế độ giải + kiểm tra lưới (§5.5).
5. `shots/timing.ts`: chấm PERFECT / GOOD / OK, nhiễu Irwin–Hall (§5.6). Aim (§5.7).
6. Sự kiện `hit` đầy đủ (§5.8). Popup tên cú + km/h + timing.
7. Debug: vẽ hitbox, điểm rơi dự đoán ngay sau mỗi cú.
8. Tạm thời: phím `T` (local) tung cầu từ tay P1 để tập đánh qua lại (sẽ thay bằng giao cầu ở Phase 4).

**Test tự động**

| ID | Kiểm tra | Kỳ vọng |
|---|---|---|
| P3-U01 | Dòng thời gian vung | nhấn ở tick 0 → ACTIVE từ 0.05 s đến 0.25 s, READY lại ở 0.50 s. Nhấn lần 2 giữa chừng: bị bỏ qua |
| P3-U02 | Hitbox | cầu đi qua hitbox overhead trong ACTIVE → đúng 1 `hit`. Ngoài ACTIVE → 0 `hit` |
| P3-U03 | Swept | cầu 60 m/s đi xuyên hitbox giữa 2 tick vẫn được phát hiện |
| P3-U04 | Kiểu vung | độ cao dự đoán 2.5 → overhead; 1.4 → mid; 0.6 → underhand |
| P3-U05 | Bảng phân loại | đủ mọi ô trong GAME_SPEC §5.3, ví dụ: (overhead, Power, chạm 2.6 m) → SMASH; (overhead, Power, chạm 2.0 m) → DRIVE; (underhand, Soft, \|x\| = 1.5) → NET_SHOT; (underhand, Soft, \|x\| = 4) → BLOCK |
| P3-U06 | Solver CLEAR | từ (−5.0, 2.6), đích 6.0 → tốc độ 46.9 (±0.3), mô phỏng lại rơi trong 5 cm quanh đích |
| P3-U07 | Solver DROP | từ (−4.5, 2.6), góc 10°, đích 1.2 → 11.3 m/s (±0.1) |
| P3-U08 | Solver SMASH + lưới | từ (−4.0, 2.7), 60 m/s, yêu cầu đích 3.0 → `adjusted = true`, đích thực tế trong [4.3, 4.5], qua lưới ≥ 1.624 m, rơi trong sân |
| P3-U09 | Solver NET_SHOT (TWO_POINT) | từ (−0.5, 1.2), clearance 0.08, đích 0.5 → góc 67.3° (±0.5), tốc độ 3.46 (±0.05), qua lưới trong [1.584, 1.624] |
| P3-U10 | Solver LOW_SERVE | từ (−2.2, 1.05), clearance 0.10, đích 2.3 → góc 26.1° (±0.5), 9.16 m/s (±0.05), rơi > 1.98 |
| P3-U11 | Solver BLOCK | từ (−3.0, 0.8), clearance 0.20, đích 1.5 → góc 37.8° (±0.5), 9.37 m/s (±0.05) |
| P3-U12 | Timing | chạm tại 0.10 s → PERFECT; 0.03 s hoặc 0.17 s → GOOD; 0.0 s hoặc 0.20 s → OK |
| P3-U13 | Phân phối nhiễu | 2000 mẫu với σ = 0.6: trung bình trong ±0.05, độ lệch chuẩn trong ±10% |
| P3-U14 | PERFECT không có nhiễu | 100 cú PERFECT cùng đầu vào → điểm rơi giống nhau |
| P3-U15 | Chỉ đánh phía mình | cầu ở x = +0.1: P1 không thể đánh |
| P3-U16 | Chống chạm 2 lần | P1 vừa đánh xong, cầu quay lại vùng hitbox P1 (giả lập) → không có `hit` thứ 2 |
| P3-U17 | Aim | giữ về phía lưới khi CLEAR → đích giảm 0.6 m; đích luôn được kẹp trong sân (cách biên 0.2 m) trước khi cộng nhiễu |
| P3-U18 | Smash nhảy | đang bay → tốc độ × 1.08; điểm chạm cao hơn → góc cắm dốc hơn so với đứng |
| P3-U19 | Sự kiện hit | có đủ trường; `speedKmh = \|v0\| × 3.6` |
| P3-U20 | Hiệu năng solver | trung vị 100 lần giải: FIXED_ELEV / FIXED_SPEED < 3 ms, TWO_POINT < 6 ms |
| P3-E01 | Hook: tung cầu vào vùng overhead của P1, đặt input `swing: 'power'` đúng tick | sự kiện `hit` với `shot = 'SMASH'`, cầu rơi bên P2 |
| P3-E02 | Rally tự động bằng hook | P1 và P2 đánh qua lại 6 cú bằng input kịch bản, không lỗi console |

**Kiểm tra trên trình duyệt**
- [ ] Local 2 người: thử đủ 3 nút ở cả 3 độ cao. Popup đúng tên cú.
- [ ] Net shot vừa qua mép lưới rồi rơi ngay. Drop rơi trước vạch giao cầu ngắn. Smash cắm dốc, rất nhanh.
- [ ] Smash từ cuối sân với góc dốc: cú bị đẩy sâu hơn để qua lưới.
- [ ] Đánh sớm/muộn: thỉnh thoảng ra ngoài hoặc vào lưới. Đánh PERFECT: chính xác.
- [ ] Debug: hitbox chuyển xanh trong 0.2 s khi vung. Quay một browser recording ngắn.

**Definition of Done**: như trên, tag `phase-3-done`.

---

## Phase 4 — Luật, tính điểm, luồng trận, HUD

**Mục tiêu**: chơi hết một trận 2 người 1 máy đúng luật.

**Việc cần làm**
1. `rules/rallyJudge.ts` (§7.2), `rules/scoring.ts` (§7.1), `rules/serve.ts` (§7.3, gồm `serviceCourt` cho chế độ 3D).
2. `match/stateMachine.ts` và `match/matchSim.ts`: ghép player, swing, shuttle, rules thành `step(inputs) → events`.
3. Giao cầu thật (thay phím `T` tạm). Vị trí giao/nhận. Khóa nhảy khi giao.
4. HUD: bảng điểm, người giao, popup lý do, popup cú đánh. Menu tối thiểu: "2 người 1 máy", cấu hình điểm (5 / 11 / 21) và số ván.
5. Tạm dừng (`Esc`), tự pause khi ẩn tab.
6. Hook `startMatch`, `forceLanding`.

**Test tự động**

| ID | Kiểm tra | Kỳ vọng |
|---|---|---|
| P4-U01 | Rơi trong sân P2 (x = 3.0) sau cú của P1 | P1 được điểm, lý do IN |
| P4-U02 | Rơi x = 6.8 sau cú của P1 | P2 được điểm, lý do OUT |
| P4-U03 | Vạch tính là trong | x = 6.70 → IN; x = 6.701 → OUT; x = −6.70 → IN |
| P4-U04 | Chạm lưới rồi rơi bên người đánh | người đánh thua, lý do NET |
| P4-U05 | Giao cầu | rơi x = 1.5 → SERVE_SHORT (người giao thua); x = 1.98 → hợp lệ; x = 2.0 → hợp lệ; x = 6.8 → OUT |
| P4-U06 | Độ cao giao | chạm 1.14 m → hợp lệ; 1.16 m → SERVE_TOO_HIGH |
| P4-U07 | Tính điểm rally | người thắng pha cầu +1 và giao tiếp |
| P4-U08 | Kết thúc ván | 21: 20–20 → 21–20 chưa xong, 22–20 xong, 29–29 → 30–29 xong. 11: 10–10 → 12–10 xong, 14–14 → 15–14 xong. 5: 4–4 → 6–4 xong, 6–6 → 7–6 xong |
| P4-U09 | Trận 3 ván | 1–1 → chơi ván 3; 2–0 → hết trận |
| P4-U10 | `serviceCourt` (cho 3D) | điểm người giao chẵn → ô phải; lẻ → ô trái |
| P4-U11 | Máy trạng thái | chuyển không hợp lệ (vd. RALLY → MENU) bị từ chối; POINT_END kéo dài 1.5 s rồi sang SERVE_SETUP |
| P4-U12 | Vị trí giao | người giao ở x = ∓2.6, người nhận ở ±3.0 sau SERVE_SETUP |
| P4-U13 | Lỗi tức thời | REACH_OVER và DOUBLE_HIT (giả lập) kết thúc pha cầu ngay, đúng người thua |
| P4-U14 | Trận ngẫu nhiên dài | input ngẫu nhiên có seed, 20 000 tick: không exception, điểm không giảm, tổng điểm = số pha cầu đã kết thúc |
| P4-U15 | Tất định cấp trận | cùng seed và input → cùng chuỗi sự kiện |
| P4-E01 | Menu → "2 người 1 máy" → P1 nhấn `J` giao cầu | trạng thái chuyển sang RALLY |
| P4-E02 | `forceLanding(3.0)` trong RALLY | HUD (`data-testid="score-p1"`) tăng 1 và hiện popup lý do |
| P4-E03 | `Esc` | tick đứng yên khi pause, chạy lại khi tiếp tục |
| P4-E04 | Chơi nhanh bằng hook đến hết ván 5 điểm | hiện màn kết quả với người thắng đúng |

**Kiểm tra trên trình duyệt**
- [ ] Chơi một ván 5 điểm local. Các popup "CẦU RA NGOÀI", "CHẠM LƯỚI", "GIAO CẦU NGẮN" hiện đúng lúc.
- [ ] Biểu tượng người giao chuyển đúng sau mỗi điểm.
- [ ] Chụp màn hình HUD và màn kết quả.

**Definition of Done**: như trên, tag `phase-4-done`.

---

## Phase 5 — AI đối thủ (Bước 4)

**Mục tiêu**: chế độ đấu máy với 3 mức độ, bot chơi "hợp lý" và không gian lận.

**Việc cần làm**
1. `ai/predictor.ts` (ứng viên điểm đánh, điểm rơi), `ai/bot.ts` (vòng quyết định §8.2, chọn cú §8.3), `ai/difficulty.ts` (§8.4).
2. Bot giao cầu, bỏ cầu ra ngoài, về vị trí cơ sở.
3. Menu "Chơi với máy" → chọn độ khó. Debug vẽ kế hoạch AI.
4. Công cụ `tests/integration/botVsBot.test.ts` chạy các trận bot đấu bot trong Node.

**Test tự động**

| ID | Kiểm tra | Kỳ vọng |
|---|---|---|
| P5-U01 | Độ chính xác dự đoán (nhiễu 0) | 50 cú ngẫu nhiên có seed: điểm đánh dự đoán khớp thực tế trong 2 cm |
| P5-U02 | Chọn ứng viên | cầu Clear cao, bot kịp tới → chọn overhead; không kịp → mid hoặc underhand |
| P5-U03 | Bot Khó di chuyển | Clear tới x = 6.0: bot tới điểm đứng (±0.3 m) trước khi cầu tới |
| P5-U04 | Về vị trí cơ sở | trong 1.2 s sau khi đánh, bot ở trong ±0.5 m quanh x = ±3.4 |
| P5-U05 | Bỏ cầu ra ngoài | cầu dự đoán ra ngoài 0.6 m: bot Khó không vung ≥ 95% trong 100 lần; bot Dễ vẫn vung ≥ 30% |
| P5-U06 | Thời gian phản xạ | bot Dễ không đổi input trong 380 ms sau cú đánh của đối thủ |
| P5-U07 | Phân phối cú | 1000 quyết định trong tình huống "overhead, cách lưới 3 m": tần suất trong ±5% trọng số cấu hình |
| P5-U08 | Không gian lận | bot chỉ trả về `InputFrame`; test kiến trúc: `ai/*` không import hàm ghi state của `playerSim` / `matchSim` |
| P5-U09 | Bot đấu bot | Khó vs Khó, 20 pha cầu: trung bình ≥ 3 cú mỗi pha. Khó vs Dễ, 30 ván 5 điểm: Khó thắng ≥ 80% (timeout test 60 s) |
| P5-U10 | Bot giao cầu | tới lượt bot giao: giao trong vòng 2 s |
| P5-U11 | Không rung lắc | bot đứng chờ: `moveX` không đổi dấu quá 2 lần trong 1 s |
| P5-E01 | PvE Thường, người chơi đứng yên 20 s | bot ghi ≥ 1 điểm, game chạy tiếp không lỗi |
| P5-E02 | Đổi độ khó trong menu | `getState()` cho thấy đúng preset |

**Kiểm tra trên trình duyệt**
- [ ] Chơi với bot Dễ, Thường, Khó (mỗi mức ít nhất 1 ván 5 điểm). Ghi cảm nhận vào PROGRESS.md.
- [ ] Bot không đứng rung, không chạy lố, có smash khi cầu cao gần lưới, biết bỏ cầu ra ngoài (Khó).
- [ ] Bật debug: kế hoạch AI hiển thị hợp lý. Quay browser recording 1 pha cầu dài.

**Definition of Done**: như trên, tag `phase-5-done`. **Đây là bản MVP chơi được đầy đủ offline.**

---

## Phase 6 — Nhân vật, animation, âm thanh, giao diện (Bước 5)

**Mục tiêu**: thay hộp bằng nhân vật có animation, thêm âm thanh, hiệu ứng và UI hoàn chỉnh.

**Việc cần làm**
1. Người que 3D có vợt (GAME_SPEC §10.4), animation state machine (§6.3), crossfade, đồng bộ khung chạm cầu với hitbox.
2. Hoàn thiện cầu, sân, lưới, ánh sáng, bóng đổ. Camera động (§10.5). Hiệu ứng (§10.6).
3. `audio/audioManager.ts`, `audio/synth.ts` (§12), ánh xạ sự kiện → âm thanh, pan stereo, mở khóa audio khi có thao tác đầu tiên.
4. UI đầy đủ (§11): menu, cài đặt (lưu localStorage), hướng dẫn, tạm dừng, kết quả + thống kê.
5. `public/CREDITS.md` nếu có dùng tài nguyên ngoài.

**Test tự động**

| ID | Kiểm tra | Kỳ vọng |
|---|---|---|
| P6-U01 | Ánh xạ animation | đứng yên trên đất → idle; chạy về lưới → run_forward; lùi → run_back; trên không → jump; đang vung overhead → swing_overhead; ... đủ các trạng thái |
| P6-U02 | Khung chạm cầu | thời điểm "vợt chạm" của mỗi animation vung = tâm cửa sổ ACTIVE (±1 tick) |
| P6-U03 | Ánh xạ âm thanh | `hit` SMASH → `hit_smash`; DROP / NET_SHOT / BLOCK / LOW_SERVE → `hit_soft`; còn lại → `hit_normal`; `rallyEnd` → `whistle`; `gameEnd` → `applause`; `netHit` → `net` |
| P6-U04 | Giới hạn squeak | đổi hướng liên tục 2 s ở 5 m/s → tối đa 6 lần `squeak` |
| P6-U05 | Không có AudioContext | `AudioManager` không ném lỗi, chạy im lặng |
| P6-U06 | Cài đặt | lưu và đọc lại từ localStorage; localStorage lỗi → dùng mặc định |
| P6-U07 | i18n | mọi key dùng trong UI đều có trong `vi.ts` (quét mã nguồn) |
| P6-E01 | Ảnh màn hình trận đấu | canvas không trống (độ biến thiên pixel > ngưỡng), 0 `console.error` |
| P6-E02 | Điều hướng mọi màn hình menu bằng chuột và bàn phím | đúng chữ tiếng Việt, nút có `data-testid` |
| P6-E03 | Bấm nút đầu tiên | `AudioContext.state === 'running'` (Chromium) |

**Kiểm tra trên trình duyệt**
- [ ] Animation mượt, vợt chạm cầu đúng lúc nhìn thấy, không trượt chân rõ rệt.
- [ ] Âm thanh: smash nghe "chát" to hơn, drop nghe "bộp" nhẹ, có tiếng giày khi đổi hướng gấp, còi khi hết pha cầu, vỗ tay khi hết ván.
- [ ] Camera theo cầu khi Clear cao, không chóng mặt. Cầu bay khỏi khung: có mũi tên chỉ báo.
- [ ] FPS ≥ 55 ở `?debug=1` trên máy dev. Chụp ảnh menu, trận đấu, kết quả.

**Definition of Done**: như trên, tag `phase-6-done`.

---

## Ghi chú chuyển hướng 3D (từ Phase 7)

> **Trạng thái: ĐÃ DUYỆT** ngày 2026-12-08 (D-054..D-064 trong `docs/DECISIONS.md`).
> Nguồn: `docs/DESIGN_CONCEPT.md` và `docs/thiet-ke-nhan-vat-vat-pham.pdf` (bản phác thảo v0.1). Mọi con số đã chép vào **GAME_SPEC §15**, test đọc số từ đó (và từ `config.ts`), không đọc từ PDF.

- Phase 0–6 giữ nguyên (đã xong, đã tag). Chúng là bản 2.5D nhìn ngang, vẫn là nền của bản 3D.
- Lộ trình mới làm 3D **trước** online, vì giao thức mạng (`snap`, `input`) phụ thuộc trục z, chỉ số nhân vật và vật phẩm. Làm online trước rồi mới mở trục z thì phải viết lại giao thức.
- Đánh số lại: Phase 7 (online cũ) thành **Phase 12**, Phase 8 (tùy chọn cũ) thành **Phase 13**. Mục 8a cũ (3D đầy đủ) được tách ra thành Phase 7 và 8. Test ID của phase cũ chưa làm đổi theo số phase mới.
- **Giữ nguyên** (DESIGN_CONCEPT §1): vật lý cầu (RK4, lực cản v², `shuttle_reference.json`), kích thước sân, luật tính điểm, AI 3 cấp độ.
- **Test của phase đã xong**: phần lớn vẫn chạy không đổi (chỉ số trung tính = hằng số hiện tại, z = 0 trùng từng bit với 2.5D). Các test mô tả hành vi mà thiết kế mới cố ý đổi (bộ phím, bỏ nút Power, bảng phân loại cú) được **cập nhật giữ nguyên ID**, mỗi test ghi rõ trong D-055 và PROGRESS. Không test nào bị xóa, skip hay nới tolerance (AGENTS §7).

---

## Phase 7 — Mô phỏng 3D: di chuyển 2 chiều, cầu bay 3D, 2 nút đánh

**Mục tiêu**: toàn bộ `src/shared` chạy trong không gian 3D: nhân vật đi dọc và ngang sân, cầu bay theo cả trục z, shot solver nhắm đích (x, z), luật có biên dọc sân đơn và ô giao cầu chéo, AI dự đoán và di chuyển 2 chiều. Bộ phím 2 nút đánh. Camera vẫn nhìn ngang (camera sau lưng làm ở Phase 8), nhân vật vẫn là người que.

**Việc cần làm**
1. `types.ts`: mở rộng `InputFrame` thêm `moveZ`, `aimSide`, `sprint` (GAME_SPEC §15.2); `SwingButton` còn `'high' | 'soft' | null` (bỏ `'power'`, D-055). Hàm `normalizeInputFrame` điền mặc định cho trường thiếu.
2. `player/playerSim.ts`: gia tốc/giảm tốc trên vector (x, z), độ lớn vận tốc tối đa không đổi khi đi chéo, biên ngang `PLAYER_SIDE_LIMIT` (§15.4). Cờ `sprint` mới chỉ được đọc, chưa có tác dụng (làm ở Phase 8).
3. `physics/collision.ts`: lưới chỉ chặn khi điểm cắt có `|z| ≤ NET_HALF_SPAN` (= 3.05 m, cột lưới); ngoài cột thì cầu bay qua (§15.5).
4. `shots/shotSolver.ts`: giải trong mặt phẳng đứng chứa điểm chạm và đích (x, z), độ cao qua lưới đo tại điểm quỹ đạo cắt x = 0 (§15.6). `targetDepth` thêm `targetSide`. Solver dùng VT của quả cầu đang chơi (chuẩn bị cho Phase 10).
5. `shots/shotTypes.ts`: bảng phân loại 2 nút (§15.3). Smash chỉ khi bấm **Đánh cao** lúc đang nhảy.
6. `shots/timing.ts`: aim ngang `aimSide` (±1.8 m), kẹp trong sân đơn; nhiễu đích ngang theo bảng timing (§15.7).
7. `player/hitbox.ts`: hitbox thành **capsule nằm ngang** theo trục vai của nhân vật (§15.8), swept test đoạn–đoạn (chỉ `+ - * /`, `Math.sqrt`).
8. `rules/rallyJudge.ts`, `rules/serve.ts`, `match/*`: biên dọc sân đơn trong trận, ô giao cầu chéo theo `serviceCourt(score)` (đã có từ P4-U10), lý do mới `SERVE_WRONG_COURT`, vị trí giao/nhận có z (§15.9).
9. `ai/*`: dự đoán điểm đánh và điểm rơi theo (x, z), điểm đứng 2D, `steerMove` 2D (giữ phanh dự báo và vùng chết của D-049 cho từng trục theo hướng di chuyển), chọn cú theo bảng 2 nút, `aimSmart` theo cả chiều sâu và chiều ngang (§15.10).
10. `client/input/keyboard.ts`: Local 2P và sân tập MENU dùng bảng "Camera ngang / Local 2P" (§15.11); PvE dùng bộ phím chính (mũi tên, `Space`, `A`, `S`) đổi theo màn hình của camera ngang. Phần đổi theo camera sau lưng, `Shift`, `Q`/`E`, `C` làm ở Phase 8.
11. Render: nhân vật, bóng, vòng điểm rơi, trail đặt theo z (hiện đang ghi cứng z = 0 ở nhiều chỗ). Debug vẽ capsule hitbox, ô giao cầu đang hợp lệ.
12. Hook test: `setPlayerPos(player, x, z)` (giữ `setPlayerX` làm bí danh), `forceLanding(x, z = 0)`, `spawnShuttle` nhận p, v có z (đã là Vec3).
13. Cập nhật test cũ theo D-055 (giữ nguyên ID, ghi lý do trong PROGRESS): danh sách dự kiến `P1-E02` (nhảy bằng `Space` thay `W`), `P3-U05` (bảng 2 nút), `P3-U18` (smash nhảy bằng nút cao), `P3-E01`/`P3-E02` (input `swing: 'high'` khi nhảy), `P4-E01` (giao bằng `F`), `P5-U07` (trọng số §15.10), `P6-E02` (bảng phím trong Hướng dẫn). Kiến trúc sư rà lại danh sách đầy đủ khi lập Implementation Plan.

**Test tự động**

| ID | Kiểm tra | Kỳ vọng |
|---|---|---|
| P7-U01 | `InputFrame` mở rộng | mặc định `moveZ = 0`, `aimSide = 0`, `sprint = false`; `normalizeInputFrame` điền đủ trường thiếu, kẹp `moveX`, `moveZ` vào [−1, 1]; bàn phím, bot, hook đều tạo frame đủ trường |
| P7-U02 | Di chuyển chéo | giữ (1, 0) 1 s → \|v\| = 5.0 (±1%, như P1-U02); giữ (1, 1) 1 s → \|v\| = 5.0 (±1%), hướng 45° (±0.5°), không nhanh hơn khi đi chéo |
| P7-U03 | Phanh 2D | thả phím khi đang 5 m/s theo hướng chéo → dừng sau 0.3125 m (±0.03), hướng trượt không đổi |
| P7-U04 | Biên ngang | giữ phím ngang 600 tick → \|z\| dừng đúng ở `PLAYER_SIDE_LIMIT` (3.6 m); biên x giữ như P1-U05 |
| P7-U05 | Lưới 3D | cầu cắt x = 0 ở y = 1.3: tại \|z\| = 3.0 → đúng 1 `netHit`; tại \|z\| = 3.10 → 0 `netHit` (bay ngoài cột) |
| P7-U06 | Bất biến khi quay | 6 case bay tự do của fixture (`clear_from_back`, `smash_jump`, `drop_shot`, `net_shot`, `low_serve`, `drive_flat`) quay quanh trục y qua điểm chạm 15°, 30°, −30° (`collideNet: false`): quãng bay ngang, đỉnh y, `tLand` khớp case gốc (±1 mm, ±1 tick); với góc 0° trùng từng bit kết quả Phase 2 |
| P7-U07 | Solver 3D CLEAR | chạm (−5.0, 2.6, 0), đích (6.0, z 2.0) → rơi trong 5 cm quanh (6.0, 2.0), tốc độ lớn hơn ca thẳng; đích z = 0 → kết quả trùng P3-U06 (46.9 ± 0.3 m/s) |
| P7-U08 | Solver 3D + lưới | SMASH 60 m/s từ (−4.0, 2.7, −1.5), yêu cầu đích (3.0, z 1.5) → `adjusted = true`, độ cao **tại điểm quỹ đạo cắt x = 0** ≥ 1.624 m, rơi trong sân đơn |
| P7-U09 | TWO_POINT chéo | NET_SHOT từ (−0.5, 1.2, 0.8), clearance 0.08, đích (0.5, z −0.8) → qua lưới trong [1.584, 1.624], rơi trong 5 cm quanh đích |
| P7-U10 | Hitbox capsule | cầu bay qua độ cao tâm overhead, lệch ngang 0.90 m so với tâm nhân vật → 1 `hit`; lệch 1.00 m → 0 `hit`; cầu 60 m/s bay chéo xuyên capsule giữa 2 tick vẫn được phát hiện (như P3-U03) |
| P7-U11 | Phân loại 2 nút | đủ mọi ô bảng GAME_SPEC §15.3: (overhead, cao, đang nhảy, chạm 2.6 m) → SMASH; (overhead, cao, đứng, 2.6 m) → CLEAR; (overhead, cao, đang nhảy, 2.1 m) → CLEAR; (mid, cao) → DRIVE; (underhand, cao) → LIFT; (overhead, sát lưới) → DROP; (mid, sát lưới) → BLOCK; (underhand, sát lưới, \|x\| = 1.5) → NET_SHOT; (underhand, sát lưới, \|x\| = 4) → BLOCK; (serve, cao) → HIGH_SERVE; (serve, sát lưới) → LOW_SERVE |
| P7-U12 | Aim ngang | P1 `aimSide = +1` → đích z = +1.8; P2 `aimSide = +1` → z = −1.8 (luôn là bên phải của người đánh khi nhìn về lưới); `aimSide = 0` → z = 0; đích kẹp \|z\| ≤ 2.39 trước khi cộng nhiễu |
| P7-U13 | Nhiễu ngang | 2000 cú OK cùng đầu vào: độ lệch chuẩn đích ngang trong ±10% của 0.60 m; 100 cú PERFECT: điểm rơi giống hệt từng bit |
| P7-U14 | Biên dọc sân đơn | trong RALLY: rơi (3.0, 2.59) → IN; (3.0, 2.591) → OUT; (3.0, −2.60) → OUT, người vừa đánh thua |
| P7-U15 | Giao cầu chéo | P1 giao ở điểm chẵn (ô phải, z > 0): rơi (3.0, −1.0) → hợp lệ; (3.0, 0.0) → hợp lệ (vạch giữa tính trong); (3.0, +0.3) → `SERVE_WRONG_COURT`, người giao thua; điểm lẻ đối xứng; P2 giao đối xứng; luật SERVE_SHORT, OUT của P4-U05 giữ nguyên |
| P7-U16 | Vị trí giao/nhận 3D | sau SERVE_SETUP: người giao ở (∓2.6, z theo ô), người nhận ở ô chéo (±3.0, z) với \|z\| = `SERVER_Z` = 0.8 m; người giao bị kẹp trong ô giao của mình |
| P7-U17 | AI dự đoán 3D (nhiễu 0) | 50 cú ngẫu nhiên có seed, đích có z: điểm đánh dự đoán khớp thực tế theo (x, z) trong 2 cm |
| P7-U18 | AI di chuyển 2D | Clear tới (6.0, z 2.0): bot Khó tới điểm đứng (khoảng cách 2D ≤ 0.3 m) trước khi cầu tới và đánh trả; bot đứng chờ: mỗi trục `moveX`, `moveZ` đổi dấu ≤ 2 lần trong 1 s |
| P7-U19 | Bot đấu bot 3D | Khó vs Khó, 20 pha: trung bình ≥ 3 cú mỗi pha. Khó vs Dễ, 30 ván 5 điểm: Khó thắng ≥ 80% |
| P7-U20 | Tất định và bền 3D | input ngẫu nhiên có seed (có `moveZ`, `aimSide`), 20 000 tick: không exception, tọa độ hữu hạn, bất biến điểm; chạy 2 lần → chuỗi sự kiện giống hệt |
| P7-E01 | Local 2P, camera ngang, bộ phím tạm | P1 giữ `D` 500 ms → x tăng; P1 giữ `S` 500 ms → z tăng (về phía camera); P1 `Space` → có lúc y > 0; P2 giữ `←` → x giảm; 0 `console.error` |
| P7-E02 | Giao cầu và biên dọc | P1 giao bằng `F` → RALLY; `forceLanding(3.0, 2.8)` + `step(1)` → POINT_END, popup "CẦU RA NGOÀI", HUD đúng điểm |
| P7-E03 | Hook 3D | `setPlayerPos(0, −3, 1.2)` ở MENU → `getState().players[0]` có x = −3, z = 1.2; `spawnShuttle` có vz ≠ 0 → cầu rơi đúng điểm `simulateFlight` (±1 cm) |

**Kiểm tra trên trình duyệt**
- [ ] Local 2P camera ngang: đi chéo, đi ngang, đánh đủ 2 nút ở 3 độ cao, smash bằng nút cao khi đang nhảy. Popup đúng tên cú.
- [ ] Aim trái/phải: cầu rơi lệch sang bên tương ứng. Giao cầu chéo đúng ô, giao sai ô hiện "GIAO SAI Ô".
- [ ] Cầu bay ra ngoài biên dọc sân đơn bị xử OUT. Cầu bay ngoài cột lưới không chạm lưới.
- [ ] PvE 3 độ khó: bot đi ngang đón cầu, không rung lắc. Debug: capsule hitbox, kế hoạch AI có z.
- [ ] Chụp ảnh, quay recording một pha cầu có cú chéo sân.

**Definition of Done**: như trên, tag `phase-7-done`.

---

## Phase 8 — Camera sau lưng (góc nhìn thứ 3) và điều khiển mới

**Mục tiêu**: chơi PvE bằng camera sau lưng nhân vật đúng thông số thiết kế, bộ phím chính (mũi tên, Space, A, S, Shift, Q/E, C), chạy nhanh có thể lực, vòng điểm rơi hiện trong gameplay sau khi cầu qua lưới 0.25 m (D-065, D-066). Camera ngang cũ vẫn dùng được bằng phím `C` và là camera bắt buộc của Local 2P.

**Việc cần làm**
1. `client/render/chaseCamera.ts`: hàm thuần `computeChaseCamera(player, facing, yawOffsetDeg, shuttleY, out)` theo GAME_SPEC §15.12 (sau lưng 4.2 m, cao 2.6 m, lệch vai phải 0.4 m, nghiêng xuống 12°, FOV 60°, luôn hướng về lưới, lùi thêm 1.5 m và ngẩng lên khi cầu cao hơn 6 m). Làm mượt (damping), rung 0.08 s khi smash (dùng lại Phase 6).
2. `client/render/camera.ts`: hai chế độ `chase` / `side`, phím `C` đổi chế độ (Local 2P khóa ở `side`); lưu lựa chọn vào cài đặt.
3. `client/input/keyboard.ts`: bộ phím chính (§15.11): mũi tên di chuyển **theo hướng camera** (đổi sang trục thế giới bằng yaw camera hiện tại, kể cả khi đang xoay Q/E), `Space` nhảy, `A` đánh cao, `S` đánh sát lưới, `Shift` chạy nhanh, `Q`/`E` xoay camera ±30° (thả ra tự về giữa). Aim lấy từ mũi tên lúc bấm A/S. Hàm thuần `cameraRelativeToWorld` để test.
4. `player/playerSim.ts` + `player/stamina.ts`: chạy nhanh `SPRINT_SPEED_MULT = 1.2` tiêu thể lực, hồi khi không chạy nhanh, hết thể lực thì về tốc độ thường (§15.13). Thể lực nằm trong state mô phỏng (tất định, AI và online dùng được).
5. AI: bot dùng `sprint` khi thời gian chạy tới điểm đứng không kịp ở tốc độ thường và còn thể lực (Thường, Khó); Dễ không chạy nhanh.
6. Vòng điểm rơi dự đoán hiện trong gameplay (không cần debug) sau khi cầu qua lưới 0.25 m sang nửa sân đích (thu gọn thành `0.5 · |land.x|` với bỏ nhỏ sát lưới; ẩn trước khi qua lưới và với cầu cùng phía, D-065/D-066); bóng dưới cầu luôn hiện khi cầu bay (§15.12). Vòng chỉ là hiển thị, tính bằng `predictUntil` ở client.
7. Animation: thêm `run_side` (chạy ngang, trái/phải), `lunge` (lao bắt cầu, Phase 6 chưa làm). Ánh xạ chạy tới/lùi/ngang theo vận tốc tương đối với hướng mặt. Áp lên người que hiện tại.
8. HUD: thanh thể lực (`data-testid="stamina-p1"`, `stamina-p2`), biểu tượng chế độ camera. Hướng dẫn và `vi.ts` cập nhật bảng phím mới.
9. Mũi tên chỉ báo cầu ngoài khung (Phase 6) hoạt động ở cả hai chế độ camera.

**Test tự động**

| ID | Kiểm tra | Kỳ vọng |
|---|---|---|
| P8-U01 | Vị trí camera sau lưng | P1 đứng (−3, 0, 0), không xoay, cầu thấp → camera (−7.2, 2.6, +0.4), nghiêng xuống 12° (±0.1°), FOV 60°; P2 đứng (3, 0, 0) → (7.2, 2.6, −0.4) (lệch về vai phải của P2) |
| P8-U02 | Cầu cao | cầu y = 7 m → camera lùi thêm 1.5 m (x = −8.7 với P1 ở −3) và điểm nhìn ngẩng lên; cầu xuống dưới 6 m → quay lại; với damping, không bước nhảy vị trí > 0.2 m giữa 2 khung 1/60 s |
| P8-U03 | Xoay Q/E | giữ Q → yaw đích +30° (về bên trái), giữ E → −30°; thả ra → về 0° (sai < 1° sau 0.5 s); camera luôn hướng về phía lưới (thành phần hướng nhìn theo trục x cùng dấu `facing`) |
| P8-U04 | Phím theo camera | P1, yaw 0: ↑ → (moveX, moveZ) = (+1, 0); → → (0, +1); P2: ↑ → (−1, 0); → → (0, −1); P1 giữ Q (yaw +30°): ↑ → (0.866, −0.5) (±0.001); ↑ + → → vector độ dài 1 |
| P8-U05 | Aim từ phím | bấm A khi giữ ↑ → `aim = +1`; giữ ↓ → `aim = −1`; giữ ← → `aimSide = −1`; giữ → → `aimSide = +1`; đúng cho cả P1 và P2 |
| P8-U06 | Chạy nhanh | giữ `sprint` + tiến 1 s → \|v\| = 6.0 m/s (±1%); thể lực giảm `SPRINT_DRAIN_PER_S`/s; thể lực = 0 → \|v\| về 5.0; nhả `sprint` → hồi `STAMINA_REGEN_PER_S`/s; trên không: `sprint` không có tác dụng |
| P8-U07 | Thể lực bền và tất định | thể lực luôn trong [0, 1], không NaN; cùng input 2 lần → giống hệt; P7-U02, P1-U02 vẫn xanh khi không giữ `sprint` |
| P8-U08 | Chế độ camera | `C` đổi `chase` ↔ `side`; Local 2P luôn `side`, phím `C` bị bỏ qua; lựa chọn lưu và đọc lại từ cài đặt |
| P8-U09 | Vòng điểm rơi | khi cầu `flying` chưa qua lưới 0.25 m hoặc bay cùng phía: ẩn; sau khi cầu qua lưới 0.25 m sang nửa sân đích (`flying`): hiện không cần debug, tâm vòng trùng điểm rơi `predictUntil` (±1 cm); cầu `grounded`/`idle`: ẩn (D-065, D-066) |
| P8-U10 | Ánh xạ animation 2D | đứng yên → idle; vận tốc chủ yếu về lưới → run_forward; chủ yếu lùi → run_back; chủ yếu ngang → run_side (trái/phải đúng theo hướng mặt) ; cầu thấp xa tầm với khi vung → lunge; P6-U01 vẫn xanh |
| P8-U11 | Bot chạy nhanh | Clear sâu tới góc xa: bot Khó bật `sprint` khi không kịp và tới điểm đứng trước khi cầu tới; bot Dễ không bao giờ bật `sprint` |
| P8-E01 | PvE điều khiển chính | ↑ 500 ms → P1 x tăng; → 500 ms → P1 z tăng; `Space` → y > 0; trong trận PvE, P2 giao cao rồi P1 `Space` + `A` đúng lúc → `hit` SMASH (không dùng hook tung cầu vì hook sân tập chỉ chạy ở MENU, D-025, D-067); 0 `console.error` |
| P8-E02 | Đổi camera | `C` → hook báo `cameraMode` từ `chase` sang `side` và ngược lại; ảnh canvas không trống ở cả hai chế độ |
| P8-E03 | Chạy nhanh trên HUD | giữ `Shift` + ↑ 1 s → `players[0]` tốc độ > 5.5 m/s, `stamina-p1` giảm |

**Kiểm tra trên trình duyệt**
- [ ] Camera sau lưng luôn thấy sân đối thủ, không chóng mặt, xoay Q/E rồi thả tự về giữa. Cầu Clear cao: camera lùi và ngẩng lên.
- [ ] Ước lượng điểm rơi nhờ vòng tròn và bóng dưới cầu. Ghi cảm nhận độ khó đón cầu so với camera ngang.
- [ ] Shift chạy nhanh, thanh thể lực giảm rồi hồi. `C` đổi camera giữa trận không lỗi.
- [ ] FPS ≥ 55 ở `?debug=1`. Chụp ảnh hai chế độ camera, quay recording một pha cầu ở camera sau lưng.

**Definition of Done**: như trên, tag `phase-8-done`.

---

## Phase 9 — Nhân vật thú bông: gấu Minh và thỏ Lan

**Mục tiêu**: thay người que bằng hai nhân vật chibi theo bản vẽ (GAME_SPEC §15.14), cùng cấu trúc xương với rig hiện tại, vợt gắn `hand_R`, keyframe chỉnh lại cho tay chân ngắn, animation riêng (tai, ăn mừng), màn chọn nhân vật và màu áo.

**Việc cần làm**
1. `src/shared/characters.ts`: định nghĩa `CharacterId = 'minh' | 'lan'`, chiều cao vùng chạm, chỉ số gốc (dùng ở Phase 10), bảng màu, 4 màu áo mỗi nhân vật. Không phụ thuộc Three.
2. `client/render/characters/`: `toonMaterial.ts` (MeshToonMaterial 2 tông, gradient map tự tạo), `bear.ts`, `rabbit.ts` dựng bằng khối hình học Three.js (D-058): đầu to khoảng 2/5 chiều cao, mõm, má hồng, đường chỉ khâu, tai (Lan: tai dài 2 xương, lót hồng, nơ cam; Minh: tai tròn, băng đầu xanh giữa hai tai), áo đấu có số và tên in lưng (`CanvasTexture`), quần short / váy quần xếp ly, đuôi, giày trắng to tròn đế viền màu đội, băng cổ tay (Lan). Vợt: khung `#14202E` (Minh), `#5B2A86` (Lan).
3. Rig: cùng tên xương với `stickFigure.ts` (đầu, thân, 2 tay 2 khớp, 2 chân 2 khớp, `hand_R`) + `ear_L`, `ear_R`. `playerMesh.ts` chọn rig theo nhân vật.
4. `client/anim/keyframes.ts`: bộ keyframe riêng cho tay chân ngắn (theo tỷ lệ từng nhân vật), giữ quy tắc khung vợt chạm cầu trùng tâm ACTIVE. Thêm kênh tai: dựng khi tập trung (RALLY), cụp khi mất điểm, vẫy khi chờ. Ăn mừng riêng: Minh vỗ bụng, Lan vẫy tai.
5. Hitbox theo nhân vật (D-059, đề xuất): tâm hitbox overhead nhân `chiều cao / 1.75` (Lan 2.169 m), mid và underhand giữ nguyên.
6. UI: màn **Chọn nhân vật** (Minh / Lan, xem trước 3D xoay, chọn màu áo) trước trận PvE và Local; bot nhận nhân vật còn lại. Lưu `localStorage`. `MatchConfig.characters`, `MatchConfig.jerseys`.
7. Ánh sáng/đổ bóng hợp với vật liệu toon. Bỏ màu áo cố định P1 xanh / P2 cam của Phase 6, màu theo nhân vật.
8. `public/CREDITS.md`: ghi mô hình tự dựng (không dùng tài nguyên ngoài).

**Test tự động**

| ID | Kiểm tra | Kỳ vọng |
|---|---|---|
| P9-U01 | Cấu hình nhân vật | Minh: cao 1.75 m, chỉ số 8/6/7/5, lông `#B07A4F`, mõm `#EBCDA6`, áo `#257DE0`, quần `#1B2A41`, vợt `#14202E`; Lan: 1.65 m, 6/8/6/8, lông `#F4ECE2`, lót tai `#F6B8C4`, áo `#F47230`, váy `#FFFFFF`, vợt `#5B2A86`; mỗi nhân vật đúng 4 màu áo, màu đầu tiên là màu mặc định |
| P9-U02 | Rig chung | cả hai rig có đủ xương của `stickFigure` (đầu, thân, vai/khuỷu/bàn tay × 2, hông/gối/bàn chân × 2) cùng tên, vợt là con của `hand_R`; có `ear_L`, `ear_R`; chiều cao bounding box khớp chiều cao vùng chạm (±2 cm) |
| P9-U03 | Khung chạm cầu theo nhân vật | mọi clip vung (`swing_overhead`, `swing_mid`, `swing_underhand`, `serve`, `lunge`) của Minh và Lan: khung chạm = tâm ACTIVE (±1 tick), đầu vợt tính bằng FK nằm trong hitbox của nhân vật đó (mở rộng P6-U02) |
| P9-U04 | Trạng thái tai | RALLY hoặc đang vung → `ears_up`; nhân vật vừa thua pha cầu → `ears_down` đến hết POINT_END; còn lại → `ears_idle` (vẫy); hàm thuần, đủ mọi phase |
| P9-U05 | Ăn mừng riêng | thắng điểm: Minh → `celebrate_belly`, Lan → `celebrate_ears`; thua: cả hai `disappointed` |
| P9-U06 | Ngân sách hình học | dựng mesh trong Node (không WebGL): mỗi nhân vật kèm vợt ≤ 12 000 tam giác và ≤ 20 mesh; cả cảnh trận đấu < 80 draw call (GAME_SPEC §14) |
| P9-U07 | Hitbox theo chiều cao | Lan: tâm overhead 2.30 × 1.65 / 1.75 = 2.169 m (±1 mm); Minh: 2.30 m; mid/underhand như nhau; nhân vật trung tính (test cũ) dùng 2.30 m |
| P9-U08 | Chọn nhân vật | `MatchConfig` nhận `characters`, `jerseys`; PvE: bot nhận nhân vật còn lại; lưu và đọc lại từ `localStorage`, dữ liệu hỏng → mặc định (Minh, màu đầu) |
| P9-E01 | Chọn nhân vật vào trận | chọn Lan → vào PvE: `getState().players[0].character === 'lan'`, `players[1].character === 'minh'`; canvas không trống; 0 `console.error` |
| P9-E02 | Màu áo bền | đổi màu áo Minh sang màu thứ 3, `page.reload()` → vẫn được chọn |

**Kiểm tra trên trình duyệt**
- [ ] So với `docs/thiet-ke-nhan-vat-vat-pham.pdf` trang 2, 3: tỷ lệ đầu/thân, màu, số áo, tên in lưng, phụ kiện. Chụp ảnh mặt trước, bên, sau của cả hai trong màn chọn nhân vật.
- [ ] Vợt chạm cầu đúng lúc nhìn thấy ở camera sau lưng và camera ngang; tay chân ngắn không xuyên thân.
- [ ] Tai Lan dựng khi vào pha cầu, cụp khi mất điểm; Minh vỗ bụng khi thắng điểm.
- [ ] FPS ≥ 55, draw call và số tam giác trên debug overlay trong ngân sách.

**Definition of Done**: như trên, tag `phase-9-done`.

---

## Phase 10 — Chỉ số, trang bị, thể lực và hai loại cầu

**Mục tiêu**: chỉ số Lực đập / Tốc độ / Bật nhảy / Kiểm soát (và Thể lực) quy đổi ra hằng số vật lý, 6 món trang bị chọn trước trận, Cầu Nhựa Vàng cho chế độ Luyện tập. AI dùng đúng chỉ số của nhân vật nó cầm.

**Việc cần làm**
1. `src/shared/player/stats.ts`: `PlayerStats`, `resolvePlayerParams(stats, equipment) → PlayerParams` theo công thức GAME_SPEC §15.15. **Chỉ số trung tính** (6/6/6/6, không trang bị) cho ra đúng hằng số hiện tại (test cũ không đổi).
2. Mọi chỗ đang đọc thẳng hằng số (`PLAYER_MAX_SPEED`, `PLAYER_ACCEL`, `JUMP_V0`, tốc độ smash/drive, σ timing, bán kính hitbox, `SWING_WINDUP`, hồi thể lực) chuyển sang đọc `PlayerParams` của từng người chơi. Hằng số gốc vẫn ở `config.ts`.
3. `src/shared/items/equipment.ts`: 6 món (§15.16), ô trang bị: vợt (bắt buộc, mặc định Vợt Gió Nhẹ), giày (tùy chọn), băng đầu (tùy chọn). Vợt hiện trên mô hình (màu khung theo món), giày và băng đầu đổi mô hình.
4. Quả cầu: `ShuttleType = 'feather' | 'plastic'`; `PhysicsConfig.vt` lấy theo loại cầu; solver, `predictUntil`, AI, vòng điểm rơi đều dùng VT của cầu đang chơi. Mesh Cầu Nhựa Vàng.
5. Chế độ **Luyện tập** trên menu: sân tập tự do (MENU sandbox của D-025) ẩn menu, có nút tung cầu, chọn loại cầu; Thi đấu luôn dùng Cầu Lông Vũ (D-063).
6. AI: ước tính thời gian chạy, nhảy smash, ngưỡng smash theo `PlayerParams` của bot.
7. UI: màn **Trang bị** (sau Chọn nhân vật), hiện chỉ số gốc và chỉ số sau trang bị dạng thanh (giống bản vẽ trang 2, 3). Lưu `localStorage`.
8. Hook: `getState().players[i].stats`, `equipment`, `stamina`; `setEquipment(player, eq)` (chỉ ở MENU).

**Test tự động**

| ID | Kiểm tra | Kỳ vọng |
|---|---|---|
| P10-U01 | Chỉ số trung tính | `resolvePlayerParams(6/6/6/6, không trang bị)` trả đúng từng bit các hằng số hiện tại (`PLAYER_MAX_SPEED = 5.0`, `JUMP_V0 = 4.2`, smash 60 m/s, σ timing gốc, bán kính hitbox gốc, `SWING_WINDUP = 0.05`) |
| P10-U02 | Quy đổi chỉ số (không trang bị) | Minh (8/6/7/5): smash 64.8 m/s, tốc độ tối đa 5.0, `JUMP_V0` 4.368 (đỉnh 0.596 m), σ timing × 1.08; Lan (6/8/6/8): smash 60.0, tốc độ 5.5, `JUMP_V0` 4.2 (đỉnh 0.551 m), σ × 0.84 |
| P10-U03 | Trang bị | Vợt Gió Nhẹ: kiểm soát +1; Vợt Sấm Sét: lực +2, `SWING_WINDUP` 0.06 s (ACTIVE vẫn 0.20 s); Vợt Lông Vũ: bán kính hitbox × 1.15, lực −1; Giày Tốc Độ: tốc độ +1; Giày Bật Cao: bật nhảy +1; Băng Đầu Bền Bỉ: hồi thể lực × 1.2. Cộng dồn đúng; chỉ số kẹp trong [1, 10] |
| P10-U04 | Khung chạm khi đổi tốc độ vung | với Vợt Sấm Sét, mọi clip vung của Minh và Lan: khung chạm vẫn = tâm ACTIVE (±1 tick) (animation phát chậm lại đúng tỷ lệ WINDUP) |
| P10-U05 | Cầu Nhựa Vàng | VT = 6.12 m/s; rơi tự do 3 s → vận tốc khớp `VT·tanh(g t / VT)` (±0.5%); solver CLEAR từ (−5.0, 2.6) đích 6.0 với cầu nhựa → mô phỏng lại rơi trong 5 cm quanh đích |
| P10-U06 | Loại cầu theo chế độ | Thi đấu: cấu hình `plastic` bị chuẩn hóa về `feather` (kèm `console.warn`); Luyện tập: chọn được cả hai |
| P10-U07 | AI dùng chỉ số | bot cầm Lan ước tính thời gian chạy với 5.5 m/s, bot cầm Minh với 5.0 m/s; P7-U17 (dự đoán khớp 2 cm) vẫn đạt với cầu nhựa |
| P10-U08 | Cân bằng nhân vật | bot Thường cầm Minh vs bot Thường cầm Lan, trang bị mặc định, 30 ván 5 điểm (đổi bên giữa các ván): tỷ lệ thắng mỗi bên trong [30%, 70%] |
| P10-U09 | Tất định | cùng seed, nhân vật, trang bị và input → cùng chuỗi sự kiện |
| P10-E01 | Màn trang bị | chọn Vợt Sấm Sét cho Minh → `getState().players[0].stats.power === 10`; tải lại trang vẫn giữ |
| P10-E02 | Luyện tập với cầu nhựa | vào Luyện tập, chọn Cầu Nhựa Vàng, tung cầu → `getState().shuttle.type === 'plastic'`; 0 `console.error` |

**Kiểm tra trên trình duyệt**
- [ ] Minh đập nhanh rõ rệt hơn Lan; Lan chạy nhanh hơn, cú nhẹ chính xác hơn. Ghi cảm nhận cân bằng.
- [ ] Từng món trang bị: thấy trên mô hình, chỉ số trên màn trang bị đổi đúng.
- [ ] Cầu Nhựa Vàng bay chậm hơn, dễ đỡ hơn ở Luyện tập.

**Definition of Done**: như trên, tag `phase-10-done`.

---

## Phase 11 — Chế độ Vui và vật phẩm trong trận

**Mục tiêu**: thêm luật chơi `Thi đấu` (giữ luật chuẩn, không vật phẩm) và `Vui` (hộp quà rơi ngẫu nhiên xuống sân, chạy tới nhặt). 4 vật phẩm: Cầu Lửa, Đồng Hồ Chậm, Khiên Lưới, Nam Châm Vợt (GAME_SPEC §15.17).

**Việc cần làm**
1. `MatchConfig.ruleset: 'competitive' | 'fun'` (mặc định `competitive`). Menu chọn Thi đấu / Vui.
2. `src/shared/items/giftBox.ts`: sinh hộp bằng RNG có seed riêng (không dùng chung RNG timing/bot), rơi xuống sân, thời hạn, nhặt khi người chơi tới gần; sự kiện `itemSpawn`, `itemPickup`, `itemUse`, `itemExpire`.
3. `src/shared/items/powerups.ts`: hiệu ứng từng vật phẩm, trạng thái hiệu ứng trong `MatchState` (tất định, server dùng được ở Phase 12).
4. Đồng Hồ Chậm làm chậm **quả cầu** (bước vật lý của cầu nhân 0.6 trong 2 s), người chơi giữ tốc độ thường (D-062). Hình dạng quỹ đạo không đổi (như P2-U15).
5. AI: bot Thường/Khó đi nhặt hộp khi không có kế hoạch đón cầu và tới kịp trước khi hộp hết hạn; Dễ bỏ qua. Bot biết hiệu ứng đang có (thông tin hiện trên HUD) và dùng cho dự đoán (vd. cầu bị làm chậm).
6. Render: hộp quà rơi, biểu tượng vật phẩm trên HUD cạnh tên người chơi, vệt lửa cho Cầu Lửa, vòng màu quanh vợt khi có Nam Châm, khiên mờ trên lưới khi có Khiên Lưới, lọc màu khi Đồng Hồ Chậm chạy.
7. Âm thanh tổng hợp: `item_spawn`, `item_pickup`, `item_use` (ánh xạ thuần, mở rộng P6-U03).
8. Hook: `spawnGiftBox(x, z, item)` (chỉ ở chế độ Vui, trong RALLY), `getState().items`.

**Test tự động**

| ID | Kiểm tra | Kỳ vọng |
|---|---|---|
| P11-U01 | Thi đấu không có vật phẩm | `competitive`, input ngẫu nhiên 20 000 tick: 0 `itemSpawn`; mọi test Phase 0–10 chạy ở `competitive` không đổi |
| P11-U02 | Sinh hộp tất định | `fun`, cùng seed → cùng tick, vị trí, loại hộp; vị trí trong sân đơn, cách lưới ≥ 1.0 m, cách biên ≥ 0.3 m; tối đa 1 hộp trên sân |
| P11-U03 | Nhặt hộp | khoảng cách 2D tâm người chơi–hộp ≤ 0.6 m khi hộp đã chạm sàn → đúng 1 `itemPickup`; không ai nhặt sau 8 s → `itemExpire`; đang giữ cùng loại thì làm mới thời hạn, không cộng dồn |
| P11-U04 | Cầu Lửa | cú SMASH kế tiếp của người giữ: tốc độ × 1.20 (sau mọi hệ số khác); cú không phải smash không tiêu hao; dùng xong mất hiệu ứng |
| P11-U05 | Đồng Hồ Chậm | trong 240 tick, cầu bước với dt × 0.6; người chơi không đổi tốc độ; điểm rơi giống cầu không bị làm chậm (±1 cm); hết 2 s trở lại bình thường |
| P11-U06 | Khiên Lưới | cú của người giữ khiên chạm lưới → cầu vẫn sang và rơi ở sân đối thủ (`x · facing > 0`), phát `netHit` và `itemUse`; khiên mất sau 1 lần; lần chạm lưới sau xử như cũ |
| P11-U07 | Nam Châm Vợt | bán kính hitbox × 1.25 trong 960 tick (8 s) rồi về như cũ; cộng dồn đúng với Vợt Lông Vũ (× 1.15 × 1.25) |
| P11-U08 | Luật và bất biến | `fun`, 20 000 tick: không exception, bất biến điểm, chuỗi sự kiện tất định theo seed |
| P11-U09 | AI nhặt hộp | hộp rơi ở sân bot khi bot đang chờ: bot Khó/Thường tới nhặt trong thời hạn; bot Dễ không đi nhặt; không bot nào bỏ cầu để đi nhặt |
| P11-E01 | Chế độ Vui | `startMatch({ ruleset: 'fun' })`, `spawnGiftBox(−3, 1, 'magnet')`, đưa P1 tới hộp → HUD hiện biểu tượng Nam Châm; 0 `console.error` |
| P11-E02 | Chọn luật trên menu | chọn Vui → `getState().ruleset === 'fun'`; tải lại trang giữ lựa chọn |

**Kiểm tra trên trình duyệt**
- [ ] Chơi 1 ván 5 điểm chế độ Vui với bot Thường: thấy đủ 4 vật phẩm (dùng hook nếu cần), hiệu ứng nhìn và nghe rõ.
- [ ] Chế độ Thi đấu: không có hộp quà.
- [ ] Ghi cảm nhận: vật phẩm có làm trận vui hơn mà không phá cân bằng không.

**Definition of Done**: như trên, tag `phase-11-done`.

---

## Phase 12 — PvP online (Phase 7 cũ, mở rộng cho bản 3D)

**Mục tiêu**: 2 người chơi qua mạng, server có thẩm quyền, chơi mượt với độ trễ ≤ 150 ms, đủ trục z, nhân vật, trang bị và chế độ Vui.

**Việc cần làm**
1. `src/shared/net/protocol.ts`, `validate.ts` (GAME_SPEC §9.2, đã cập nhật cho 3D). Interface `NetTransport` + transport giả lập trong bộ nhớ (cấu hình được độ trễ, jitter, mất gói).
2. Server Colyseus: `MatchRoom` chạy `MatchSim`, nhận input, gửi `snap` 30 Hz và `ev`, mã phòng, ghép ngẫu nhiên, ready, reconnect 20 s, bỏ cuộc. `/health`. Phòng chờ chọn nhân vật, trang bị, luật; server kiểm tra hợp lệ.
3. Client `onlineSession.ts`: prediction + reconciliation (người chơi mình, cả x và z, cả thể lực), interpolation (đối thủ), mô phỏng cầu từ sự kiện `hit` (§9.3). Ping. Camera sau lưng theo người chơi của mình.
4. UI online: Tạo phòng (hiện mã + nút copy), Nhập mã, Ghép ngẫu nhiên, phòng chờ (chọn nhân vật, ready), thông báo mất kết nối.
5. `npm run dev:all`. Ghi hướng dẫn chạy và triển khai vào README.

**Test tự động**

| ID | Kiểm tra | Kỳ vọng |
|---|---|---|
| P12-U01 | Protocol | encode/decode giữ nguyên dữ liệu. Input sai kiểu / ngoài khoảng (vd. `mx = 5`, `mz = NaN`, `sw = 'power'`, `sw = 'hack'`) bị kẹp hoặc bỏ |
| P12-U02 | Thứ tự input | `seq` cũ hơn seq đã xử lý bị bỏ; > 120 input/s bị cắt |
| P12-U03 | Reconciliation | sau khi nhận state server và áp dụng lại input chưa xác nhận: vị trí (x, z) và thể lực client = server mô phỏng cùng input (±1 mm, ±1e-6) |
| P12-U04 | Interpolation | đối thủ được vẽ ở thời điểm (hiện tại − 100 ms); thiếu snapshot thì ngoại suy tối đa 250 ms rồi đứng yên |
| P12-U05 | Mã phòng | 5 ký tự, chỉ trong bảng chữ cho phép, không trùng giữa các phòng đang mở |
| P12-U06 | Phòng chờ | nhân vật, trang bị, luật không hợp lệ (id lạ, Cầu Nhựa ở Thi đấu) bị từ chối, giữ giá trị cũ |
| P12-I01 | Mạng giả lập 80 ms ± 20 ms, mất 2% gói, 30 s chơi kịch bản | sai lệch vị trí người chơi client–server p95 < 5 cm; vị trí cầu p95 < 10 cm; điểm số 2 client giống nhau |
| P12-I02 | Server thật (cổng ngẫu nhiên) + 2 client Node | tạo phòng → mã; vào bằng mã; cả hai ready → bắt đầu; P1 giao → cả hai nhận `ev.hit`; `debug:forceLanding` → cả hai nhận cùng tỷ số |
| P12-I03 | Client thứ 3 vào phòng đủ người | bị từ chối, lỗi `ROOM_FULL` |
| P12-I04 | P2 mất kết nối | phòng PAUSED; vào lại trong 20 s → tiếp tục đúng tỷ số; quá 20 s → P1 thắng do bỏ cuộc |
| P12-I05 | Thẩm quyền server | client gửi message lạ (vd. `setScore`, `pos`, `pickup`) → bị bỏ qua, state server không đổi |
| P12-I06 | Băng thông | đo trong 30 s ở chế độ Vui: < 15 KB/s mỗi client |
| P12-I07 | Vật phẩm online | chế độ Vui: hộp sinh, nhặt, hiệu ứng do server quyết; hai client nhận cùng `itemSpawn`/`itemPickup` |
| P12-E01 | Playwright 2 browser context | A tạo phòng, đọc mã từ UI; B nhập mã; cả hai chọn nhân vật, ready; A giao cầu; sau `forceLanding` cả hai HUD hiện cùng tỷ số |

**Kiểm tra trên trình duyệt**
- [ ] Hai tab cùng máy: tạo phòng, vào phòng, chọn hai nhân vật khác nhau, chơi một ván 5 điểm.
- [ ] DevTools giả lập mạng chậm: người chơi của mình phản hồi tức thì (cả đi ngang), đối thủ và cầu không giật mạnh.
- [ ] Đóng một tab giữa trận rồi mở lại trong 20 s: trận tiếp tục.
- [ ] **Người dùng tự thử**: hai máy khác nhau trong cùng mạng LAN.

**Definition of Done**: như trên, tag `phase-12-done`.

---

## Phase 13 — Hoàn thiện và mở rộng (tùy chọn, làm theo yêu cầu)

Mỗi mục là một phase con riêng (13a, 13b…). Cũng phải có plan, test và Phase Gate.

| Mục | Nội dung | Test chính |
|---|---|---|
| 13a. Cảm ứng | Joystick ảo 2 trục (trái), nút Nhảy, Đánh cao, Đánh sát lưới, Chạy nhanh (phải), layout dọc | e2e với `hasTouch`, giả lập thiết bị di động |
| 13b. Lag compensation | Server tua lại cầu tối đa 150 ms khi xét hitbox | mạng giả lập 150 ms: tỷ lệ đánh trúng ≥ 90% so với 0 ms |
| 13c. Triển khai | Client lên host tĩnh, server lên host Node có WebSocket, biến môi trường, CORS | smoke test với URL thật |
| 13d. Hiệu năng | Kiểm tra theo GAME_SPEC §14 với hai nhân vật thú bông và VFX vật phẩm | đo và ghi kết quả vào PROGRESS.md |
| 13e. Thêm nội dung | Replay pha cầu cuối, slow-motion điểm quyết định (D-052), thêm nhân vật/màu áo, bảng xếp hạng, đánh trái tay | tùy mục |
| 13f. Model GLTF | Thay mô hình dựng bằng khối hình học bằng GLTF làm trong Blender (nếu người dùng cung cấp), giữ tên xương | P9-U02, P9-U03 vẫn xanh |
