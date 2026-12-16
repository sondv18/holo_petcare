# HOLO Petcare

Phần mềm quản lý **spa thú cưng (grooming)** và **khách sạn thú cưng (lưu trú)**: hồ sơ thú cưng gắn chủ nuôi (tiêm phòng, dị ứng, cảnh báo cắn), bảng giá theo loài và hạng cân, lịch grooming theo công đoạn, lưu trú theo chuồng có nhật ký chăm sóc, bán thức ăn và phụ kiện, tiền công, thu chi, báo cáo. Chạy trên máy Windows không cần mạng (điện thoại, máy tính bảng trong cửa hàng vào qua Wi-Fi) hoặc trên VPS gắn tên miền.

Giấy phép: GPL-3.0-or-later. Cùng khuôn với HOLO POS và HOLO Content.

## Cách cửa hàng dùng

```
Grooming: đặt lịch → nhận thú (cân lại) → tắm → sấy → cắt tỉa → kiểm tra → thu tiền và giao
Lưu trú:  đặt chuồng (thu cọc) → nhận (kiểm tiêm phòng) → nhật ký ăn, vệ sinh, thuốc, ảnh → trả chuồng và thu tiền
```

Quy tắc nghiệp vụ (mã BR): [docs/02-dac-ta.md](docs/02-dac-ta.md). Kế hoạch các giai đoạn: [docs/03-ke-hoach.md](docs/03-ke-hoach.md).

## Trạng thái

Bản 0.1.0: hồ sơ thú cưng và tiêm phòng; bảng giá loài × hạng cân, phụ thu lông dài; grooming (chống trùng lịch thợ, phát sinh chờ chủ đồng ý, sự cố phải báo chủ); lưu trú (chống trùng chuồng, chặn nhận khi thiếu vắc xin, đổi chuồng có lý do, tính theo ngày thực ở, thuốc theo chỉ dẫn, nhật ký có ảnh, bản tin gửi chủ); bán lẻ và kho; cọc, hoàn, giữ cọc, điều chỉnh phiếu đã chốt; tra cứu phiếu và xuất Excel; sổ quỹ, kiểm két; tiền công; báo cáo theo mảng và công suất chuồng; 5 vai trò; sáng/tối, tiếng Việt/English; bản Windows và bản VPS. Dữ liệu mẫu: `node scripts/demo.mjs`.

## Chạy khi phát triển

Cần Node 26 và pnpm 10.

```bash
pnpm install
pnpm dev          # máy chủ :48210 (tsx watch) + giao diện Vite :5180
pnpm typecheck && pnpm lint && pnpm test
pnpm build        # apps/web/dist + apps/server/dist/main.cjs
```

Chạy bản đã build:

```bash
PC_WEB_DIR=apps/web/dist node apps/server/dist/main.cjs
```

Mở trình duyệt tại địa chỉ máy chủ in ra, tạo tài khoản chủ cửa hàng.

Nạp dữ liệu mẫu vào một thư mục dữ liệu riêng (mật khẩu chủ đặt qua biến môi trường, không in ra):

```bash
PC_DATA_DIR=.devdata/demo PC_DEMO_OWNER_PASSWORD='...' node scripts/demo.mjs
PC_DATA_DIR=.devdata/demo PC_WEB_DIR=apps/web/dist PC_PORT=48210 node apps/server/dist/main.cjs
```

## Cài trên VPS

```bash
curl -fsSL https://raw.githubusercontent.com/sondv18/holo_petcare/main/deploy/install.sh -o install.sh
sudo bash install.sh
```

Docker + Caddy (HTTPS tự động), sao lưu hằng ngày. Chi tiết: [docs/04-cai-dat-vps.md](docs/04-cai-dat-vps.md).

## Biến môi trường

| Biến | Ý nghĩa | Mặc định |
|---|---|---|
| `PC_DATA_DIR` | Thư mục dữ liệu (`petcare.db`, `secret.key`, log) | `%LOCALAPPDATA%\PetcareHoloAI\data` hoặc `~/.local/share/PetcareHoloAI/data` |
| `PC_PORT` | Cổng | 48210 (chế độ máy tự tìm cổng trống) |
| `PC_WEB_DIR` | Thư mục giao diện đã build | — |
| `PC_SECRET` | Chuỗi bí mật để mã hóa thông tin nhạy cảm (nên đặt trên VPS); nếu trống tự sinh `secret.key` | — |
| `PC_MODE` | `desktop` hoặc `server` (VPS) | desktop |
| `PC_PUBLIC_HOSTS` | Tên miền được phép (chế độ server) | — |
| `PC_SETUP_TOKEN` | Mã bắt buộc khi tạo tài khoản chủ trên VPS | sinh ngẫu nhiên, in ra log và file `setup-token.txt` |
| `PC_HOST`, `PC_ALLOW_LAN` | Địa chỉ lắng nghe (server); cho máy khác trong LAN truy cập (desktop) | 127.0.0.1 ở desktop, 0.0.0.0 ở server |
| `PC_SECURE_COOKIE`, `PC_TRUST_PROXY` | Cookie chỉ qua HTTPS; IP proxy tin cậy (sau Caddy/Nginx) | 1; loopback,uniquelocal |
| `PC_BACKUP_DIR`, `PC_BACKUP_KEEP` | Thư mục sao lưu hằng ngày; số bản giữ lại | `<dữ liệu>/backups`; 14 |

## Cấu trúc

```
apps/server     Fastify 5 + node:sqlite, API /api/v1
apps/web        React 19 + Vite + Tailwind 4 + TanStack Query
packages/shared Kiểu dữ liệu, Zod, vai trò/quyền, bản dịch
tests           Test API bằng vitest
docs            Mô tả, đặc tả, kế hoạch
```

Tài liệu chi tiết: [docs/README.md](docs/README.md).

## Miễn trừ trách nhiệm, điều khoản bổ sung, bảo mật

HOLO Petcare được cung cấp **nguyên trạng, không có bảo hành**. Tác giả chỉ chịu trách nhiệm về bản phát hành chính thức tại kho mã này; **bản do người khác sửa đổi, đóng gói lại hoặc tải từ nguồn khác thuộc trách nhiệm của người sửa đổi, phân phối**, kể cả lỗi bảo mật do họ gây ra.

- [MIEN-TRU-TRACH-NHIEM.md](MIEN-TRU-TRACH-NHIEM.md): miễn trừ trách nhiệm (tiếng Việt, có tóm tắt tiếng Anh).
- [DIEU-KHOAN-BO-SUNG.md](DIEU-KHOAN-BO-SUNG.md): điều khoản bổ sung theo Điều 7 GPL-3 (bản sửa đổi phải ghi rõ, không dùng tên và thương hiệu HOLO, bồi hoàn).
- [SECURITY.md](SECURITY.md): cơ chế bảo mật và cách báo lỗ hổng (báo riêng, không mở issue công khai).

The additional terms under GPLv3 section 7 in `DIEU-KHOAN-BO-SUNG.md` apply to this program and all modified versions.
