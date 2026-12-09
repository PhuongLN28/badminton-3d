# PHASE8_UPGRADE_PLAN.md — Kế hoạch nâng cấp Phase 8

> Ngày lập: 2026-12-09. Trạng thái: **Đề xuất, chờ người dùng duyệt.** Chưa sửa code, chưa commit.
> Nguồn: báo cáo nghiệm thu Phase 8 ngày 2026-12-09 (`npm run check`, `npm run test:e2e`, rà soát ID test ROADMAP, rà soát luật kiến trúc AGENTS §5, kiểm tra trên Chrome thật).
> Đây là **đợt sửa sau nghiệm thu**, không thêm tính năng. Tag `phase-8-done` đã push ở `f1b8177` và **không được dời**; mọi bản sửa nằm ở các commit sau tag (như cách xử lý nghiệm thu Phase 5).

## 1. Mục tiêu và phạm vi

**Mục tiêu**: đưa Phase 8 từ "FAIL tại Phase Gate khi chạy lại" về "đạt, tái lập được", và đóng các lỗi Nhỏ đã ghi nhận.

**Trong phạm vi**
- Sửa lỗi hạ tầng e2e làm `P8-E02` hết giờ (gói A).
- Làm chặt các test Phase 8 đang kiểm yếu hơn ROADMAP (gói B).
- Đồng bộ tài liệu với quyết định đã duyệt (gói C).
- Dọn các vi phạm Nhỏ của luật kiến trúc trong code Phase 8 (gói D).
- Ghi các việc chuyển sang Phase 9 và Phase 12 (gói E).

**Ngoài phạm vi**: tính năng mới, đổi cân bằng, đổi hằng số, đổi fixture, tách các file lớn, nhân vật thú bông (Phase 9).

## 2. Căn cứ: kết quả nghiệm thu

| Hạng mục | Kết quả | Số liệu |
|---|---|---|
| `npm run check` | Đạt | 199/199 test, 59 file, 25.5 s; typecheck và lint sạch |
| `npm run build` | Đạt | JS 201.27 kB gzip (747.60 kB raw), CSS 2.56 kB gzip |
| `npm run test:e2e` | **Không đạt** | 24/25, 3.7 phút; `P8-E02` hết giờ 30 s (đo 41.9 s) |
| Chạy lại `phase8.spec.ts` | **Không đạt** | 2/3; `P8-E02` hết giờ lần nữa (34.9 s) |
| Đủ 14 ID Phase 8 (P8-U01..U11, P8-E01..E03) | Đạt | không thiếu, không skip, không `.only` |
| Luật kiến trúc AGENTS §5 | Đạt, có lỗi Nhỏ | không Nghiêm trọng, không Lớn |
| Kiểm tra Chrome thật | Đạt | 60.3 fps; sprint 6.0 m/s; thể lực giảm ~0.25/s, hồi 0.15/s; `C` đổi camera |

PROGRESS ghi e2e 25/25 xanh (`P8-E02` 18.6 s). Không tái lập được hôm nay. `P6-E02` cũng chạy 30.1 s so với giới hạn 30 s.

**Nguyên nhân gốc của `P8-E02` (đã đo, không phải lỗi game)**
- `measureCanvasDiversity` ([tests/e2e/phase8.spec.ts:53-93](../../tests/e2e/phase8.spec.ts)) truyền PNG của canvas vào `page.evaluate` bằng `Array.from(pngBytes)` (dòng 92).
- Trên cùng một trang: PNG 140 KiB mất 22.5–30.3 s bằng mảng số, 0.52–0.55 s bằng chuỗi base64. PNG 58 KiB: 4.7–7.8 s so với 0.30 s.
- Chromium headless dựng bằng WebGL phần mềm, khoảng 9 fps (Chrome thật 60 fps), nên luồng chính bận làm việc truyền mảng chậm hơn nhiều.
- `P8-E02` đo canvas hai lần (dòng 238 và 247). Hai lần cộng lại vượt 30 s.
- Cùng mẫu mã ở [tests/e2e/phase6.spec.ts:70-101](../../tests/e2e/phase6.spec.ts) (`P6-E01`). Hôm nay vẫn qua vì chỉ đo một lần.

## 3. Ràng buộc bắt buộc

