# PHASE9_ACCEPTANCE_FAILED.md — Các mục chưa đạt khi nghiệm thu Phase 9

> Ngày nghiệm thu: 2026-12-10. Commit kiểm tra: `a80bd30` (tag `phase-9-done`), cây làm việc sạch.
> Phạm vi: chỉ rà soát, **không sửa code**. Không có mục Nghiêm trọng. Cổng Phase Gate (`check`, `e2e`) đạt.

## Số liệu chạy lại

| Lệnh | Kết quả |
|---|---|
| `npm run check` | 66/66 file, 208/208 test, 26.7 s; `tsc` và `eslint` 0 lỗi |
| `npm run test:e2e` | 27/27, 4.2 phút; `P9-E01` 12.9 s, `P9-E02` 12.8 s |
| Đủ 10 ID Phase 9 (U01..U08, E01..E02) | Không thiếu ID, không `.skip`, không `.only` |

## Danh sách mục chưa đạt

| # | Mức | Mục | Bằng chứng | Đề xuất |
|---|---|---|---|---|
| F1 | **Lớn** | `P9-U06` đo thiếu: số draw call thật vượt ngân sách 80 (GAME_SPEC §14, §15.23) | Test chỉ đếm 63 call, không tính pass bóng đổ. Đo trên Chrome thật bằng `renderer.info`: bật bóng đổ **89 call (MENU), 92–100 call (trong trận)**; tắt bóng đổ **61 call (MENU)**. Chênh ~28 call là pass đổ bóng. Số 89–100 đo khi `?debug=1` (có thêm wireframe hitbox/AI); chưa tách được số khi tắt hẳn debug vì overlay không cập nhật lúc ẩn | Đo và ràng buộc cả pass bóng đổ; giảm số vật thể đổ bóng hoặc gộp mesh; ghi số đo thật vào PROGRESS |
| F2 | Nhỏ | `P9-U04` kiểm rộng hơn ROADMAP | ROADMAP: tai cụp "đến hết POINT_END". Code và test: `ears_down` kéo dài cả `GAME_END`, `MATCH_END` ([src/client/anim/stateMachine.ts:85](../../src/client/anim/stateMachine.ts), [tests/unit/anim/plushStateMachine.test.ts:56](../../tests/unit/anim/plushStateMachine.test.ts)). Chưa có D-xxx | Ghi D-070 (khuyến nghị giữ hành vi), hoặc sửa theo ROADMAP |
| F3 | Nhỏ | `P9-U03` ca `serve` dùng ngưỡng 0.35 m tự đặt | [tests/unit/anim/plushKeyframes.test.ts:91](../../tests/unit/anim/plushKeyframes.test.ts); spec không có bán kính cho giao cầu ("—"). Số này không nằm ở `config.ts` | Đưa vào `config.ts` kèm ghi chú, hoặc ghi D-xxx |
| F4 | Nhỏ | `delete` trên đối tượng trong đường chạy mỗi frame | [src/client/simHost.ts:182](../../src/client/simHost.ts) `delete dst.character` khi sao chép snapshot. Vi phạm tinh thần AGENTS §5.6; Phase 9 vừa dọn `delete` ở `playerMesh.ts` nhưng thêm chỗ mới | Gán `undefined` có điều kiện hoặc dùng trường luôn có mặt |
| F5 | Nhỏ | Số kích thước hình học nằm ngoài `config.ts` | [bear.ts](../../src/client/render/characters/bear.ts), [rabbit.ts](../../src/client/render/characters/rabbit.ts), [toonMaterial.ts](../../src/client/render/characters/toonMaterial.ts): hàng trăm bán kính, độ dài viết thẳng (vd. `SphereGeometry(0.295, …)`). Chỉ kích thước xương nằm trong `config.ts` (`RIG_*`). Thêm `0.35` ở [animController.ts:99](../../src/client/anim/animController.ts) | Gom vào bảng thông số mô hình (một nơi, có đơn vị); số tỉ lệ vận tốc đưa vào `config.ts` |
| F6 | Nhỏ | AI đổi hành vi nhảy smash theo nhân vật mà chưa ghi quyết định | [src/shared/ai/predictor.ts](../../src/shared/ai/predictor.ts): điểm chạm overhead khi nhảy = `overheadOffsetY + AI_JUMP_APEX_HEIGHT_M` (Lan 2.72 m thay vì 2.85 m). GAME_SPEC §8.2 vẫn ghi 2.85 m; D-059 chỉ nói về hitbox. Nhân vật trung tính không đổi | Ghi D-071 và cập nhật GAME_SPEC §8.2 |
| F7 | Nhỏ | Kích thước file vượt ~300 dòng (AGENTS §9) | `plushKeyframes.ts` 861, `rabbit.ts` 336, `bear.ts` 311, `characterSelectScreen.ts` 304; nợ cũ: `main.ts` 719, `config.ts` 1134 | Tách `plushKeyframes.ts` theo nhân vật/loại clip; các file cũ để Phase 12 |
| F8 | Nhỏ | Dữ liệu màu và chú thích nhỏ lệch | `earInner` của Minh `#D5A77B` không có trong spec/PDF/D-069; JSDoc `getCharacterSpec` ghi "defaults to Minh if invalid" nhưng hàm không làm vậy ([src/shared/characters.ts:99](../../src/shared/characters.ts)) | Ghi nguồn màu vào D-069, sửa chú thích |
| F9 | Thông tin | Ăn mừng chỉ hiện khi nhân vật đứng yên | Ưu tiên chạy cao hơn ăn mừng ([stateMachine.ts:54](../../src/client/anim/stateMachine.ts)): bot vừa thắng điểm vẫn chạy về vị trí cơ sở nên chưa vỗ bụng ngay. Đã thấy vỗ bụng sau khi đứng yên | Cân nhắc, không bắt buộc |

## Mục không có vấn đề

- `src/shared`: không `three`, `window`, `document`, `Math.random`, `Date.now`, `performance.now`; code mới của Phase 9 không thêm lượng giác vào vòng vật lý.
- Không phát hiện ngưỡng bị nới hay test bị bỏ; `P5-U08` (AI không gian lận) vẫn xanh.
- Logic luật (chọn nhân vật cho bot, hitbox theo chiều cao) nằm trong `src/shared`, render chỉ đọc.
