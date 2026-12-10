# CREDITS — Tài nguyên ngoài

Hiện tại (từ Phase 9), toàn bộ cảnh 3D, nhân vật, ánh sáng và thành phần giao diện được tạo hoàn toàn bằng code (Three.js primitives + MeshToonMaterial + procedural CanvasTexture + DOM/CSS), không tải tài nguyên ngoài từ Internet.

Khi bổ sung model, texture, font hoặc âm thanh ngoài ở các phase sau, mọi tài nguyên bắt buộc phải có giấy phép **CC0** hoặc tự tạo và được ghi rõ nguồn + giấy phép tại bảng dưới đây:

| Tên file | Loại | Nguồn | Tác giả | Giấy phép |
|---|---|---|---|---|
| `src/client/render/characters/bear.ts` | Mô hình 3D gấu Minh (Three.js primitives) | Tự tạo theo `docs/thiet-ke-nhan-vat-vat-pham.pdf` | Dự án Badminton 3D | Tự tạo (MIT) |
| `src/client/render/characters/rabbit.ts` | Mô hình 3D thỏ Lan (Three.js primitives) | Tự tạo theo `docs/thiet-ke-nhan-vat-vat-pham.pdf` | Dự án Badminton 3D | Tự tạo (MIT) |
| `src/client/render/characters/toonMaterial.ts` | Toon gradient & texture áo/mặt/váy (`CanvasTexture`) | Tự tạo bằng code | Dự án Badminton 3D | Tự tạo (MIT) |
