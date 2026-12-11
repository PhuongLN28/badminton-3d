# PROGRESS.md — Nhật ký tiến độ

> Agent cập nhật file này **cuối mỗi phase** (bước 7 của Phase Gate). Mục mới nhất đặt lên trên cùng.
> Người dùng đọc file này để biết dự án đang ở đâu.

## Trạng thái hiện tại

| Mục | Giá trị |
|---|---|
| Phase đang làm | — (đã xong Phase 11, chờ duyệt sang Phase 12 — PvP online) |
| Phase đã xong | 11 |
| Tag gần nhất | `phase-11-done` |
| Lệnh chạy thử | `npm install && npm run dev` rồi mở http://localhost:5173/?debug=1 |

## Mục lục phase

| Phase | Trạng thái | Unit/Integration | E2E | Ngày xong |
|---|---|---|---|---|
| 0 Khởi tạo | ✅ | 6/6 | 2/2 | 2026-11-27 |
| 1 Sân + hộp | ✅ | 8/8 | 3/3 | 2026-11-27 |
| 2 Vật lý cầu | ✅ | 18/18 | 2/2 | 2026-11-27 |
| 3 Cú đánh | ✅ | 20/20 | 2/2 (chập chờn khi máy tải nặng, xem nợ) | 2026-11-27 |
| 4 Luật + HUD | ✅ | 15/15 | 4/4 (+1 e2e không ID) | 2026-11-30 |
| 5 AI | ✅ (đã nghiệm thu) | 11/11 (+18 không ID) | 2/2 | 2026-12-01 |
| 6 Đồ họa + âm thanh | ✅ | 7/7 (+5 không ID) | 3/3 | 2026-12-01 |
| 7 Mô phỏng 3D, 2 nút đánh | ✅ | 20/20 | 3/3 | 2026-12-09 |
| 8 Camera sau lưng, điều khiển | ✅ (đã nghiệm thu) | 11/11 (+1 đối chứng P8-U11) | 3/3 | 2026-12-09 |
| 9 Nhân vật Minh, Lan | ✅ | 8/8 | 2/2 | 2026-12-10 |
| 10 Chỉ số, trang bị, cầu | ✅ (đã nâng cấp sau nghiệm thu) | 9/9 (+4 hồi quy/siết test) | 2/2 | 2026-12-11 |
| 11 Chế độ Vui, vật phẩm | ✅ | 9/9 (+5 mở rộng/ngân sách/store) | 2/2 | 2026-12-11 |
| 12 Online (Phase 7 cũ) | ⬜ | – | – | – |

<!-- Ký hiệu: ⬜ chưa làm · 🟨 đang làm · ✅ xong · ⚠️ xong nhưng còn lỗi đã biết -->

---

### Phase 11 — Chế độ Vui và vật phẩm trong trận — 2026-12-11

**Đã làm**
- **Lõi vật phẩm & luật chơi (`WP1–WP2`, `9027136`)**: bổ sung `Ruleset` (`'competitive' | 'fun'`, mặc định `'competitive'`), `ItemId` (`'fireball' | 'slowmo' | 'net_shield' | 'magnet'`), `GiftBoxSnapshot`, `ActiveEffectSnapshot`, các sự kiện `itemSpawn`/`itemPickup`/`itemUse`/`itemExpire` và hook `spawnGiftBox` (`src/shared/types.ts`), toàn bộ hằng số §15.17 trong `src/shared/config.ts`, máy trạng thái hiệu ứng `src/shared/items/powerups.ts` (`slowmo` xả tại `SERVE_SETUP`, các hiệu ứng còn lại giữ trong ván và làm mới không cộng dồn), bộ sinh hộp quà dùng RNG seed riêng `src/shared/items/giftBox.ts` (rơi `1.0 s`, vòng nhặt 2D `0.6 m`, tồn tại `8.0 s`, tối đa 1 hộp), mở rộng `collision.ts`/`shuttle.ts` (`Khiên Lưới`), `resolveShot.ts` (`Cầu Lửa`), tích hợp `matchSim`/Luật `A4` (`Cầu Nhựa Vàng` cho phép trong `'fun'`) và `simHost.ts`.
- **AI nhận thức vật phẩm (`WP3`, `3d8fb33`)**: cập nhật `src/shared/ai/` (`types.ts`, `predictor.ts`, `bot.ts`) giữ nguyên cách ly `P5-U08`: bot Thường/Khó nhặt hộp khi đang chờ (`PICKUP_ITEM`) và không bỏ đón cầu để chạy nhặt hộp; bot Dễ bỏ qua; dự đoán quỹ đạo và kích thước hitbox tính đúng theo `Đồng Hồ Chậm` và `Nam Châm Vợt`.
- **Âm thanh & Hình ảnh 3D tối ưu (`WP4`, `f79b9f7`)**: bổ sung SFX tổng hợp `item_spawn`, `item_pickup`, `item_use` (`soundMap.ts`, `synth.ts`), bộ hiệu ứng 3D `src/client/render/itemVisuals.ts` (hộp quà + vòng sàn + màn chắn `Khiên Lưới` + 2 vòng `InstancedMesh` cho `Nam Châm Vợt`), vệt lửa + hạt than cho `Cầu Lửa` (`trail.ts`, `vfx.ts`), `getRacketHeadWorldPose` (`playerMesh.ts`), và gộp 9 nan lưới dọc trong `net.ts` thành `1` `THREE.InstancedMesh` để tổng draw call cảnh Vui giữ `< 80` (`74` call worst-case).
- **UI, Lưu bền & Test Hooks (`WP5`, `eff0a86`, `4df95e2`)**: tạo `rulesetStore.ts` (`badminton3d.ruleset.v1`), chọn luật `Thi đấu` / `Vui` trên menu (`menu.ts`), thanh HUD badge `"Chế độ Vui"`, chip hiệu ứng hai bên không đè badge trung tâm + viền xanh băng `slowmo-overlay` (`hud.ts`, `hudEffects.ts`, `matchUi.css`), mục hướng dẫn Chế độ Vui (`guideScreen.ts`, `i18n/vi.ts`), nối `testHooks.ts`, `appWiring.ts`, `main.ts`, và E2E `tests/e2e/phase11.spec.ts` (`5e3e10a`).

**Kết quả test Phase 11**

| ID | Kiểm tra | Kết quả | Ghi chú (số đo thực tế) |
|---|---|---|---|
| P11-U01 | Thi đấu tắt vật phẩm (`tests/unit/items/rulesetCompetitive.test.ts`) | ✅ | `competitive` `20 000` tick: `0` item event; từ chối `spawnGiftBox` (`false`); `P4-U15` & `P7-U20` không đổi, xanh 100%; kèm test `rulesetStore` |
| P11-U02 | Sinh hộp tất định (`tests/unit/items/giftBox.test.ts`) | ✅ | Cùng seed → cùng tick/vị trí/loại; mọi hộp trong sân đơn `|x| ∈ [1.0, 6.4]`, `|z| ≤ 2.29`; tối đa 1 hộp đang mở |
| P11-U03 | Nhặt, hết hạn & làm mới (`tests/unit/items/giftBox.test.ts`) | ✅ | Rơi `1.0 s` (120 tick), nhặt trong bán kính `≤ 0.6 m` phát đúng 1 `itemPickup`; hết hạn sau `8.0 s` phát `itemExpire`; nhặt trùng loại chỉ làm mới thời hạn |
| P11-U04 | Cầu Lửa (`tests/unit/items/powerups.test.ts`) | ✅ | `SMASH` kế tiếp nhanh hơn đúng `×1.20` (sau mọi hệ số khác), tiêu hao và phát `itemUse`; cú `CLEAR`/`DROP` không tiêu hao |
| P11-U05 | Đồng Hồ Chậm (`tests/unit/items/powerups.test.ts`) | ✅ | `240` tick (`2.0 s`) cầu chạy `dt × 0.6`, người chơi giữ nguyên tốc độ; điểm rơi khớp bay thường trong `≤ 1 cm`; hết `240` tick về `1×` |
| P11-U06 | Khiên Lưới (`tests/unit/items/powerups.test.ts`) | ✅ | Chạm lưới bên giữ khiên: phát `netHit` + `itemUse`, cầu sang sân đối thủ (`x · facing > 0`), tiêu hao sau 1 lần; chạm lần sau xử như thường |
| P11-U07 | Nam Châm Vợt (`tests/unit/items/powerups.test.ts`) | ✅ | Hitbox `×1.25` suốt `960` tick (`8.0 s`) rồi trở lại `1×`; cộng dồn nhân đúng với `Vợt Lông Vũ` (`×1.15 × 1.25`) |
| P11-U08 | Bất biến Vui `20 000` tick (`tests/unit/match/matchFunRandom.test.ts`) | ✅ | `0` exception, điểm không giảm, `score` khớp `rallyEnd`, chuỗi sự kiện & state tất định theo seed |
| P11-U09 | AI nhặt hộp (`tests/unit/ai/botItems.test.ts`) | ✅ | Bot Thường/Khó nhặt kịp hộp khi rảnh; bot Dễ bỏ qua; không bỏ đón cầu để đi nhặt hộp; dự đoán khớp khi `Đồng Hồ Chậm` bật |
| P10-U06 / P6-U03 / Ngân sách | Mở rộng theo Phase 11 (`shuttleTypeMode.test.ts`, `soundMap.test.ts`, `characterBudget.test.ts`) | ✅ | `fun` cho phép Cầu Nhựa Vàng; 3 SFX `item_*` đầy đủ; cảnh Vui `2× Lan` đủ trang bị + cả 4 hiệu ứng = `61 + 13 = 74 < 80` draw call (`12 170` tris) |
| P11-E01 | Chế độ Vui E2E (`tests/e2e/phase11.spec.ts`) | ✅ | `startMatch({ ruleset: 'fun' })` + `spawnGiftBox(-3, 1, 'magnet')` → `hud-effect-p1-magnet` & `slowmo-overlay` hiện rõ; `0 console.error` (`6.2 s`) |
| P11-E02 | Chọn luật trên menu E2E (`tests/e2e/phase11.spec.ts`) | ✅ | Chọn `Vui` → `getState().ruleset === 'fun'`, `reload()` giữ nguyên; `Thi đấu` ẩn badge và từ chối `spawnGiftBox`; `0 console.error` (`11.2 s`) |

Tổng: `npm run check` **79/79** file (**234/234** test) xanh · `npm run test:e2e` **31/31** xanh · `npm run build` xanh (`849.26 kB` / `229.48 kB` gzip) · `console.error: 0`

**Kiểm tra trên trình duyệt** (`http://localhost:5173/?test=1` và `/?debug=1&test=1`, Playwright Chromium, `AudioContext === 'running'`, `0 console.error`, `0 pageerror`)
- [x] **Menu chọn luật (`p11_menu_ruleset.png`)**: nút `Thi đấu` / `Vui` rõ nét, không cắt chữ ở độ phân giải `1280×720`, lưu bền qua `localStorage`.
- [x] **Ván 5 điểm chế độ Vui & đủ 4 vật phẩm (`p11_fun_giftbox.png`, `p11_fun_fireball.png`, `p11_fun_slowmo.png`, `p11_fun_netshield_magnet.png`)**: hộp quà rơi cùng vòng nhặt trên sân, chip hiệu ứng P1/P2 nằm hai bên thanh điểm không đè badge `Chế độ Vui`, viền xanh băng `Đồng Hồ Chậm`, màn `Khiên Lưới` tím trên lưới và vòng `Nam Châm Vợt` hiển thị rõ; đo `?debug=1` trực tiếp trên WebGL đạt `74 calls · 12.8k tris` (tắt debug `< 74`).
- [x] **Chế độ Thi đấu (`p11_competitive_clean.png`)**: không hiện badge Vui, không sinh hộp quà, từ chối hook `spawnGiftBox`.

**3 nhận xét cảm giác chơi Chế độ Vui (giữ nguyên số liệu khởi đầu §15.17, chờ người dùng quyết định)**
1. **Tần suất xuất hiện & tỷ lệ nhặt hộp quà**: trong 20 ván 5 điểm bot Thường (`155` pha cầu, trung bình `4.86 s`/pha), tỷ lệ pha có hộp xuất hiện thực tế đạt **`27.1%`** (`42/155` — thấp hơn mức cấu hình `40%` do các pha kết thúc sớm trước độ trễ `1.0–3.0 s`), trong đó **`69.0%`** (`29/42`) được nhặt và **`31.0%`** (`13/42`) hết hạn khi pha kết thúc trong thời gian rơi `1.0 s` + chạy tới vòng `0.6 m`.
2. **Độ mạnh & cơ hội dùng `Cầu Lửa` / `Khiên Lưới`**: `SMASH` thường (`72` cú) đạt trung bình **`249.6 km/h`** (tỷ lệ ăn điểm trực tiếp **`68.1%`**), còn `SMASH` mang `Cầu Lửa` (`2/7` lần nhặt kịp tung smash) đạt **`309.9 km/h`** (**`100%`** ăn điểm trực tiếp — rất uy lực nhưng nhiều pha nhặt xong chưa kịp gặp cầu bổng để đập); `Khiên Lưới` cứu thành công **`3/8`** lần nhặt khi cầu chạm mép lưới.
3. **Khả năng quan sát `Đồng Hồ Chậm` (`2.0 s`) & `Nam Châm Vợt`**: `2.0 s` của `Đồng Hồ Chậm` kết thúc khá nhanh so với 1 nhịp phông/lốp (`~1.5–1.8 s`), nhưng viền xanh băng và chip đếm ngược giúp nhận ra tức thì; với `Nam Châm Vợt` (`+25%` trong `8.0 s`), khi camera sau lưng bám sau Minh, vòng hào quang quanh đầu vợt bị thân gấu che một phần lúc thủ thế, bù lại chip HUD (`🧲 Nam châm`) luôn hiển thị rõ ràng.

**Người dùng nên tự thử**
- Mở http://localhost:5173/ chọn **Luật chơi: Vui** → **Chơi với máy (Thường, 5 điểm)**, thử rẽ sang nhặt hộp quà khi giao/trả cầu sâu, nhảy đập với **Cầu Lửa**, cảm nhận nhịp cầu chậm **0.6×** của **Đồng Hồ Chậm**, và đối chiếu 3 nhận xét trên để quyết định có cần tinh chỉnh thông số §15.17 hay giữ nguyên trước khi qua Phase 12.

**Lỗi đã biết / nợ kỹ thuật**
- Tiếp tục ghi nhận nợ **B7** từ Phase 10 (tách `src/client/main.ts` và `src/shared/ai/predictor.ts` cho gọn trước Phase 12).
- Chưa tinh chỉnh hằng số §15.17 theo chủ ý để chờ người dùng playtest và duyệt.

**Lệch so với spec** (chi tiết trong DECISIONS.md)
- `D-075`: làm rõ xả `slowmo` tại `SERVE_SETUP`, tách `rulesetStore.ts`, gộp nan lưới `InstancedMesh` giữ `< 80` draw call, và giữ nguyên thông số §15.17 chờ người dùng quyết định.

**Chuyển sang phase sau**
- Phase 12: PvP online (`NetTransport`, Colyseus `MatchRoom`, reconciliation/interpolation, lobby online, test `P12-U01`..`P12-E01`).

---

### Nâng cấp sau nghiệm thu Phase 10 — 2026-12-11

Tag `phase-10-done` (`f9aef9c`) giữ nguyên, mọi sửa đổi nằm trên các commit sau tag; không thêm tính năng mới, chưa chuyển sang Phase 11.

| # | Mục | Trạng thái & commit | Chi tiết |
|---|---|---|---|
| B1 | Xóa biến module `activePredictLeadS` | ✅ `7cd31d8` | Xóa `activePredictLeadS` ở `src/shared/player/hitbox.ts`; dùng `reachesDefaultSwingLead` mặc định và closure cục bộ theo `leadS`. Kết quả mô phỏng giữ nguyên từng bit. |
| B2 | Số cứng `60` trong `stats.ts` | ✅ `4db7321` | Thêm `SMASH_BASE_SPEED = 60` vào `src/shared/config.ts`; `SHOT_PARAMS.SMASH` và `src/shared/player/stats.ts` cùng đọc từ `config.ts`. |
| B3 | `headScale` / `soleHeightScale` ngoài `config.ts` | ✅ `4db7321` | Chuyển 4 hằng số vào `src/shared/config.ts` (`EQUIP_RACKET_*_HEAD_SCALE`, `EQUIP_*_SOLE_HEIGHT_SCALE`, có comment đơn vị/ý nghĩa), `src/shared/items/equipment.ts` đọc từ config. |
| B4 | Số hiển thị cầu ngoài `config.ts` | ✅ `4db7321` | Chuyển `0.14`, `0.94`, `0.22`, `0.85`, `0xffffff`, `0xf8fafc` sang `src/shared/config.ts` (`SHUTTLE_FEATHER_SKIRT_*`, `SHUTTLE_PLASTIC_SKIRT_*`); `src/client/render/shuttleMesh.ts` đọc từ config. |
| B5 | `main.ts` ghi thẳng `match.cfg.characters[0]` | ✅ `4db7321` | Thêm `sandboxSetCharacter` (`src/shared/match/matchControl.ts`), `setCharacter` (`MatchSim`, `SimHost`); `src/client/main.ts` gọi `host.setCharacter(0, ch0)` (chỉ cho phép ở `MENU`). |
| B6 | Dòng gán thừa sau `setShuttleType` | ✅ `4db7321` | Xóa 2 dòng ghi trực tiếp thừa lên `rally.shuttle.type` và `rally.physicsCfg.vt` trong `src/client/simHost.ts`. |
| B7 | Tách file > 300 dòng (`main.ts`, `predictor.ts`) | ⏸ Chuyển nợ | Chưa tách trong đợt nâng cấp theo phạm vi chốt; chuyển vào **Đề xuất refactor** trước Phase 12. |
| A1 | Siết `P10-U07` chứng minh `swingWindupS` 0.06 s | ✅ `dd9bc5c` | Cập nhật `tests/unit/ai/aiStatsAndShuttle.test.ts`: mô phỏng bay thực tế với `stepShuttle` (seed `1234`) và assert tick bấm vung của bot cầm `Vợt Sấm Sét` lệch đúng `1` tick so với mặc định (`pressTickDefault - pressTickThunder === 1`). |
| A2 | Thêm ca `mode: 'local'` cho `P10-U06` | ✅ `dd9bc5c` | `tests/unit/match/shuttleTypeMode.test.ts` kiểm tra `local` + `plastic` bị ép về `feather` (`VT = 6.8 m/s`) kèm `console.warn`. |
| A3 | Biên cân bằng `P10-U08` Minh vs Lan | ✅ (đã duyệt giữ nguyên) | Giữ nguyên `[30%, 70%]` và không chỉnh hệ số cân bằng (`Minh 10/30` = **33.3%**, `Lan 20/30` = **66.7%**); người dùng đã duyệt giữ nguyên trong chat 2026-12-11. |
| A4 | Ca `ruleset: 'fun'` cho `P10-U06` | ⏸ Phase 11 | Bổ sung khi triển khai Chế độ Vui ở Phase 11. |
| D1 | Chuẩn hóa tên `"Luyện tập"` theo spec | ✅ `b213a87` | Đổi nhãn hiển thị `"Tập luyện"`/`"TẬP LUYỆN"` → `"Luyện tập"`/`"LUYỆN TẬP"` trong `src/client/ui/i18n/vi.ts`, `menu.ts`, `tests/e2e/phase10.spec.ts` (giữ nguyên `data-testid="menu-practice"`, `practice-*`). |
| D2 | Ghi quyết định `D-074` (Luyện tập) | ✅ `47ca390` | Thêm `D-074` vào `docs/DECISIONS.md`; đã duyệt (2026-12-11) và đồng bộ vào `docs/GAME_SPEC.md` §15.19. |
| D3 | Cập nhật nhật ký nâng cấp `PROGRESS.md` | ✅ (commit D3) | Ghi nhận bảng trạng thái, kiểm chứng đột biến, nợ B7, rủi ro A3 và số liệu cổng cuối. |

**Kiểm chứng hồi quy / đột biến tạm (đã hoàn nguyên sạch)**
- **B1 (`tests/unit/player/hitbox.test.ts`)**: viết test gọi xen kẽ và lồng nhau `predictSwingKind` với `predictLeadS` khác nhau trước khi sửa → ĐỎ đúng lỗi biến module (`AssertionError: expected 'overhead' to be 'underhand'`); sau khi bỏ `activePredictLeadS` → XANH (`7cd31d8`).
- **A1 (`src/shared/ai/bot.ts`)**: đột biến tạm ép `swingLeadS = SWING_PREDICT_LEAD_S` → `P10-U07` ĐỎ (`AssertionError: expected +0 to be 1`), hoàn nguyên sạch bằng `git checkout`.
- **A2 (`src/shared/match/matchState.ts`)**: đột biến tạm chỉ kiểm tra `mode === 'pve'` → `P10-U06` ĐỎ (`AssertionError: expected "warn" to be called 1 times, but got 0 times`), hoàn nguyên sạch bằng `git checkout`.

**Rủi ro cân bằng (`A3` — `P10-U08`, đã duyệt giữ nguyên 2026-12-11)**
- Kết quả giữ nguyên tuyệt đối: `Rallies = 237`, `TotalHits = 973`, `AvgHitsPerRally = 4.11`; **Minh `10/30` (`33.3%`, P1 `6/15`, P2 `4/15`)**, **Lan `20/30` (`66.7%`, P1 `11/15`, P2 `9/15`)**.
- Dù Minh chỉ hơn biên dưới `30%` đúng `1` ván (nhạy cảm nếu các phase sau tinh chỉnh AI/solver), người dùng đã duyệt giữ nguyên ngưỡng `[30%, 70%]` và hệ số cân bằng hiện tại (chat 2026-12-11).

**Đề xuất refactor**
- **B7**: tách `src/client/main.ts` và `src/shared/ai/predictor.ts` (đưa về quanh ngưỡng `~300` dòng) trước Phase 12.
- **A4**: bổ sung ca `ruleset: 'fun'` cho `P10-U06` ở Phase 11.

**Kết quả cổng kiểm tra cuối (chạy tuần tự sau toàn bộ chỉnh sửa code/test)**
- `npm run check`: ✅ `tsc --noEmit` & `eslint src tests` 0 lỗi; **74/74** file, **223/223** test xanh (`20.79 s`; `P3-U20 median ms: FIXED_ELEV=1.283 FIXED_SPEED=1.616 TWO_POINT=2.509`; `P10-U08`: Minh `10/30` = `33.3%`, Lan `20/30` = `66.7%`).
- `npm run test:e2e`: ✅ **29/29** Chromium xanh (`3.4 m`, `0 console.error`).
- `npm run build`: ✅ `dist/assets/index-C7x6HtO0.js` `829.41 kB` raw / `223.22 kB` gzip; `dist/assets/index-CzUSRWEt.css` `13.02 kB` raw / `3.26 kB` gzip (`431 ms`).
- `git diff phase-10-done -- tests/fixtures`: rỗng (fixture vật lý không đổi).
- Trình duyệt trực tiếp (`http://localhost:5173/?debug=1&test=1` và `/?test=1`, `0 console.error`, `0 pageerror`):
  - **Luyện tập**: nút menu `"Luyện tập"`, thanh `"LUYỆN TẬP"`, chọn `Cầu Nhựa Vàng` + bấm phím `T` thật → `shuttle.type === 'plastic'`, `shuttle.state === 'flying'`.
  - **PvE**: Minh + `Vợt Sấm Sét` + `Giày Bật Cao` + `Băng Đầu Bền Bỉ` → `players[0].stats` = `{ power: 10, speed: 6, jump: 8, control: 5 }`, cầu chuẩn hóa `'feather'`.
  - **Draw call thực tế** (đo WebGL `drawArrays + drawElements` mỗi frame rAF và `debug-render-info`):
    - Tắt debug (`/?test=1`): MENU **68**, Luyện tập **75**, trận PvE đủ trang bị **74** calls/frame (**< 80** ngân sách).
    - Bật `?debug=1`: MENU `74 calls · 12.3k tris` (`74` GL), Luyện tập `85 calls · 13.4k tris` (`84` GL, do lưới hitbox/quỹ đạo debug), trận PvE `80 calls · 12.9k tris` (`80` GL).
- **Chưa xác minh được tự động**: `FPS ≥ 55` trên GPU thật (tab foreground) và cảm nhận cân bằng Minh vs Lan khi chơi tay thực tế (cần người dùng tự chơi thử).

---

### Phase 10 — Chỉ số, trang bị, thể lực và hai loại cầu — 2026-12-10

**Đã làm**
- **WP1 (`0db67fc`)**: bổ sung `RacketId`, `ShoeId`, `HeadbandId`, `Equipment`, `ShuttleType`, `PlayerStats`, `PlayerParams`, `BadmintonTestHooks.setEquipment` (`src/shared/types.ts`), toàn bộ hằng số Phase 10 trong `src/shared/config.ts`, danh mục 6 món trang bị `src/shared/items/equipment.ts` (`light_breeze`, `thunder`, `feather_light`, `speed_shoes`, `jump_shoes`, `endurance_band`), bộ quy đổi chỉ số `src/shared/player/stats.ts`, `equipmentStore.ts` lưu `localStorage`, cùng unit test `P10-U01`, `P10-U02`, `P10-U03`.
- **WP2 (`4b63752`)**: chuyển toàn bộ mô phỏng dùng chung (`shuttle.ts`, `swing.ts`, `hitbox.ts`, `resolveShot.ts`, `playerSim.ts`, `rallyState/Sim`, `matchState/Control/Sim`) sang `PlayerParams` của từng người chơi và `ShuttleType` (`feather` `6.8 m/s`, `plastic` `6.12 m/s`); giữ sandbox `MENU` dùng thông số trung tính trừ khi gọi `setEquipment`, chuẩn hóa `plastic` → `feather` ở chế độ thi đấu kèm `console.warn`, thêm `P10-U05`, `P10-U06`, `P10-U09`.
- **WP3 (`61139ce`)**: cập nhật AI (`types.ts`, `predictor.ts`, `bot.ts` giữ nguyên cách ly `P5-U08`), `simHost.ts` (`setEquipment`, `setShuttleType`, `selfParams`), và viết `P10-U07`, `P10-U08` (đo cân bằng Minh vs Lan 30 ván).
- **WP4 (`dcad47c`)**: co giãn thời gian animation vung vợt theo `swingWindupS` (`plushPoseHelpers.ts`, `animController.ts`), dời lịch âm thanh `swing` theo từng người chơi (`soundMap.ts`, `audioManager.ts`), hình 3D cho 6 món trang bị (màu/viền/tỷ lệ vợt, đế giày bám sàn, băng đầu Lan `castShadow = false`) và đổi màu `Cầu Nhựa Vàng` không tăng draw call (`shuttleMesh.ts`), chia tỷ lệ debug hitbox (`hitboxDebug.ts`), viết `P10-U04` và kiểm tra ngân sách hình học khi mang đủ trang bị (`61 + 13 = 74 < 80`).
- **WP5 (`86a29e0`)**: xây dựng màn **Chọn trang bị** (`equipmentView.ts`, `equipmentScreen.ts` dùng chung `CharacterPreview` WebGL với màn Chọn nhân vật), chế độ **Tập luyện** trên menu (`menu-practice`, `practiceToolbar.ts`, camera sau lưng/`C`/phím `T` trong `chaseCamera.ts`, `appWiring.ts`, `main.ts`), cập nhật Hướng dẫn (`guideScreen.ts`, `i18n/vi.ts`), hook `setEquipment`, cập nhật 6 test E2E cũ theo luồng D-073 (`character-select-next` → `equipment-start`), và `tests/e2e/phase10.spec.ts` (`P10-E01`, `P10-E02`).

**Bảng cân bằng nhân vật Minh vs Lan (`P10-U08`, 30 ván 5 điểm, bot Thường, trang bị mặc định, 15 ván đổi mỗi bên)**

| Nhân vật | Thắng tổng | Tỷ lệ thắng | Thắng khi là P1 | Thắng khi là P2 | Tổng cú đánh | Phân bố cú đánh |
|---|---|---|---|---|---|---|
| **Minh** (`8/6/7/5`) | `10 / 30` | **33.3%** | `6 / 15` | `4 / 15` | `478` | `CLEAR 14.9%`, `LIFT 14.9%`, `SMASH 9.8%`, `DRIVE 8.4%`, `DROP 13.4%`, `BLOCK 4.8%`, `NET_SHOT 11.3%`, `HIGH_SERVE 11.7%`, `LOW_SERVE 10.9%` |
| **Lan** (`6/8/6/8`) | `20 / 30` | **66.7%** | `11 / 15` | `9 / 15` | `495` | `CLEAR 11.1%`, `LIFT 14.1%`, `SMASH 15.6%`, `DRIVE 4.6%`, `DROP 12.5%`, `BLOCK 5.7%`, `NET_SHOT 10.3%`, `HIGH_SERVE 12.3%`, `LOW_SERVE 13.7%` |

