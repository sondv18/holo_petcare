# HOLO Petcare — ghi chú cho Claude

- Phần mềm quản lý spa thú cưng (grooming) và khách sạn thú cưng (lưu trú theo chuồng), kèm bán lẻ. Nghiệp vụ và mã quy tắc (BR-xx) ở `docs/02-dac-ta.md`; test đặt tên theo mã quy tắc trong `tests/petcare.test.ts`.
- Monorepo pnpm: `apps/server` (Fastify 5 + node:sqlite), `apps/web` (React 19 + Vite 7 + Tailwind 4), `packages/shared` (alias `@petcare/shared`). Dựng từ khuôn HOLO Content (`D:/ai_code/content_holoai/docs/KHUON-DU-AN.md`).
- Node 26 portable trên máy dev: `export PATH="/d/ai_code/pos_local/.tools/node:$PATH"` (dạng `D:/` không chạy trong Git Bash). Dùng `pnpm exec`, không dùng npx.
- Kiểm tra trước khi commit: `pnpm typecheck && pnpm lint && TZ=UTC pnpm test && pnpm build`. Test không được phụ thuộc múi giờ máy: ngày tính theo múi giờ cửa hàng (`dayOf(ms, tz)`).
- Một bảng `orders` cho cả grooming (GR-), lưu trú (LT-), bán hàng (BH-); tiền qua `payments` (deposit/payment/refund) theo ngày thu; phiếu đã chốt chỉ điều chỉnh bằng `adjustments`.
- Thao tác tạo/thu tiền mang `clientKey` chống gửi trùng; thao tác quan trọng ghi `order_events` và `ctx.audit` (ai, lúc nào, lý do).
- Giao diện tiếng Việt qua `t()`; câu mới phải có bản tiếng Anh: `node scripts/i18n.mjs missing thieu.json` rồi `merge thieu.json "Nhóm"`. Không bọc câu tiếng Việt trong dấu nháy kép trên giao diện; không dùng font-weight 800.
- Mọi route API nằm trong `apps/server/src/http/routes.ts`; kiểm quyền bằng `requirePerm` (`app/perm.ts`) theo bảng quyền `packages/shared/src/roles.ts`.
- Tiền lưu số nguyên đồng. Thời gian lưu mili-giây UTC. Cân nặng lưu gam.
- Migration chỉ thêm mới trong `db/migrations.ts`, không sửa migration đã phát hành.
- Máy chủ đọc `index.html` một lần lúc khởi động: build lại web thì phải khởi động lại máy chủ.
- Dữ liệu mẫu: `scripts/demo.mjs` (mật khẩu chủ qua `PC_DEMO_OWNER_PASSWORD`, ghi vào `.devdata/test-credentials.txt`, không in ra).
- Không nhúng khóa hay mật khẩu mặc định. Giữ `DIEU-KHOAN-BO-SUNG.md` và ô đồng ý điều khoản ở màn thiết lập lần đầu.