- AGENTS §7: không xóa, skip, `.only`, không nới tolerance hay timeout. Chỉ được **thêm** assertion, không bớt.
- Không sửa tay `tests/fixtures/shuttle_reference.json`.
- Không `git push --force`, không viết lại lịch sử đã push, không dời tag `phase-8-done`.
- Chỉ một lần `npm run dev` hoặc `npm run test:e2e` tại một thời điểm (cổng 5173, `strictPort`). Kiểm cổng trống bằng `netstat` trước khi chạy (xem ghi chú tiến trình `vite` mồ côi).
- Chạy vitest, e2e từ thư mục có chữ ổ đĩa **hoa**: `cd "C:/Users/Admin/Documents/PhuongLN/game_cau_long/badminton-3d"`.
- AGENTS §10: không dọn code phase trước nếu không cần. Mục nào thuộc phase trước thì chuyển sang "Đề xuất refactor" (gói E).
- Chỉ commit khi xanh, push ngay sau mỗi commit (AGENTS §13). Mẫu: `P8: <việc>`. Cuối mỗi commit có dòng `Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>`.
- Lệch spec và sửa `GAME_SPEC.md` / `ROADMAP.md` phải được người dùng duyệt (mục 9).

## 4. Các gói việc

### Gói A — Sửa helper đo canvas trong e2e (BLOCKING)

| Mục | Nội dung |
|---|---|
| Vì sao | Phase Gate đòi `npm run test:e2e` xanh. Hiện `P8-E02` đỏ và `P6-E01` có cùng rủi ro. |
| File | `tests/e2e/phase8.spec.ts` (hàm `measureCanvasDiversity`), `tests/e2e/phase6.spec.ts` (khối quanh dòng 70-101) |
| Người làm | Thực thi (Sonnet, worktree). Audit (Haiku) chạy cổng. Reviewer (Opus) soát diff. |

Các bước
1. **Tái hiện trước khi sửa** (AGENTS §7: sửa bug phải thấy đỏ trước): `npx playwright test tests/e2e/phase8.spec.ts -g "P8-E02"`. Kỳ vọng: hết giờ 30 s. Ghi thời gian.
2. Đổi cách truyền dữ liệu, không đổi phép đo:
   - Phía Node: `const pngBase64 = (await page.locator('canvas').screenshot()).toString('base64');`
   - Phía trang: `page.evaluate(async (b64: string) => { const bin = atob(b64); const bytes = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i); ... }, pngBase64)`.
3. Giữ nguyên toàn bộ phần sau: tạo `Blob`, `createImageBitmap`, bước lấy mẫu `i += 32`, công thức `stdDev`, bộ đếm `colorBuckets`, kiểu trả về, và **mọi ngưỡng assertion** ở nơi gọi.
4. Làm tương tự cho `phase6.spec.ts` (`P6-E01`). Sửa tại chỗ để diff nhỏ. Gộp thành helper dùng chung là tùy chọn, ghi vào đề xuất refactor.
5. Soát diff: chỉ được đổi đường truyền. Không dòng `expect(...)` nào thay đổi.

Tiêu chí đạt
- `P8-E02` và `P6-E01` xanh khi chạy riêng, thời gian ghi lại.
- `npm run test:e2e` **25/25 xanh 3 lần liên tiếp**, máy rảnh, cổng 5173 trống trước mỗi lần.
- Không đổi timeout, `retries`, `workers`, ngưỡng.
- Nếu `P8-E02` vẫn sát 30 s sau sửa: **dừng và báo** (AGENTS §12), không tăng timeout.

### Gói B — Làm chặt test Phase 8 (chỉ thêm assertion)

| ID | Hiện trạng | Việc làm | File |
|---|---|---|---|
| P8-U06 | Kỳ vọng tốc độ sprint tính từ config (`PLAYER_MAX_SPEED * SPRINT_SPEED_MULT`), nên đổi config thì test vẫn xanh | Thêm assertion với số 6.0 m/s (±1%) đúng chữ ROADMAP, giữ assertion hiện có | `tests/unit/player/stamina.test.ts:46` |
| P8-U11 | Chỉ có ca "bot Khó có sprint và kịp". Chưa chứng minh không sprint thì trễ. Dùng cú clear 35°, không phải 45° | Thêm **ca đối chứng**: cùng tình huống, `sprint` bị tắt thì bot tới điểm đứng muộn hơn thời điểm cầu rơi. Giữ nguyên ca hiện có | `tests/unit/ai/botSprint.test.ts:75` |
| P8-U03 | Không kiểm hướng rẽ của Q (dấu z) | Thêm: P1 giữ Q → thành phần z của hướng nhìn < 0 (về bên trái, đồng bộ với P8-U04: ↑ + Q cho (0.866, −0.5)); P2 giữ Q → z > 0; E ngược lại | `tests/unit/render/chaseCamera.test.ts:120` |
| P8-U09 | Phủ "vòng ẩn khi cầu chưa qua lưới" chưa được xác nhận | Giao **Tìm kiếm (Haiku)** kiểm `tests/unit/client/landingIndicator.test.ts`. Nếu thiếu thì thêm ca: cầu cùng phía người đánh, chưa qua 0.25 m → ẩn; qua 0.25 m → hiện; tâm trùng `predictUntil` ±1 cm giữ nguyên | `tests/unit/client/landingIndicator.test.ts` |

