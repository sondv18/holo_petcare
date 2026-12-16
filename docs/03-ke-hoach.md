# 03 · Kế hoạch — HOLO Petcare

## Tên kỹ thuật
| Mục | Giá trị |
|---|---|
| Tên sản phẩm | HOLO Petcare |
| Tên kỹ thuật, file exe, thư mục dữ liệu | `PetcareHoloAI` |
| Kho mã | `sondv18/holo_petcare` |
| Gói | `petcare-holoai`, `@petcare/server`, `@petcare/web`, `@petcare/shared` |
| Biến môi trường | tiền tố `PC_` (`PC_PORT`, `PC_DATA_DIR`, `PC_WEB_DIR`, `PC_MODE`, `PC_PUBLIC_HOSTS`…) |
| Cổng mặc định | 48210 |
| Cookie phiên | `pcsid` |
| localStorage | tiền tố `pc.` |
| CSDL | `petcare.db`; sao lưu `petcare-*.db` |

## Giai đoạn
### Giai đoạn 0 — dựng khung (xong)
Chép khuôn HOLO cùng họ (máy chủ Fastify + node:sqlite, web React, launcher Windows, bộ cài, deploy VPS), đổi tên,
cookie riêng, biểu tượng, bỏ nghiệp vụ của sản phẩm gốc. Điều kiện xong: typecheck, lint, test, build chạy được.

### Giai đoạn 1 — bản 0.1 (xong)
Hồ sơ thú cưng + tiêm phòng; bảng giá loài × hạng cân; grooming theo công đoạn; lưu trú theo chuồng với chặn vắc xin,
nhật ký, thuốc; bán lẻ + kho; cọc, hủy, điều chỉnh; sổ quỹ, kiểm két; tiền công; báo cáo, Excel; sao lưu; tiếng Anh.
Điều kiện xong: mọi mã BR trong `02-dac-ta.md` có test; `pnpm typecheck && pnpm lint && TZ=UTC pnpm test && pnpm build`
qua; chạy thử trên trình duyệt với dữ liệu mẫu (`scripts/demo.mjs`).

### Giai đoạn 2 — 0.2 (dự kiến)
- Gửi bản tin và nhắc lịch qua Zalo/SMS (cấu hình khóa của cửa hàng, không nhúng sẵn).
- Thẻ gói (10 lần tắm), thành viên, tích điểm.
- Lịch grooming dạng dòng thời gian theo thợ, đổi giờ bằng cách rê chuột.
- Đóng gói exe/bộ cài, phát hành bản đầu.

### Giai đoạn 3 (dự kiến)
Nhiều chi nhánh; đặt lịch online cho khách; camera chuồng; liên kết phòng khám thú y.