Ghi chú cân bằng: `Rallies = 237`, `TotalHits = 973`, `AvgHitsPerRally = 4.11`. Tỷ lệ thắng cả hai nhân vật nằm trong khoảng chuẩn `[30%, 70%]` nên giữ nguyên hệ số gốc của GAME_SPEC §15.15 (Lan nhỉnh hơn trên bot Thường nhờ tốc độ chạy `5.5 m/s` giúp đón được nhiều pha overhead/smash sớm hơn).

**Kết quả test Phase 10 (`npm run check`: 74/74 file, 220/220 test; `npm run test:e2e`: 29/29 test)**

| ID | Kiểm tra | Kết quả | Số liệu đo được |
|---|---|---|---|
| P10-U01 | Chỉ số trung tính 6/6/6/6 (`tests/unit/player/stats.test.ts`) | ✅ | `maxSpeed = 5.0`, `accel = 30`, `decel = 40`, `jumpV0 = 4.2`, `smashSpeed = 60`, `controlSigmaMult = 1`, `swingWindupS = 0.05`, `hitboxScale = 1`, `staminaRegenPerS = 0.15` khớp từng bit |
| P10-U02 | Quy đổi chỉ số Minh & Lan (`tests/unit/player/stats.test.ts`) | ✅ | Minh (`8/6/7/5`): smash `64.8 m/s`, `maxSpeed 5.0`, `jumpV0 4.368`, `σ × 1.08`; Lan (`6/8/6/8`): smash `60.0`, `maxSpeed 5.5`, `jumpV0 4.2`, `σ × 0.84` |
| P10-U03 | 6 món trang bị, cộng dồn & kẹp `[1, 10]` (`tests/unit/items/equipment.test.ts`) | ✅ | `thunder` → `power 10` & `windup 0.06 s` (ACTIVE giữ `0.20 s`), `feather_light` → `hitboxScale 1.15`, `endurance_band` → `regen 0.18 / s`; `minh + thunder` kẹp trần `10`, không tràn |
| P10-U04 | Khung chạm khi đổi tốc độ vung (`tests/unit/anim/equipmentSwingTiming.test.ts`) | ✅ | Cả 5 clip (`swing_overhead`, `swing_mid`, `swing_underhand`, `serve`, `lunge`) của Minh & Lan với `Vợt Sấm Sét` (`0.06 s`) chạm đúng tâm ACTIVE `0.16 s ± 1 tick` và FK nằm trong hitbox |
| P10-U05 | Cầu Nhựa Vàng `VT = 6.12 m/s` (`tests/unit/physics/shuttleTypes.test.ts`) | ✅ | Rơi tự do 3 s khớp `VT·tanh(gt/VT)` trong `±0.5%`; `solveShot` CLEAR từ `(-5.0, 2.6)` đích `6.0` mô phỏng lại rơi trong `5 cm` |
| P10-U06 | Chuẩn hóa loại cầu theo chế độ (`tests/unit/match/shuttleTypeMode.test.ts`) | ✅ | PvE/Local cấu hình `plastic` bị ép về `feather` kèm `console.warn`; Practice/MENU dùng được cả `'feather'` và `'plastic'` |
| P10-U07 | AI dùng chỉ số & dự đoán cầu nhựa 3D (`tests/unit/ai/aiStatsAndShuttle.test.ts`) | ✅ | Lan `5.5 m/s` vs Minh `5.0 m/s` trên `selectCandidate`/`selfParams`; 50 cú ngẫu nhiên `z != 0` với cầu nhựa (`6.12 m/s`) khớp `stepShuttle` `≤ 0.02 m` |
| P10-U08 | Cân bằng Minh vs Lan 30 ván (`tests/integration/characterBalance.test.ts`) | ✅ | Minh `10/30` (`33.3%`), Lan `20/30` (`66.7%`), avg `4.11` cú/pha — đều nằm trong `[30%, 70%]` |
| P10-U09 | Tất định nhân vật + trang bị + loại cầu (`tests/unit/match/matchEquipmentDeterminism.test.ts`) | ✅ | Chạy 2 lần cùng seed + `equipment` + `shuttleType` cho chuỗi sự kiện và snapshot cuối giống hệt |
| P10-E01 | Màn Trang bị & lưu bền (`tests/e2e/phase10.spec.ts`) | ✅ | Chọn `Vợt Sấm Sét` cho Minh → `players[0].stats.power === 10`; `page.reload()` giữ nguyên lựa chọn & chỉ số (`15.0 s`, `0 console.error`) |
| P10-E02 | Tập luyện với Cầu Nhựa Vàng (`tests/e2e/phase10.spec.ts`) | ✅ | Bấm `menu-practice` → `practice-shuttle-plastic` → `practice-toss` → `shuttle.type === 'plastic'` đang bay (`8.6 s`, `0 console.error`) |

**Chỉ số cổng Phase Gate**
- `npm run check`: ✅ **74/74** file, **220/220** test xanh (`tsc --noEmit` & `eslint src tests` 0 lỗi).
- `npm run test:e2e`: ✅ **29/29** test Chromium xanh (`5.2 m`, `0 console.error`, `0 pageerror`).
- `npm run build`: ✅ `dist/assets/index-B-6smmv1.js` `828.96 kB` raw / `223.08 kB` gzip; `dist/assets/index-CzUSRWEt.css` `13.02 kB` raw / `3.26 kB` gzip.
- Ngân sách hình học trang bị (`tests/unit/render/characterBudget.test.ts`): 2× Lan mang `endurance_band` + cầu nhựa = `61` meshes, `10 472` tris, `61` draw calls + `13` shadow pass (`74 < 80`).
- `git diff phase-9-done -- tests/fixtures`: rỗng (fixture vật lý không đổi).

