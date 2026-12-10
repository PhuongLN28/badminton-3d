# PHASE9_UPGRADE_PLAN.md — Kế hoạch nâng cấp Phase 9

> Ngày lập: 2026-12-10. Trạng thái: **Đã hoàn tất gói A, B, C, D** (đóng đủ F1–F8, bao gồm F5 `modelDimensions.ts` và tách file lớn F7; chi tiết xem `docs/PROGRESS.md`).
> Nguồn: `docs/update_phase/PHASE9_ACCEPTANCE_FAILED.md` (nghiệm thu 2026-12-10).
> Đợt sửa sau nghiệm thu, **không thêm tính năng**. Tag `phase-9-done` giữ nguyên, mọi sửa nằm ở commit sau tag.

## 1. Mục tiêu và phạm vi

Đóng F1 (Lớn) và các lỗi Nhỏ F2–F8. Ngoài phạm vi: tính năng mới, đổi cân bằng, đổi fixture, Phase 10.

## 2. Ràng buộc

- AGENTS §7: không xóa, skip, `.only`, không nới tolerance. Chỉ thêm assertion.
- Không sửa `tests/fixtures/shuttle_reference.json`, không `push --force`, không dời tag.
- Chạy lệnh từ `C:/…` viết hoa; chỉ một `npm run dev` hoặc `test:e2e` tại một thời điểm; kiểm cổng 5173 trước.
- Mọi lệch spec ghi vào `docs/DECISIONS.md` và chờ duyệt (mục 6).
- Chỉ commit khi `npm run typecheck && npm run test` xanh, push ngay.

## 3. Các gói việc

### Gói A — Ngân sách draw call (F1, BLOCKING)

1. Viết test đỏ trước: mở rộng `P9-U06` đếm thêm pass bóng đổ (mỗi mesh `castShadow` thêm một call khi bóng bật) và so với `SCENE_MAX_DRAW_CALLS`. Kỳ vọng ban đầu: đỏ (~89).
2. Giảm call: gộp mesh nhỏ cùng vật liệu của hai rig (`mergeColoredGeometries` đã có), bỏ `castShadow` ở chi tiết nhỏ (tai trong, mũi, bàn tay), cân nhắc chỉ đổ bóng thân/đầu/vợt.
3. Đo lại trên Chrome thật với `?debug=1`, **và** đo riêng lúc tắt lớp debug (cần cho overlay `debug-render-info` cập nhật cả khi ẩn, hoặc đo bằng hook test). Ghi số vào PROGRESS.
4. Tiêu chí đạt: `P9-U06` mới xanh, đo thật < 80 với bóng đổ bật, shadow tắt không tệ hơn.

Rủi ro: bớt bóng đổ làm đổi hình ảnh; so ảnh trước/sau.

### Gói B — Hành vi và quyết định (F2, F6, F8)

- F2: giữ `ears_down` đến hết `MATCH_END`? Đề xuất giữ, ghi D-070, sửa ROADMAP `P9-U04` cho khớp. Phương án khác: sửa code theo ROADMAP, thu hẹp test.
- F6: ghi D-071 về nhảy smash của AI theo chiều cao nhân vật, cập nhật GAME_SPEC §8.2.
- F8: ghi nguồn màu `earInner` Minh vào D-069 (hoặc đổi sang màu có trong PDF), sửa JSDoc `getCharacterSpec`.

### Gói C — Dọn luật kiến trúc (F3, F4, F5) — ✅ Đã xong

- F3: đưa ngưỡng 0.35 m của clip `serve` vào `config.ts` (`ANIM_SERVE_REACH_M`), test đọc từ config (`61cdd08`).
- F4: bỏ `delete dst.character` ở `simHost.ts:182` bằng cách luôn gán trường (kiểu `CharacterId | null`); cập nhật `PlayerSnapshot`/test hook nếu cần, giữ tương thích e2e (`61cdd08`).
- F5: chuyển `0.35` ở `animController.ts:99` thành `ANIM_RUN_SPEED_RATIO_MIN` (`61cdd08`); gom toàn bộ số kích thước hình học của `bear.ts`, `rabbit.ts`, `toonMaterial.ts`, `rigTypes.ts` vào `src/client/render/characters/modelDimensions.ts` (`5dda056`). Không đổi giá trị; `P9-U02`, `P9-U06` giữ nguyên kết quả.

### Gói D — Tách file lớn (F7) — ✅ Đã xong

Tách `plushKeyframes.ts` (861 → 31 dòng re-export) theo nhân vật và loại clip (`plushPoseHelpers.ts`, `plushLocomotionClips.ts`, `plushSwingClips.ts`, `minhClips.ts`, `lanClips.ts`, commit `66dfe69`), giữ nguyên toàn bộ export công khai; tách `rigBuilders.ts` từ `bear.ts`/`rabbit.ts` và `characterSelectView.ts` từ `characterSelectScreen.ts` (`1534314`). `toonMaterial.ts` (264 dòng) và `rigTypes.ts` (226 dòng) giữ nguyên vì đã dưới 300 dòng. `main.ts` và `config.ts` hoãn sang Phase 12.

### Gói E — Chuyển sang phase sau

- Phase 10: kiểm lại ngân sách draw call sau khi thêm trang bị (giày, băng đầu, vợt) và hiệu ứng.
- Phase 12: `main.ts` (719 dòng) và `config.ts` (1134 dòng) tách trước khi thêm mạng.

## 4. Phân vai (theo CLAUDE.md)

| Gói | Thực thi (Sonnet, worktree) | Reviewer (Opus) | Audit (Haiku) |
|---|---|---|---|
| A | render/characters, test `P9-U06` | soát số đo | chạy cổng + đo trình duyệt |
| B | tài liệu | soát D-070/D-071 | — |
| C | simHost, config, anim | soát luật §5 | chạy cổng |
| D | tách file | soát export không đổi | chạy cổng |

Kiến trúc sư (Opus) lập plan chi tiết cho gói A trước khi làm.

## 5. Cổng nghiệm thu lại

`npm run check` xanh (≥ 208 test, không bớt), `npm run test:e2e` 27/27, `npm run build` xanh, `git diff phase-9-done -- tests/fixtures` rỗng, `0 console.error`, checklist trình duyệt Phase 9 làm lại, số draw call đo thật < 80.

## 6. Cần người dùng duyệt

1. F2: giữ tai cụp đến hết `MATCH_END` (sửa ROADMAP) hay sửa code về "hết POINT_END"?
2. F6: chấp nhận AI nhảy smash theo chiều cao nhân vật (D-071)?
3. F1: nếu cần giảm bóng đổ, chấp nhận bỏ đổ bóng ở chi tiết nhỏ?