Tiêu chí đạt: `npm run check` xanh, số test **không giảm** (hiện 199; có thể tăng nếu thêm ca đối chứng). Đột biến kiểm chứng: sửa tạm hằng số hoặc dấu liên quan thì test mới phải đỏ (làm trong worktree, không commit đột biến).

### Gói C — Đồng bộ tài liệu

| Việc | File | Ghi chú |
|---|---|---|
| Thêm quyết định làm rõ D-065: vòng điểm rơi chỉ hiện sau khi cầu qua lưới 0.25 m, khác chữ "luôn hiện khi `flying`" của P8-U09. Nói rõ câu "giữ nguyên khả năng tương thích với P8-U09" trong D-065 chưa chính xác | `docs/DECISIONS.md` (mục **mới** D-066; không sửa D-065 vì luật "không xóa mục cũ") | cần duyệt |
| Cập nhật chữ P8-U09 cho khớp D-065/D-066 | `docs/ROADMAP.md` (bảng test Phase 8, P8-U09) | cần duyệt vì đổi nội dung kỳ vọng |
| Cập nhật mô tả vòng điểm rơi | `docs/GAME_SPEC.md` §15.12 | cần duyệt |
| Ghi lệch của P8-E01: dùng cú giao cao của P2 trong PvE thay cho hook `tossShuttle`, vì hook sân tập chỉ chạy ở MENU (D-025). Hiện chỉ có trong PROGRESS | `docs/DECISIONS.md` (mục **mới** D-067) | cần duyệt |
| Ghi P7-U20 đã đổi 13 lệnh `expect` thành `throw` (tương đương chức năng) vào mục "Test cũ cập nhật" | `docs/PROGRESS.md` | |
| Thêm mục "Nghiệm thu Phase 8 — 2026-12-09" ở **trên** mục Phase 8 (theo mẫu nghiệm thu Phase 5): kết quả cổng, nguyên nhân, bản sửa, hash commit. Không viết lại số liệu cũ của Phase 8 | `docs/PROGRESS.md` | |

### Gói D — Dọn vi phạm Nhỏ của luật kiến trúc (code Phase 8)

Tất cả giữ nguyên hành vi; test hiện có phải xanh không sửa.

| # | Việc | Vị trí | Cách làm |
|---|---|---|---|
| D1 | Dùng `TIME_EPSILON_S` (đơn vị giây) làm epsilon cho thể lực (không thứ nguyên) | `src/shared/player/stamina.ts:55,63,80,110,121`; cùng kiểu ở `src/shared/ai/predictor.ts:114` và `src/shared/ai/bot.ts:389` | Thêm `STAMINA_EPSILON = 1e-9` (không thứ nguyên, comment đơn vị) vào `src/shared/config.ts`; thay 7 chỗ so sánh thể lực. Giá trị bằng nhau nên kết quả giống từng bit. Giữ `TIME_EPSILON_S` ở `bot.ts:169` vì đó là thời gian |
| D2 | Hằng số `1e-9` viết thẳng trong logic AI | `src/shared/ai/bot.ts:56,381` | Thêm `AI_DISTANCE_EPSILON_M = 1e-9` (m) vào `config.ts`. Không dùng `PLAYER_GROUND_EPSILON` vì khác nghĩa (chạm đất) |
| D3 | Vị trí mặc định của camera sau lưng viết cứng `x: -2.6`, trùng `SERVER_X` | `src/client/render/camera.ts:39` | `x: -SERVER_X` (đã có trong `config.ts`) |
| D4 | Thiếu đơn vị trong JSDoc (AGENTS §9) | `src/client/render/chaseCamera.ts:46`, `src/shared/ai/predictor.ts:100` | Bổ sung `@param` kèm đơn vị |
| D5 | Kiểm tra nơi gọi `syncStaminaEl` đã chặn ghi DOM khi giá trị làm tròn không đổi chưa (có `lastStamina0/1` ở dòng 139-140); nếu chưa thì chặn | `src/client/ui/hud.ts:145-155` | Chỉ ghi `style`/`setAttribute` khi `Math.round(clamped*1000)` đổi |
| D6 | (Tùy chọn) `delete` trên đối tượng scratch mỗi khung hình | `src/client/render/playerMesh.ts:108,113` | Đổi sang cờ hoặc `| undefined` rõ ràng. **Chỉ làm nếu không đụng `anim/types.ts` và test P6-U01, P8-U10**; nếu đụng thì chuyển sang gói E |