**Kiểm tra trên trình duyệt** (`http://localhost:5173/?debug=1&test=1`, Playwright Chromium)
- [x] **Màn Chọn trang bị (`p10_equipment_screen.png`)**: Minh hiển thị `Vợt Sấm Sét` (đỏ + cổ vàng), `Giày Bật Cao` (cam đế trắng dày), `Băng Đầu Bền Bỉ` (tím), thanh chỉ số cập nhật ngay (`Lực đập 10`, `Bật nhảy 8`, `Vung vợt: 60 ms · Hồi thể lực: +20%`).
- [x] **Trong trận có trang bị (`p10_match_equipped.png`)**: Minh (#07) vs Lan (#12, `Vợt Lông Vũ` mặt lớn hơn, `Giày Tốc Độ` xanh, `Băng Đầu Bền Bỉ` tím trên trán), HUD và thanh thể lực rõ nét, không cắt xuyên sàn.
- [x] **Tập luyện với Cầu Nhựa Vàng (`p10_practice_plastic.png`)**: thanh `TẬP LUYỆN` có `Cầu Lông Vũ` / `Cầu Nhựa Vàng` / `Tung cầu (T)` / `Về menu`, cầu nhựa màu vàng bay đúng quỹ đạo trong `?debug=1`, `0 console.error` và `0 pageerror`.

**Hướng dẫn test tay cho người dùng**
1. Chạy `npm run dev`, mở `http://localhost:5173/`: vào PvE → Chọn Minh + `Vợt Sấm Sét` → cảm nhận tốc độ smash mạnh hơn rõ rệt và hơi trễ nhịp vung nhẹ so với `Vợt Gió Nhẹ`; thử lại với Lan + `Giày Tốc Độ` + `Vợt Lông Vũ` để cảm nhận chạy nhanh và tầm cứu cầu rộng hơn.
2. Vào **Tập luyện** từ menu chính: bấm `T` (hoặc nút `Tung cầu (T)`), chuyển qua lại giữa `Cầu Lông Vũ` và `Cầu Nhựa Vàng` (đổi màu vàng, rơi chậm hơn khi lốp cầu cao) và thử `C` để đổi góc camera sau lưng / ngang sân.

---

---

### Nâng cấp sau nghiệm thu Phase 9 — 2026-12-10

Kế hoạch: `docs/update_phase/PHASE9_UPGRADE_PLAN.md`; lỗi: `docs/update_phase/PHASE9_ACCEPTANCE_FAILED.md`. Tag `phase-9-done` giữ nguyên, sửa nằm ở commit sau tag. Không thêm tính năng.

| # | Mục | Kết quả |
|---|---|---|
| F1 | Draw call vượt ngân sách | ✅ `P9-U06` nay đếm cả pass đổ bóng (trước 91, đỏ; sau 77 < 80). Tắt `castShadow` ở tai, xương chậu/váy, cẳng tay, giày, dây đáy lưới (28 → 14 call đổ bóng). Đo GL thật trên Chrome, tắt debug: MENU 68, trong trận 74, đỉnh trong pha cầu 79. Bật `?debug=1`: 74 (MENU), 82–85 (trong trận, có thêm wireframe debug) |
| F2 | `ears_down` kéo dài quá POINT_END | ✅ sửa code theo ROADMAP; `P9-U04` cập nhật (GAME_END, MATCH_END → `ears_idle`) |
| F3 | Ngưỡng 0.35 m của clip `serve` | ✅ `ANIM_SERVE_REACH_M` trong `config.ts` (D-070) |
| F4 | `delete dst.character` | ✅ gán trực tiếp, `PlayerSnapshot.character` nhận `null` |
| F5 | Số ngoài `config.ts` | ✅ xong bổ sung (`5dda056`): `ANIM_RUN_SPEED_RATIO_MIN` ở `config.ts`; gom toàn bộ bán kính, đoạn chia, tỷ lệ, offset mô hình & `CanvasTexture` của `bear.ts`, `rabbit.ts`, `toonMaterial.ts`, `rigTypes.ts` vào một bảng `src/client/render/characters/modelDimensions.ts` (275 dòng, có đơn vị). `P9-U06` trước/sau trùng khớp tuyệt đối: Minh `18` mesh / `4 698` tris / `18` calls; Lan `18` mesh / `4 478` tris / `18` calls; Cả cảnh `62` mesh / `10 896` tris / `drawCalls=63` + `shadowPass=13` (`76 < 80`) |
| F6 | AI nhảy smash theo nhân vật | ✅ D-071, cập nhật GAME_SPEC §8.2 |
| F7 | File vượt 300 dòng | ✅ (`66dfe69`, `1534314`): tách `plushKeyframes.ts` (861 → 31 dòng re-export) thành `plushPoseHelpers.ts` (171), `plushLocomotionClips.ts` (283), `plushSwingClips.ts` (305), `minhClips.ts` (70), `lanClips.ts` (69); tách `rigBuilders.ts` (287) giúp `bear.ts` còn 267, `rabbit.ts` 310 (`toonMaterial.ts` 264, `rigTypes.ts` 226 đã ≤ 300); tách `characterSelectView.ts` (194) giúp `characterSelectScreen.ts` còn 177. `main.ts` và `config.ts` giữ lại để tách ở Phase 12 |
| F8 | Nguồn màu `earInner`, JSDoc | ✅ D-070 |

Cổng kiểm tra lại (`1534314`): `npm run check` **66/66** file, **208/208** test (`P3-U20` `1.331/1.934/2.452 ms`; `P9-U02`, `P9-U03`, `P9-U06` khớp từng bit); `npm run test:e2e` **27/27** (`4.5 phút`); `npm run build` xanh (`801.23 kB` / `215.36 kB` gzip JS, `11.72 kB` / `3.02 kB` gzip CSS); `git diff 61cdd08 -- tests/fixtures` rỗng; `0 console.error`; kiểm tra trình duyệt `?debug=1&test=1` đối chiếu trước/sau Minh & Lan giống hệt (`83–84 calls · 13.2k–13.3k tris`).
Lưu ý: tổng `drawCalls + shadowPass` = `76` (`P9-U06`), đỉnh `79` call trên Chrome khi tắt debug chỉ còn dư 1 so với ngân sách 80, Phase 10 (giày, băng đầu, vợt, vật phẩm) phải đo lại trước khi thêm mesh.

---

### Phase 9 — Nhân vật thú bông Minh và Lan — 2026-12-10

**Đã làm**
- **Bước 1** (`4394248`): bổ sung cấu hình nhân vật thuần trong `src/shared/characters.ts` (`Minh #07`, `Lan #12`, thông số `GAME_SPEC §15.14`, 4 màu áo mỗi nhân vật + màu nhấn HUD), hằng số rig/budget trong `src/shared/config.ts`, `CharacterId` / `MatchConfig.characters` / `MatchConfig.jerseys` / `PlayerSnapshot.character` (`types.ts`, `matchState.ts`, `playerSim.ts`, `simHost.ts`), thu phóng tâm hitbox `overhead` theo chiều cao (`hitbox.ts`, `predictor.ts`, `bot.ts` giữ nguyên `P5-U08`).
- **Bước 2** (`d228289`): dựng mô hình 3D thú bông chibi `bear.ts` (`Minh #07`: băng đầu, mõm sáng, má hồng, đường chỉ khâu, quần short navy, đuôi tròn, giày trắng đế viền màu đội, vợt `#14202E`) và `rabbit.ts` (`Lan #12`: tai dài 2 xương lót hồng, nơ cam trên `ear_L`, váy xếp ly trắng viền áo, băng cổ tay trắng, đuôi bông, vợt `#5B2A86`) cùng `toonMaterial.ts` (gradient 2 tông + `CanvasTexture` áo/mặt/váy) và `geomUtil.ts` (`mergeColoredGeometries`, `measureRigGeometryStats`). Giữ nguyên toàn bộ xương của `stickFigure.ts` + `ear_L`, `ear_R`, vợt gắn `hand_R`.
- **Bước 3** (`fa5944f`): bộ keyframe riêng cho tay chân ngắn (`src/client/anim/plushKeyframes.ts`) giữ khung chạm = tâm ACTIVE, kênh animation tai (`ears_up` / `ears_down` / `ears_idle` tại `resolveEarAnimState`), ăn mừng riêng (`celebrate_belly` Minh / `celebrate_ears` Lan), tầm với ngang thân (`shuttleRelRightM`), đồng bộ ánh sáng toon ở `scene.ts` và bỏ `delete` trên đối tượng scratch ở `playerMesh.ts` (giải quyết nợ D6 từ Phase 8).
- **Bước 4** (`91ddd55`, `70c3bda`): màn **Chọn nhân vật** (`characterSelectScreen.ts`, `characterPreview.ts` studio xoay 360° + nút Mặt trước/bên/sau, `characterStore.ts` lưu `localStorage`), phối màu HUD & bảng tên theo nhân vật/màu áo (`hud.ts`, `matchUi.ts`, `matchUi.css`), chỉ số `Vẽ / Tam giác` trên `debugOverlay.ts`, `public/CREDITS.md`, 5 bước click `character-select-start` ở E2E cũ (`D-068`), và `tests/e2e/phase9.spec.ts` (`P9-E01`, `P9-E02`).
- **Tinh chỉnh từ đối chiếu PDF** (`70c3bda`): bo tròn tai Minh ở góc nhìn ngang, thu bán kính trong quần/váy loại bỏ Z-fighting mép áo, tách bóng đổ ở chi tiết nhỏ bên trong để giảm draw call, tinh chỉnh tư thế showcase và khung hình `characterPreview.ts`.

**Kết quả test Phase 9 (`npm run check`: 66/66 file, 208/208 test; `npm run test:e2e`: 27/27 test)**

| ID | Kiểm tra | Kết quả | Số liệu đo được |
|---|---|---|---|
| P9-U01 | Cấu hình nhân vật (`tests/unit/characters.test.ts`) | ✅ | Đủ bảng màu/chiều cao/chỉ số `8/6/7/5` & `6/8/6/8`, 4 màu áo/nhân vật (`D-069`) |
| P9-U02 | Rig chung (`tests/unit/render/characters.test.ts`) | ✅ | Đủ xương `stickFigure` + `ear_L`/`ear_R`, vợt con của `hand_R`, bounding box khớp `1.75 m` & `1.65 m` (±2 cm) |
| P9-U03 | Khung chạm cầu (`tests/unit/anim/plushKeyframes.test.ts`) | ✅ | Mọi clip vung của Minh & Lan chạm đúng tâm ACTIVE (±1 tick), FK nằm trong hitbox |
| P9-U04 | Trạng thái tai (`tests/unit/anim/plushStateMachine.test.ts`) | ✅ | Đủ mọi `MatchPhase`: RALLY/vung → `ears_up`, thua pha cầu → `ears_down` hết `POINT_END`, còn lại → `ears_idle` |
| P9-U05 | Ăn mừng riêng (`tests/unit/anim/plushStateMachine.test.ts`) | ✅ | Thắng: Minh `celebrate_belly`, Lan `celebrate_ears`; thua: `disappointed` |
| P9-U06 | Ngân sách hình học (`tests/unit/render/characterBudget.test.ts`) | ✅ | Minh: `18` mesh, `4 698` tris, `18` draw calls; Lan: `18` mesh, `4 478` tris, `18` draw calls; Cả cảnh: `62` mesh, `10 896` tris, `63` draw calls (< 80) |
| P9-U07 | Hitbox theo chiều cao (`tests/unit/player/hitboxCharacter.test.ts`) | ✅ | Lan overhead `2.169 m` (±1 mm), Minh/trung tính `2.30 m`; mid/underhand giữ nguyên |
| P9-U08 | Chọn nhân vật (`tests/unit/ui/characterSelection.test.ts`) | ✅ | Bot nhận nhân vật còn lại trong PvE; đọc/ghi `localStorage` bền, dữ liệu hỏng về mặc định |
| P9-E01 | Chọn Lan vào trận PvE (`tests/e2e/phase9.spec.ts`) | ✅ | `players[0].character === 'lan'`, `players[1].character === 'minh'`, canvas `stdDev > 8`, `0 console.error` (`13.8 s`) |
| P9-E02 | Màu áo bền qua reload (`tests/e2e/phase9.spec.ts`) | ✅ | Đổi Minh sang `jersey-swatch-2`, `page.reload()` giữ nguyên lựa chọn, `0 console.error` (`17.9 s`) |

**Chỉ số cổng Phase Gate**
- `npm run check`: ✅ **66/66** file, **208/208** test xanh (`P3-U20 median ms: FIXED_ELEV=1.218 FIXED_SPEED=2.161 TWO_POINT=3.230`; `tsc --noEmit` & `eslint` 0 lỗi).
- `npm run test:e2e`: ✅ **27/27** test Chromium xanh (`4.7 m`, `0 console.error`, `0 pageerror`).
- `npm run build`: ✅ `dist/assets/index-BW-zyjMO.js` `792.46 kB` raw / `212.72 kB` gzip; `dist/assets/index-CnehvYj6.css` `11.72 kB` raw / `3.02 kB` gzip.
- `git diff phase-8-done -- tests/fixtures`: rỗng (fixture vật lý không đổi).

**Kiểm tra trên trình duyệt** (`http://localhost:5173/?debug=1&test=1`, Playwright Chromium + đối chiếu `docs/thiet-ke-nhan-vat-vat-pham.pdf` trang 2–3)
- [x] **Đối chiếu turnaround Minh (#07) và Lan (#12)** (mặt trước, bên, sau trong Chọn nhân vật): khớp tỷ lệ đầu ~2/5, đường chỉ khâu trước/sau đầu, số áo `07`/`12` + tên lưng `MINH`/`LAN`, phụ kiện (băng đầu xanh, tai dài nơ cam, váy xếp ly viền cam, đuôi bông, băng cổ tay trắng, giày trắng viền màu đội, vợt `#14202E`/`#5B2A86`). Bằng chứng đối chiếu đặt tại thư mục artifact (`minh_turnaround_vs_pdf.png`, `lan_turnaround_vs_pdf.png`, `phase9_select_minh.png`, `phase9_select_lan.png`).
- [x] **Cảnh thi đấu (`phase9_gameplay_chase_debug.png`, `phase9_gameplay_side_debug.png`)**: camera sau lưng và camera ngang hiển thị hai nhân vật rõ nét, `P1 · Lan` / `Máy · Minh` đổi màu theo áo, không cắt xuyên thân ở tay chân ngắn.
- [x] **Animation tai & ăn mừng (`phase9_point_end_minh_win.png`)**: tai Lan dựng (`ears_up`) trong `RALLY`, cụp (`ears_down`) khi thua điểm ở `POINT_END`, và Minh vỗ bụng (`celebrate_belly`) khi ghi điểm.
- [x] **Ngân sách & lỗi console**: `P9-U06` đo cảnh `63` draw calls (< 80) và `10 896` tam giác (< 150k); khi bật `?debug=1` (thêm shadow pass + wireframe hitbox/debugDraw/aiDebug), `debug-render-info` hiển thị `89–101 calls · 16.5k–17.9k tris`; `0 console.error`, `0 pageerror`. *(Lưu ý: Chromium headless dùng SwiftShader software rasterizer đo ~3.5–11.3 FPS; kiểm tra ≥ 55 FPS trên GPU desktop thật nằm ở mục thử tay bên dưới.)*

**Lệch so với spec**
- `D-068` (**Đã duyệt**): luồng UI qua màn `Chọn nhân vật` trước PvE/Local; bổ sung 1 click `character-select-start` vào 5 test E2E cũ.
- `D-069` (**Đã duyệt**): chốt 3 mã màu áo phụ của Minh & Lan từ các ô màu trang 2–3 trong `docs/thiet-ke-nhan-vat-vat-pham.pdf`.

**Cần người dùng tự thử bằng tay**
- Mở `http://localhost:5173/?debug=1` trên trình duyệt desktop có GPU thật: kiểm tra FPS ≥ 55 khi đánh rally 3D và đối chiếu trực tiếp hai ảnh ghép `minh_turnaround_vs_pdf.png` / `lan_turnaround_vs_pdf.png`.
- Chơi thử cả hai nhân vật (Minh đập nhảy & ăn mừng vỗ bụng; Lan di chuyển, tai dựng/cụp/vẫy, ăn mừng vẫy tai), thử đổi cả 4 màu áo đấu rồi reload trang.

---

### Nghiệm thu Phase 8 — 2026-12-09

Người dùng yêu cầu thực hiện kế hoạch nâng cấp sau nghiệm thu Phase 8 (`docs/update_phase/PHASE8_UPGRADE_PLAN.md`), không thêm tính năng mới, không bắt đầu Phase 9. Tag `phase-8-done` giữ nguyên ở `f1b8177` (không dời tag đã push); mọi bản sửa nằm ở các commit sau tag (nối tiếp `69a40d8`).

**Kết quả nghiệm thu**

| # | Hạng mục | Trước khi sửa (`f1b8177`) | Sau khi sửa (`89b609e`) |
|---|---|---|---|
| 1 | `npm run check` | ✅ 199/199, 59 file (`21.30 s`) | ✅ 200/200, 59 file (`15.20–16.23 s`, `tsc` & `eslint` 0 lỗi) |
| 1 | `npm run test:e2e` | ❌ `P8-E02` hết giờ 30 s (`45.7 s` lúc `2026-12-09T20:26:41+07:00`) | ✅ 25/25 **3 lần liên tiếp**: Lần 1 `2.5m` (`P8-E02` `9.4 s`, `P6-E01` `4.0 s`), Lần 2 `2.5m` (`P8-E02` `9.0 s`, `P6-E01` `3.9 s`), Lần 3 `2.8m` (`P8-E02` `9.1 s`, `P6-E01` `4.1 s`); chạy riêng `P8-E02` `9.0 s`, `P6-E01` `4.4 s` |
| 1 | `npm run build` | ✅ JS `201.27 kB` gzip (`747.60 kB` raw), CSS `2.56 kB` gzip | ✅ JS `201.27 kB` gzip (`747.56 kB` raw), CSS `2.56 kB` gzip (`9.44 kB` raw) |
| 2 | Đủ 14 ID Phase 8 (`P8-U01..U11`, `P8-E01..E03`) | ⚠️ `P8-U03`, `U06`, `U09`, `U11` kiểm yếu hơn chữ ROADMAP | ✅ Siết chặt + thêm ca đối chứng 45° cho `P8-U11`; cả 4 đột biến thử nghiệm đều làm test đỏ trước khi hoàn tác |
| 3 | Luật kiến trúc `AGENTS.md` §5 & §9 | ⚠️ Dùng `TIME_EPSILON_S` / `1e-9` cho thể lực & AI; cứng `-2.6`; thiếu JSDoc units; guard NaN ở HUD | ✅ Dọn Gói D1–D5 giữ nguyên hành vi sim từng bit (`tests/fixtures/` diff rỗng) |
| 4 | Tài liệu spec & quyết định | ⚠️ Chữ `ROADMAP` `P8-U09` / `GAME_SPEC` §15.12 chưa khớp D-065; `P8-E01` chưa có mã `D-xxx` | ✅ Thêm `D-066`, `D-067` (giữ nguyên `D-065`), cập nhật `ROADMAP.md` và `GAME_SPEC.md` §15.12 |
| 5 | Vòng Reviewer (đọc-chỉ trên `phase-8-done..89b609e`) | — | ✅ **PASS** (`0` Critical, `0` Major, `0` Minor) |
| 6 | Checklist trình duyệt | ✅ Chrome thật | ✅ Kiểm tra lại trên WebGL thật (`0 console.error`, `0 pageerror`) |

**Các commit nâng cấp sau `phase-8-done` (`f1b8177`)**
- `69a40d8` (`docs/update_phase/PHASE8_UPGRADE_PLAN.md`): tài liệu kế hoạch nâng cấp Phase 8.
- **Gói A** (`231e001`): đổi đường truyền ảnh PNG canvas trong `tests/e2e/phase8.spec.ts` (`measureCanvasDiversity`) và `tests/e2e/phase6.spec.ts` (`P6-E01`) sang chuỗi base64 thay cho `Array.from(pngBytes)`, giữ nguyên phép đo pixel, ngưỡng `expect(...)`, timeout, `retries` và `workers`.
- **Gói B** (`1016ba1`): chỉ thêm assertion / ca đối chứng ở 4 file test, kiểm chứng bằng đột biến tạm (đều đỏ khi phá logic):
  - `P8-U06` (`tests/unit/player/stamina.test.ts`): thêm assertion trực tiếp với `6.0 m/s (±1%)` cho chạy thẳng 1D và chạy chéo 2D.
  - `P8-U03` (`tests/unit/render/chaseCamera.test.ts`): thêm kiểm dấu `z` của hướng nhìn khi bấm `Q`/`E` cho cả P1 (`Q` → `z < 0`, `E` → `z > 0`) và P2 (`Q` → `z > 0`, `E` → `z < 0`).
  - `P8-U09` (`tests/unit/client/landingIndicator.test.ts`): thêm assertion ngay trong `P8-U09` chứng minh vòng ẩn trước khi qua lưới `0.25 m` và với cầu bay cùng phía.
  - `P8-U11` (`tests/unit/ai/botSprint.test.ts`): thêm ca đối chứng dùng `SHOT_PARAMS.CLEAR` (45°) — bật `sprint` kịp điểm đứng (`≤ 0.30 m`) và đánh trả, tắt `sprint` (`allowSprint = false`) thì không kịp tới (`> 0.30 m`) và cầu rơi sàn; bot Dễ không bật `sprint`.
- **Gói D (D1–D5)** (`f0a0364`): thêm `STAMINA_EPSILON = 1e-9` (dimensionless) và `AI_DISTANCE_EPSILON_M = 1e-9` (m) vào `src/shared/config.ts`; thay ở `src/shared/player/stamina.ts`, `src/shared/ai/predictor.ts`, `src/shared/ai/bot.ts` (giữ `TIME_EPSILON_S` ở `bot.ts:170` vì là so sánh thời gian); thay `-2.6` → `-SERVER_X` ở `src/client/render/camera.ts`; bổ sung JSDoc đơn vị cho `computeChaseCamera` (`src/client/render/chaseCamera.ts`) và `estimateTravelTimeWithSprintS` (`src/shared/ai/predictor.ts`); tách `clampStamina` trong `src/client/ui/hud.ts` để chặn ghi DOM cả khi đầu vào `NaN`/không hữu hạn. Không sửa bất kỳ file test nào.
- **Gói C** (`89b609e`): thêm `D-066` và `D-067` vào `docs/DECISIONS.md` (không sửa `D-065`), đồng bộ mục tiêu / việc số 6 / `P8-U09` trong `docs/ROADMAP.md` và `docs/GAME_SPEC.md` §15.12.

**Test cũ cập nhật**
- `P7-U20` (`tests/unit/match/matchRandom3d.test.ts`): trong đợt Phase 8 trước tag `phase-8-done`, 13 lệnh `expect(...)` trong vòng lặp 20 000 tick đã được đổi sang kiểm tra `if (...) throw new Error(...)` tương đương về mặt chức năng.

**Kiểm tra trên trình duyệt** (`http://localhost:5173/?debug=1` và `/?debug=1&test=1`, WebGL thật)
- **Tải trang & FPS**: `debug-fps` đạt `60.0 FPS` khi mở `?debug=1` và `58.1–60.0 FPS` khi rally PvE (`0 console.error`, `0 pageerror`); trạng thái `TẠM DỪNG` (D-039) không kích hoạt trong phiên kiểm tra.
- **Camera, điều khiển & thể lực**: camera sau lưng (`Sau lưng (C)`) giữ trọn sân đối thủ không chóng mặt; giữ `Q`/`E` xoay rồi thả tự hồi giữa; cầu Clear cao (`6.48–11.80 m`) camera lùi và ngẩng mượt; giữ `Shift + ↑` rút `stamina-p1` (`100 → 74`) rồi hồi (`74 → 91`) khi nhả; phím `C` đổi `Sau lưng ↔ Ngang sân` giữa trận không lỗi.
- **Vòng báo điểm rơi**: lúc P1 chuẩn bị/vừa giao (`shuttle.x = -2.25 m`), chỉ thấy bóng dưới cầu ở sân P1 và chưa hiện vòng điểm rơi bên sân P2; khi cầu đã qua lưới `0.25 m` sang sân P2 (`x >= 2.21 m`), vòng tròn cyan hiện rõ tại điểm rơi dự đoán cùng bóng cầu (bằng chứng `BROWSER_HOST_FACTS`: `C:/Users/Admin/.gemini/antigravity/brain/3b2fc979-cda6-49b8-9f04-d76c964b3ceb/browser_evidence/1f8f162e-ba48-43ad-9383-355eb3cabd2a/final_step_46.png`). Cửa sổ chuyển tiếp rất ngắn (~150 ms) khi cầu đang bay qua vùng `-2.25 < x < +0.25 m` không thể bước từng frame do `webview_browser` chạy tách biệt không có `window.__BADMINTON__` / `page.evaluate`; phần chuyển trạng thái trước/sau `0.25 m` đã được phủ bởi unit test `P8-U09` (có kiểm đột biến) và giữ trong mục người dùng thử tay.

**Đề xuất refactor / Chuyển sang phase sau (Gói E)**
- **Phase 12 (online)**: `chaseCamera` hiện bám cố định `players[0]` (`src/client/main.ts:180-186, 561-564`); chế độ online phải bám đúng người chơi cục bộ của từng client.
- **Phase 9**: các file vượt ngưỡng ~300 dòng (`src/shared/config.ts`, `src/client/anim/keyframes.ts`, `src/client/main.ts`) nên tách gọn trước khi thêm rig nhân vật thú bông.
- **Dọn kỹ thuật khác (đã hoãn)**:
  - Hằng số `1e-9` còn ở ngoài phạm vi Phase 8: `src/shared/shots/shotSolver.ts:143-144`, `src/shared/shots/solverModes.ts:61`, `src/shared/shots/resolveShot.ts:180` (Phase 7) và `src/client/anim/keyframes.ts:763` (Phase 6).
  - **D6**: lệnh `delete` trên đối tượng scratch mỗi frame ở `src/client/render/playerMesh.ts:108,113`.
  - Cấp phát mỗi tick ở `src/client/input/keyboard.ts:386` (đề xuất thêm `normalizeInputFrameInto(out, ...)` sau khi đo Chrome Performance theo `AGENTS.md` §12).
  - Gộp hai helper đo đa dạng pixel canvas ở `tests/e2e/phase6.spec.ts` và `tests/e2e/phase8.spec.ts` thành một helper e2e dùng chung.

**Lệch so với spec**
- `D-066` (**Đã duyệt**): giữ hành vi vòng điểm rơi chỉ hiện sau khi cầu qua lưới `0.25 m` (`D-065`), đồng bộ chữ `ROADMAP.md` (`P8-U09`) và `GAME_SPEC.md` §15.12.
- `D-067` (**Đã duyệt**): `P8-E01` dùng giao cầu cao của P2 trong PvE thay hook `tossShuttle` để giữ rào `MENU`-only của `D-025`.

**Cần người dùng tự thử bằng tay**
- Cảm giác điều khiển thực tế bằng bàn phím vật lý (`↑↓←→`, `Shift`, `Q`/`E`, `C`, `A`/`S`), âm thanh và cảm nhận độ sâu khi đón cầu ở camera sau lưng so với camera ngang.
- Quan sát bằng mắt khoảng ~150 ms trước khi cầu qua lưới `0.25 m` (xác nhận vòng điểm rơi chỉ hiện sau khi cầu vượt lưới) và kiểm chứng góc yaw `Q`/`E` trên màn hình (`P8-U03` đã khóa bằng số trong unit test).

---

### Phase 8 — Camera sau lưng (góc nhìn thứ 3) và điều khiển mới — 2026-12-09

**Đã làm**
- **WP1** (`9660a23`): thêm hằng số GAME_SPEC §15.12–§15.13 (`CHASE_CAM_BACK_M = 4.2`, `CHASE_CAM_HEIGHT_M = 2.6`, `CHASE_CAM_SHOULDER_M = 0.4`, `CHASE_CAM_PITCH_DEG = 12`, `CHASE_CAM_FOV_DEG = 60`, `CHASE_CAM_HIGH_SHUTTLE_Y = 6.0`, `CHASE_CAM_HIGH_EXTRA_BACK_M = 1.5`, `CHASE_CAM_YAW_OFFSET_DEG = 30`, `CHASE_CAM_SHAKE_S = 0.08`, `SPRINT_SPEED_MULT = 1.2`, `STAMINA_MAX = 1.0`, `SPRINT_DRAIN_PER_S = 0.25`, `STAMINA_REGEN_PER_S = 0.15`, `STAMINA_SPRINT_RESUME = 0.2` trong `src/shared/config.ts`), kiểu `CameraMode`, `stamina` trên `PlayerSnapshot`, `canSprint` trên `AiDifficultyParams`, `getCameraMode()` trên `BadmintonTestHooks` (`src/shared/types.ts`), mô phỏng thể lực thuần `+ - * /` (`src/shared/player/stamina.ts`), tích hợp `stepPlayer` (`src/shared/player/playerSim.ts`) và hồi đầy thể lực tại `resetRallyForServe` (`src/shared/match/rallyState.ts`, `P8-U06`, `P8-U07`), đồng bộ `simHost.ts`.
- **WP2** (`fa67fb6`): toán học thuần `computeChaseCamera` + làm mượt damping + `Q`/`E` + `resolveEffectiveCameraMode` (`src/client/render/chaseCamera.ts`, `P8-U01`..`P8-U03`, `P8-U08`), mở rộng `createSideCamera` thành bộ điều khiển đa chế độ `chase` / `side` / `closeup` kèm chuyển FOV `60° ↔ 40°` và rung smash (`src/client/render/camera.ts`), `cameraRelativeToWorld` và bộ phím PvE theo camera + `Q`/`E` (`src/client/input/keyboard.ts`, `P8-U04`, `P8-U05`), dự đoán điểm rơi bằng `predictUntil` (`src/client/render/landingIndicator.ts`, `P8-U09`), lưu bền `cameraMode` trong `settingsStore.ts` (`P6-U06`).
- **WP3** (`bf7c173`): ước tính thời gian chạy có sprint và chọn ứng viên trong `src/shared/ai/predictor.ts`, AI Thường/Khó bật `sprint` có trễ hysteresis (Dễ không bao giờ sprint, giữ nguyên cách ly `P5-U08`) trong `src/shared/ai/bot.ts` (`P8-U11`), bổ sung animation `run_side_left` / `run_side_right` / `lunge` kèm FK đầu vợt vào `HITBOX_UNDERHAND` (`src/client/anim/{types,stateMachine,keyframes,animController}.ts`, `src/client/render/playerMesh.ts`, `P8-U10`).
- **WP4** (`7879423`): thanh thể lực `stamina-p1`/`stamina-p2` và nhãn chế độ camera `hud-camera-mode` (`src/client/ui/hud.ts`, `matchUi.ts`, `matchUi.css`), chọn `Camera mặc định` trong `settingsScreen.ts`, cập nhật bảng phím `Shift` / `Q`/`E` / `C` trong `guideScreen.ts` & `vi.ts` (`P6-U07`), lọc `projected.z in [-1, 1]` ở `offscreenIndicator.ts`, dòng `Camera` trong `debugOverlay.ts`, nối phím `C`, yaw camera trực tiếp, và hook `getCameraMode()` (`appWiring.ts`, `testHooks.ts`, `main.ts`), kèm E2E `tests/e2e/phase8.spec.ts` (`P8-E01`..`P8-E03`).

**Kết quả test**

| ID | Mô tả ngắn | Kết quả | Ghi chú (số đo thực tế) |
|---|---|---|---|
| P8-U01 | Vị trí camera sau lưng | ✅ | P1 `(-3, 0, 0)` → `(-7.2, 2.6, +0.4)`, pitch `-12.0°` (±0.1°), FOV `60°`; P2 `(3, 0, 0)` → `(7.2, 2.6, -0.4)` (`chaseCamera.test.ts`) |
| P8-U02 | Cầu cao (`y > 6 m`) | ✅ | Cầu `y = 7 m` → camera lùi `-8.7 m` và ngẩng lên; xuống `5.5 m` quay về `-7.2 m`; mọi bước `1/60 s` nhảy `<= 0.2 m` và hội tụ trong `<= 0.01 m` |
| P8-U03 | Xoay `Q`/`E` | ✅ | `Q` → `+30°`, `E` → `-30°`; thả `0.5 s` (`30` frame) → `< 1°`; hướng nhìn luôn cùng dấu `facing` trên toàn dải `[-30°, +30°]` |
| P8-U04 | Phím theo camera | ✅ | `cameraRelativeToWorld`: P1 yaw `0` `↑ → (+1, 0)`, `→ → (0, +1)`; P2 `↑ → (-1, 0)`, `→ → (0, -1)`; P1 yaw `+30°` `↑ → (0.866, -0.5)` (±0.001); chéo dài `1` (`controls3d.test.ts`) |
| P8-U05 | Aim từ phím | ✅ | Giữ `↑/↓/←/→` + bấm `A`/`S` → `aim = ±1`, `aimSide = ±1` đúng cho cả P1 và P2 |
| P8-U06 | Chạy nhanh & thể lực | ✅ | `sprint` 1 s → `|v| = 6.0 m/s` (±1%), thể lực giảm `0.25/s`; về `0` khóa sprint & tốc độ về `5.0 m/s` tới `0.20`; nhả → hồi `0.15/s`; đứng yên & trên không không tiêu (`stamina.test.ts`) |
| P8-U07 | Thể lực bền & tất định | ✅ | Luôn trong `[0, 1]`, chống `NaN`/âm, tất định `2000` tick, hồi đầy tại `SERVE_SETUP`, giữ nguyên đường chạy `5.0 m/s` khi `!sprint` |
| P8-U08 | Chế độ camera | ✅ | `C` đổi `chase ↔ side` ở PvE/Online; Local 2P & MENU khóa `'side'` (`C` bỏ qua); `settingsStore` lưu và nạp lại bền vững |
| P8-U09 | Vòng điểm rơi | ✅ | Hiển thị không cần debug khi cầu bay qua lưới (theo D-065), tâm khớp `predictUntil` trong `<= 0.01 m`; ẩn khi `grounded`/`idle` (`landingIndicator.test.ts`) |
| P8-U10 | Animation 2D & `lunge` | ✅ | `idle`, `run_forward`, `run_back`, `run_side_left`/`run_side_right` theo `facing`, `lunge` khi vung `underhand` thấp xa (`<= 1.0 m`, `>= 0.75 m`) kèm FK trong `HITBOX_UNDERHAND`; `P6-U01` giữ nguyên (`anim2d.test.ts`) |
| P8-U11 | Bot chạy nhanh | ✅ | Clear chéo góc xa: bot Khó & Thường bật `sprint`, Khó tới điểm đứng `<= 0.30 m` và đánh trả; bot Dễ `0` lần bật `sprint` (`botSprint.test.ts`) |
| P8-E01 | PvE điều khiển chính | ✅ | `↑` 500 ms tăng `x`, `→` 500 ms tăng `z`, `Space` nhảy (`y > 0.5`), nhảy + `A` tạo `hit` `SMASH`, `0 console.error` (`phase8.spec.ts`, `8.6 s`) |
| P8-E02 | Đổi camera `C` | ✅ | `C` đổi `chase ↔ side` (`hud-camera-mode`), Local 2P khóa `'side'`, canvas không trống ở cả hai góc nhìn (`18.6 s`) |
| P8-E03 | Chạy nhanh trên HUD | ✅ | `Shift + ↑` 1 s → tốc độ `> 5.5 m/s`, `stamina-p1` giảm `> 0.15` (`aria-valuenow < 85`), nhả phím hồi lại (`4.0 s`) |

**Test cũ cập nhật tối thiểu (giữ nguyên ID, không nới ngưỡng)**
- `P6-U06` (`tests/unit/ui/settingsStore.test.ts`): bổ sung trường mới `cameraMode` vào đối tượng cấu hình kiểm tra lưu/đọc và fallback.
- Các fixture `PlayerSnapshot` trong `tests/unit/ai/{ai3d,bot,noCheat}.test.ts`, `tests/unit/input/inputFrame.test.ts` và `tests/integration/{botVsBot,botVsBot3d}.test.ts`: thêm trường `stamina` mới của interface `PlayerSnapshot`.

Tổng cổng: `npm run check` **199/199 xanh (59 file)** (`P3-U20` median `1.323 / 1.744 / 2.371 ms`; `P5-U09` Khó vs Khó `4.90` cú/pha, Khó vs Dễ `30/30`; `P7-U19` Khó vs Khó `5.15` cú/pha, Khó vs Dễ `30/30`) · `npm run test:e2e` **25/25 xanh (`2.5` phút)** · `npm run build` xanh: JS `201.27 kB` gzip (`747.60 kB` raw), CSS `2.56 kB` gzip (`9.44 kB` raw) · `git diff phase-7-done -- tests/fixtures` trống · `0 console.error`, `0 pageerror`.

**Kiểm tra trên trình duyệt** (`http://localhost:5173/?debug=1&test=1`, WebGL thật)

| Trận PvE (5 điểm, 1 ván) | Camera | Tỷ số (P1–Máy) | FPS (`debug-fps`) | Nhận xét đoán điểm rơi & điều khiển |
|---|---|---|---|---|
| 1. Dễ (`easy`) | Sau lưng (`chase`) | `0–5` | `60.0` | Nhìn rõ hướng trái/phải từ sau lưng; ước lượng độ sâu dựa nhiều vào vòng điểm rơi xanh và bóng cầu dưới sàn |
| 2. Thường (`normal`) | Sau lưng (`chase`) | `0–5` | `59.5–60.0` (min `54.2`) | Pha dài nhất `7` cú; cầu Clear tới `y = 10.55 m` camera lùi và ngẩng mượt giữ trọn cầu |
| 3. Khó (`hard`) | Sau lưng (`chase`) | `0–5` | `60.0` (min `58.0`) | `Q`/`E` xoay `±30°` và tự hồi giữa mượt; `Shift` rút `stamina-p1` (`100% → 82%`) rồi hồi (`97%`) |
| 4. Thường (`normal`, đối chiếu) | Ngang sân (`side`) | `0–5` | `60.0` (min `58.0`) | Đọc quỹ đạo cao/thấp và độ sâu `x` tức thì hơn; bù lại chiều ngang `z` bị nén theo trục nhìn nên vẫn cần vòng điểm rơi |

- [x] **Camera sau lưng (`chase`) & điều khiển**: luôn thấy sân đối thủ, không chóng mặt; `Q`/`E` xoay `±30°` rồi thả tự về giữa; cầu Clear cao > `6 m` camera lùi thêm `1.5 m` và ngẩng lên; `Shift` chạy nhanh giảm thanh thể lực và hồi khi nhả; `C` chuyển `Sau lưng ↔ Ngang sân` giữa trận không lỗi (`0 console.error`).
- Bằng chứng xác thực từ host (`BROWSER_HOST_FACTS`): `C:\Users\Admin\.gemini\antigravity\brain\e068790e-bd13-4b01-867b-82108e0c7baa\browser_evidence\e2a8b1a5-0a48-43d8-b1b2-8c85194cf16e\final_step_31.png` (màn kết quả `0–5` PvE Thường trên nền camera sau lưng, `FPS 60.0`, thanh thể lực P1/Máy và badge `Camera: Sau lưng (C)`).

**Người dùng nên tự thử**
- Chạy `npm run dev`, mở `http://localhost:5173/?debug=1`:
  - Chọn **Chơi với máy** (thử `Dễ` / `Thường` / `Khó`): camera mặc định là góc nhìn thứ 3 sau lưng P1 (`Sau lưng`).
  - Dùng `↑↓←→` để chạy theo hướng camera, `Space` nhảy, `A` đánh cao / nhảy đập, `S` đánh sát lưới, giữ `Shift` để chạy nhanh (xem thanh thể lực dưới tên ở góc trên), giữ `Q`/`E` để liếc sang hai bên ±30°, bấm `C` giữa trận để so sánh trực tiếp với camera ngang sân.
  - Vào **Cài đặt** → **Camera mặc định** để thử lưu `Sau lưng` / `Ngang sân`, tải lại trang kiểm tra bền vững, và xem bảng phím cập nhật trong **Hướng dẫn**.

**Lỗi đã biết / nợ kỹ thuật**
- Tiếp tục dùng người que Phase 6 (nhân vật gấu Minh / thỏ Lan làm ở Phase 9).
- Một số file vượt ngưỡng ~300 dòng (`src/shared/config.ts`, `src/client/main.ts`, `src/client/anim/keyframes.ts`, `src/shared/ai/bot.ts`, `src/shared/ai/predictor.ts`, `src/client/ui/matchUi.css`) — giữ ghi nhận để tách gọn khi phù hợp.

**Lệch so với spec**
- Không phát sinh sai lệch mới: `P8-U09` giữ nguyên rule hiện vòng điểm rơi sau khi cầu qua lưới theo `D-065` đã duyệt ngày 2026-12-09; `P8-E01` dựng tình huống đập nhảy từ giao cầu PvE để giữ rule sandbox MENU của `D-025`.

**Chuyển sang phase sau**
- Phase 9 — Nhân vật thú bông: gấu Minh và thỏ Lan (`src/shared/characters.ts`, `src/client/render/characters/{toonMaterial,bear,rabbit}.ts`, keyframe tay chân ngắn, animation tai & ăn mừng riêng, màn chọn nhân vật và màu áo).

---

### Phase 7 — Mô phỏng 3D: di chuyển 2 chiều, cầu bay 3D, 2 nút đánh — 2026-12-09

**Đã làm**
- **WP1** (`672cb82`): mở rộng `InputFrame` (`moveZ`, `aimSide`, `sprint`; nút đánh còn `'high' | 'soft' | null` theo D-055, bỏ `'power'`), `normalizeInputFrame` & `IDLE_INPUT_FRAME` (`src/shared/types.ts`, `P7-U01`), hằng số Phase 7 (`PLAYER_SIDE_LIMIT = 3.6`, `NET_HALF_SPAN = 3.05`, `HITBOX_LATERAL_HALF_LEN = 0.45`, `SERVER_Z = 0.8`, `SERVE_TARGET_Z = 1.3`, `AI_BASE_Z = 0`... trong `src/shared/config.ts`), di chuyển & phanh vector 2D kèm giữ fast-path 1D khi `z = 0` (`src/shared/player/playerSim.ts`, `P7-U02`..`P7-U04`), giới hạn bề rộng lưới `|z| <= NET_HALF_SPAN` (`src/shared/physics/shuttle.ts`, `flight.ts`, `P7-U05`, `P7-U06`), phân loại cú 2 nút bảng GAME_SPEC §15.3 (`src/shared/shots/shotTypes.ts`, `P3-U05`, `P7-U11`), trọng số AI §15.10 (`src/shared/ai/difficulty.ts`), bảng phím Local 2P / MENU (`W/A/S/D`, `Space`, `F/G`) và PvE (`←→↑↓`, `Space`, `A/S`) ở camera ngang (`src/client/input/keyboard.ts`), cập nhật HUD/Hướng dẫn/i18n (`src/client/ui/*`).
- **WP2** (`be5982c`): bộ giải cú đánh trong mặt phẳng đứng 3D (`src/shared/shots/{flightProbe,solverSearch,solverModes,shotSolver}.ts`) giữ bit-for-bit nhánh 2D khi `contact.z === 0 && targetSide === 0` (`P7-U07`..`P7-U09`), `aimSide` và nhiễu ngang Irwin–Hall (16 số uniform / cú, `src/shared/shots/{timing,resolveShot}.ts`, `P7-U12`, `P7-U13`), hitbox capsule nằm ngang trục Z không cấp phát (`src/shared/player/hitbox.ts`, `P7-U10`).
- **WP3** (`f6985c7`): luật biên dọc sân đơn `2.59 m` (`P7-U14`), giao cầu chéo ô và lỗi `SERVE_WRONG_COURT` / `"GIAO SAI Ô"` (`src/shared/rules/{serve,rallyJudge}.ts`, `P7-U15`), vị trí giao/nhận chéo `|z| = SERVER_Z = 0.8 m` và kẹp ô giao (`src/shared/match/{matchState,servePhase}.ts`, `P7-U16`), hook `forceLanding(x, z)` (`matchControl.ts`, `matchSim.ts`, `simHost.ts`, `appWiring.ts`), kiểm thử ngẫu nhiên 20 000 tick 3D (`P7-U20`).
- **WP4** (`57f748f`): AI 3D đọc quỹ đạo `(x, y, z)`, tính `landZ`, khoảng cách di chuyển 2D và vào capsule trong `src/shared/ai/predictor.ts` (`P7-U17`), `steerMove2D` kèm deadzone & phanh dự báo 2D, nhiễu & bỏ cầu biên dọc, `chooseAim2D`, giữ chuẩn D-049/không gian lận (`src/shared/ai/{types,difficulty,bot}.ts`, `P7-U18`, `P7-U19`), thu thập bảng thống kê 6 cặp bot đấu bot 3D.
- **WP5** (`12a1011`): nội suy và render `z` nhân vật ở client (`src/client/main.ts`), tốc độ chạy 2D cho animation (`src/client/anim/*`, `playerMesh.ts`), wireframe capsule nằm ngang (`src/client/render/hitboxDebug.ts`), marker 3D AI có `z` (`aiDebug.ts`), tô ô giao cầu chéo hợp lệ dưới sàn (`debugDraw.ts`), tọa độ 3 trục trên bảng `GỠ LỖI` (`ui/debugOverlay.ts`), tự động chọn profile phím PvE, test E2E `P7-E01`..`P7-E03` và cập nhật `P1-E02`, `P4-E01`, `P6-E02`.

**Kết quả test**

| ID | Mô tả ngắn | Kết quả | Ghi chú (số đo thực tế) |
|---|---|---|---|
| P7-U01 | `InputFrame` mở rộng | ✅ | Mặc định `moveZ = 0`, `aimSide = 0`, `sprint = false`; `normalizeInputFrame` kẹp `[-1, 1]`; bàn phím, bot, hook xuất đủ 7 trường (`tests/unit/input/inputFrame.test.ts`) |
| P7-U02 | Di chuyển chéo 2D | ✅ | Giữ `(1, 0)` 1 s → `|v| = 5.0` (±1%); giữ `(1, 1)` 1 s → `|v| = 5.0` (±1%), hướng `45°` (±0.5°), không nhanh hơn khi đi chéo (`playerSim3d.test.ts`) |
| P7-U03 | Phanh 2D | ✅ | Thả phím khi đang `5 m/s` hướng chéo → trượt `0.3125 m` (±0.03), giữ nguyên hướng trượt |
| P7-U04 | Biên ngang | ✅ | Giữ phím ngang 600 tick → `|z|` dừng đúng ở `PLAYER_SIDE_LIMIT = 3.6 m`; biên X giữ như `P1-U05` |
| P7-U05 | Lưới 3D | ✅ | Cầu cắt `x = 0, y = 1.3`: `|z| = 3.0` → `1 netHit`; `|z| = 3.10` (ngoài cột) → `0 netHit` (`collision3d.test.ts`) |
| P7-U06 | Bất biến khi quay | ✅ | 6 case fixture quay `15° / 30° / -30°` (`collideNet: false`): quãng bay, đỉnh `y`, `tLand` khớp (`±1 mm`, `±1 tick`); góc `0°` trùng từng bit Phase 2 (`flight3d.test.ts`) |
| P7-U07 | Solver 3D CLEAR | ✅ | Chạm `(-5.0, 2.6, 0)` đích `(6.0, z 2.0)` → rơi trong `5 cm`, tốc độ cao hơn ca thẳng; đích `z = 0` trùng `P3-U06` (`46.9 ± 0.3 m/s`, `shotSolver3d.test.ts`) |
| P7-U08 | Solver 3D + lưới | ✅ | SMASH `60 m/s` từ `(-4.0, 2.7, -1.5)` đích `(3.0, z 1.5)` → `adjusted = true`, độ cao tại `x = 0` `>= 1.624 m`, rơi trong sân đơn |
| P7-U09 | TWO_POINT chéo | ✅ | `NET_SHOT` từ `(-0.5, 1.2, 0.8)` clearance `0.08` đích `(0.5, z -0.8)` → qua lưới trong `[1.584, 1.624]`, rơi trong `5 cm` |
| P7-U10 | Hitbox capsule | ✅ | Lệch ngang `0.90 m` → `1 hit`; `1.00 m` → `0 hit`; cầu `60 m/s` bay chéo xuyên capsule giữa 2 tick được phát hiện đúng (`hitbox3d.test.ts`) |
| P7-U11 | Phân loại 2 nút | ✅ | Đủ mọi ô GAME_SPEC §15.3: `(overhead, high, airborne, 2.6)` → `SMASH`; standing `2.6` → `CLEAR`; airborne `2.1` → `CLEAR`; `mid/high` → `DRIVE`; `underhand/high` → `LIFT`; `soft` → `DROP/BLOCK/NET_SHOT`; `serve` → `HIGH_SERVE/LOW_SERVE` (`shotTypes.test.ts`) |
| P7-U12 | Aim ngang | ✅ | P1 `aimSide = +1` → `z = +1.8`; P2 `aimSide = +1` → `z = -1.8`; `aimSide = 0` → `z = 0`; kẹp `|z| <= 2.39` (`timing3d.test.ts`) |
| P7-U13 | Nhiễu ngang | ✅ | 2000 cú OK cùng đầu vào: độ lệch chuẩn `z` nằm trong `±10%` của `0.60 m`; 100 cú PERFECT trùng từng bit |
| P7-U14 | Biên dọc sân đơn | ✅ | RALLY: `(3.0, ±2.59)` → `IN`; `(3.0, 2.591)` và `(3.0, -2.60)` → `OUT` (`rules3d.test.ts`) |
| P7-U15 | Giao cầu chéo | ✅ | Điểm chẵn P1 (`z > 0`): `(3.0, -1.0)` → `IN`, `(3.0, 0.0)` → `IN`, `(3.0, +0.3)` → `SERVE_WRONG_COURT`; điểm lẻ & P2 đối xứng |
| P7-U16 | Vị trí giao/nhận 3D | ✅ | Sau `SERVE_SETUP`: giao `(∓2.6, ±0.8)`, nhận `(±3.0, ∓0.8)`; kẹp ngang `[0, 2.59]` hoặc `[-2.59, 0]` (`matchServe3d.test.ts`) |
| P7-U17 | AI dự đoán 3D | ✅ | 50 cú ngẫu nhiên có `z != 0`: điểm ứng viên và `(landX, landZ)` khớp `stepShuttle` trong `<= 0.02 m` (`ai3d.test.ts`) |
| P7-U18 | AI di chuyển 2D | ✅ | Clear tới `(6.0, z 2.0)`: bot Khó đạt khoảng cách 2D `<= 0.3 m` và đánh trả; đứng chờ `1 s`: `moveX` và `moveZ` đổi dấu `<= 2` lần |
| P7-U19 | Bot đấu bot 3D | ✅ | Khó vs Khó (20 pha): TB `4.15` cú/pha, `maxPlayerZ = 2.52 m`, `maxShuttleZ = 2.46 m` (`IN:19, NET:1`). Khó vs Dễ (30 ván 5 điểm): Khó thắng `30/30` (`100%`), TB `2.90` cú/pha (`botVsBot3d.test.ts`) |
| P7-U20 | Tất định và bền 3D | ✅ | 20 000 tick input ngẫu nhiên (`moveZ`, `aimSide`): 0 exception, tọa độ hữu hạn, 2 lần chạy giống hệt từng bit (`matchRandom3d.test.ts`) |
| P7-E01 | Local 2P, camera ngang, phím tạm | ✅ | P1 `KeyD` 500 ms → `x` tăng; `KeyS` 500 ms → `z` tăng; `Space` → `y > 0.5`; P2 `ArrowLeft` → `x` giảm; `0 console.error` (`phase7.spec.ts`) |
| P7-E02 | Giao cầu và biên dọc | ✅ | Menu Local 2P → `KeyF` giao → `RALLY` → `forceLanding(3.0, 2.8)` → `POINT_END`, popup `"CẦU RA NGOÀI"`, HUD `0–1` |
| P7-E03 | Hook 3D | ✅ | `setPlayerPos(0, -3, 1.2)` đúng `(x, z)`; `spawnShuttle` có `vz != 0` rơi khớp `simulateFlight` (`<= 0.01 m`) |

**Test cũ đã cập nhật theo D-055 và giao cầu chéo 3D (giữ nguyên ID, không nới ngưỡng)**

| ID / Test | Khẳng định cũ | Khẳng định mới | Lý do |
|---|---|---|---|
| `P1-E02`, `keyboard.test.ts` | Nhảy bằng `W` (`KeyW`), 3 nút `J/K/L`, PvE giống Local | Nhảy `Space`, 2 nút `F/G` (Local) và `A/S` (PvE), thêm `W/S` & `↑/↓` cho trục Z | D-055 / §15.11 bỏ nút Power và mở khóa di chuyển Z |
| `P3-U05` (`shotTypes.test.ts`) | Bảng 3 nút (`power/high/soft`) | Bảng 2 nút (`high/soft`) theo GAME_SPEC §15.3 | D-055 chuyển sang 2 nút đánh |
| `P3-U18`, `P3-E01`, `resolveShot.test.ts`, `rallySim.test.ts` | Jump smash dùng `swing: 'power'` | Jump smash dùng `swing: 'high'` | D-055 bỏ `'power'`, nhảy + nút cao >= `2.2 m` cho `SMASH` |
| `P4-E01`, `P6-E02` | Giao cầu bằng `KeyJ`, hướng dẫn 3 nút | Giao cầu bằng `KeyF`, hướng dẫn 2 nút + `Space` | D-055 / §15.11 |
| `P5-U07` (`difficulty.test.ts`) | Bảng trọng số §8.3 (có `smashWeightMult` khi đứng) | Bảng 6 hàng §15.10 (`willJump` + nút 2 nút) | GAME_SPEC §15.10 bỏ smash đứng |
| `P4-U13`, `matchServe.test.ts`, `matchRules.test.ts` | Thả cầu / vị trí giao đứng tại `z = 0`, return tại step `202` | Thả/nhận ở `z = ±SERVER_Z` / `-SERVE_TARGET_Z`, step `228` cho quỹ đạo chéo | GAME_SPEC §15.9 giao cầu chéo ô và quỹ đạo chéo dài hơn |
| `predictor.test.ts` | `FlightPrediction` không có `landZ`, candidate không có `z` | Thêm `landZ: null` và `z: 0` vào fixture kỳ vọng | Mở rộng `FlightPrediction` & `InterceptCandidate` sang 3D |
| `soundMap.test.ts`, `audioManager.test.ts`, `i18n.test.ts`, `swing.test.ts`, `simHost.test.ts` | Dùng `'power'`, 7 key reason cũ | Dùng `'high'`/`'soft'`, thêm `SERVE_WRONG_COURT` (`"GIAO SAI Ô"`), `InputFrame` 7 trường | D-055 & §15.9 |

**Thống kê bot đấu bot 3D (30 ván 5 điểm mỗi cặp) & so sánh baseline Phase 5**

| Cặp đấu (P1 vs P2) | Tỷ lệ thắng P1–P2 | Số pha / Tổng cú | TB cú/pha 3D (Phase 5 2D) | Phân phối cú (% tổng cú: CL / LI / SM / DR / DP / BL / NT / HS / LS) | Timing không giao (% P / G / O) |
|---|---|---|---|---|---|
| Khó vs Khó | 10–20 (33.3% – 66.7%) | 244 / 1239 | 5.08 / 4.08 *(8.57 / 7.57)* | 7.3 / 22.1 / 23.0 / 4.1 / 7.7 / 7.6 / 8.6 / 9.0 / 10.7 | 70.9 / 21.5 / 7.6 |
| Khó vs Thường | 30–0 (100.0% – 0.0%) | 189 / 790 | 4.18 / 3.18 *(6.95 / 5.95)* | 12.2 / 16.7 / 16.6 / 4.6 / 12.4 / 5.3 / 8.4 / 12.5 / 11.4 | 64.9 / 24.1 / 11.0 |
| Khó vs Dễ | 30–0 (100.0% – 0.0%) | 170 / 480 | 2.82 / 1.82 *(4.29 / 3.29)* | 2.3 / 18.5 / 9.0 / 9.0 / 6.0 / 10.8 / 9.0 / 16.5 / 19.0 | 52.3 / 28.1 / 19.7 |
| Thường vs Thường | 16–14 (53.3% – 46.7%) | 253 / 961 | 3.80 / 2.80 *(6.28 / 5.28)* | 14.3 / 14.0 / 13.1 / 4.2 / 13.7 / 4.8 / 9.6 / 13.1 / 13.2 | 54.5 / 32.5 / 13.0 |
| Thường vs Dễ | 28–2 (93.3% – 6.7%) | 204 / 596 | 2.92 / 1.92 *(4.05 / 3.05)* | 6.4 / 18.8 / 9.7 / 7.9 / 7.9 / 8.1 / 7.0 / 19.8 / 14.4 | 42.3 / 31.1 / 26.5 |
| Dễ vs Dễ | 20–10 (66.7% – 33.3%) | 257 / 726 | 2.82 / 1.82 *(4.86 / 3.86)* | 0.7 / 23.7 / 2.8 / 16.4 / 1.2 / 13.6 / 6.2 / 25.2 / 10.2 | 29.9 / 27.1 / 43.1 |

*Nhận xét so với baseline Phase 5*: chiều ngang `z` cùng `aimSmart` 2D làm pha cầu ngắn hơn và dứt điểm thực tế hơn (TB `Khó vs Khó` từ `8.57` xuống `5.08` cú/pha, tỷ lệ `SMASH` tăng từ `10.3%` lên `23.0%` nhờ nhảy đập chiếm `80%` trọng số khi nhảy; `Khó` thắng `100%` trước `Thường` và `Dễ`, `Thường` thắng `93.3%` trước `Dễ`).

Tổng cổng: `npm run check` **183/183 xanh (53 file)** (`P3-U20` median `1.530 / 2.128 / 3.393 ms`) · `npm run test:e2e` **22/22 xanh (`2.6` phút)** · `npm run build` xanh: JS `196.92 kB` gzip (`733.65 kB` raw), CSS `2.43 kB` gzip (`8.81 kB` raw) · `git diff phase-6-done -- tests/fixtures` trống · `0 console.error`, `0 pageerror`.

**Kiểm tra trên trình duyệt** (`http://localhost:5173/?debug=1&test=1`, WebGL thật)
- [x] **Local 2P camera ngang**: di chuyển chéo & ngang 2D (`KeyD + KeyS`: `(-3.00, 0.80)` → `(-2.37, 1.43)` ở RALLY, `(-2.60, 0)` → `(-2.01, 0.59)` ở sandbox); 2 nút đánh ở các độ cao và `SMASH 245 km/h PERFECT!` khi nhảy (`v0z = 16.05`).
- [x] **Aim ngang & Giao cầu chéo**: hiện vùng ô giao cầu chéo màu xanh dương trong suốt trên mặt sân khi `AWAIT_SERVE`, P1/P2 đứng chéo `±0.80 m`; `forceLanding(3.0, 1.0)` hiện `"GIAO SAI Ô"` (`SERVE_WRONG_COURT`); aim trái/phải làm cầu lệch rõ sang hai bên `z`.
- [x] **Biên dọc sân đơn & cột lưới**: `forceLanding(±3.0, 2.8)` hiện `"CẦU RA NGOÀI"` (`OUT`) với vòng đỏ ngoài biên dọc `2.59 m`; `spawnShuttle` qua `z = 3.10 m` (ngoài cột `3.05 m`) tới `x = 3.518 m` với `0 netHit`.
- [x] **PvE 3 độ khó & lớp gỡ lỗi 3D**: bot `Khó` & `Dễ` chạy ngang đón/về giữa mượt không rung (`Khó · Về giữa (@ 3.40, 0.00)`, `Dễ · Đón cầu (underhand/LIFT @ 5.59, -1.10)`), hiển thị 3 capsule hitbox nằm ngang trục Z và các marker AI 3D; `0 console.error`, `0 pageerror`.
- Ảnh bằng chứng lưu ngoài repo:
  - Browser subagent (`BROWSER_HOST_FACTS`): `C:\Users\Admin\.gemini\antigravity\brain\97d16d11-3c21-45c1-a2e7-2419b3e29edf\browser_evidence\7eb0985d-fd7a-4436-b426-413a450e948f\final_step_26.png` (PvE Dễ đang bay cầu chéo + capsule + marker AI)
  - Playwright WebGL script: `C:\Users\Admin\.gemini\antigravity\brain\97d16d11-3c21-45c1-a2e7-2419b3e29edf\screenshots\` (`p7_1_jump_smash_capsule.png`, `p7_2_diagonal_serve_box.png`, `p7_3_serve_wrong_court.png`, `p7_4_sideline_out.png`, `p7_5_pve_hard_crosscourt.png`).

**Người dùng nên tự thử**
- Chạy `npm run dev`, mở `http://localhost:5173/?debug=1`:
  - Chọn **2 người 1 máy**: P1 dùng `W/A/S/D` để chạy dọc + ngang sân (hoặc giữ chéo), `Space` nhảy, `F` đánh cao (nhảy + `F` trên cao ra `SMASH`), `G` đánh sát lưới; P2 dùng `↑↓←→`, `Numpad 0 / R-Ctrl` nhảy, `,` / `.` đánh. Quan sát ô giao cầu chéo sáng trên sân khi chuẩn bị giao.
  - Chọn **Chơi với máy** (thử `Dễ` / `Thường` / `Khó`): dùng `↑↓←→`, `Space`, `A` (đánh cao), `S` (sát lưới) để đánh chéo góc và quan sát bot chạy ngang đón cầu cùng capsule hitbox khi bật `?debug=1`.

**Lỗi đã biết / nợ kỹ thuật**
- Tiếp tục dùng camera nhìn ngang và người que của Phase 6 (chưa chuyển camera sau lưng / thú bông theo đúng phạm vi Phase 7).
- Trường `sprint` đã có trên `InputFrame` và được chuẩn hóa hợp lệ, nhưng chưa tăng tốc / chưa có thể lực cho đến Phase 8.
- Một số file vượt ngưỡng ~300 dòng (`src/shared/config.ts` ~937, `src/client/main.ts` ~528, `src/shared/ai/bot.ts` ~385, `src/shared/ai/predictor.ts` ~379) — ghi nhận để tách gọn khi phù hợp.

**Lệch so với spec**
- Không phát sinh sai lệch mới ngoài các quyết định `D-054..D-064` đã duyệt.

**Chuyển sang phase sau**
- Phase 8 — Camera sau lưng (góc nhìn thứ 3) & điều khiển mới: `chaseCamera.ts`, chuyển camera `C` (`chase` / `side`), xoay `Q`/`E`, `cameraRelativeToWorld`, chạy nhanh `Shift` + thanh thể lực `stamina` trong `src/shared/player/`, animation `run_side`/`lunge`, vòng điểm rơi luôn hiện khi cầu bay.

---

### Điều chỉnh plan theo thiết kế 3D góc nhìn thứ 3 — 2026-12-08 (đã duyệt, chưa sửa code)

- Nguồn: `docs/DESIGN_CONCEPT.md`, `docs/thiet-ke-nhan-vat-vat-pham.pdf` (bản phác thảo v0.1).
- Đã sửa tài liệu: `ROADMAP.md` (Phase 7–13 mới; online cũ thành Phase 12, tùy chọn cũ thành Phase 13), `GAME_SPEC.md` (§15 mới và ghi chú dẫn ở các mục cũ), `AGENTS.md` (§2, §3, §4, §8, §9, §11), `DECISIONS.md` (D-054..D-064, trạng thái Đề xuất).
- Người dùng duyệt toàn bộ D-054..D-064 trong chat ngày 2026-12-08. Chưa sửa code. `PROMPTS.md` cập nhật prompt và việc của người dùng cho Phase 7–13.

---

### Phase 6 — Nhân vật, animation, âm thanh, giao diện — 2026-12-01

**Đã làm**
- WP1 (`dc8a805`): thêm hằng số & kiểu Phase 6 (`src/shared/config.ts`, `src/shared/types.ts`), phát hiện tiếng giày `squeak` kèm cooldown `0.35 s` (`src/shared/player/playerSim.ts`, `rallyState.ts`, `rallySim.ts`, `P6-U04`), tách hàm thuần `isInBounds` (`src/shared/rules/rallyJudge.ts`), theo dõi thống kê trận `MatchStats` và `lastRallyWinner` (`src/shared/match/matchStats.ts`, `matchState.ts`, `matchFlow.ts`, `matchSim.ts`, `servePhase.ts`, `matchStats.test.ts`), ghi `D-051..D-053` vào `docs/DECISIONS.md`.
- WP2 (`b88eb39`): state machine animation 10 trạng thái (`src/client/anim/types.ts`, `stateMachine.ts`, `P6-U01`), hệ thống keyframe xoay khớp 3D + động học thuận kiểm tra đầu vợt (`src/client/anim/keyframes.ts`, `P6-U02`) và bộ trộn crossfade `0.10 s` không cấp phát (`src/client/anim/animController.ts`).
- WP3 (`0a0e452`): dựng nhân vật người que 3D + vợt bằng hình học Three.js (`src/client/render/stickFigure.ts`, `playerMesh.ts`), hiệu ứng `InstancedMesh` tia lửa chạm cầu / vệt smash / bụi sàn (`src/client/render/vfx.ts`), làm nổi vệt smash (`trail.ts`), rung camera khi smash (`camera.ts`), bật/tắt bóng đổ (`scene.ts`), và mũi tên chỉ báo cầu bay vượt mép trên khung nhìn (`src/client/ui/offscreenIndicator.ts`).
- WP4 (`6a42b5d`): ánh xạ thuần `SimEvent → SoundTrigger` kèm pan stereo `±0.6` và dời `swing` `0.05 s` (`src/client/audio/soundMap.ts`, `P6-U03`), tổng hợp 10 SFX bằng Web Audio API không dùng file ngoài (`src/client/audio/synth.ts`), `AudioManager` tự mở khóa khi tương tác đầu tiên và chạy im lặng khi thiếu/lỗi `AudioContext` (`src/client/audio/audioManager.ts`, `P6-U05`).
- WP5 (`41e7c6a`): lưu/đọc cài đặt qua `localStorage` (`src/client/ui/settingsStore.ts`, `P6-U06`), bổ sung màn hình Cài đặt (`settingsScreen.ts`), Hướng dẫn (`guideScreen.ts`), giữ chỗ Chơi online Phase 7 (`onlineScreen.ts`), mở rộng menu chính (`menu.ts`) và màn kết quả kèm bảng thống kê `THỐNG KÊ TRẬN ĐẤU` (`resultScreen.ts`), cập nhật từ điển tiếng Việt (`src/client/ui/i18n/vi.ts`, `P6-U07`), nối hoàn chỉnh vào `matchUi.ts`, `appWiring.ts`, `testHooks.ts`, `main.ts` (đồng thời xử lý 2 món nợ Phase 4: vòng IN/OUT theo `rallyEnd`/`isInBounds` và dừng `shotPopup` khi `PAUSED`).
- WP6 (`c34b3d4`): viết `tests/e2e/phase6.spec.ts` (`P6-E01`..`P6-E03`) và sửa lỗi `onSettingsChange` ẩn nhầm bảng debug `/?debug=1` khi bấm chọn điểm ở menu.

**Kết quả test**

| ID | Mô tả ngắn | Kết quả | Ghi chú (số đo thực tế) |
|---|---|---|---|
| P6-U01 | Ánh xạ animation | ✅ | Kiểm đủ cả 10 trạng thái (`idle`, `run_forward`, `run_back`, `jump`, `swing_overhead`, `swing_mid`, `swing_underhand`, `serve`, `celebrate`, `disappointed`) cho cả P1 (`facing=+1`) và P2 (`facing=-1`), gồm ưu tiên vung khi đang nhảy |
| P6-U02 | Khung chạm cầu | ✅ | Cả 4 clip vung (`swing_overhead`, `swing_mid`, `swing_underhand`, `serve`) có khung chạm tại đúng `0.15 s` (`0` tick lệch so với `SWING_WINDUP + SWING_ACTIVE / 2`), đầu vợt FK nằm trong bán kính hitbox tương ứng; crossfade `0.10 s` hoàn tất trước mốc chạm |
| P6-U03 | Ánh xạ âm thanh | ✅ | Đủ 9 `ShotType` (`SMASH` → `hit_smash`, `DROP/NET_SHOT/BLOCK/LOW_SERVE` → `hit_soft`, `CLEAR/LIFT/DRIVE/HIGH_SERVE` → `hit_normal`), `rallyEnd` → `whistle`, `gameEnd/matchEnd` → `applause`, `netHit` → `net`, `land` → `land`, `squeak` → `squeak`, `swing` dời `0.05 s` với âm lượng `power > high > soft`, pan stereo `±0.6` tại `±6.7 m` |
| P6-U04 | Giới hạn squeak | ✅ | Đổi hướng liên tục `2 s` (`240` tick) ở `5 m/s` trên `stepPlayer` và `stepRally` → tối đa `6` lần `squeak` (cooldown `0.35 s` = `42` tick); không phát khi `|vx| ≤ 3.0 m/s`, trên không, tăng tốc cùng chiều, hoặc kẹp tường |
| P6-U05 | Không có AudioContext | ✅ | Trong Node (không `AudioContext`) và mock constructor/`resume` ném lỗi → `getState() = 'unavailable'` / `'suspended'`, mọi lời gọi `unlock`/`play`/`handleEvents`/`dispose` chạy im lặng không ném lỗi |
| P6-U06 | Cài đặt `localStorage` | ✅ | Lưu và đọc lại đủ 7 trường cài đặt; JSON hỏng/giá trị sai được chuẩn hóa về mặc định; `localStorage` ném `SecurityError`/`QuotaExceededError` → trả mặc định, `saveSettings` trả `false` |
| P6-U07 | Kiểm tra i18n `vi.ts` | ✅ | Quét tĩnh toàn bộ `src/client/ui/**/*.ts` → `0` key thiếu trong `vi.ts`, mọi chuỗi lá không rỗng, đủ key cho toàn bộ enum (`ShotType`, `RallyEndReason`, `SwingPhase`, `SwingKind`, `DifficultyPreset`) |
| P6-E01 | Ảnh màn hình trận đấu | ✅ | Chụp `<canvas>` `1280×720` trong `RALLY`: `stdDev = 20.79`, `colorBuckets = 87` (không trống), `0 console.error`, `0 pageerror` |
| P6-E02 | Điều hướng mọi màn hình menu | ✅ | Chuột + bàn phím (`Enter`, `Escape`) qua Menu chính, Cài đặt (lưu bền `pointsToWin=21`, `gameSpeed=1.15`, `shadowsEnabled=false` qua `page.reload()`), Hướng dẫn, Chơi online (Phase 7), Tạm dừng, Kết quả (đủ `result-stats`), `0 console.error`, `0 pageerror` |
| P6-E03 | Mở khóa AudioContext | ✅ | Bấm nút đầu tiên (`menu-guide`) trên Chromium → `getAudioState()` chuyển từ `uninitialized` sang `'running'`, `0 console.error`, `0 pageerror` |

Test không ID mới (5 test): `tests/unit/match/matchStats.test.ts` (2 test đếm `MatchStats` và tích hợp `MatchSim`), `tests/unit/anim/keyframes.test.ts` (1 test tất cả keyframe hữu hạn + crossfade `0.10 s`), `tests/unit/audio/audioManager.test.ts` (1 test kẹp âm lượng `[0, 1]` + reject `resume`).

Tổng cổng: `npm run check` **164/164 xanh (41 file)** · `npm run test:e2e` **19/19 xanh (1.9 phút)** · `npm run build` xanh: JS `193.71 kB` gzip (`723.76 kB` raw), CSS `2.43 kB` gzip (`8.81 kB` raw) · `0 console.error`, `0 pageerror`.

**Kiểm tra trên trình duyệt** (`http://localhost:5173/?debug=1&test=1`, WebGL thật)
- [x] **FPS trên debug overlay**: `60.0 FPS` ở Menu và khi `RALLY` (`60.0 / 60.0 / 60.0 / 46.3 (trùng lúc chụp ảnh) / 60.0`, `58.2 FPS` khi cầu rơi từ `y = 48.1 m`, `58.0 FPS` ở `MATCH_END`, bước mô phỏng `0.100 ms`), đạt yêu cầu `≥ 55 FPS`.
- [x] **Người que 3D, vợt, animation & VFX**: người que 3D P1 (áo/băng đầu xanh dương) và P2 (cam) cầm vợt khung elip + mặt lưới có bóng đổ trên sân; animation vung/chạy/hồi vợt đồng bộ khung chạm hitbox; trail và marker điểm rơi hiển thị rõ.
- [x] **Camera động & mũi tên ngoài khung**: bắn `Clear cuối sân` camera lùi theo đỉnh `8.25 m` mượt mà; thả cầu ở `y = 50 m` hiện mũi tên chỉ báo `▲ 48.1 m` ở mép trên màn hình.
- [x] **UI đầy đủ & thống kê**: Menu chính, Cài đặt, Hướng dẫn, Chơi online (giữ chỗ Phase 7), Tạm dừng, Kết quả `0–5` hiển thị đúng `THỐNG KÊ TRẬN ĐẤU` (`Số cú Smash`, `Smash nhanh nhất`, `Pha cầu dài nhất: 2 cú`, `Tỷ lệ PERFECT: P1: — / Máy: 100%`). `0 console.error`.
- [ ] **Nghe âm thanh trên loa thật**: trình duyệt tự động không nghe được âm thanh vật lý từ loa (đã kiểm `AudioContext.state === 'running'` tự động ở `P6-E03` và `0` lỗi Web Audio); chuyển phần đánh giá chất lượng âm thanh sang mục "Người dùng nên tự thử".
- Ảnh bằng chứng lưu ngoài repo: `C:\Users\Admin\.gemini\antigravity\brain\6c8a6fd7-efa7-4fa1-92d0-87361b5b96d4\browser_evidence\c459b26e-a4db-4fa1-92d0-87361b5b96d4\final_step_24.png` (màn kết quả `0–5` kèm `FPS 58.0`), cùng các ảnh chụp từng bước trong phiên kiểm tra (`step_4_shot_1.png` menu, `step_6_shot_1.png` cài đặt, `step_6_shot_2.png` hướng dẫn, `step_14_shot_1.png` mũi tên ngoài khung `▲ 48.1 m`, `step_20_shot_1.png` pha cầu RALLY `CLEAR 249 km/h PERFECT!` ở `60.0 FPS`).

**Người dùng nên tự thử**
- Chạy `npm run dev`, mở `http://localhost:5173/?debug=1` (bật loa), bấm **Cài đặt** / **Hướng dẫn** để nghe tiếng click UI, đổi thử tốc độ / bóng đổ / âm lượng và tải lại trang để kiểm tra lưu `localStorage`.
- Vào **Chơi với máy** (hoặc **2 người 1 máy**) để trực tiếp đánh giá:
  - Chuyển động người que 3D, vợt chạm cầu khi vung cao/giữa/thấp/giao cầu, bước chân chạy không trượt rõ rệt.
  - 10 âm thanh Web Audio tổng hợp: tiếng vút `swing` khớp pha vung, `hit_smash` ("chát" đanh kèm rung camera + vệt sáng), `hit_soft` ("bộp" nhẹ khi Drop/Net shot), tiếng rít giày `squeak` khi đổi hướng gấp ở tốc độ cao, tiếng lưới `net`, còi `whistle` khi hết pha và vỗ tay `applause` khi hết ván, kèm hiệu ứng pan stereo trái/phải theo vị trí trên sân.
  - Camera động theo cầu Clear cao và mũi tên chỉ báo khi cầu vượt mép trên màn hình.

**Lỗi đã biết / nợ kỹ thuật**
- Đã xử lý xong 2 món nợ từ Phase 4: vòng IN/OUT debug dùng kết quả `rallyEnd` trong trận (`isInBounds` ở sandbox MENU), và `shotPopup` tạm dừng đếm ngược khi `PAUSED`.
- Một số file Phase 6 vượt ngưỡng gợi ý ~300 dòng (`src/client/anim/keyframes.ts` 677 dòng, `src/client/render/stickFigure.ts` 352 dòng, `src/client/ui/matchUi.ts` 323 dòng, `src/client/ui/matchUi.css` 467 dòng) — ghi nhận để tách gọn khi cần.
- Các nợ giữ nguyên từ các phase trước (`D-046` `P3-U20` có thể vọt > 3 ms nếu chạy song song với tác vụ CPU nặng; `TestSnapshot.lastEvents` giữ lịch sử tới 512 sự kiện; `HIGH_SERVE` từ biên chạm trần 120 m/s; `autoPause` khi ẩn tab chưa có e2e riêng).

**Lệch so với spec** (chi tiết trong `docs/DECISIONS.md`)
- `D-051` (**Đã duyệt**): bổ sung `getAudioState()` tùy chọn vào `BadmintonTestHooks` cho `P6-E03`.
- `D-052` (**Đã duyệt**): giữ nguyên sự kiện `swing` phát ở đầu `WINDUP`, dời lịch SFX `swing` `+0.05 s` ở `AudioManager`; hoãn slow-motion tùy chọn sang Phase 8f.
- `D-053` (**Đã duyệt**): thêm màn hình giữ chỗ `Chơi online` (`online-screen`) cho Phase 7.

**Chuyển sang phase sau**
- (Đã thay bằng lộ trình 3D, D-054: Phase 7 mới là Mô phỏng 3D; online chuyển sang Phase 12.) Phase 7 — PvP online: `src/shared/net/protocol.ts`, `validate.ts`, interface `NetTransport` + transport giả lập, Colyseus `MatchRoom` server-authoritative, client `onlineSession.ts` (prediction + reconciliation + interpolation), mở khóa giao diện phòng chơi thay thế màn giữ chỗ `online-screen`.

---

### Nghiệm thu Phase 5 — 2026-12-01

Người dùng yêu cầu nghiệm thu lại Phase 5, không viết tính năng mới. Tag `phase-5-done` giữ nguyên ở `15d62eb` (không dời tag đã push); các bản sửa nằm ở các commit sau tag.

**Kết quả nghiệm thu**

| # | Hạng mục | Trước khi sửa (`15d62eb`) | Sau khi sửa (`aef4302`) |
|---|---|---|---|
| 1 | `npm run check` | ✅ 148/148, 32 file (23 s) | ✅ 153/153, 33 file, 3/3 lần liên tiếp (19–23 s), cộng 1 lần trên `main` sau merge |
| 1 | `npm run test:e2e` | ✅ 16/16 (65 s) | ✅ 16/16 (81 s, cổng 5173 thật) |
| 1 | `npm run build` | ✅ JS 178.96 kB gzip, CSS 1.99 kB | ✅ không đổi |
| 2 | Đủ 13 ID Phase 5 | ✅ | ✅ |
| 2 | Test yếu hơn ROADMAP | ⚠️ P5-U03, U04, U07, U08, U09, U11, E01 (Nhỏ) | ✅ đã làm chặt (chỉ thêm assert, không nới, Audit soát diff) |
| 3 | Chuỗi cấm trong `src/shared` | ✅ | ✅ |
| 3 | Magic number, cấp phát vòng nóng, logic trong render | ✅ (predictor chỉ cấp phát ở PLAN, tối đa 2 lần mỗi cú) | ✅ |
| 3 | Seed RNG của bot | ❌ XOR hai lần, RNG bot trùng RNG bốc thăm và RNG nhiễu timing | ✅ sửa (D-050) |
| 3 | Sân tập MENU sau PvE | ❌ bot chiếm P2, phím P2 bị bỏ qua | ✅ sửa (D-050) |
| 3 | Lệch spec chưa ghi | ⚠️ 6 mở rộng hành vi bot | ✅ D-049 đã duyệt, GAME_SPEC §8.2 đã cập nhật |
| 4 | Checklist trình duyệt | — | ✅ (xem dưới) |

**Đã làm**
- Audit (Haiku) chạy cổng trên `15d62eb` và trên nhánh sửa; Reviewer (Opus) đối chiếu 13 ID với ROADMAP, luật §5, §8; Thực thi (Sonnet) sửa trong worktree `p5-acceptance`, merge fast-forward vào `main`.
- `280b569` A1: `simHost.ts` truyền thẳng `cfg.seed` cho bot (bot tự XOR một lần). Test hồi quy `tests/unit/client/simHost.test.ts` (150 seed có P2 giao đầu): đỏ trước khi sửa `expected 1.15 to be less than 1.15` (độ trễ giao đầu của bot min `1.1500 s`, max `1.5000 s`, TB `1.3143 s`); sau sửa min `0.8000 s`, max `1.5000 s`, TB `1.1697 s` (đúng GAME_SPEC §7.3).
- `267d44d` A2: bot chỉ chạy khi `mode === 'pve' && phase !== 'MENU'`. Test hồi quy đỏ trước khi sửa `expected 0 to be greater than or equal to 0.5`; sau sửa P2 đi `2.6 → 0.517` bằng phím. Đối chứng: trong RALLY của trận PvE phím P2 vẫn bị bỏ qua. Đã tái hiện lỗi trên Chrome thật trước khi sửa (giữ `←` 60 tick ở MENU: P2 không chạy, `D` của P1 vẫn chạy).
- Làm chặt test (`4eb1ce9`..`0cedb27`, `476d471`):
  - P5-U03: bot tới ±0.3 m quanh `standX` ở step `79`, cú đánh ở step `247` (ngưỡng ≤ `229`); `standX = 5.863` so với giá trị độc lập từ fixture `clear_from_back` `5.943` (lệch `0.08 m`).
  - P5-U04: thêm ca cú CLEAR thật của bot, 144 tick sau: `x = 3.379` (Khó), `3.377` (Thường).
  - P5-U07: so với bảng viết cứng §8.3 × §8.4 (Dễ `0.2903/0.3871/0.3226`, Thường `0.45/0.30/0.25`, Khó `0.5339/0.2542/0.2119`), không còn tự tham chiếu.
  - P5-U08: cấm thêm alias `@shared/player`, `@shared/match`; quét tĩnh cấm `ai/*` đọc `.v0`, `.targetDepth`, `.adjusted` của sự kiện `hit` (kiểm đột biến `ev?.v0` → đỏ).
  - P5-U09: thêm `cú không giao / pha ≥ 3` (đo `180/20 = 9.0`).
  - P5-U11: ca B đủ `120` mẫu; ca C mới chờ trong RALLY lệch base ±0.03 / ±0.2 m, 3 độ khó: `0` lần đổi dấu.
  - P5-E01: `step(276)` vào AWAIT_SERVE rồi `step(2400)` (đúng 20 s), assert `tick` tăng đúng 2400, bot ≥ 2 điểm, ≥ 2 lần giao, P1 0 điểm.
- `32ae269` sửa comment `AI_JUMP_COMMIT_TOL_M` (khoảng cách ngang). `284e520`, `aef4302` ghi D-049, D-050.
- Reviewer duyệt nhánh sửa: ĐẠT, 3 lỗi Nhỏ (assert P5-U09 ban đầu tương đương assert cũ; hai chỗ mô tả D-049 lệch code), đã sửa ở `476d471`, `aef4302`.

**Kiểm tra trên trình duyệt** (Chrome thật, GPU, 60 FPS, `http://localhost:5173/?debug=1&test=1`)
- [x] Menu: chọn Khó/Dễ/Thường và 5 điểm bằng chuột thật, `aria-pressed` đúng, `getState()` cho `mode = pve` và đúng `difficulty`.
- [x] Chơi 1 ván 5 điểm mỗi mức (P1 do bot Thường điều khiển qua `setInput` + `step` từng tick, nạp `src/shared/ai/bot.ts` từ Vite dev server):
  - **Dễ**: P1 thắng `5–2`; bot chủ yếu `LIFT` 9, `BLOCK` 2, `NET_SHOT` 2; timing PERFECT 7 / GOOD 4 / OK 4; pha dài nhất 10 cú.
  - **Thường**: P1 thắng `5–2`; bot `LIFT` 8, `CLEAR` 5, `DROP` 2, `SMASH` 1; PERFECT 11 / GOOD 6 / OK 3; pha dài nhất **22 cú**, có pha 14 cú.
  - **Khó**: 3 ván: P1 thắng `5–3` (bot `SMASH 245 km/h` ×3, PERFECT 14 / GOOD 4), rồi bot thắng `5–0` (pha 15 cú) và `5–1` (smash nhảy `245 km/h` PERFECT, P2 `y = 0.50`, điểm chạm `(5.80, 3.32)`).
- [x] Không rung lắc: trong ván Khó cuối, `vx` của bot đổi dấu tối đa `2` lần trong mọi cửa sổ 1 s.
- [x] Debug: dòng `Kế hoạch AI` hiện `Khó · Đón cầu (overhead/CLEAR @ 6.26)`, `Về giữa (@ 3.40)`; marker 3D (cầu dây cyan điểm chạm, vòng đứng, đường đi) hiện đúng; `F3` ẩn overlay.
- [x] `0 console.error` (đọc console sau khi tải lại `/?debug=1`).
- [ ] Bỏ cầu ra ngoài ở mức Khó chưa dựng được trên trình duyệt (hook tạo cầu chỉ chạy ở MENU, D-025), chỉ có unit `P5-U05` (≥ 95/100).
- Giới hạn: P1 là bot chứ không phải người chơi bằng tay; không có GIF (công cụ chụp chậm hơn pha cầu), thay bằng ảnh dừng hình.
- Ảnh (ngoài repo) trong `C:\Users\Admin\AppData\Local\Temp\claude-chrome-screenshots-6M4G5V\`: `screenshot-1796109098539-0.jpg` (menu), `screenshot-1796109484511-6.jpg` (bot Khó đón cầu, marker 3D), `screenshot-1796109566751-7.jpg` (SMASH 245 km/h PERFECT), `screenshot-1796109410199-5.jpg` (kết quả Dễ `5–2`), `screenshot-1796109334569-2.jpg` (kết quả Khó `5–3`).

**Lỗi đã biết / nợ kỹ thuật (mới)**
- `TestSnapshot.lastEvents` trả về toàn bộ lịch sử sự kiện (tối đa `MAX_STORED_EVENTS = 512`), không phải sự kiện của step cuối như tên gọi; script kiểm dễ hiểu nhầm. Chưa sửa (đổi nghĩa hook có thể ảnh hưởng e2e cũ).
- Trang bị chuyển PAUSED khi trình duyệt tự động hóa chiếm focus (D-039), nên script kiểm phải bấm "Tiếp tục" trước khi `step`.
- `tests/unit/client/` lệch quy ước "tests/unit trùng cấu trúc src/shared" (simHost không dùng DOM/three nên chạy được trong Node). Test hồi quy A1 dùng lại ID `P5-U10`.
- P5-U08 quét tĩnh chưa bắt destructuring trong tham số hàm.
- Tắt `npm run dev` bằng dừng task để sót tiến trình con `vite` giữ cổng 5173; cần kiểm `netstat` trước e2e.

**Lệch so với spec** (chi tiết trong DECISIONS.md)
- `D-049` (**Đã duyệt** ngày 2026-12-01): 6 mở rộng hành vi bot so với GAME_SPEC §8.2 (phanh dự báo trong `steerMoveX`, điều kiện nhảy smash theo `AI_JUMP_COMMIT_TOL_M`, ứng viên khẩn cấp / lọc tầm với / fallback, `AI_SERVE_LOW_PROB`, phản xạ khi không thấy `hit`, về base trong lúc phản xạ). GAME_SPEC §8.2 đã cập nhật cho khớp code; không đổi code.
- `D-050`: sửa seed bot và bot chiếm P2 ở MENU. Hệ quả: trận PvE cùng seed cho chuỗi hành vi bot khác trước khi sửa.

---

### Phase 5 — AI đối thủ — 2026-12-01

**Đã làm**
- WP1 (`234032e`): thêm kiểu `AiDifficultyParams`, `AiSwingKind`, `InterceptCandidate`, `FlightPrediction`, `BotObservation`, `BotDebugPlan`, `BotController` (`src/shared/types.ts`, `src/shared/ai/types.ts`), hằng số AI (`src/shared/config.ts`: `AI_BASE_X`, `AI_DIFFICULTY_PARAMS`, `AI_SHOT_WEIGHTS`, màu debug...), mở rộng `TestSnapshot` (`mode`, `difficulty`) và `MatchSim.setDifficulty()` (chỉ MENU, `matchControl.ts`, `matchSim.ts`), ghi D-046..D-048 vào `docs/DECISIONS.md`.
- WP2b (`10a9b59`): `src/shared/ai/difficulty.ts` (`getDifficultyParams`, `getNormalizedShotWeights`, `chooseShotType`, `shotToSwingButton`, `chooseAim`) và `tests/unit/ai/difficulty.test.ts` (`P5-U07` + 5 test không ID).
- WP2a (`3b47056`): `src/shared/ai/predictor.ts` (`predictIntercepts`, `selectCandidate`, `standXForCandidate`, `estimateTravelTimeS`, `clampBotStandX`, `hitboxSpecForKind`) và `tests/unit/ai/predictor.test.ts` (`P5-U01`, `P5-U02` + 5 test không ID).
- WP3a (`4e617ba`): `src/shared/ai/bot.ts` (`createBotController` tái dùng buffer, vòng quyết định §8.2 hai chặng PLAN #1/#2, phanh chống rung lắc `steerMoveX`, giao cầu, bỏ cầu ra ngoài, nhảy smash, về vị trí cơ sở), `tests/unit/ai/bot.test.ts` (`P5-U03`..`P5-U06`, `P5-U10`..`P5-U11` + 2 test không ID) và `tests/unit/ai/noCheat.test.ts` (`P5-U08` runtime + static).
- WP3b (`e8551ff`): `tests/integration/botVsBot.test.ts` (`simulateBotMatches` và test tích hợp `P5-U09`).
- WP4a (`aa33daa`): chọn độ khó PvE ở menu (`Dễ / Thường / Khó`), nút `Chơi với máy`, nhãn HUD/kết quả `Máy`, dòng `Kế hoạch AI` trên debug overlay, chuỗi tiếng Việt trong `src/client/ui/i18n/vi.ts`.
- WP4b (`f4f6407`): vẽ 3D kế hoạch AI `src/client/render/aiDebug.ts` (vòng đứng tím/đỏ `AiDebugStandRing`, cầu dây cyan điểm chạm `AiDebugInterceptSphere`, đường nối `AiDebugTargetPath`, cấp phát trước 100%).
- WP4c (`35e15e2`): nối bot P2 vào `src/client/simHost.ts` (tái dùng `botObs`, `setDifficulty`, `getAiDebugPlan`), `appWiring.ts`, `main.ts`, và `tests/e2e/phase5.spec.ts` (`P5-E01`, `P5-E02`).

**Kết quả test**

| ID | Mô tả ngắn | Kết quả | Ghi chú (số đo thực tế) |
|---|---|---|---|
| P5-U01 | Độ chính xác dự đoán (nhiễu 0) | ✅ | 50/50 cú ngẫu nhiên (`CLEAR`, `DROP`, `DRIVE`, `SMASH`, `LIFT`, `NET_SHOT`, seed `20260501`): `landX` và tọa độ các ứng viên khớp `stepShuttle` trong `≤ 0.02 m` |
| P5-U02 | Chọn ứng viên | ✅ | `clear_from_back` rơi `≈ 6.0 m`: Normal kịp → `overhead` đứng; trễ → `mid`/`underhand`; Easy (`preferLatestCandidate`) → `underhand` |
| P5-U03 | Bot Khó di chuyển | ✅ | `clear_from_back` từ `x = 3.4`: bot Khó tới trong `±0.3 m` quanh `standX` và đánh trả thành công trước khi cầu chạm sàn |
| P5-U04 | Về vị trí cơ sở | ✅ | Cả P1 và P2 từ `±6.0 m` và `±1.0 m`: sau `1.2 s` (`144` tick) đều nằm trong `±0.5 m` quanh `±3.4 m` |
| P5-U05 | Bỏ cầu ra ngoài | ✅ | Cầu rơi `x = 7.3 m` (ngoài `0.6 m`), 100 seed: bot Khó không vung `≥ 95/100`; bot Dễ vung `≥ 30/100` |
| P5-U06 | Thời gian phản xạ | ✅ | Bot Dễ không đổi `InputFrame` trước `380 ms` (`45` tick) ở cả `CLEAR` và `SMASH` qua lưới trước `380 ms` (~`110 ms`), chỉ phản xạ sau `380 ms` |
| P5-U07 | Phân phối cú | ✅ | 1000 quyết định `"overhead, x = 3.0 m"` trên Easy, Normal, Hard: tần suất mọi loại cú nằm trong `±5%` trọng số chuẩn hóa |
| P5-U08 | Không gian lận | ✅ | Runtime: `bot.update(obs)` chỉ trả `InputFrame` hợp lệ, không đột biến `BotObservation` đã `deepFreeze`. Static: `src/shared/ai/*.ts` không import `../player`/`../match`, không chứa symbol ghi state |
| P5-U09 | Bot đấu bot | ✅ | Khó vs Khó (20 pha, seed `20260510`): `200` cú (`180` non-serve), TB `10.00` cú/pha (`IN:13, NET:4, OUT:3`). Khó vs Dễ (30 ván 5 điểm, seed `20260601`): Khó thắng `30/30` (`100%`), TB `4.38` cú/pha (`IN:160, NET:10, OUT:5`) |
| P5-U10 | Bot giao cầu | ✅ | Easy, Normal, Hard (cả P1 & P2): đều giao cầu và vào `RALLY` trong `≤ 2.0 s` (`240` tick) |
| P5-U11 | Không rung lắc | ✅ | Chờ ở base và sau khi tới `standX` giữ vị trí trong `1.0 s` (`120` tick): `moveX` đổi dấu `≤ 2` lần |
| P5-E01 | PvE Thường, P1 đứng yên 20 s | ✅ | Seed draws server 1, bấm Thường + `Chơi với máy`, `step(2400)`: `mode = pve`, bot ghi điểm (`points[1] >= 1 || games[1] >= 1`), `0 console.error`, `0 pageerror` |
| P5-E02 | Đổi độ khó trong menu | ✅ | Chọn Dễ → `aria-pressed="true"`, `difficulty = 'easy'`; chọn Khó → vào trận `hard`; thoát menu chọn Thường → vào trận `normal`; `0 console.error`, `0 pageerror` |

Test không ID đáng kể (13 test mới trong 24 test Phase 5): `difficulty.test.ts` 5 test (khớp 6 hàng bảng §8.3, `contactY < SMASH_MIN_CONTACT_Y` triệt tiêu `SMASH`, ánh xạ 9 `ShotType`, smart aim); `predictor.test.ts` 5 test (`hitsNet`/`crossesToBot = false`, ứng viên khẩn cấp `underhand`, kẹp `standX`/`estimateTravelTimeS`, kẹp `tContact` trong dải cao `SwingKind` và jump smash, lọc ngoài tầm và fallback); `bot.test.ts` 2 test (jump smash chỉ ở Thường/Khó, không nhảy ở Dễ; tất định cùng seed); `noCheat.test.ts` tách thành 2 test runtime + static cho `P5-U08`.

**Thống kê bot đấu bot (30 ván 5 điểm mỗi cặp)** (chạy bằng `createMatchSim` + `createBotController`, baseSeed `5000 + idx*10000`)

| Cặp đấu (P1 vs P2) | Tỷ lệ thắng (P1–P2) | Số pha / Tổng cú | TB cú/pha (cả giao / không giao) | Phân phối cú (% tổng cú: CL / LI / SM / DR / DP / BL / NT / HS / LS) | Timing không giao (% P / G / O) | Timing tổng (% P / G / O) |
|---|---|---|---|---|---|---|
| Khó vs Khó | 11–19 (36.7% – 63.3%) | 223 / 1911 | 8.57 / 7.57 | 22.3 / 22.1 / 10.3 / 1.3 / 15.4 / 6.8 / 10.3 / 5.0 / 6.6 | 74.9 / 18.8 / 6.3 | 77.9 / 16.6 / 5.5 |
| Khó vs Thường | 26–4 (86.7% – 13.3%) | 199 / 1384 | 6.95 / 5.95 | 23.8 / 19.0 / 8.8 / 1.0 / 16.0 / 7.0 / 10.0 / 6.9 / 7.5 | 60.8 / 28.0 / 11.1 | 66.5 / 24.0 / 9.5 |
| Khó vs Dễ | 30–0 (100% – 0%) | 181 / 776 | 4.29 / 3.29 | 11.9 / 29.6 / 4.8 / 0.4 / 10.8 / 10.6 / 8.6 / 12.8 / 10.6 | 56.0 / 22.9 / 21.2 | 66.2 / 17.5 / 16.2 |
| Thường vs Thường | 12–18 (40.0% – 60.0%) | 221 / 1388 | 6.28 / 5.28 | 23.6 / 19.7 / 7.2 / 0.5 / 19.2 / 5.3 / 8.6 / 8.1 / 7.8 | 53.6 / 31.6 / 14.7 | 61.0 / 26.6 / 12.4 |
| Thường vs Dễ | 28–2 (93.3% – 6.7%) | 195 / 789 | 4.05 / 3.05 | 14.4 / 28.6 / 4.4 / 0.1 / 10.1 / 9.4 / 8.1 / 13.6 / 11.2 | 42.9 / 31.1 / 25.9 | 57.0 / 23.4 / 19.5 |
| Dễ vs Dễ | 15–15 (50.0% – 50.0%) | 246 / 1196 | 4.86 / 3.86 | 0.2 / 53.6 / 0.0 / 0.0 / 0.2 / 19.1 / 6.4 / 14.3 / 6.3 | 24.5 / 31.6 / 43.9 | 40.1 / 25.1 / 34.9 |

Tổng cổng: `npm run check` 148/148 xanh, 32 file (P0: 6 + P1: 8 + P2: 18 + P3: 20 + P4: 72 + P5: 24) · `npm run test:e2e` 16/16 xanh (1.5 phút, `workers: 1`) · `npm run build` xanh: JS `178.96 kB` gzip (`676.83 kB` raw), CSS `1.99 kB` gzip (`6.63 kB` raw) · `console.error: 0`, `pageerror: 0`.

**Kiểm tra trên trình duyệt** (Playwright Chromium headless, SwiftShader WebGL ~11–14 FPS, `http://localhost:5173/?debug=1&test=1`)
- [x] Chơi 3 trận 5 điểm bằng phím thật (`KeyA`/`KeyD`/`KeyJ`/`KeyK`/`KeyL`) với Dễ, Thường, Khó (giới hạn: P1 điều khiển qua script Playwright ~11–14 FPS nên phản xạ chậm hơn người thật, mất các pha nhanh; bù lại kiểm chứng bot hoạt động liên tục và đúng luật trên trình duyệt thật).
  - **Dễ** (45 s, dừng ở `0–4` sang `AWAIT_SERVE`, rồi chụp `phase5_easy_result.png` khi hết ván `0–5`): phản xạ chậm (`380 ms`), hay đợi cầu xuống thấp mới đánh (`LIFT`/`BLOCK`), pha cầu tối đa 5 cú, dễ đánh thắng hơn nếu người chơi di chuyển chủ động.
  - **Thường** (45 s, dừng ở `0–4`, rồi chụp `phase5_normal_result.png` `0–5`): di chuyển và đánh đều đặn hơn, biết `CLEAR`/`DROP`, pha cầu tối đa 8 cú; giữ nhịp vừa phải cho người chơi phổ thông.
  - **Khó** (30.5 s, thua `0–5` `MATCH_END`): di chuyển sát điểm rơi, phản xạ nhanh, hay dùng `DROP`/`CLEAR`/`SMASH` (trong kiểm deterministic xác nhận `SMASH 227 km/h PERFECT!` từ `x = 3.35, y = 2.78` và nhảy đánh `CLEAR 239 km/h` ở `y = 3.34`).
- [x] Bot đứng ổn định không rung lắc, về giữa `x = 3.40` sau khi đánh; phần bỏ cầu ra ngoài ở Khó (`≥ 95/100`) và đập cầu near-net đã kiểm chứng ở cả `P5-U05` lẫn script deterministic trên trình duyệt (`SMASH 227 km/h`).
- [x] Debug `?debug=1` và phím `F3`: `F3` ẩn/hiện đồng thời bảng overlay + 3D AI markers (`hidden=true`, `visible=true`); `debug-ai-plan` cập nhật đủ các trạng thái (`Chờ`, `Giao cầu (@ 2.60)`, `Phản xạ`, `Đón cầu (overhead/CLEAR @ 5.88)`, `Về giữa (@ 3.40)`); trên canvas hiện rõ vòng đứng tím `AiDebugStandRing`, đường đi `AiDebugTargetPath` và cầu dây cyan `AiDebugInterceptSphere`.
- [x] `0 console.error` và `0 pageerror` suốt toàn bộ phiên kiểm tra.
- Ảnh chụp và video lưu ngoài repo trong `C:\Users\Admin\.gemini\antigravity\brain\6e83d8ef-3d38-44dd-aac4-7684a914c585\`: `phase5_pve_menu.png` (menu PvE với chọn độ khó), `phase5_hard_intercept_debug.png` (3D AI debug: vòng tím, đường đi, cầu dây cyan + `Khó · Đón cầu`), `phase5_hard_smash_debug.png` (`SMASH 227 km/h PERFECT!` của bot Khó), `phase5_hard_ai_debug.png` (`LIFT 146 km/h PERFECT!` + `Khó · Về giữa`), `phase5_easy_result.png` / `phase5_normal_result.png` / `phase5_hard_result.png` (`KẾT QUẢ` `Máy THẮNG! 0–5`), và video WebM `phase5_long_rally.webm` (`2.89 MB`).

**Người dùng nên tự thử**
- Chạy `npm run dev`, mở `http://localhost:5173/?debug=1` (GPU thật 60 FPS), lần lượt chọn **Dễ**, **Thường**, **Khó** (5 điểm, 1 ván) và bấm **Chơi với máy** để đánh trực tiếp bằng tay (`A`/`D` chạy, `W` nhảy, `J`/`K`/`L` đánh) và đánh giá độ vui / độ khó từng mức.
- Quan sát khi đánh sâu ra sát biên cuối (hoặc bấm sớm để cầu đi quá `6.7 m`): bot Khó có bỏ cầu hợp lý không, khi câu cao gần lưới bot Khó có smash mạnh không, và di chuyển của bot có mượt không.
- Bấm `F3` trong trận để bật/tắt lớp gỡ lỗi xem `Kế hoạch AI` và 3 marker 3D (`AiDebugStandRing`, `AiDebugInterceptSphere`, `AiDebugTargetPath`).

**Lỗi đã biết / nợ kỹ thuật**
- Kích thước file vượt ngưỡng ~300 dòng (AGENTS §9): `src/client/simHost.ts` (457 dòng), `src/client/main.ts` (347 dòng), `src/shared/config.ts` (776 dòng), `src/shared/types.ts` (348 dòng), `src/client/ui/matchUi.css` (327 dòng), `src/shared/match/matchState.ts` (302 dòng), `src/shared/physics/shuttle.ts` (352 dòng) — ghi nhận để tách gọn khi phù hợp.
- Trong thống kê 30 ván 5 điểm cùng cấp: `Khó vs Khó` (11–19) và `Thường vs Thường` (12–18) hơi lệch về P2 do số ván nhỏ (`30` ván) và phương sai seed; `Dễ vs Dễ` chủ yếu đánh `LIFT` (53.6%) và `BLOCK` (19.1%) vì `preferLatestCandidate: true` luôn đợi ứng viên thấp tay muộn nhất theo §8.4.
- Mục giữ nguyên từ các phase trước (D-046: `P3-U20` có thể đỏ thoáng qua khi CPU bị tranh bởi tác vụ nặng song song; vòng IN/OUT debug trong render; `shotPopup` chạy theo giờ thật; `shuttleHeld` hiện "Chờ" trên overlay; `HIGH_SERVE` chạm trần `120 m/s`; `NET_SHOT` với cầu rơi từ cao; `autoPause` khi ẩn tab chưa có e2e).

**Lệch so với spec** (chi tiết trong DECISIONS.md)
- `D-046`: giữ nguyên `vitest.config.ts` và `shotSolver.test.ts` cho `P3-U20` theo xác nhận của người dùng.
- `D-047`: điểm chạm mục tiêu của bot kẹp trong dải cao của `SwingKind` (`AI_KIND_HEIGHT_MARGIN_M = 0.02 m`) và PLAN #2 khi cầu qua lưới chờ hết `reactionMs`.
- `D-048`: mở rộng `TestSnapshot` thêm `mode`, `difficulty` và thêm `MatchSim.setDifficulty()`.

**Chuyển sang phase sau**
- Phase 6 — Nhân vật, animation, âm thanh, giao diện: thay khối hộp bằng người que 3D có vợt + state machine animation đồng bộ hitbox; âm thanh Web Audio tổng hợp (`AudioManager`, `synth.ts`); camera động, hiệu ứng; UI đầy đủ (cài đặt `localStorage`, hướng dẫn, màn kết quả kèm thống kê trận); dời `swing` SFX nếu cần và chuyển vòng IN/OUT debug sang theo `rallyEnd`.

---

### Phase 4 — Luật, tính điểm, luồng trận, HUD — 2026-11-30

**Đã làm**
- Môi trường (`3aa89df`): commit `CLAUDE.md` đổi vai Kiến trúc sư sang Opus 5.5. Trước khi bắt đầu: tag `phase-3-done` có cả local và GitHub, `npm run check` 52/52 xanh.
- Gói WP0 (`161181f`): ổn định e2e (D-040), `workers: 1` trong `playwright.config.ts`, làm nóng Vite và `optimizeDeps` trong `vite.config.ts`. Đo 3 lần trước và sau trên máy rảnh, số liệu ở D-040.
- Gói WP1 (`d41b278`, `b66683c`): hằng số Phase 4 vào cuối `src/shared/config.ts` (578 → 647 dòng), kiểu mới trong `src/shared/types.ts` (`PointsToWin`, `GamesToWin`, `ServiceCourt`, `ScoringPreset`, `ScoringRules`; `TestSnapshot` thêm `pausedFrom`, `matchWinner`, `gameNumber`), ghi D-025..D-044 vào `docs/DECISIONS.md`.
- Gói WP2 (`1f17a09`, `2d9b2ae`, `399baa8`): phân xử pha cầu `src/shared/rules/rallyJudge.ts` (`judgeLanding`, `judgeHit`, `judgeServeContact`), tính điểm `rules/scoring.ts` (preset 5 / 11 / 21, thắng ván, thắng trận), giao cầu `rules/serve.ts` (`serviceCourt`, `drawFirstServer`, `clampServerX`) (`P4-U01`..`P4-U10`).
- Gói WP4a (`5851807`, `7ade314`, `38dd252`): chuỗi tiếng Việt cho menu/HUD/tạm dừng/kết quả trong `vi.ts`; DOM thuần `src/client/ui/hud.ts`, `menu.ts`, `pauseMenu.ts`, `resultScreen.ts`, `matchUi.ts`, `matchUi.css`, `domUtil.ts`; đảo nhãn SỚM/MUỘN của popup cú đánh (D-043).
- Gói WP3a (`9fbecc3`, `bff26ef`, `c33f2bb`, `fc5e033`): máy trạng thái trận `src/shared/match/stateMachine.ts`; `RallyState` thêm `hitsEnabled`, `canJump`; sửa dò hit ở tick cầu chạm sàn trong `rallySim.ts` (D-038); test `stepRally` chứng minh `airborne = !grounded`.
- Gói WP3b (`64cf3ff`, `5f1e327`, `3e68f84`, `3ad515c`): `MatchSim` (`match/matchSim.ts`, `matchState.ts`, `matchFlow.ts`, `matchControl.ts`, `servePhase.ts`) ghép player, swing, shuttle, luật thành `step(inputs) → events`, dùng lại đúng một `RallyState`; giao cầu thật (thay phím `T`), khóa nhảy khi giao, lỗi tức thời, forceLanding (`P4-U11`..`P4-U15`).
- Gói WP4b (`910a2cc`, `3746114`, `6962517`): client chạy từ `MatchSim` (`simHost.ts` 203 → 338 dòng, `appWiring.ts` mới 169 dòng, `main.ts` 322 → 337 dòng, `testHooks.ts` thêm `startMatch`, `forceLanding`), trang mở vào MENU, `Esc` tạm dừng, ẩn tab thì PAUSED, e2e `tests/e2e/phase4.spec.ts` (`P4-E01`..`P4-E04`).
- Sửa lỗi Reviewer phần shared (`06c2559`, `31f3d97`, `7b867f5`, `94f9bef`): test của P4-U14 bắt được exception bị nuốt; cầu theo tay người giao mỗi tick và độ dài wind-up chốt lúc nhấn (D-028, D-036); thêm test người nhận đánh trả quả giao (D-034); chỉnh ghi chú D-031, D-033, D-036, D-038.
- Sửa lỗi Reviewer phần client (`5802e3a`, `9ed4848`, `9c1f020`): lil-gui không còn ghi state giữa trận (bảng sân tập chỉ hoạt động ở MENU); popup lý do chạy theo thời gian game, không đếm khi PAUSED; "Chơi lại" dùng lại đúng seed ban đầu; mở rộng e2e (chặn lab giữa trận, `Esc` hai lần, kiểm seed khi chơi lại).
- Sửa lỗi phát hiện ở bước kiểm trình duyệt (`7a45a00`, `ced044b`): `Esc`, phím người chơi và `F3` bị lil-gui nuốt khi focus nằm trong bảng debug. Sửa bằng cách nghe phím ở pha capture và bỏ `stopKeyPropagation` của `shuttleLabGui.ts` (D-045); e2e hồi quy mới đỏ 6 assertion trên code cũ.
- Reviewer: phần shared trên `3ad515c` CHƯA ĐẠT (Lớn: P4-U14 không bắt được exception bị nuốt bởi `try/catch` + `console.warn` và bất biến điểm tự đúng; Nhỏ: thiếu test người nhận đánh trả, D-028 lệch code, wind-up tính lại mỗi tick trái D-036, D-033 không đúng cho cú giao, ghi chú D-038 sai số dòng và x = 0 thuộc P2), đã sửa ở `94f9bef`, duyệt lại ĐẠT. Phần client trên `6962517` ĐẠT với 5 lỗi Nhỏ: (1) lil-gui ghi state giữa trận, (3) popup lý do đếm giờ thật khi PAUSED, (4) restart dùng seed ngẫu nhiên: đã sửa; (2) vòng IN/OUT debug tô theo `abs(x) ≤ 6.7` trong render (luật trong render, có từ Phase 2) để Phase 6, (5) `main.ts` 343 dòng lúc review, ghi vào đề xuất refactor. Audit kiểm tĩnh trên `9c1f020` đạt: không `.only`/`.skip`, fixture `shuttle_reference.json` không đổi từ `phase-3-done`, đủ 19/19 ID, không chuỗi cấm trong `src/shared`.

**Kết quả test**

| ID | Mô tả ngắn | Kết quả | Ghi chú (số đo thực tế) |
|---|---|---|---|
| P4-U01 | Cầu rơi trong sân đối phương sau cú đánh | ✅ | `x = 3.0`, `lastHitter = 0` → thắng P1, IN; `x = −3.0`, `lastHitter = 1` → thắng P2, IN; cầu rơi sân mình `x = −3.0`, `lastHitter = 0` → P2 thắng, IN |
| P4-U02 | Cầu rơi ngoài biên cuối sân | ✅ | `x = 6.8`, `lastHitter = 0` → P2 thắng, OUT; `x = −6.8`, `lastHitter = 1` → P1 thắng, OUT |
| P4-U03 | Vạch tính là trong | ✅ | `6.70` → IN; `6.701` → OUT; `−6.70` → IN; `−6.701` → OUT; thêm biên z: `2.59` → IN, `2.591` → OUT |
| P4-U04 | Chạm lưới rồi rơi bên người đánh | ✅ | `netTouched`, `lastHitter = 0`, `x = −0.78` → P2 thắng, NET; cùng cầu không chạm lưới → IN; đối xứng P2 `x = 0.78`. Tích hợp: fixture `smash_into_net` ở RALLY ra NET (test không ID, 4 biến thể) |
| P4-U05 | Giao cầu rơi `1.5 / 1.98 / 2.0 / 6.8` | ✅ | Người giao P1: `1.5` → SERVE_SHORT (P2 thắng); `1.98` và `2.0` → IN (người giao thắng); `6.7` → IN; `6.8` → OUT (P2 thắng); rơi sân mình `x = −1.0` → SERVE_FAULT, có chạm lưới → NET; người giao P2 đối xứng |
| P4-U06 | Độ cao giao cầu | ✅ | `1.14` → hợp lệ; `1.15` → hợp lệ; `1.16` → SERVE_TOO_HIGH; `SERVE_CONTACT_Y = 1.00 ≤ 1.15`. Tích hợp SERVE_TOO_HIGH (ép `y = 0.2`) trong `matchServe.test.ts` |
| P4-U07 | Tính điểm rally | ✅ | `[0,0]` server 0: P2 thắng → `[0,1]`, server 1; P1 thắng → `[1,1]`, server 0; đúng +1 mỗi pha |
| P4-U08 | Kết thúc ván 5 / 11 / 21 | ✅ | 21: `20–20` và `21–20` chưa, `22–20` xong, `21–19` xong, `29–29` chưa, `30–29` xong. 11: `11–10` chưa, `12–10` xong, `14–14` chưa, `15–14` xong. 5: `5–4` chưa, `6–4` xong, `6–6` chưa, `7–6` xong. Chuỗi 58 pha xen kẽ tới `29–29` không thắng sớm |
| P4-U09 | Trận 3 ván | ✅ | `([1,1], 2)` → chưa ai thắng; `([2,0], 2)` → P1; `([1,2], 2)` → P2; `([1,0], 1)` → P1. Luồng 3 ván 2–1 trong `matchRules.test.ts` |
| P4-U10 | `serviceCourt` cho chế độ 3D | ✅ | Điểm `0 / 1 / 2 / 3 / 11 / 20 / 29 / 30` → ô `right / left / right / left / left / right / left / right` |
| P4-U11 | Máy trạng thái | ✅ | `quitToMenu` ở RALLY → `false`, phase giữ nguyên, đúng 1 `console.warn`; MENU → PAUSED, MATCH_END → PAUSED, POINT_END → RALLY bị từ chối; `rallyEnd` ở step k: POINT_END từ k đến k + 179, step k + 180 (thứ 181) là SERVE_SETUP; pause trong RALLY 50 step: `phaseTicks` và `tick` giữ nguyên, `step` trả mảng rỗng. Bảng chuyển: 21 chuyển hợp lệ trên 81 cặp (`stateMachine.test.ts`) |
| P4-U12 | Vị trí giao / nhận | ✅ | Sau 276 step: AWAIT_SERVE, P1 `x = −2.6`, P2 `x = 3.0`; P2 thắng điểm → P2 `2.6`, P1 `−3.0`; người giao giữ tiến lưới 120 tick → `−1.98` (`vx = 0`), lùi 600 tick → `−6.7`; giữ `jump` → `y = 0`; người nhận nhảy `y > 0.5`; đối xứng P2 |
| P4-U13 | Lỗi tức thời DOUBLE_HIT, REACH_OVER | ✅ | `judgeHit` thuần đúng. DOUBLE_HIT (phá khóa, `lastHitter = 0`, nhấn power lead 18): cùng tick `hit` và `rallyEnd` (P2 thắng, DOUBLE_HIT), POINT_END, `[0,1]`, server 1. REACH_OVER qua `applyRallyEvents` (`contact.x = +0.5`): P2 thắng, REACH_OVER |
| P4-U14 | Trận ngẫu nhiên dài | ✅ | Seed trận `4242`, seed input `20261130`, 20 000 tick: `rallyEnd` 32, `gameEnd` 4, `matchEnd` 1, `score` 32 (cộng 3 sự kiện đặt lại `[0,0]`); `console.warn` = 0 (đột biến ném lỗi ở tick 7000 → test đỏ "called 13000 times"); kiểm sau mỗi step: không exception, tọa độ hữu hạn, điểm không giảm trong ván, bất biến điểm so với bộ đếm `rallyEnd` độc lập theo từng ván; chạy 1.8–2.4 s (timeout riêng 30 s). Reviewer đo: 32 `rallyEnd` đều IN, 36 `hit` trong đó 32 cú giao, 0 `netHit`, tức phủ mỏng (xem nợ) |
| P4-U15 | Tất định cấp trận | ✅ | Seed `777`, 8000 tick, chạy 2 lần: JSON sự kiện và digest state giống hệt; đối chứng seed `778` khác; 0 `console.warn`; khoảng 0.1 s |
| P4-E01 | Menu → "2 người 1 máy" → P1 nhấn `J` giao cầu | ✅ | Seed `7` (P1 giao): click `menu-points-5`, `menu-local` → MATCH_INTRO, menu ẩn, HUD hiện; `step(276)` → AWAIT_SERVE, server 0; phím `J` thật; `step(1)` vẫn AWAIT_SERVE; `step(18)` → RALLY; có `serve { 0, HIGH_SERVE }` và `hit { swing: 'serve' }`; 0 `console.error`. Bổ sung: trong RALLY bấm "Đảo chiều 180°" / "Nảy hộp" của bảng lab: vận tốc cầu không đổi, checkbox không tích |
| P4-E02 | `forceLanding(3.0)` trong RALLY | ✅ | `forceLanding(3.0)` + `step(1)` → POINT_END, `[1,0]`, `score-p1` "1", `score-p2` "0", `rally-popup` "ĐIỂM!" với `data-reason = IN`; popup vẫn hiện khi vòng lặp bị pause bằng hook |
| P4-E03 | `Esc` tạm dừng | ✅ | `Esc` thật → PAUSED (`pausedFrom = MATCH_INTRO`), `pause-menu` hiện; `step(120)` ở tick 45 → vẫn 45; chờ 300 ms vẫn 45; `pause-resume` → tick tăng (45 → 88–97); `Esc` lần hai cũng tiếp tục; sau 3 lần `Esc` chọn "Chơi lại": MATCH_INTRO, người giao đầu vẫn là 0 (seed 7) |
| P4-E04 | Chơi nhanh bằng hook đến hết ván 5 điểm | ✅ | Người thắng `[0,1,1,0,1,1,1]` → `1–0, 1–1, 1–2, 2–2, 2–3, 2–4, 2–5`; `step(540)` → MATCH_END, `matchWinner = 1`, `games = [0,1]`; `result-winner` `data-winner = 1` "P2", `result-score` "2–5"; `result-to-menu` → MENU |

Test không ID đáng kể (72 test mới so với `phase-3-done`, trong đó 15 mang ID): `stateMachine.test.ts` 10 test; `rallySimPhase4.test.ts` 8 test (D-038 ba ca, `airborne`, `hitsEnabled`, `canJump`, `resetRallyForServe`, giá trị mặc định); `matchServe.test.ts` 7 test (LOW/HIGH_SERVE theo nút; wind-up đúng 18 tick, chạm `y = 1.00`; thứ tự `swing(serve)` → `serve` → `hit`; nhấn thứ hai bị bỏ; giao P2; cầu theo tay; SERVE_TOO_HIGH; pause giữa wind-up; wind-up chốt lúc nhấn khi đổi `gameSpeed` 1 ↔ 1.3); `matchRules.test.ts` 14 test (NET thật 4 biến thể; `forceLanding` ngoài RALLY; `land` sau `rallyEnd` bị bỏ; POINT_END chặn swing; luồng 3 ván; MENU y hệt `stepRally` Phase 3 từng bit; 3 test người nhận đánh trả, D-034). Hồi quy D-038 đỏ trên code cũ: cầu thả từ `(−2.1, 1.8)`, `vy = −20`, ACTIVE trùng tick rơi 13, `yPrev = 0.0937 m` (> 0.05 đáy hitbox underhand): code cũ cho `land x = −2.1` và 0 hit (`expected [] to have a length of 1 but got +0`); sau sửa có 1 hit LIFT underhand ở tick 13, không có `land` ở tick đó. Test `airborne = !grounded`: smash PERFECT đứng `63.000000 m/s` (contact `y = 2.800`), nhảy `68.040000 m/s` (contact `y = 3.344`, người chơi `y = 0.544`), tỷ lệ `1.08` (9 chữ số); đột biến `airborne: false` → đỏ. Tick ở `gameSpeed = 1`: 180 / 96 / 180 / 360 và wind-up 18; ở `gameSpeed = 1.3`: 138 / 74 / 138 / 277 và 14. E2E không ID: "phím game, Esc và F3 vẫn hoạt động khi focus ở bảng debug lil-gui, trừ khi đang gõ vào ô nhập", đỏ 6 assertion trên code cũ (phím `A` không chạy khi focus ở nút tiêu đề hoặc control, `F3` không ẩn lil-gui, `Esc` không pause), sau sửa: P1 lùi `−1.146 m`, `Esc` pause từ cả hai vị trí focus, ô số chặn phím game.

Tổng: `npm run check` 124/124 xanh, 27 file (P0: 6 + P1: 8 + P2: 18 + P3: 20 + P4: 72; Audit đo trên `9c1f020`, agent Thực thi đo lại sau bản sửa phím trên `ced044b`) · `npm run test:e2e` 14/14 xanh (13 có ID P0–P4 + 1 không ID): Audit trên `9c1f020` đo 13/13 (65.8 s), sau bản sửa phím agent Thực thi đo 14/14 ba lần liên tiếp (1.3 / 1.6 / 1.7 phút), không timeout · `npm run build` xanh: JS `173.60 kB` gzip (Audit trên `9c1f020`), `173.79 kB` sau bản sửa phím (agent Thực thi), CSS `1.97 kB` (Phase 3: `166.67 kB`) · `console.error: 0` và `pageerror: 0` khi tải `/?debug=1`, `/?debug=1&test=1` và sau khi bấm "2 người 1 máy" · Audit cuối trên commit tài liệu `c631986` (máy rảnh, không agent nào chạy song song): `npm run check` 124/124 xanh **5/5 lần liên tiếp**, `P3-U20` chạy riêng 5/5 xanh, `npm run test:e2e` 14/14 (1 phút 19 s, chậm nhất là test lil-gui 9.8 s), build JS `173.79 kB` / CSS `1.97 kB` gzip, 0 `.only`/`.skip`, fixture không đổi, đủ 19/19 ID. Lần đỏ thoáng qua của `P3-U20` khi máy bận (xem nợ).

**Git**: commit code cuối `ced044b` (`P4: e2e for game keys, Esc and F3 with focus inside the lil-gui panel`) · commit chốt phase và tag `phase-4-done` đã push ✅

**Kiểm tra trên trình duyệt** (Chrome thật, GPU, 60 FPS; `http://localhost:5173/?debug=1&test=1`)
- [x] Chơi một ván 5 điểm local (chủ yếu bằng hook, chưa chơi trọn ván bằng phím thật; xem "Người dùng nên tự thử"): menu → "2 người 1 máy"; P2 giao bằng phím `,` thật, HIGH_SERVE bay, vào RALLY, P1 không đỡ → P2 được điểm (`0–1`). Các pha sau điều khiển bằng hook (pause, step, `setInput`, `forceLanding`) vì công cụ gửi phím trễ `0.5–1 s` so với pha cầu. Popup hiện đúng lúc: "GIAO CẦU NGẮN" (P2 giao thấp, rơi `x = −1.5`, `1–1`), "CẦU RA NGOÀI" (P1 giao cao, rơi `6.9`, `1–2`), "CHẠM LƯỚI" thật (P2 giao thấp, P1 tiến 20 tick rồi bấm Power: DRIVE underhand OK, contact `(−1.64, 0.87)`, chạm lưới ở `1.37 m`, rơi sân P1, `1–3`, P2 giữ giao). Ván 5 điểm bằng hook sau "Về menu": SERVE_FAULT "LỖI GIAO CẦU" `1–0`, OUT `1–1`, SERVE_SHORT `2–1`, IN "ĐIỂM!" `3–1`, SERVE_FAULT `3–2`, OUT `4–2`, IN `5–2`.
- [x] Biểu tượng người giao (`server-indicator`) luôn chuyển về người thắng điểm sau mỗi pha; banner nhắc giao khi P2 giao và banner "P1 thắng ván 1 (5–2)" hiện đúng.
- [x] Màn kết quả "P1 THẮNG!" với tỷ số "5–2"; `Esc` (sau khi blur) → "TẠM DỪNG", "Về menu" → MENU; HUD và màn kết quả đã chụp.
- [x] Phát hiện lỗi: `Esc` không tạm dừng khi focus ở nút của bảng lil-gui (D-045), đã sửa ở `7a45a00`, `ced044b` và có e2e hồi quy. Phát hiện ngoài lỗi game: trận đầu chạy 11 điểm vì click "5 điểm" theo tọa độ không trúng (khung nhìn đổi kích thước); click lại bằng ref thì `aria-pressed` đúng, không phải lỗi game.
- [x] `0 console.error` (đọc console sau khi tải lại `/?debug=1`).
- Ảnh trong `C:\Users\Admin\AppData\Local\Temp\claude-chrome-screenshots-1WcWLw\`: `screenshot-1796045173039-0.jpg` (GIAO CẦU NGẮN), `screenshot-1796045183518-1.jpg` (CẦU RA NGOÀI), `screenshot-1796045302207-2.jpg` (CHẠM LƯỚI), `screenshot-1796045333599-3.jpg` (banner giao P2, `1–5` trận 11 điểm), `screenshot-1796045367086-4.jpg` (TẠM DỪNG), `screenshot-1796045400803-5.jpg` (P1 thắng ván 1 `5–2`), `screenshot-1796045410587-6.jpg` (KẾT QUẢ, P1 THẮNG `5–2`); GIF `phase4_browser_check.gif` (thư mục Downloads của Chrome); smoke WP4b `smoke_*.png` trong thư mục scratchpad của phiên. Các tệp này nằm ngoài repo.
- **Giới hạn của lần kiểm này**: không chơi bằng phím thật nhiều phút (chỉ phím `,` ở pha đầu và `Esc`), phần còn lại là hook tất định. Ẩn tab chỉ kiểm bằng `visibilitychange` giả lập (smoke WP4b), chưa có e2e. Cần người dùng tự chơi thật để đánh giá cảm giác.

**Người dùng nên tự thử**
- Chạy `npm run dev`, mở `http://localhost:5173/?debug=1`. Ở menu chọn "5 điểm" (kiểm nút sáng lên) rồi "2 người 1 máy".
- Khi hiện banner nhắc phím giao: P1 giao bằng `J` (giao cao) hoặc `L` (giao thấp); P2 giao bằng `,` hoặc `/` (hoặc Numpad 1 / 3). Trong pha cầu, đánh lệch nhịp (SỚM hoặc MUỘN) để thử "CẦU RA NGOÀI" và "CHẠM LƯỚI"; để cầu rơi sân mình thử "ĐIỂM!" cho đối phương. Giao cầu luôn chấm PERFECT (D-027) nên "GIAO CẦU NGẮN" và "LỖI GIAO CẦU" gần như không xảy ra khi chơi thật, hai popup này đã kiểm bằng hook.
- Bấm `Esc` giữa pha cầu: game đứng yên, hiện "TẠM DỪNG" với Tiếp tục / Chơi lại / Về menu. Thử `Esc` khi vừa bấm vào một nút của bảng debug (bảng lil-gui) và `F3` để ẩn/hiện bảng. Chuyển sang tab khác rồi quay lại: game phải đang ở "TẠM DỪNG", không tự chạy tiếp.
- Chơi hết một ván 5 điểm: biểu tượng người giao chuyển đúng sau mỗi điểm, màn kết quả hiện người thắng và tỷ số, thử "Chơi lại" và "Về menu".
- Nhãn timing đã đảo (D-043): bấm muộn (cầu đã nằm trong tầm vợt ngay khi cú vung vào ACTIVE) hiện "MUỘN", bấm sớm hiện "SỚM". Cho biết nhãn có khớp với cảm giác của tay không.
- Chơi tự do vài phút và cho biết cảm giác giao cầu (windup 0.15 s, cầu theo tay người giao) và nhịp POINT_END 1.5 s / SERVE_SETUP 0.8 s có ổn không.

**Lỗi đã biết / nợ kỹ thuật**
- HIGH_SERVE từ `x = −6.7` chạm trần tốc độ `120 m/s` (`432 km/h`) mà cầu vẫn IN (solver FIXED_ELEV, D-019): cần cân bằng ở Phase 5/6 hoặc thu hẹp vùng giao.
- `P4-U14` phủ mỏng: input ngẫu nhiên hiếm khi tạo pha cầu thật (32 `rallyEnd` đều IN, 32/36 `hit` là cú giao, 0 `netHit`). Có thể thêm input thiên về đứng dưới cầu.
- `shotPopup` (tên cú) vẫn đếm thời gian thật khi PAUSED; chỉ popup lý do pha cầu đã chạy theo thời gian game.
- Debug overlay "Trạng thái cầu" hiện "Chờ" khi cầu đang trong tay người giao (`shuttleHeld`, `state = 'idle'`).
- Vòng IN/OUT debug (render) tô theo `abs(x) ≤ 6.7`: luật nằm trong code render, có từ Phase 2; chuyển sang tô theo `rallyEnd` ở Phase 6.
- Ẩn tab chưa có e2e (chỉ smoke giả lập `visibilitychange`). Đề xuất không bắt buộc của Reviewer chưa làm: e2e ẩn tab bằng giả `document.hidden`; blur nút khi menu tạm dừng/kết quả ẩn; `GAME_SCORE_SEPARATOR` vào `vi.ts`; hook `setInput` dùng `?.` nên không warn khi thiếu callback.
- `P3-U20` (hiệu năng solver) đỏ thoáng qua khi máy bận vì nhiều agent chạy song song: FIXED_SPEED trung vị `4.015`, `3.85` và `4.815 ms` (> 3 ms; 3 lần trong Phase 4), chạy lại ngay thì xanh. Khi máy rảnh: `npm run check` 5/5 lần xanh và `P3-U20` chạy riêng 5/5 xanh (Audit trên `c631986`). Code solver và vật lý không đổi từ `phase-3-done` nên không phải hồi quy code; Phase 3 đo FIXED_SPEED `0.76–1.48 ms` kể cả khi máy bận. Giả thuyết chưa kiểm: vitest chạy song song nhiều file, test nặng mới `P4-U14` (khoảng 2 s CPU) có thể trùng lúc với phép đo thời gian của `P3-U20`. Cùng loại D-021 / D-024, nợ từ Phase 3, chưa sửa; hướng xử lý cần người dùng duyệt (vd chạy test hiệu năng tuần tự, hoặc best-of-N như D-021).
- E2E ổn định hơn nhờ D-040 (9/9 ba lần sau sửa; 14/14 ba lần ở cuối phase) nhưng mỗi nhóm đo chỉ 3 lần, chưa tách được tác dụng riêng của phần làm nóng Vite, và chưa kiểm Chromium trên máy này dùng GPU hay render phần mềm. `workers: 1` làm `npm run test:e2e` không còn tăng tốc theo số luồng; nếu e2e lớn dần thì xem `shard`.
- Giữ nguyên từ Phase 3, chưa xử lý ở Phase 4: NET_SHOT không thể PERFECT với cầu rơi từ cao và cú thấp tay lỗi nhiều (điều 2, 3 của D-043, chuyển sang Phase 5); BLOCK sát lưới thành lốp gần thẳng đứng; hiệu năng solver ở ca có nhiễu; sự kiện `swing` phát ở đầu WINDUP trong khi SFX cần lúc bắt đầu ACTIVE (Phase 6 dời `0.05 s`; cú giao phát `swing { kind: 'serve' }` ở step nhấn); `GAME_SPEED = 1.3` làm tròn tick vung; bảng `lil-gui` tắt lực cản/trọng lực chỉ ảnh hưởng debug.
- Một số commit có trailer `Co-Authored-By: Claude Sonnet 5.5` (model thật của agent Thực thi).
- Môi trường: `git push` có thể treo ở Git Credential Manager, push với `GCM_INTERACTIVE=never GIT_TERMINAL_PROMPT=0` (helper `gh` cấp quyền).

**Lệch so với spec** (chi tiết trong DECISIONS.md)
- `D-025`: MENU là sân tập tự do không luật; hook sân tập chỉ chạy ở MENU; bỏ phím `T` (9 e2e cũ không phải sửa).
- `D-026`: thêm hai chuyển `PAUSED → MENU` và `PAUSED → MATCH_INTRO` cho menu tạm dừng (lệch bảng chuyển §7.4).
- `D-027`: RALLY bắt đầu lúc chạm cầu (nhấn + 18 tick); giao cầu chấm PERFECT, offset 0; phát `swing`, `serve`, `hit`.
- `D-028`: cầu theo tay người giao mỗi tick bằng cờ `shuttleHeld`, `ShuttleState` vẫn là `'idle'`.
- `D-029`: SERVE_SETUP dịch chuyển tức thì lúc vào phase rồi đứng yên 0.8 s.
- `D-030`: AWAIT_SERVE không có thời hạn.
- `D-031`: `forceLanding` chỉ chạy trong RALLY, áp dụng ở step kế tiếp như sự kiện `land` giả.
- `D-032`: tắt hit ngoài MENU và RALLY; lọc nút vung ở POINT_END, GAME_END, MATCH_END; `land` sau `rallyEnd` bị bỏ.
- `D-033`: DOUBLE_HIT và REACH_OVER giữ làm lưới an toàn; `judgeHit` chạy cho mọi `hit` trong RALLY (trừ cú giao).
- `D-034`: giữ đúng công thức NET của §7.2; `netTouched` đặt lại sau mỗi cú đánh.
- `D-035`: `score` phát cùng tick `rallyEnd`, `gameEnd`/`matchEnd` khi vào phase tương ứng; người thắng ván giao đầu ván sau; không đổi sân.
- `D-036`: thời lượng phase tính bằng tick `max(1, round(S / (DT·gameSpeed)))` lúc vào phase; wind-up giao cầu chốt lúc nhấn.
- `D-037`: `drawFirstServer(seed)` dùng RNG riêng, rút một lần; client sinh seed mỗi trận trừ khi test đã đặt.
- `D-038`: sửa dò hit ở tick cầu chạm sàn trong `rallySim`, có test hồi quy đỏ trước khi sửa.
- `D-039`: ẩn tab thì match chuyển PAUSED và hiện menu tạm dừng; tắt `autoPauseOnHide` của `GameLoop`.
- `D-040`: ổn định e2e bằng `workers: 1` và làm nóng Vite. Mặc định 4 worker, 3 lần: 9/9 (`48.3 s`), 9/9 (`30.2 s`), 7/9 (`55.4 s`; P2-E02 `38.2 s` và P3-E02 `37.0 s` timeout `page.evaluate` 30 s); `--workers=1`: 9/9 ba lần (`34.7 / 44.3 / 31.0 s`); sau sửa: 9/9 ba lần (`31.2 / 30.4 / 32.3 s`), test chậm nhất `5–6 s`.
- `D-041`: màn kết quả chỉ có người thắng và tỷ số từng ván; thống kê để Phase 6.
- `D-042`: hằng số Phase 4 thêm cuối `config.ts` (578 → 647 dòng), chưa tách file.
- `D-043`: chỉ sửa nhãn SỚM/MUỘN (điều 1 của Phase 3); NET_SHOT PERFECT và cú thấp tay để Phase 5.
- `D-044`: cập nhật GAME_SPEC §13.2 thêm hook `tossShuttle`, `setPlayerX` (đã làm ở commit chốt phase).
- `D-045`: phím game nghe ở pha capture, bỏ qua phím game và `Esc` khi đang gõ vào ô nhập, `F3` hoạt động mọi nơi, bỏ `stopKeyPropagation` của bảng lil-gui. Điều phối viên duyệt trong phạm vi tính năng `Esc` của Phase 4; cần người dùng biết (báo trong báo cáo cuối phase).
- `D-046` (**Đề xuất**, chờ người dùng): cách xử lý `P3-U20` đỏ thoáng qua khi CPU bị tranh (min-of-N như D-021, chạy test hiệu năng tuần tự, hoặc giữ nguyên). Bổ sung sau Reviewer cho D-031, D-033, D-036 do điều phối viên duyệt (ghi trong từng mục).

**Đề xuất refactor (chưa làm)**
- `src/shared/config.ts` 647 dòng: tách bảng cú, solver, timing, luật sang file con, vẫn re-export (D-042).
- `src/client/main.ts` 337 dòng: tách `flightVisuals.ts` (`computePredictedLanding`, `beginTrackedFlight`, `resetFlightVisuals`, ghi trail).
- `src/client/simHost.ts` 338 dòng, `src/shared/physics/shuttle.ts` 352 dòng, `src/shared/types.ts` 324 dòng, `src/shared/match/matchState.ts` 302 dòng, `src/client/ui/matchUi.css` 320 dòng: nhỉnh hơn mức nên dưới khoảng 300.
- Test người nhận đánh trả (D-034) đang dùng số step cứng `202`: nên dùng `predictUntil` để dựng ca.

**Chuyển sang phase sau**
- Phase 5 (AI): bot dùng `MatchSim` và `InputFrame`, không ghi thẳng state; giao cầu của bot qua AWAIT_SERVE (nhấn nút giao bất kỳ) trong 2 s (P5-U10); `MatchConfig.mode = 'pve'`, menu "Chơi với máy" và chọn độ khó; dùng `drawFirstServer`.
- Cân bằng cho AI: HIGH_SERVE từ cuối sân tới `432 km/h`; NET_SHOT PERFECT và cú thấp tay (điều 2, 3 của D-043); AI không nên chọn DRIVE thấp tay sát lưới (D-015, đã thấy vào lưới ở `(−1.64, 0.87)`).
- Phase 6: thống kê màn kết quả (số smash, smash nhanh nhất, pha cầu dài nhất, tỷ lệ PERFECT; D-041); tô vòng IN/OUT debug theo `rallyEnd`; popup tên cú đếm theo thời gian game; dời SFX `swing` `0.05 s`.
- Trước Phase 7: e2e ẩn tab; `matchState.ts` 302 dòng và `config.ts` 647 dòng nếu cần tách.

---

### Phase 3 — Vung vợt và các kiểu đánh — 2026-11-27

**Đã làm**
- Sửa môi trường (`0baed8b`): thêm `CLAUDE.md` và `.gitignore` các worktree của agent. Phát hiện `vitest` chạy 0 test khi thư mục làm việc có chữ ổ đĩa `c:` viết thường, nên mọi lệnh phải `cd` bằng đường dẫn có `C:` viết HOA.
- Gói WP1 (`6a7e589`): bổ sung toàn bộ hằng số vung vợt, hitbox, bảng cú đánh, timing, solver vào `src/shared/config.ts`, kiểu mới trong `src/shared/types.ts`, khung hook `tossShuttle`/`setPlayerX` trong `src/client/testHooks.ts`, tắt `DEBUG_AUTO_RETURN = false`, ghi quyết định D-011..D-020 vào `docs/DECISIONS.md`.
- Gói WP2b (`c030609`): phân loại cú đánh đủ 12 ô GAME_SPEC §5.3 trong `src/shared/shots/shotTypes.ts`; chấm timing PERFECT/GOOD/OK, aim, kẹp đích và nhiễu Irwin–Hall trong `src/shared/shots/timing.ts` (`P3-U05`, `P3-U12`, `P3-U13`).
- Gói WP2a (`a46c86c`): state machine vung vợt READY → WINDUP → ACTIVE → RECOVERY trong `src/shared/player/swing.ts`; chọn kiểu vung bằng dự đoán độ cao, hitbox swept sphere chỉ đánh phía sân mình, khóa chạm 2 lần trong `src/shared/player/hitbox.ts` (`P3-U01`, `P3-U03`, `P3-U04`, `P3-U15`).
- Gói WP2c (`2df204c`): shot solver bisection 3 chế độ `FIXED_ELEV` / `FIXED_SPEED` / `TWO_POINT` kèm kiểm tra lưới (assist) trong `src/shared/shots/shotSolver.ts`, `flightProbe.ts`, `solverSearch.ts`, `solverModes.ts` (`P3-U06`..`P3-U11`, `P3-U20`).
- Gói WP4a (`f53ea15`): vẽ hitbox debug (`src/client/render/hitboxDebug.ts`), popup tên cú + km/h + timing (`src/client/ui/shotPopup.ts`), thông tin vung vợt trên `debugOverlay.ts`, chuỗi tiếng Việt trong `vi.ts`, `styles.css`.
- Sửa độ ổn định `P2-U18` (`dc43ebe`, `68f5ff8`): đo giá trị nhỏ nhất của 5 mẫu thay cho 1 mẫu, giữ nguyên ngưỡng 20 ms (D-021).
- Gói WP3 (`ad32006`): pipeline `src/shared/shots/resolveShot.ts` (chọn cú, aim, timing, nhiễu, giải cú đánh), lõi pha cầu `src/shared/match/rallySim.ts` + `rallyState.ts` (tiền thân `matchSim` của Phase 4), chuyển 2 hằng cục bộ vào `config.ts` (`P3-U02`, `P3-U14`, `P3-U16`..`P3-U19`).
- Gói WP4b (`7affca3`): tách `src/client/simHost.ts` khỏi `src/client/main.ts` (444 → 322 dòng), nối vung vợt/hit/popup vào client, phím `T` tung cầu tập, hook `tossShuttle`/`setPlayerX`, e2e `tests/e2e/phase3.spec.ts` (`P3-E01`, `P3-E02`).
- Sửa lỗi do Reviewer (`e44abe5`, `008f95c`): chấp nhận phần đoạn cầu ở sân mình khi đoạn cắt lưới trong hitbox (lỗi Nhỏ #1), rồi đẩy điểm chạm sát mặt lưới `HIT_NET_CONTACT_INSET_M = 0.001 m` vào sân mình để solver luôn thấy cầu cắt lưới (sửa thoái lùi lỗi Lớn do `e44abe5` gây ra), xem D-023.
- Reviewer: ĐẠT toàn bộ Phase 3 (`0baed8b..7affca3`). Review `e44abe5` CHƯA ĐẠT (lỗi Lớn: điểm chạm x = 0 làm solver hỏng), đã sửa ở `008f95c`; review `008f95c` ĐẠT. Audit kiểm tĩnh đạt: không có chuỗi cấm trong `src/shared`, không `.only`/`.skip`, fixture không đổi, đủ 22 ID.

**Kết quả test**

| ID | Mô tả ngắn | Kết quả | Ghi chú (số đo thực tế) |
|---|---|---|---|
| P3-U01 | Dòng thời gian vung | ✅ | `120 Hz`: WINDUP/ACTIVE/RECOVERY = `6/24/30` tick; ACTIVE tick `6..29` (`0.05 → 0.25 s`), READY ở tick `60` (`0.50 s`); nhấn lần 2 ở ACTIVE/RECOVERY trả `false`, timeline không đổi |
| P3-U02 | Hitbox bật/tắt đúng cửa sổ ACTIVE | ✅ | A: đúng `1 hit` (nhấn tick 32, ACTIVE từ 38, hit tick 50) dù cầu nằm trong hitbox nhiều tick; B (cầu 60 m/s qua hitbox lúc WINDUP): `0 hit`; C (không nhấn): `0 hit`; D (cầu chậm 3 m/s qua lưới, P1 `x = −0.35`, mid): `1 hit` tick 41, `contact.x = −0.001`, BLOCK rơi `x = 1.500`, `0 netHit` |
| P3-U03 | Swept sphere, cầu 60 m/s | ✅ | Hai đầu mút cách tâm `0.52355` và `0.50990 m` (> r = 0.5), phân số vào swept `0.114980`; tích hợp `stepShuttle` 60 m/s (`0.4752 m/tick`): `f = 0.113534`, điểm chạm cách tâm đúng `0.5 m` |
| P3-U04 | Chọn kiểu vung theo độ cao dự đoán | ✅ | `2.5 / 1.4 / 0.6 m` → overhead / mid / underhand; biên `1.8` → overhead, `1.0` → mid, `0.99` → underhand; dự đoán `+0.15 s` từ `y = 2.61 / 1.51 / 0.71` ra `2.50049 / 1.40049 / 0.60049`; cầu idle/grounded → `mid` (D-017) |
| P3-U05 | Bảng phân loại GAME_SPEC §5.3 | ✅ | Đủ 12 ô; biên `2.2 m` → SMASH, `2.2 − 1e-6` → DRIVE; `\|x\| = 2.5` → NET_SHOT, `2.5 + 1e-6` → BLOCK; `x` âm dùng giá trị tuyệt đối |
| P3-U06 | Solver CLEAR | ✅ | `(−5.0, 2.6)`, 45°, đích 6.0: `46.845 m/s` (fixture `46.9 ± 0.3`), rơi `5.9984` (± 5 cm), `adjusted = false`, P2 đối xứng từng bit |
| P3-U07 | Solver DROP | ✅ | `(−4.5, 2.6)`, 10°, đích 1.2: `11.3137 m/s` (± 0.1), rơi `1.2011` |
| P3-U08 | Solver SMASH + lưới | ✅ | `(−4.0, 2.7)`, 60 m/s, yêu cầu đích 3.0: `adjusted = true`, đích thực tế `4.4` (∈ [4.3, 4.5]), qua lưới `1.62434` (≥ 1.624), rơi `4.3996`, góc `−14.44°` |
| P3-U09 | Solver NET_SHOT (TWO_POINT) | ✅ | `(−0.5, 1.2)`, clearance 0.08, đích 0.5: `67.256°` (± 0.5), `3.4584 m/s` (± 0.05), qua lưới `1.60223` ∈ [1.584, 1.624], rơi `0.50104` |
| P3-U10 | Solver LOW_SERVE (TWO_POINT) | ✅ | `(−2.2, 1.05)`, clearance 0.10, đích 2.3: `26.152°`, `9.1600 m/s`, qua lưới `1.62526`, rơi `2.29923` (> 1.98) |
| P3-U11 | Solver BLOCK (TWO_POINT) | ✅ | `(−3.0, 0.8)`, clearance 0.20, đích 1.5: `37.776°`, `9.3754 m/s`, qua lưới `1.72427`, rơi `1.50109` |
| P3-U12 | Chấm timing | ✅ | `0.10` → PERFECT; `0.03`, `0.17` → GOOD; `0.0`, `0.20` → OK; `0.065`, `0.135` → PERFECT; ±1e-6 ngoài biên đổi hạng đúng; `offset(0.03) < 0` |
| P3-U13 | Phân phối nhiễu Irwin–Hall | ✅ | Seed `20261127`, 2000 mẫu σ = 0.6: mean `0.019980` (± 0.05), std `0.606804` (± 10%) |
| P3-U14 | PERFECT không có nhiễu | ✅ | 100 cú CLEAR PERFECT cùng RNG tiến dần: `land.x` và `v0` giống hệt từng bit; đối chứng GOOD cho ≥ 2 giá trị khác (D-022) |
| P3-U15 | Chỉ đánh phía sân mình | ✅ | Cầu ở `x = +0.1`: P1 không đánh được (đúng ROADMAP); đoạn cắt lưới từ sân đối phương vào sân mình trong hitbox → hit tại `x = −facing·0.001`; cầu 60 m/s qua lưới (cả hai đầu mút ngoài hitbox) vẫn bắt được; từ điểm chạm đó `solveShot`: CLEAR/DRIVE/LIFT/DROP/SMASH `solved = true` (D-023) |
| P3-U16 | Chống chạm 2 lần | ✅ | Cầu đặt lại vào hitbox khi swing còn ACTIVE, hoặc vung lại sau READY khi `lastHitter = 0`: `0 hit` thêm; đối chứng `spawnRallyShuttle` (reset khóa): `1 hit` |
| P3-U17 | Aim và kẹp đích | ✅ | CLEAR `6.0`: aim `+1` → `5.4`, `−1` → `6.5` (6.6 bị kẹp); SMASH `6.0` aim `−1` → `6.5`; NET_SHOT `0.5` aim `+1` → `0.2`; pipeline: `targetDepth = 6.5`, `noisyTargetDepth ≠ 6.5` (nhiễu cộng sau khi kẹp) |
| P3-U18 | Smash nhảy | ✅ | SMASH PERFECT đứng `(−4, 2.7)`: `63.0 m/s`, `−14.438°`; nhảy `(−4, 3.25)`: `68.04 m/s`, `−18.087°`; tỷ lệ tốc độ `1.08` (9 chữ số), góc nhảy dốc hơn |
| P3-U19 | Sự kiện `hit` | ✅ | Đủ 12 trường (GAME_SPEC §5.8 + `timingOffsetS`); SMASH overhead PERFECT, contact `(−2.4, 2.8)`, `226.8 km/h = \|v0\|·3.6` (9 chữ số) |
| P3-U20 | Hiệu năng solver | ✅ | Trung vị 100 lần (ms), nhiều lần chạy khi máy bận: FIXED_ELEV `0.64–1.40` (cả bộ `1.15`) < 3; FIXED_SPEED + assist `0.76–1.29` (cả bộ `1.48`) < 3; TWO_POINT `1.03–2.14` (cả bộ `2.40`) < 6. Bản chưa tối ưu TWO_POINT: `4.33–5.60` |
| P3-E01 | Tung cầu vào vùng overhead, `swing: 'power'` đúng tick | ✅ | `tossShuttle(0)`, cầu vào hitbox ở tick `136`, nhấn power tại `N−19`: SMASH PERFECT `226.8 km/h`, contact `(−2.250, 2.777)`, rơi `x = 4.499` bên P2, `0 console.error` |
| P3-E02 | Rally tự động 6 cú bằng hook | ✅ | 6 hit xen kẽ `[0,1,0,1,0,1]`, đều CLEAR PERFECT: `81 / 191 / 204 / 205 / 205 / 205 km/h`, tọa độ hữu hạn, `0 console.error`. Có lần timeout khi máy tải nặng (xem nợ kỹ thuật) |

Tổng: `npm run check` 52/52 xanh (P0: 6 + P1: 8 + P2: 18 + P3: 20, 18 file test, xác nhận lại trên `008f95c`) · `npm run test:e2e` 9 test (P0: 2 + P1: 3 + P2: 2 + P3: 2), **chập chờn khi máy tải nặng**: audit trên `7affca3` (máy rảnh, dùng lại dev server) 9/9 ba lần liên tiếp (`25.5 / 24.6 / 22.9 s`); agent WP4b (cổng phụ) 9/9 ba lần nhưng hai lần đầu fail `7/9` và `4/9` do timeout; audit trên `e44abe5` (máy bận vì Reviewer chạy song song, còn sót một tiến trình Vite) `8/9` (P1-E02 timeout lúc dựng trang), `9/9`, `6/9` (P0-E01 `waitForTimeout` vượt 30 s, P2-E02 "Target page closed", P3-E02 `page.evaluate` timeout); mọi lỗi đều là timeout, không có assertion sai, không có `console.error`; **chưa chạy lại e2e trên `008f95c`** (commit này chỉ đổi hitbox, config và unit test) · `npm run build` xanh (`166.67 kB` gzip, Phase 2: `159.83 kB`) · `console.error: 0` khi tải `/?debug=1&test=1`

**Git**: commit code cuối `008f95c` (`P3: inset net-plane contacts into own court so the solver sees the net crossing`) · commit chốt phase và tag `phase-3-done` đã push ✅

**Kiểm tra trên trình duyệt** (Chrome, GPU Intel Iris Xe, 60 FPS khi tab có focus; `http://localhost:5173/?debug=1&test=1`)
- [x] Thử đủ 3 nút ở cả 3 độ cao (hook + phím thật `T`/`J`/`K`/`L`, P2 phím `,`): ra SMASH, CLEAR, DROP, NET_SHOT, LIFT, DRIVE, BLOCK; popup đúng tên cú + km/h + timing (vd. "DROP 13 km/h / PERFECT!", "SMASH 227 km/h / PERFECT!").
- [x] Net shot GOOD từ `x = −1.2` rơi `x = 0.201` (qua lưới rồi rơi ngay); drop PERFECT rơi `1.400` (trước vạch giao cầu ngắn `1.98`); smash PERFECT `227 km/h` cắm dốc, rơi `4.499`.
- [x] Smash aim về lưới (đích `3.7`) từ `x = −6.0 / −5.0 / −4.0`: `adjusted = true`, đích bị đẩy ra `4.30 / 4.50 / 4.20`.
- [x] Timing: SMASH GOOD lệch `0.4–0.6 m` (rơi `3.89–4.72`); DROP OK (sớm `0.074 s`) vào lưới; PERFECT rơi đúng đích.
- [x] Debug (`F3`): chỉ hitbox của kiểu vung đang dùng chuyển xanh trong ACTIVE, các hitbox còn lại xám; overlay "Đang đánh · Trên cao"; quỹ đạo debug + chấm `0.1 s` + vòng dự đoán điểm rơi cập nhật sau mỗi cú.
- [x] Di chuyển: chạy hết cỡ vào lưới dừng ở `±0.35`; nhảy đỉnh `0.551 m`; lùi ra `−6.33 / 6.02` bình thường.
- [x] 0 `console.error` khi tải lại trang.
- Ảnh: `screenshot-1795773491361-0.jpg` (hitbox xanh khi ACTIVE), `screenshot-1795773504228-1.jpg` (quỹ đạo smash), `screenshot-1795773517434-2.jpg` (popup DROP PERFECT), cả ba nằm trong `C:\Users\Admin\AppData\Local\Temp\claude-chrome-screenshots-1RIQN4\`; smoke test WP4b: `smoke_active_hitbox.png`, `smoke_popup_smash.png`; GIF `phase3_browser_check.gif` (thư mục Downloads của Chrome). Các tệp này nằm ngoài repo.
- **Giới hạn của lần kiểm này**: mục "5 phút tự chơi" chỉ làm được gần đúng. Khoảng 10 cú bằng phím thật (công cụ gửi phím trễ `0.5–1 s` mỗi lần và không giữ phím được) cộng khoảng 40 cú tất định qua hook. Cần người dùng tự chơi thật để đánh giá cảm giác.

**Người dùng nên tự thử**
- Chạy `npm run dev`, mở `http://localhost:5173/?debug=1`, bấm `T` để tung cầu từ tay P1, rồi bấm `J` / `K` / `L` đúng lúc cầu rơi vào tầm vợt: cầu ở cao ra CLEAR / SMASH / DROP, cầu ở giữa ra LIFT / DRIVE / BLOCK. Xem popup tên cú, km/h và PERFECT / GOOD / SỚM / MUỘN.
- Đứng sát lưới rồi bấm `L` khi cầu rơi chậm để thử NET_SHOT (cầu phải qua mép lưới rồi rơi ngay). Chú ý điều số 2 ở phần cảm giác chơi bên dưới.
- Chạy ra cuối sân (`x` khoảng `−5` đến `−6`), giữ `D` (về phía lưới) rồi bấm `K` khi cầu ở cao: smash phải cắm dốc, nhanh, bị đẩy sâu hơn để qua lưới.
- Đánh sớm/muộn để thấy cú ra ngoài hoặc vào lưới; đánh PERFECT thì rơi đúng đích.
- Chơi phía P2 bằng phím `←` / `→` / `↑` và `,` `.` `/` (hoặc Numpad 1–3): cầu phải ở phía sân P2 (sau khi P1 đánh sang).
- Bấm `F3` quan sát hitbox chuyển xanh trong 0.2 s khi vung, và quỹ đạo debug sau mỗi cú.
- Chơi tự do vài phút và cho biết cảm giác 3 điều bên dưới có đáng sửa không.

**Cảm giác chơi chưa ổn (chưa sửa, chờ người dùng quyết)**
1. **Popup SỚM/MUỘN ngược với hành động người chơi.** Bấm muộn (cầu đã nằm trong hitbox khi ACTIVE bắt đầu) thì `contactTime = 0` nên ra OK "SỚM": 4/4 lần bấm phím thật đều có offset `−0.100 s`. Bấm sớm 8 tick (lead 26) ra offset `+0.060 s` (GOOD; nếu là OK sẽ hiện "MUỘN"). Nhãn mô tả vị trí điểm chạm trong cửa sổ ACTIVE, không mô tả việc người chơi bấm sớm hay muộn. (Đã xử lý ở Phase 4, D-043: đảo nhãn trong `shotPopup.ts`.)
2. **Net shot không thể PERFECT với cầu rơi từ cao.** Bấm đúng nhịp (lead 18) thì độ cao dự đoán ≥ 1.0 m nên vung `mid` ra BLOCK OK (contact `1.63`). NET_SHOT chỉ ra khi bấm muộn hơn: lead 14 GOOD rơi `0.20`; lead 10 và 6 OK; lead 2 rơi về sân mình `x = −0.68`.
3. **Cú thấp tay lỗi nhiều.** DRIVE thấp tay contact `0.47 m` ở `x = −2.25` vào lưới (`h = 1.24`) dù assist `+20°`; DROP OK vào lưới; khoảng 16% NET_SHOT OK có đích sau nhiễu ≤ 0 (Reviewer đo). Giải lại TWO_POINT sau nhiễu có lúc `8–9 ms`, vượt ngân sách 6 ms của GAME_SPEC §14.

**Lỗi đã biết / nợ kỹ thuật**
- **E2E chập chờn khi máy tải nặng** (D-024): timeout 30 s ở P0-E01, P1-E02, P2-E02, P3-E02; thời gian chạy cùng một test dao động `1.8 → 47 s`. Chưa tìm ra nguyên nhân (chẩn đoán dừng giữa chừng theo yêu cầu người dùng). Giả thuyết chưa kiểm: Vite khởi động lạnh, 4 worker Chromium WebGL tranh CPU, test chờ thời gian thực, test nặng chiếm worker. Lần sau: chạy e2e khi máy rảnh, không chạy agent song song; hướng sửa cần cân nhắc là `workers` cố định, làm nóng Vite, bỏ chờ thời gian thực.
- **BLOCK sát lưới thành lốp gần thẳng đứng**: contact `(−0.001, 1.5925)` → `34.4 m/s`, góc khoảng 85°, đỉnh khoảng `9 m`, rơi `1.50 m`, do TWO_POINT phải vượt `NET + 0.20` khi chỉ cách lưới 1 mm. Không phạm luật; bản `7affca3` cũng ra lốp `16.4 m/s`. Đổi hành vi này cần một D-xxx mới (lệch GAME_SPEC §5.4/§5.5).
- BLOCK/NET_SHOT từ contact sát lưới mà cao hơn `NET + clearance`: `solved = false`, góc bị kẹp `−30°` (giới hạn TWO_POINT có sẵn).
- Hiệu năng solver ở ca có nhiễu: TWO_POINT NET_SHOT đích `0.05 m` không assist trung vị `5.88 ms`, max `8.33 ms`; `resolveShot` NET_SHOT OK p95 `7.76 ms`, max `9.39 ms`. `P3-U20` chỉ đo ca chuẩn.
- Sự kiện `swing` phát ở tick nhấn (đầu WINDUP), trong khi SFX `swing` của GAME_SPEC §12 kích hoạt lúc bắt đầu ACTIVE: Phase 6 cần dời `0.05 s`.
- `GAME_SPEED = 1.3` làm tròn tick vung thành `5/18/23` (`0.054/0.195/0.249 s`), tâm ACTIVE lệch; `swingTicksForOut` tính lại mỗi tick nên đổi tốc độ giữa lúc vung sẽ đổi timeline.
- Bảng `lil-gui` tắt lực cản/trọng lực: `stepShuttle` dùng `rally.physicsCfg`, còn solver/probe luôn dùng `DEFAULT_PHYSICS_CONFIG`, nên đánh cầu ở chế độ vật lý tùy chỉnh sẽ lệch đích (chỉ ảnh hưởng debug).
- Tick cầu chạm sàn thì bỏ qua dò hit (`src/shared/match/rallySim.ts` chỉ dò khi cầu còn `flying`); ảnh hưởng gần 0, Phase 4 cần biết.
- `P3-U18` kiểm hệ số `×1.08` ở mức `resolveShot` (cờ `airborne` truyền tay), chưa có test `stepRally` chứng minh `airborne = !grounded`.
- `src/client/simHost.ts` có `phase: 'RALLY'` và `score` cứng, sẽ thay khi có `matchSim` (Phase 4).
- GAME_SPEC §13.2 chưa ghi 2 hook mới `tossShuttle`, `setPlayerX` (đã có D-018); chờ người dùng quyết có cập nhật spec không.
- `npx prettier --check` báo cảnh báo trên nhiều file (CRLF do `core.autocrlf=true`), có sẵn từ trước, không nằm trong `npm run check`.
- Một số commit có trailer `Co-Authored-By: Claude Sonnet 5.5` (model thực của agent Thực thi) thay vì Opus 5.5.

**Lệch so với spec** (chi tiết trong DECISIONS.md)
- `D-011`: smash khi nhảy = `60 × 1.08 = 64.8 m/s` (số `65` trong §5.4 coi là làm tròn), để khớp P3-U18.
- `D-012`: hệ số tốc độ theo timing (`1.05 / 1.00 / 0.90`) chỉ áp cho SMASH và DRIVE.
- `D-013`: nhiễu timing cộng vào đại lượng là đầu vào của từng chế độ giải; đích sau nhiễu không kẹp lại; mỗi cú rút đúng 12 số uniform từ RNG.
- `D-014`: đích kẹp trong `[0.2, 6.5] m` tính từ lưới (thêm cận dưới `TARGET_MIN_DEPTH = 0.2`).
- `D-015`: DRIVE thấp tay sát lưới vẫn có thể vào lưới, giữ đúng giới hạn assist `+20°` của spec.
- `D-016`: TWO_POINT, đích không đạt được ở góc ≥ 45° coi là "quá cao" để bisection chạy đúng hướng.
- `D-017`: chấm `contactTime` theo phân số sub-tick của swept sphere, `TIME_EPSILON_S = 1e-9`, kiểu vung dự phòng `mid`, hitbox tính từ chân.
- `D-018`: thêm trường `hit.timingOffsetS` và hook test `tossShuttle`, `setPlayerX`.
- `D-019`: kẹp tốc độ solver về `120 m/s`; assist FIXED_SPEED tìm nhị phân trên số nguyên `k`.
- `D-020`: phím `T` tung cầu tập với `vy = 10 m/s`; tách `rallySim.ts` và `simHost.ts`.
- `D-021`: `P2-U18` đo giá trị nhỏ nhất của 5 mẫu thay cho 1 mẫu, giữ ngưỡng 20 ms.
- `D-022`: cú PERFECT (σ = 0) dùng nguyên nghiệm lý tưởng, không giải lại không-assist; RNG vẫn rút đủ 12 số.
- `D-023`: đoạn cầu cắt lưới trong hitbox được nhận phần ở sân mình; điểm chạm sát lưới đẩy vào sân mình `0.001 m`.
- `D-024`: chốt Phase 3 khi e2e còn chập chờn dưới tải nặng, ghi vào nợ kỹ thuật (lệch Phase Gate).

**Đề xuất refactor (chưa làm)**
- `src/shared/config.ts` 571 dòng: tách bảng cú/solver/timing sang file con (vẫn nằm trong config, re-export).
- `src/shared/physics/shuttle.ts` 352 dòng và `src/client/main.ts` 322 dòng: nhỉnh hơn mức nên dưới khoảng 300.
- Đã làm trong Phase 3 vì cần cho phase này: tách `simHost.ts` khỏi `main.ts` (444 → 322 dòng), tách `rallyState.ts`, `solverSearch.ts`, `solverModes.ts`.

**Chuyển sang phase sau**
- Phase 4: `rules/rallyJudge.ts`, `rules/scoring.ts`, `rules/serve.ts` (gồm `serviceCourt`), `match/stateMachine.ts`, `match/matchSim.ts` bọc `rallySim`; thay phím `T` bằng giao cầu thật; HUD, menu tối thiểu, tạm dừng; `simHost.ts` bỏ `phase` và `score` cứng.
- Xử lý tick cầu chạm sàn đang bỏ qua dò hit trong `rallySim.ts`; thêm test `stepRally` cho `airborne = !grounded`.
- Nếu người dùng quyết định sửa, xử lý 3 điều cảm giác chơi ở phần trên (nhãn SỚM/MUỘN, NET_SHOT PERFECT, cú thấp tay); cập nhật GAME_SPEC §13.2 cho 2 hook mới nếu được duyệt. (Phase 4: nhãn SỚM/MUỘN đã sửa ở D-043, GAME_SPEC §13.2 đã cập nhật ở D-044; NET_SHOT PERFECT và cú thấp tay chuyển sang Phase 5.)
- Chẩn đoán e2e chập chờn khi máy rảnh (D-024) trước khi thêm e2e của Phase 4.

---

### Phase 2 — Vật lý quả cầu — 2026-11-27

**Đã làm**
- Bổ sung hằng số vật lý quả cầu (`GRAVITY = 9.81`, `SHUTTLE_TERMINAL_VELOCITY = 6.8`, `SHUTTLE_CHAR_LENGTH ≈ 4.714`, `SHUTTLE_MAX_SPEED = 120`, `SHUTTLE_ORIENT_RATE = 40`), va chạm lưới, hiển thị mesh/bóng/trail/vòng điểm rơi, `DEBUG_AUTO_RETURN`, và camera động vào `src/shared/config.ts`, kèm toán học quaternion (`quatFromUnitVectorsOut`, `slerpQuatOut`, `rotateLocalYByQuatOut`) trong `src/shared/math/quat.ts` (`305a7cb`).
- Cài đặt bộ tích phân RK4 120 Hz chỉ dùng `+ - * /` và `Math.sqrt` (cấm sin/cos/pow/exp trong vòng lặp, dùng `ShuttleScratch` không cấp phát bộ nhớ) trong `src/shared/physics/shuttle.ts`, va chạm swept lưới/sàn và nảy hộp người chơi tạm thời trong `src/shared/physics/collision.ts`, hướng mũi cầu theo vận tốc trong `src/shared/physics/orientation.ts`, `simulateFlight`/`predictUntil` trong `src/shared/physics/flight.ts`, cùng toàn bộ unit test `P2-U01`..`P2-U18` (`c13219e`).
- Dựng mesh quả cầu 3D (`SHUTTLE_VISUAL_SCALE = 2.5`, nút bần + dải xanh + váy 16 lông vũ `CanvasTexture`) và blob shadow dưới sàn trong `src/client/render/shuttleMesh.ts`, vệt bay `0.3 s` trong `src/client/render/trail.ts`, debug path + chấm `0.1 s` + vòng dự đoán/điểm rơi trong `src/client/render/debugDraw.ts`, camera động + chế độ cận cảnh trong `src/client/render/camera.ts`, bổ sung thông số cầu lên `src/client/ui/debugOverlay.ts` và bảng `lil-gui` "Bắn thử quả cầu" trong `src/client/ui/shuttleLabGui.ts`, `vi.ts`, `styles.css` (`9be7318`).
- Bổ sung `updatePredictedLanding` vào `src/client/render/debugDraw.ts`, tích hợp mô phỏng quả cầu không cấp phát bộ nhớ vào `src/client/main.ts` (bao gồm hook `spawnShuttle`, đồng bộ `F3`, tái sử dụng `MAX_FRAME_DELTA`), và viết test E2E `P2-E01`..`P2-E02` trong `tests/e2e/phase2.spec.ts` (`50be389`, `5d9aab4`).

**Kết quả test**

| ID | Mô tả ngắn | Kết quả | Ghi chú (số đo thực tế) |
|---|---|---|---|
| P2-U01 | `fall_from_rest` (`t = 0.5/1/2/3 s`) | ✅ | Khớp `samples` và `VT·tanh(gt/VT)`: sai số vị trí tối đa `4.49e-6 m`, sai số tốc độ tương đối tối đa `8.36e-7` (`0.000084% ≤ 0.5%`) |
| P2-U02 | `horizontal_decay_no_gravity` | ✅ | `L = 4.714 m`; khớp `samples` và nghiệm giải tích: sai số vị trí tối đa `1.26e-5 m`, sai số tốc độ tương đối tối đa `5.58e-7` (`0.000056%`) |
| P2-U03 | `parabola_no_drag` | ✅ | Tầm xa `10.19368 m` (fixture `10.1937 m`), tỷ lệ xuống/lên `1.0000` (fixture `1.000`) |
| P2-U04 | `clear_from_back` | ✅ | `land.x = 6.00274 m`, `tLand = 2.49481 s`, `descOverAscRatio = 0.4857 < 0.6`, `descentAngleDeg = 85.073° ≥ 80°`, `landSpeed = 6.67836 m/s` (trong 5% của `6.8 m/s`) |
| P2-U05 | Toàn bộ 13 case `landed === true` (`collideNet: false`) | ✅ | Toàn bộ `tLand`, `land.x`, `land.z`, `apex`, `netCross` đều nằm trong dung sai fixture (`≤ 1 cm`, `≤ 0.01 s`, `≤ 0.5%`) |
| P2-U06 | `smash_fast_reference` qua lưới | ✅ | Tốc độ qua lưới `27.55089 m/s` (`42.39%` tốc độ đầu `65 m/s`, `< 45%`) |
| P2-U07 | Độ chính xác RK4 vs semi-implicit Euler `@120 Hz` | ✅ | `smash_fast_reference`: RK4 lệch `0.00017 m` (`0.017 cm < 1 cm`); semi-implicit Euler lệch `0.5156 m` (`51.56 cm > 20 cm`) |
| P2-U08 | Độc lập timestep (`60 Hz` vs `240 Hz`) | ✅ | Chênh lệch điểm rơi `@60 Hz` vs `@240 Hz` `< 1 cm` cho `smash_fast_reference` và `clear_from_back` |
| P2-U09 | Hướng mũi cầu (`ORIENT_RATE = 40`) | ✅ | Clear/smash/drop sau `0.05 s` (`\|v\| > 3 m/s`): `dot(nose, v̂) > 0.99`; đảo `180°` sau `0.1 s`: `dot > 0.98`; `\|v\| < 0.05` và `v = 0` giữ hướng cũ, không NaN |
| P2-U10 | `smash_into_net` (`collideNet: true`) | ✅ | Phát `1 netHit` tại `heightM = 1.2960 m` (`fromSide = 0`, fixture `1.2961 m`), rơi về phía P1 tại `x = -0.7794 m` (`∈ [-1.0, 0)`, `tLand = 0.4030 s`) |
| P2-U11 | Chống xuyên lưới (`65 m/s`) | ✅ | Bắn thẳng vào lưới từ cả 2 phía (`~0.54 m/tick`): đều phát đúng `1 netHit` dưới `1.524 m` |
| P2-U12 | `net_shot` (`collideNet: true`) | ✅ | `0 netHit` (qua lưới `1.6025 m > 1.524 m`) và rơi khớp fixture (`0.5000 m`) |
| P2-U13 | Chạm sàn nội suy | ✅ | `clear_from_back`: phát đúng `1 land`, `state = 'grounded'`, `vel = (0,0,0)`, đứng yên tuyệt đối ở `120 tick` sau |
| P2-U14 | Chống NaN/Infinity và kẹp biên | ✅ | `v = 0`, `v = 500 → 120 m/s`, `NaN/Infinity`, `p = 1e6` và `1e308` đều hữu hạn trong biên |
| P2-U15 | `GAME_SPEED = 1.2` | ✅ | Điểm rơi lệch `≤ 1 cm`, số tick bay giảm theo tỷ lệ `1/1.2` (`±1 tick`) |
| P2-U16 | Tất định từng bit | ✅ | Hai lần chạy `clear_from_back` và `smash_into_net` trùng khớp tuyệt đối qua `Object.is` |
| P2-U17 | Nảy hộp người chơi tạm thời | ✅ | Bật khỏi hộp P2 ở `30 m/s @ 50°` (`vx < 0`) và hộp P1 (`vx > 0`), đúng `1` lần mỗi va chạm |
| P2-U18 | Hiệu năng `10,000 × stepShuttle` (Node) | ✅ | 3 lần chạy: `[2.9122, 2.5129, 1.8994] ms` (trung vị `2.5129 ms`, max `2.9122 ms < 20 ms`) |
| P2-E01 | `spawnShuttle` theo `clear_from_back` | ✅ | Sau `step(360)`: `shuttle.state === 'grounded'`, điểm rơi khớp fixture trong `±1 cm`, đúng `1` sự kiện `land`, `0` lỗi |
| P2-E02 | Bắn 20 quả liên tiếp (`/?test=1&debug=1`) | ✅ | Xoay vòng 15 case fixture (xen kẽ `60`/`360 tick`): mọi tọa độ hữu hạn, `0 console.error`, `0 pageerror` |

Tổng: `npm run check` 32/32 xanh (P0: 6 + P1: 8 + P2: 18, 11 file test) · `npm run test:e2e` 7/7 xanh (P0: 2 + P1: 3 + P2: 2) · `npm run build` xanh (`159.83 kB` gzip) · `console.error: 0`

**So sánh 15 case trong `tests/fixtures/shuttle_reference.json` (RK4 @120 Hz vs đáp án tham chiếu `dt = 1/4000 s`)**

- `fall_from_rest` (samples `t = 0.5, 1, 2, 3 s`): sai số vị trí tối đa `4.49e-6 m`, sai số tốc độ tương đối tối đa `8.36e-7` (`0.000084%`).
- `horizontal_decay_no_gravity` (samples `t = 0.1, 0.25, 0.5 s`): sai số vị trí tối đa `1.26e-5 m`, sai số tốc độ tương đối tối đa `5.58e-7` (`0.000056%`).

| Case (`collideNet: false`) | `tLand` (exp / đo) | `land.x` (exp / đo) | `apex (x, y)` (exp / đo) | `netCross (y, v)` (exp / đo) | `landSpeed` (exp / đo) | `descAngle°` (exp / đo) | `ratio` (exp / đo) |
|---|---|---|---|---|---|---|---|
| `parabola_no_drag` | 1.4416 / 1.44160 | 10.1937 / 10.19368 | (5.0965, 2.5484) / (5.09684, 2.54842) | null / null | 10.000 / 10.00000 | 45.00 / 45.000 | 1.000 / 1.0000 |
| `clear_from_back` | 2.4948 / 2.49481 | 6.0028 / 6.00274 | (2.4062, 8.2506) / (2.40586, 8.25063) | (7.2115, 9.69) / (7.21143, 9.68995) | 6.678 / 6.67836 | 85.07 / 85.073 | 0.486 / 0.4857 |
| `clear_from_mid` | 2.2617 / 2.26167 | 6.0046 / 6.00462 | (2.5621, 7.0045) / (2.56162, 7.00451) | (5.8247, 10.206) / (5.82466, 10.20557) | 6.604 / 6.60384 | 83.54 / 83.540 | 0.568 / 0.5680 |
| `lift_underhand` | 2.0764 / 2.07643 | 5.9939 / 5.99388 | (3.3282, 5.504) / (3.32837, 5.50405) | (2.6735, 14.878) / (2.67341, 14.87910) | 6.454 / 6.45371 | 82.23 / 82.227 | 0.552 / 0.5521 |
| `smash_standing` | 0.4222 / 0.42220 | 4.4121 / 4.41192 | (-4.0, 2.7) / (-4.0, 2.7) | (1.6273, 25.122) / (1.62723, 25.12622) | 10.026 / 10.02696 | 27.59 / 27.591 | null / null |
| `smash_jump` | 0.3611 / 0.36113 | 3.6123 / 3.61221 | (-4.0, 3.1) / (-4.0, 3.1) | (1.6342, 24.576) / (1.63417, 24.58011) | 11.328 / 11.32850 | 29.38 / 29.378 | null / null |
| `smash_into_net` | 0.3281 / 0.32809 | 3.0025 / 3.00235 | (-4.0, 2.7) / (-4.0, 2.7) | (1.2961, 22.662) / (1.29603, 22.66367) | 11.929 / 11.92953 | 27.39 / 27.386 | null / null |
| `smash_fast_reference` | 0.6372 / 0.63717 | 6.5004 / 6.50023 | (-4.0, 3.0) / (-4.0, 3.0) | (2.2575, 27.548) / (2.25750, 27.55089) | 7.629 / 7.62925 | 35.56 / 35.562 | null / null |
| `drop_shot` | 1.0509 / 1.05089 | 1.1964 / 1.19635 | (-2.9353, 2.7531) / (-2.93631, 2.75307) | (1.6842, 5.521) / (1.68414, 5.52138) | 5.916 / 5.91590 | 63.94 / 63.943 | 2.641 / 2.6429 |
| `net_shot` | 0.9207 / 0.92069 | 0.5000 / 0.50000 | (-0.1288, 1.6629) / (-0.12862, 1.66290) | (1.6026, 1.564) / (1.60248, 1.56405) | 4.880 / 4.88025 | 80.66 / 80.659 | 1.694 / 1.6926 |
| `low_serve` | 0.9551 / 0.95505 | 2.2983 / 2.29830 | (-0.1492, 1.6274) / (-0.14859, 1.62744) | (1.6234, 5.060) / (1.62328, 5.05966) | 5.312 / 5.31171 | 59.35 / 59.347 | 1.193 / 1.1928 |
| `high_serve` | 2.3411 / 2.34113 | 6.3038 / 6.30381 | (3.4426, 6.9611) / (3.44287, 6.96113) | (4.0408, 15.436) / (4.04069, 15.43814) | 6.606 / 6.60574 | 84.40 / 84.400 | 0.507 / 0.5070 |
| `drive_flat` | 0.8019 / 0.80191 | 5.4981 / 5.49805 | (-0.3512, 1.5821) / (-0.35298, 1.58208) | (1.5799, 16.008) / (1.57984, 16.00901) | 6.207 / 6.20678 | 41.84 / 41.836 | 2.208 / 2.2104 |

- `smash_into_net` với `collideNet: true`: `netHitCount = 1`, `netHit.heightM = 1.2960 m` (`fromSide = 0`), `land.x = -0.7794 m`, `tLand = 0.4030 s`.
- Semi-implicit Euler `@120 Hz` trên `smash_fast_reference`: `eulerLandX = 5.9848 m` vs fixture `6.5004 m` → sai số `0.5156 m` (`51.56 cm > 20 cm`).

**Git**: commit code cuối `5d9aab4` (`P2: reuse MAX_FRAME_DELTA constant for camera render dt`) · commit chốt phase và tag `phase-2-done` đã push ✅

**Kiểm tra trên trình duyệt** (`http://localhost:5173/?debug=1&test=1`, `1280×720`)
- [x] Bắn Clear (`clear_from_back`): lao nhanh lúc đầu (chấm `0.1 s` thưa), hãm gần đỉnh `(2.41, 8.25)`, chấm `0.1 s` dày dần và rơi gần như thẳng đứng (`~85°`) xuống `x = 6.0027 m`, khớp hình thái `docs/img/trajectories.png` (`phase2_clear_midflight.png`, `phase2_clear_trajectory.png`).
- [x] Bắn Smash (`smash_jump` rơi dốc ở `x = 3.612 m`) và `smash_into_net` (`collideNet = true`): cầu đập lưới tại `y = 1.296 m` và rơi về phía người đánh ở `x = -0.779 m` (`phase2_smash_into_net.png`).
- [x] Nhìn gần (`Cận cảnh cầu`): nút bần + dải xanh luôn đi trước vận tốc `(14.89, 14.00)` (`phase2_closeup_cork_first.png`); bấm `Đảo chiều 180°` và chạy `12 tick` (`0.10 s`): đầu cầu lật mượt sang dẫn hướng vận tốc đảo `(-10.33, -10.54)` (`phase2_closeup_turnover.png`).
- [x] Bóng tròn dưới cầu (`ShuttleBlobShadow`) co giãn và đổi độ mờ theo độ cao, cùng vòng dự đoán xanh lam / vòng điểm rơi xanh lá trên mặt sân giúp đoán chính xác vị trí rơi (`phase2_clear_midflight.png`, `phase2_clear_trajectory.png`).
- [x] Đứng hộp P2 chắn đường cầu (`smash_jump` vào vùng P2 `x = 2.6 m`): tại tick `31` (`x = 2.35, y = 0.644`) cầu bật ngược về `-X` với `v = (-19.284, 22.981)`, `+35 tick` bay qua lưới tới `x = -0.864, y = 4.165` (`phase2_p2_box_bounce.png`); toàn bộ phiên kiểm tra có `0 console.error`, `0 pageerror`.

**Người dùng nên tự thử**
- Chạy `npm run dev`, mở `http://localhost:5173/?debug=1` trên Chrome: chọn các mẫu trong bảng `Bắn thử quả cầu` (như `Clear cuối sân`, `Smash trúng lưới`, `Net shot sát lưới`, `Drop cuối sân`), bật/tắt `Lực cản v²`, `Va chạm lưới`, `Nảy hộp người chơi`, đổi góc nhìn `Cận cảnh cầu` và nhấn `Đảo chiều 180°` khi cầu đang bay, cũng như di chuyển hộp P2 (`←`/`→`/`↑`) ra chắn đường cầu để thấy cầu tự bật lại.

**Lỗi đã biết / nợ kỹ thuật**
- Không có. (Lưu ý môi trường headless software WebGL khi chụp ảnh cho FPS thấp hơn ~60 FPS trên trình duyệt có GPU thật.)

**Lệch so với spec** (chi tiết trong DECISIONS.md)
- Không phát sinh lệch spec mới trong Phase 2.

**Đề xuất refactor (chưa làm)**
- Tách phần vòng lặp mô phỏng / test hook trong `src/client/main.ts` (444 dòng) khi sang Phase 4 ghép `MatchSim`.

**Chuyển sang phase sau**
- Phase 3: Vung vợt (`player/swing.ts`), hitbox swept sphere (`player/hitbox.ts`), phân loại cú đánh & bảng thông số (`shots/shotTypes.ts`), bộ giải cú đánh (`shots/shotSolver.ts`), timing & aim (`shots/timing.ts`), popup sự kiện `hit`, và tắt `DEBUG_AUTO_RETURN`.

---

### Phase 1 — Sân 3D và hai khối hộp — 2026-11-27

**Đã làm**
- Bổ sung hằng số kích thước hiển thị sân, lưới, băng trắng đỉnh lưới, nan lưới và khối vợt tạm vào `src/shared/config.ts` (`97cbedf`).
- Dựng sân cầu lông 3D chuẩn BWF trong `src/client/render/court.ts` (thảm xanh có viền lề `0.60 m`, `CanvasTexture` `2048 × 1024`, đầy đủ 12 vạch trắng `4 cm` gồm biên đơn/đôi, vạch giao cầu ngắn `±1.98 m`, vạch giao cầu dài đánh đôi `±5.94 m`, vạch giữa sân) và lưới 3D trong `src/client/render/net.ts` (băng trắng đỉnh `7.5 cm` ở `1.524 m`, thân lưới alpha + nan dọc, dây đáy, 2 cột thép ở `z = ±3.05 m` cao `1.55 m`).
- Cài đặt mô phỏng di chuyển & nhảy tất định trong `src/shared/player/playerSim.ts` (`fe2973c`): gia tốc `30 m/s²`, giảm tốc `40 m/s²`, tốc độ tối đa `5.0 m/s`, hệ số trên không `0.5`, nhảy `JUMP_V0 = 4.2 m/s` với trọng lực `16 m/s²` (chống nhảy kép), giới hạn biên sân `[-8.0, -0.35]` cho P1 và `[0.35, 8.0]` cho P2.
- Cài đặt `KeyboardInputController` trong `src/client/input/keyboard.ts` (`2838cc3`) ánh xạ theo `KeyboardEvent.code` cho chế độ tạm `local` P1 (`A/D/W/J/K/L`) và P2 (`←/→/↑/Numpad1-3` hoặc `, . /`), hủy phím đối nhau (`moveX = 0`), giải phóng toàn bộ phím khi `blur` / ẩn tab.
- Tạo khối hộp nhân vật P1 xanh dương / P2 cam kèm khối nhỏ biểu thị vợt (`src/client/render/playerMesh.ts`), nối vào `src/client/render/scene.ts`, nội suy vị trí `lerp(prev, curr, alpha)` và hook `setInput` trong `src/client/main.ts`, hiển thị tọa độ `P1 (x, y)` và `P2 (x, y)` trên bảng gỡ lỗi `F3` (`f5a59f1`).

**Kết quả test**

| ID | Mô tả ngắn | Kết quả | Ghi chú (số đo thực tế) |
|---|---|---|---|
| P1-U01 | Hằng số & hình học sân/lưới | ✅ | `6.70 / 2.59 / 3.05 / 1.98 / 5.94 / 0.04 / 1.524 / 1.55 m`; `buildCourtLineRects()` đủ 12 vạch đúng biên; `THREE.Box3` lưới rộng `6.10 m`, băng đỉnh `1.524 m`, cột `1.55 m` |
| P1-U02 | Chạy tiến 1 s từ đứng yên | ✅ | `vx` đạt `5.0 m/s` (±1%) tại tick `20` (`≈ 0.167 s`, trong giới hạn ±1 tick) |
| P1-U03 | Thả phím khi đang 5 m/s | ✅ | Dừng hoàn toàn (`vx = 0`) sau quãng đường `0.3125 m` (±0.03 m) |
| P1-U04 | Nhảy & chặn nhảy kép | ✅ | Đỉnh đạt `≈ 0.551 m` (±0.01 m), thời gian bay `63 tick = 0.525 s` (±1 tick); giữ nhảy liên tục cho quỹ đạo `y, vy, grounded` giống hệt |
| P1-U05 | Giới hạn biên sân | ✅ | 600 tick ép biên: P1 dừng đúng `[-8.0, -0.35]`, P2 dừng đúng `[0.35, 8.0]` |
| P1-U06 | Input đối nhau & `blur` | ✅ | `KeyA+KeyD` và `←+→` cho `moveX = 0`; `blur` thả hết phím; one-shot swing bỏ qua `repeat` |
| P1-U07 | Tất định 600 tick | ✅ | Hai lần chạy cùng chuỗi input ngẫu nhiên (seed `987654`) cho SHA-256 hash trùng khớp tuyệt đối |
| P1-U08 | Gia tốc trên không | ✅ | Tỷ số `airborne.vx / grounded.vx = 0.5` (`PLAYER_AIR_CONTROL`) |
| P1-E01 | Nhấn `D` 500 ms (60 tick) | ✅ | `players[0].x` tăng từ `-2.6` (vẫn `≤ -0.35`); `0 console.error` |
| P1-E02 | Nhấn `W` nhảy & đáp đất | ✅ | Tại tick `31`: `y > 0.5`, `grounded = false`; sau `35 tick` thêm quay về `y = 0`, `grounded = true`; `0 console.error` |
| P1-E03 | P2 nhấn `←` 500 ms (60 tick) | ✅ | `players[1].x` giảm từ `2.6` về phía lưới (`≥ 0.35`); `0 console.error` |

Tổng: `npm run check` 14/14 xanh (P0: 6 + P1: 8) · `npm run test:e2e` 5/5 xanh (P0: 2 + P1: 3) · `npm run build` xanh (`138.42 kB` gzip) · `console.error: 0`

**Git**: commit code cuối `f5a59f1` (`P1: render 3D court lines, net, player boxes, interpolation and e2e tests`) · commit chốt phase và tag `phase-1-done` đã push ✅

**Kiểm tra trên trình duyệt**
- [x] Mở `http://localhost:5173/?debug=1&test=1` (`1280×720`) qua browser subagent (`phase1_side_view.png`): thấy rõ mặt thảm sân xanh, đầy đủ vạch trắng (rõ hai vạch giao cầu ngắn `±1.98 m`, biên đơn/đôi, vạch giao cầu dài, vạch giữa sân), lưới + băng trắng + 2 cột giữa sân, khối hộp xanh P1 (`-2.60, 0.00`) bên trái, khối hộp cam P2 (`2.60, 0.00`) bên phải, cùng bảng `GỠ LỖI (F3)`.
- [x] Chạy hết cỡ hai bên về phía lưới (`KeyD` + `ArrowLeft` trong `90 tick`, `phase1_net_stop.png`): P1 dừng tại `-0.35, 0.00` (`vx = 0`), P2 dừng tại `0.35, 0.00` (`vx = 0`), không xuyên qua lưới.
- [x] Giữ đồng thời `KeyA` + `KeyD` trong `30 tick`: P1 hãm về `vx = 0` và đứng yên; giữ `KeyA` rồi kích hoạt `window` `blur` và `step(30)`: tọa độ P1 giữ nguyên `-2.7458... m`, `vx = 0`, không kẹt phím; `0 console.error`, `0 pageerror`. (Do `webview_browser` của subagent không hỗ trợ `page.evaluate`/`keydown` giữ phím nên 3 thao tác tương tác này được kiểm chứng bằng Chromium qua Playwright.)

**Người dùng nên tự thử**
- Chạy `npm run dev`, mở `http://localhost:5173/?debug=1` trên Chrome: thử điều khiển P1 (`A`/`D`/`W`) và P2 (`←`/`→`/`↑`), chạy hết cỡ vào lưới để kiểm tra chặn biên `±0.35 m`, bấm giữ `A+D` cùng lúc, và chuyển tab (`Alt+Tab`) trong lúc đang giữ phím để chắc chắn không bị kẹt phím khi quay lại.

**Lỗi đã biết / nợ kỹ thuật**
- Không có.

**Lệch so với spec** (chi tiết trong DECISIONS.md)
- Không phát sinh lệch spec mới trong Phase 1.

**Đề xuất refactor (chưa làm)**
- Không có.

**Chuyển sang phase sau**
- Phase 2: Vật lý quả cầu (`physics/shuttle.ts` RK4, `collision.ts`, `orientation.ts`, `flight.ts`), đối chiếu `tests/fixtures/shuttle_reference.json`, mesh quả cầu + bóng tròn + trail, bảng `lil-gui` bắn thử và nảy tạm thời với hộp người chơi.

---

### Phase 0 — Khởi tạo dự án — 2026-11-27

**Đã làm**
- Kết nối GitHub `https://github.com/PhuongLN28/badminton-3d.git` (nhánh `main`), cấu hình credential helper `!gh auth git-credential`, tạo `.gitignore`, pull commit khởi tạo `06cf390`, commit và push bộ tài liệu kit (`aebe9c3`).
- Thiết lập toolchain đầy đủ trong `package.json`, `tsconfig.json` (`strict`, `noUncheckedIndexedAccess`, `noImplicitOverride`, `exactOptionalPropertyTypes`, alias `@shared/*`), `vite.config.ts`, `vitest.config.ts`, `playwright.config.ts`, `eslint.config.js`, `.prettierrc`, `public/CREDITS.md`, `src/server/index.ts`.
- Cài đặt dependencies (`three@0.187.0`, `lil-gui`, `vite`, `typescript`, `vitest`, `@playwright/test`, `eslint`, `prettier`, `tsx`, `concurrently` và trình duyệt Chromium của Playwright).
- Viết phần khung `src/shared/` thuần TS: `config.ts`, `types.ts`, `math/vec3.ts`, `math/rng.ts` (`mulberry32`).
- Viết vòng lặp fixed timestep 120 Hz (`src/client/loop.ts`, `stepAccumulator`, `MAX_FRAME_DELTA = 0.1 s`, `alpha` nội suy, tự pause khi ẩn tab).
- Dựng cảnh Three.js (`src/client/render/scene.ts`, `camera.ts`) gồm sàn ngoài 20×12 m, mặt thảm sân, `HemisphereLight` + `DirectionalLight`, xử lý resize chống méo; bổ sung debug overlay (`?debug=1` / `F3`, chuỗi tiếng Việt trong `src/client/ui/i18n/vi.ts`) và test hooks (`src/client/testHooks.ts`, `window.__BADMINTON__`).

**Kết quả test**

| ID | Mô tả ngắn | Kết quả | Ghi chú (số đo thực tế) |
|---|---|---|---|
| P0-U01 | Loop: 60 frame × 1/60 s | ✅ | Chạy chính xác `120` tick |
| P0-U02 | Loop: 1 frame 0.5 s (tab bị treo) | ✅ | Kẹp còn `0.1 s` → chạy đúng `12` tick (`alpha` trong `[0, 1)`) |
| P0-U03 | Loop: `alpha` nội suy | ✅ | Toàn bộ các mức delta và 1000 mẫu giả ngẫu nhiên cho `alpha` trong `[0, 1)` |
| P0-U04 | RNG seed (`mulberry32`) | ✅ | 1000 số cùng seed khớp tuyệt đối, khác seed cho dãy khác, mọi giá trị trong `[0, 1)` |
| P0-U05 | Kiến trúc `src/shared` thuần | ✅ | Quét 4 file trong `src/shared`: 0 vi phạm (`three`, `window.`, `document.`, `Math.random`, `Date.now`, `performance.now`) |
| P0-U06 | Toán `vec3` | ✅ | `add`, `sub`, `scale`, `dot`, `length`, `normalize` đều đạt; `normalize(0,0,0)` trả `(0,0,0)`, không `NaN` |
| P0-E01 | Tải trang `/` trên Chromium | ✅ | `<canvas>` hiển thị đầy đủ; 0 `console.error`, 0 `pageerror` trong 3 s |
| P0-E02 | Mở `/?test=1` | ✅ | `window.__BADMINTON__` tồn tại; `getState().tick` tăng liên tục và `pause()` + `step(15)` tăng đúng `15` tick |

Tổng: `npm run check` 6/6 xanh · `npm run test:e2e` 2/2 xanh · `npm run build` xanh (bundle JS 134.00 kB gzip) · `console.error: 0`

**Git**: commit code cuối `7e54adc` (`P0: add Three.js scene, debug overlay, test hooks and e2e tests`) · commit chốt phase và tag `phase-0-done` đã push ✅

**Kiểm tra trên trình duyệt**
- [x] Mở `http://localhost:5173/?debug=1` (`1280×720`): thấy rõ sàn tối, thảm sân xanh, ánh sáng và bảng `GỠ LỖI (F3)` (`Tick` tăng liên tục, 0 `console.error`). Lưu ý môi trường browser subagent chạy software WebGL nên đo được `1.0–5.3 FPS` (thấp hơn ~60 FPS trên trình duyệt có GPU thật). Ảnh chụp: `phase0_debug_1280x720.png`.
- [x] Co/giãn cửa sổ (`640×720` → `1280×720`) và bấm `F3`: hình sân giữ đúng tỷ lệ không bị kéo méo, phím `F3` bật/tắt overlay bình thường. Ảnh chụp: `phase0_resize_640x720.png`.

**Người dùng nên tự thử**
- Chạy `npm run dev`, mở `http://localhost:5173/?debug=1` trên Chrome máy thật để xác nhận FPS ~60 với GPU phần cứng, bấm `F3` để ẩn/hiện bảng debug và kéo co giãn chiều ngang/dọc cửa sổ.

**Lỗi đã biết / nợ kỹ thuật**
- Không có. (Thông số FPS ~60 cần người dùng tự kiểm tra trên Chrome có GPU thật do browser subagent chạy chế độ software/webview headless).

**Lệch so với spec** (chi tiết trong DECISIONS.md)
- `D-009`: Bổ sung 4 gói `devDependencies` kỹ thuật (`vite`, `@types/node`, `@eslint/js`, `typescript-eslint`) đã được duyệt.
- `D-010`: Dùng `THREE.PCFShadowMap` thay cho `PCFSoftShadowMap` đã bị gỡ trong Three.js `0.187.0`.

**Đề xuất refactor (chưa làm)**
- Không có.

**Chuyển sang phase sau**
- Phase 1: Bổ sung hằng số/hình học vạch sân chi tiết (đơn + đôi, vạch giao cầu, lưới, 2 cột), viết `src/shared/player/playerSim.ts`, `src/client/input/keyboard.ts`, hai khối hộp P1/P2 và chạy bộ test `P1-U01`..`P1-E03`.

---

## Template cho mỗi phase (sao chép xuống dưới, điền nội dung)

### Phase N — <tên> — <YYYY-MM-DD>

**Đã làm**
- …

**Kết quả test**

| ID | Mô tả ngắn | Kết quả | Ghi chú (số đo thực tế) |
|---|---|---|---|
| PN-U01 | … | ✅ / ❌ | … |

Tổng: `npm run check` xx/xx xanh · `npm run test:e2e` xx/xx xanh · console.error: 0

**Git**: commit cuối `<hash>` · tag `phase-N-done` đã push ✅ / chưa push ❌ (lý do: …)

**Kiểm tra trên trình duyệt**
- [x] … (ảnh chụp / recording: tên file hoặc link artifact)

**Người dùng nên tự thử**
- …

**Lỗi đã biết / nợ kỹ thuật**
- …

**Lệch so với spec** (chi tiết trong DECISIONS.md)
- …

**Đề xuất refactor (chưa làm)**
- …

**Chuyển sang phase sau**
- …