**Không làm trong đợt này** (chuyển sang gói E): cấp phát mỗi tick ở `src/client/input/keyboard.ts:386` (mẫu của Phase 7). Theo AGENTS §12 phải đo bằng Chrome Performance trước. Hiện FPS 60 và chưa có bằng chứng GC gây giật.

Tiêu chí đạt: `npm run check` xanh, **không test nào bị sửa**; `git diff --stat` cho thấy chỉ các file ở bảng trên. Reviewer xác nhận kết quả sim giống từng bit (P8-U07, P7-U20 giữ nguyên số đo).

### Gói E — Việc chuyển sang phase sau (chỉ ghi vào PROGRESS)

- **Phase 12 (online)**: camera sau lưng đang bám cố định `players[0]` ([src/client/main.ts:180-186, 561-564](../../src/client/main.ts)). Online phải chọn người chơi của mình.
- **Phase 9**: file vượt ngưỡng ~300 dòng đang lớn dần: `config.ts` 1038, `keyframes.ts` 827, `main.ts` 664 dòng. Nên tách trước khi thêm rig thú bông.
- Hằng số `1e-9` còn nằm rải rác ngoài Phase 8: `shotSolver.ts:143-144`, `solverModes.ts:61`, `resolveShot.ts:180` (Phase 7), `keyframes.ts:763` (Phase 6). Gom sau.
- Cấp phát mỗi tick ở `keyboard.ts:386` (xem trên): đề xuất thêm `normalizeInputFrameInto(out, ...)`, làm khi có số đo.
- Gộp hai helper đo canvas của e2e thành một helper dùng chung.

## 5. Ma trận ID test (14 ID Phase 8)

| ID | Trạng thái hiện tại | Thay đổi trong kế hoạch |
|---|---|---|
| P8-U01, U02, U04, U05, U07, U08, U10 | Có, đạt, đúng ROADMAP | Không đổi |
| P8-U03 | Có, thiếu kiểm dấu z của Q/E | Gói B: thêm assertion |
| P8-U06 | Có, tính kỳ vọng từ config | Gói B: thêm số 6.0 ±1% |
| P8-U09 | Có, kiểm theo D-065 (khác chữ ROADMAP) | Gói B: kiểm phủ ca "trước lưới"; gói C: đồng bộ chữ |
| P8-U11 | Có, thiếu ca đối chứng | Gói B: thêm ca đối chứng |
| P8-E01 | Có, đạt, dùng cú giao PvE thay hook | Gói C: ghi D-067 |
| P8-E02 | Có, **đỏ** (hết giờ) | Gói A: sửa đường truyền ảnh |
| P8-E03 | Có, đạt | Không đổi |

## 6. Thứ tự thực hiện và cổng

Theo cổng phát hành trong `CLAUDE.md` §4. Mỗi lần sửa xong thì chạy lại từ Audit.

1. **Chuẩn bị**: `git status -sb` sạch, cổng 5173 trống, tạo worktree thủ công `git worktree add .claude/worktrees/p8-upgrade` (không dùng `isolation: "worktree"` vì lỗi ổ đĩa `c:`/`C:`).
2. **Gói A** → commit `P8: send e2e canvas PNG as base64 instead of a number array` → Audit chạy `npm run check` và `npm run test:e2e` (3 lần) → push.
3. **Gói B** → commit `P8: tighten P8-U03, U06, U09 and U11 assertions` → Audit `npm run check` → push.
4. **Gói D** → commit `P8: use dedicated epsilon and constants in stamina, AI and camera code` → Audit `npm run check` và `npm run build` → push.
5. **Gói C** (sau khi người dùng duyệt mục 9) → commit `docs: clarify D-065 and record P8-E01 deviation` → push.
6. **Reviewer (Opus)** duyệt toàn bộ diff từ `phase-8-done`: không loosening, không đổi fixture, hành vi sim giống từng bit.
7. **Xem thử trình duyệt** (Chrome thật, `/?debug=1`): chạy lại checklist Phase 8 và thêm các mục chưa kiểm (mục 8).
8. **Cập nhật PROGRESS** (mục nghiệm thu) và gói E. Commit, push.
9. **Xác minh**: `git status -sb` không "ahead"; `git ls-remote --tags origin` vẫn thấy `phase-8-done` ở `f1b8177`; xóa worktree.
10. **Dừng** và báo cáo (CLAUDE.md §6). Không tự sang Phase 9.

## 7. Rủi ro

| Rủi ro | Mức | Giảm thiểu |
|---|---|---|
| Sau khi đổi sang base64, `P8-E02` vẫn sát giới hạn vì render 9 fps | Thấp (đo base64 chỉ 0.3–0.55 s mỗi lần) | Đo thời gian từng bước; nếu vẫn sát thì dừng và báo, không tăng timeout |
| Máy bận làm e2e chập chờn trở lại (D-024, D-040) | Trung bình | Chạy khi máy rảnh, một lần một, ghi số đo 3 lần liên tiếp |
| `P3-U20` đỏ thoáng qua khi CPU bị tranh (D-046, đã quyết giữ nguyên) | Thấp | Không chạy tác vụ nặng song song lúc đo cổng |
| Gói D vô tình đổi hành vi (thay hằng số, thể lực) | Thấp | Giá trị hằng số bằng nhau (`1e-9`); P8-U06, U07, U11, P7-U20 phải xanh không sửa; Reviewer soát |
| Test đối chứng của P8-U11 không ổn định giữa các seed | Trung bình | Dùng seed cố định và kịch bản tất định như ca hiện có |
| Sửa ROADMAP/GAME_SPEC khi chưa được duyệt | Cao nếu làm sai thứ tự | Gói C chỉ chạy sau khi người dùng duyệt |

## 8. Phần chưa kiểm ở nghiệm thu, cần làm bằng tay

- Người dùng tự chơi bằng bàn phím thật (nghiệm thu dùng `KeyboardEvent` tổng hợp): đi, `Shift`, `Q`/`E`, `C`, `A`/`S`.
- Vòng điểm rơi **chưa xuất hiện trước khi cầu qua lưới** (chưa kiểm bằng mắt, ngoài unit test).
- Âm thanh và cảm giác đoán điểm rơi khi đón cầu ở camera sau lưng so với camera ngang.
- Đo góc yaw của Q/E trên trình duyệt (nghiệm thu chỉ kiểm bằng mắt; góc đã có unit test P8-U03).
- Ghi chú môi trường: tự động hóa chiếm focus làm trận chuyển "TẠM DỪNG" (D-039). Đây không phải lỗi Phase 8.

## 9. Cần người dùng quyết

1. **Duyệt gói C**: thêm D-066 và D-067, sửa chữ P8-U09 trong ROADMAP và mô tả trong GAME_SPEC §15.12. (Giữ vòng điểm rơi hiện sau khi cầu qua lưới 0.25 m như đã duyệt ở D-065 hay đưa về "luôn hiện khi `flying`" theo chữ ROADMAP?)
2. **Phạm vi gói D**: làm D1–D5 ngay (khuyến nghị) hay chỉ D1–D2. D6 và cấp phát ở `keyboard.ts:386` có chuyển sang đợt đo hiệu năng riêng không (khuyến nghị: có).
3. **Cách xử lý helper e2e**: sửa tại chỗ hai file (khuyến nghị, diff nhỏ) hay gộp helper dùng chung ngay.

## 10. Definition of Done của đợt nâng cấp

- `npm run check` xanh, số test ≥ 199, không test nào bị xóa, skip, `.only` hay nới.
- `npm run test:e2e` 25/25 xanh, **3 lần liên tiếp**, không `console.error`.
- `npm run build` xanh, kích thước bundle không tăng đáng kể (hiện JS 201.27 kB gzip).
- `git diff phase-8-done -- tests/fixtures` rỗng.
- 14 ID Phase 8 đều có test, và các ID ở gói B kiểm đúng như chữ ROADMAP.
- PROGRESS có mục nghiệm thu Phase 8, DECISIONS có D-066 và D-067 (nếu được duyệt).
- Mọi commit đã push, `git status -sb` không còn "ahead", tag `phase-8-done` vẫn ở `f1b8177` trên origin.
