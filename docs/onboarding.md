# Hướng dẫn trong ứng dụng (Product Tour / Onboarding)

Module `apps/web/src/onboarding/` chỉ khách từng bước ngay trên màn hình: tour Chào mừng, checklist người mới,
tour theo từng màn, trang **Hướng dẫn** để xem lại, khung **Có gì mới** theo số phiên bản. Bản mẫu viết cho HOLO POS
(`D:/ai_code/pos_local`, commit `aa83a5c` + `f1f3640`); HOLO Petcare chép nguyên lõi (qua bản HOLO Hotel `0cc66a4`),
chỉ viết lại nội dung tour, dữ kiện checklist và chỗ nối (`adapter.ts`).

## Nguyên tắc

- **Không đụng luồng nghiệp vụ**: không sửa server, API, service, DB. Trong giao diện chỉ thêm thuộc tính
  `data-tour="..."` vào JSX, bọc `OnboardingProvider` một lần ở `App.tsx`, thêm mục menu **Hướng dẫn**,
  nút ❓, thẻ bật/tắt trong Cài đặt và checklist ở màn Hôm nay. Ngoài module chỉ sửa một dòng chung: nút tab
  (`Tabs` trong `components/ui.tsx`) mang `data-tour="tab-<id>"` để tour chỉ vào tab Dịch vụ & bảng giá, Chuồng lưu trú.
- **Lỗi không lan ra app**: mọi thành phần của module nằm trong ranh giới lỗi riêng (`Boundary.tsx`),
  bộ chạy tour bọc `try/catch`. Không tìm thấy phần tử của một bước (sau khi chờ tối đa 5 giây, bước có
  điều kiện 1,2 giây) thì bỏ qua bước đó; lỗi khác thì dừng tour. App vẫn chạy bình thường.
- **Chạy offline**: Driver.js (MIT) cài qua npm, đóng gói cùng app, không dùng CDN.
- **Lưu trên máy**: trạng thái (đã xem, sự kiện, checklist thu gọn/ẩn, công tắc, phiên bản đã thấy) lưu
  `localStorage`, khóa `holo.onb.v1:petcare:main:<userId>` (mỗi bản cài là một cửa hàng nên `storeId` cố định `main`).
  Không lưu gì trên server.
- **Lọc theo vai trò**: tour khai báo `perms` giống quyền của menu (`packages/shared/src/roles.ts`). Lễ tân thu
  ngân, thợ grooming, nhân viên chăm sóc chỉ thấy tour màn mình được dùng (bảng bên dưới). Checklist chỉ hiện cho
  người có `settings.manage` (chủ cửa hàng). Màn Thiết lập lần đầu và Đăng nhập nằm ngoài Provider nên không bao giờ có tour.
- **Tắt được**: Cài đặt > Hướng dẫn (hoặc trang Hướng dẫn) có công tắc, lưu theo tài khoản trên máy đó.
  Tắt hẳn khi build: `VITE_HOLO_ONBOARDING=off pnpm build` (trang Hướng dẫn vẫn còn phần chữ).

## Thành phần

| File | Vai trò |
| --- | --- |
| `adapter.ts` | **Chỗ nối duy nhất với app**: mã app (`petcare`), tên, số phiên bản (`__APP_VERSION__` trong `vite.config.ts`), tài khoản đang đăng nhập (`useAccount`: `me.id`, `me.role`, `me.permissions`), gọi API (`apiGet`), ngôn ngữ, màn không hiện gì, màn có nút ❓ đặt sẵn (Petcare: không có), đường dẫn trang Hướng dẫn, văn bản hướng dẫn nhanh (`docs/HUONG-DAN-NHANH.txt`). |
| `tours/index.ts` | **Nội dung**: danh sách tour (`TOURS`), hành trình (`JOURNEYS`), checklist (`CHECKLIST`), quyền thấy checklist. Chỉ là dữ liệu. |
| `facts.ts` | Dữ kiện cho checklist, đọc từ API GET có sẵn. |
| `i18n.en.ts`, `i18n.ts` | Bản dịch tiếng Anh của module (khóa = câu tiếng Việt gốc, như i18n của app); thiếu thì dùng từ điển chung, cuối cùng giữ tiếng Việt. |
| `types.ts` | Kiểu `TourDef`, `TourStep`, `JourneyDef`, `ResumePoint`, `ChecklistItemDef`, `OnbState`. |
| `storage.ts` | Đọc/ghi localStorage, chịu được dữ liệu hỏng, hết dung lượng. |
| `registry.ts` | Hàm thuần: lọc vai trò/quyền, tour của màn, tour/hành trình tự hiện, tính checklist, bước theo thiết bị; logic hành trình (màn của hành trình theo quyền, bước kế/trước qua màn, bắt đầu từ màn hiện tại, tiếp tục từ chỗ dừng, bộ đếm bước). |
| `version.ts` | So sánh phiên bản, chọn tour "Có gì mới" cần hiện. |
| `dom.ts` | Tìm phần tử `data-tour` **đang hiện** (bỏ phần tử bị ẩn theo bố cục), chờ phần tử render. |
| `engine.ts` | Bộ chạy trên Driver.js, chạy một tour hoặc một chuỗi màn: chuyển màn khi bước có `route`, chờ phần tử, bỏ bước thiếu / bỏ cả màn lỗi, tự sang bước khi người dùng làm xong (`advanceWhen`), nút "Tiếp: <màn> →", "Bỏ qua", bộ đếm "Màn x/y · Bước a/b". |
| `Provider.tsx` | Tự hiện hành trình đầy đủ / Có gì mới, lưu chỗ dừng, theo dõi đổi màn cho checklist, nút ❓ nổi. |
| `components.tsx` | Nút ❓, checklist, thẻ bật/tắt trong Cài đặt, trang Hướng dẫn. |
| `Boundary.tsx`, `context.ts`, `index.ts`, `onboarding.css` | Ranh giới lỗi, context (dùng ngoài Provider vẫn an toàn), API công khai, giao diện popover theo màu chủ đạo + chế độ tối. |
| `onboarding.test.ts` | Unit test + kiểm tra tĩnh mọi `data-tour` của tour có trong mã nguồn. |
| `scripts/tour-e2e.ts` | Playwright: kiểm tra selector trên màn hình thật (máy tính + điện thoại), chạy hết từng tour, chạy hành trình từ đầu / từ màn giữa / tiếp tục từ chỗ dừng, chụp ảnh. |

## Hoạt động

- **Hành trình liền mạch** (`JOURNEYS`, hiện có `journey-full` "Hướng dẫn đầy đủ"): chuỗi tour theo thứ tự
  nghiệp vụ cửa hàng thú cưng. Mỗi tour là một "màn"; tour vẫn chạy lẻ được. Thứ tự màn theo vai trò:

  | Vai trò | Các màn của hành trình |
  | --- | --- |
  | Chủ cửa hàng (tự hiện lần đầu) | Hôm nay → Cài đặt → Dịch vụ & chuồng → Hàng và kho → Nhân viên → Khách & thú cưng → Grooming → Lưu trú → Bán hàng → Phiếu → Thu chi → Tiền công → Báo cáo |
  | Quản lý | Hôm nay → Hàng và kho → Khách & thú cưng → Grooming → Lưu trú → Bán hàng → Phiếu → Thu chi → Tiền công → Báo cáo |
  | Lễ tân thu ngân | Hôm nay → Khách & thú cưng → Grooming → Lưu trú → Bán hàng → Phiếu → Tiền công |
  | Thợ grooming | Hôm nay → Khách & thú cưng → Grooming → Lưu trú → Tiền công |
  | Nhân viên chăm sóc | Hôm nay → Khách & thú cưng → Grooming → Lưu trú → Tiền công |

  - Bước cuối của mỗi màn có nút **"Tiếp: <màn kế> →"** (chuyển màn, chờ vẽ xong rồi chạy tiếp); **"Trước"** ở bước
    đầu màn quay về bước cuối màn trước; **"Bỏ qua"** hoặc ✕ dừng cả hành trình.
  - Bộ đếm **"Màn 3/13 · Bước 2/5"**. Bước bị bỏ (vd. nút Đặt lịch với tài khoản không có quyền đặt, bảng giá khi
    chưa bấm tab) **không tính** vào bộ đếm, và nút ở bước trước nó ghi đúng "Tiếp: <màn kế> →" / "Xong".
    Riêng các bước trong phiếu / trong tab (đứng ngay sau bước có `advanceWhen`) được tính vào tổng ngay từ đầu, nên
    tổng không tăng dần khi phiếu mở; chỉ bỏ khỏi tổng khi người dùng bấm "Tiếp" mà không mở (lõi pos_local `45d297d`).
  - Màn tài khoản không có quyền bị bỏ khỏi chuỗi. Màn lỗi hoặc thiếu hết phần tử được bỏ qua, hành trình đi tiếp
    màn kế, không dừng.
  - Màn **Dịch vụ & chuồng** nằm cùng trang Cài đặt: bước chỉ vào tab, người dùng bấm tab thì hướng dẫn tự đi tiếp
    khi bảng giá / danh sách chuồng hiện ra (`advanceWhen: { appear: 'svc-list' }`, `'kennel-list'`). Không bấm thì
    các bước trong tab tự bỏ qua.
  - Màn **Grooming** và **Lưu trú** đi vào một phiếu thật: bước bảng công đoạn / danh sách lưu trú chờ người dùng
    bấm một thẻ hoặc một dòng; phiếu mở trong hộp (không đổi đường dẫn) nên đi tiếp khi phần thông tin phiếu đã vẽ
    (`advanceWhen: { appear: 'od-info' }`, bước kế chính là phần đó — luôn có ở mọi phiếu), rồi chỉ các nút Nhận thú
    / chuyển công đoạn / trả thú, dịch vụ phát sinh, nhật ký chăm sóc (lưu trú) và Thanh toán. Không bấm thì các bước
    đó tự bỏ qua. Không dùng `advanceWhen: { route }` (bài học HOLO Hotel `0cc66a4`). Sang màn kế thì hộp phiếu đóng
    theo màn cũ.
  - Tự hiện ~1 giây sau khi chủ cửa hàng (`autoStartRoles: ['owner']` của hành trình) đăng nhập lần đầu. Đóng
    giữa chừng cũng tính là đã xem (không tự hiện lại) nhưng **lưu chỗ dừng** (màn + bước, `state.resume`).
  - Trang Hướng dẫn: **"Xem toàn bộ từ đầu"** và **"Tiếp tục từ chỗ dừng"** (hiện khi có chỗ dừng, ghi "Đang dừng ở:
    <màn>"). Xem hết thì xóa chỗ dừng. Màn không còn quyền thì chạy từ đầu.
- **Nút ❓** (nổi ở góc dưới phải mọi màn) trên màn thuộc hành trình mở menu: **"Từ màn này đến hết"**,
  **"Chỉ màn này"**, "Tất cả hướng dẫn". Màn không thuộc hành trình mà có tour thì chạy tour đó; không có tour thì
  mở trang Hướng dẫn. Ở trang Cài đặt, ❓ > "Từ màn này đến hết" chạy từ Cài đặt (màn đầu khớp `/settings`) rồi sang
  Dịch vụ & chuồng.
- Hộp giữa màn hình (bước không có `target`) có nền mờ phía sau (`body.holo-tour-center`).
- **Checklist 6 việc** (màn Hôm nay + trang Hướng dẫn): thông tin cửa hàng (đã có SĐT hoặc địa chỉ — `GET /shop`),
  dịch vụ, bảng giá và chuồng (có ít nhất một dịch vụ và một chuồng — `GET /services`, `GET /kennels`), nhân viên
  (`GET /staff`), lịch grooming hoặc lưu trú đầu tiên (`GET /orders`), giao thú / chốt phiếu grooming hoặc lưu trú
  đầu tiên (`GET /orders?status=done`): **tính từ dữ liệu thật**, không đếm lượt bấm. *Xem báo cáo* không suy ra
  được từ dữ liệu: xong khi xem tour Báo cáo hoặc đã mở màn `/dashboard`. Đọc lại khi đổi màn (tối đa 4 giây/lần) và
  khi quay lại cửa sổ. Bấm một việc chạy tour của việc đó. Thu gọn / ẩn được; mở lại ở trang Hướng dẫn.
- **Xem lại**: (a) nút ❓ nổi ở góc dưới phải mọi màn; (b) trang **Hướng dẫn** (menu, ngay dưới Cài đặt): thẻ
  hành trình như trên, rồi từng màn riêng lẻ mà tài khoản được xem, ✓ Đã xem / Mới / Có cập nhật, nút Xem / Xem lại,
  nút "Hiện lại hướng dẫn cho người mới" (xóa trạng thái đã xem, hiện lại checklist), công tắc bật/tắt, và nội dung
  `docs/HUONG-DAN-NHANH.txt`; (c) bấm việc trong checklist; (d) Cài đặt > Giao diện & ngôn ngữ có thẻ bật/tắt.
- **Có gì mới**: tour có `whatsNewVersion`. Lần đầu mở app sau khi số phiên bản (`package.json`) tăng qua mốc đó,
  tour hiện một lần. Người dùng mới (chưa từng mở app) không thấy — họ xem hành trình đầy đủ. Bản 0.1.0 là bản
  đầu tiên nên chưa có tour Có gì mới.
- **Tour nhiều màn**: bước có `route` khác màn hiện tại thì chuyển màn rồi chờ phần tử.
- **Chuyển bước theo thao tác**: `advanceWhen: { appear: 'product-form' }` (phần tử xuất hiện) hoặc
  `{ route: '/x/' }` (đã sang màn; không dùng khi màn mới còn phải tải dữ liệu). Bộ chạy tự kiểm tra mỗi 300 ms, không chèn lệnh vào hàm nghiệp vụ.

## Thêm một tour

1. Gắn `data-tour="ten-moi"` vào phần tử trong JSX (phần tử có khung hiển thị; với component không nhận
   thuộc tính lạ thì bọc một `<div data-tour="...">`). Cùng tên có thể gắn ở cả bố cục máy tính và điện thoại:
   bộ chạy lấy phần tử **đang hiện** đầu tiên. `target` cũng nhận mảng tên để dự phòng
   (vd. `['nav-main', 'nav-mobile-menu']`).
2. Thêm `TourDef` vào `tours/index.ts`:

   ```ts
   const customers: TourDef = {
     id: 'customers',
     title: 'Khách hàng và công nợ',
     summary: 'Thêm khách, xem công nợ, thu nợ.',
     routes: ['/customers'],          // nút ❓ ở màn này chạy tour
     perms: ['customers.read'],       // ai được thấy
     steps: [
       { target: 'customers-add', route: '/customers', title: 'Thêm khách', body: '...', side: 'bottom' },
       { target: 'customer-form', optional: true, title: '...', body: '...' },
     ],
   };
   ```

   Trường của bước: `target`, `route`, `title`, `body`, `side`, `optional` (bước có điều kiện, thiếu không
   báo lỗi), `device: 'desktop' | 'mobile'`, `advanceWhen`. Sửa nội dung lớn: tăng `version` của tour để người
   đã xem thấy nhãn "Có cập nhật".
3. Thêm bản dịch tiếng Anh cho mọi câu vào `i18n.en.ts` (test báo câu thiếu).
4. Muốn tour nằm trong hành trình: đặt `screen: 'Tên màn ngắn'` (hiện ở nút "Tiếp: Tên màn →"; thiếu thì dùng
   `title`) và thêm `id` vào `tourIds` của hành trình trong `tours/index.ts`, đúng vị trí theo thứ tự nghiệp vụ:

   ```ts
   export const FULL_JOURNEY: JourneyDef = {
     id: 'journey-full',
     title: 'Hướng dẫn đầy đủ',
     summary: '...',
     tourIds: ['welcome', 'settings', 'catalog', 'products', 'staff', 'pets', 'groom', 'stays', 'sales', 'orders', 'cash', 'payroll', 'reports'],
     autoStartRoles: ['owner'],
   };
   ```

   Hành trình khác (vd. riêng cho lễ tân) là một `JourneyDef` nữa trong `JOURNEYS`. Bước đầu của tour nên có `route`
   (để chạy từ màn khác thì chuyển màn được); tour trong hành trình không cần `autoStartRoles` riêng.
5. `TZ=UTC pnpm test` (kiểm tra tĩnh selector + bản dịch), rồi chạy `scripts/tour-e2e.ts` trên app đang chạy.

**Tour Có gì mới** cho bản mới: thêm `TourDef` với `whatsNewVersion: 'x.y.z'` (bằng số phiên bản sẽ phát hành),
bước đầu không có `target` (hộp giữa màn hình), các bước sau chỉ vào tính năng mới.

## Kiểm thử

```bash
TZ=UTC pnpm test        # gồm apps/web/src/onboarding/onboarding.test.ts
pnpm typecheck && pnpm lint && pnpm build

# Trên app đang chạy (Edge hoặc Chrome có sẵn trên máy; tài khoản thử, không dùng dữ liệu thật):
# (dữ liệu mẫu: node scripts/demo.mjs <url> <file-tài-khoản> trên thư mục dữ liệu trống)
PC_E2E_URL=http://127.0.0.1:47925 PC_E2E_USER=<chủ> PC_E2E_PASS=<mk> \
PC_E2E_USER2=<lễ tân> PC_E2E_PASS2=<mk> [PC_E2E_USER3=<vai trò khác> PC_E2E_PASS3=<mk>] \
PC_E2E_SHOTS=./tour-shots node scripts/tour-e2e.ts
```

Kịch bản e2e báo lỗi (thoát mã 1) nếu phần tử `data-tour` của một bước không có trên màn hình tương ứng
(trừ bước `optional`), nếu tour không hiện popover, hoặc còn lớp phủ sau bước cuối. Với hành trình, nó báo lỗi
nếu thứ tự màn khác `journeySegments` theo quyền, số "Màn x/y" sai, bộ đếm bước vượt tổng, "Trước" ở đầu màn 2
không về cuối màn 1, "Bỏ qua" không dừng, "Tiếp tục từ chỗ dừng" mở sai bước, hoặc ❓ > "Từ màn này đến hết" ở màn
giữa không đi đúng tới hết. Với tour Grooming và Lưu trú, nó mở một phiếu thật và báo lỗi nếu khi phần thông tin
phiếu đã hiện mà sau 800 ms popover chưa sang bước bên trong, hiện ít hơn 3 bước trong phiếu, hoặc tổng "Bước x/y"
đổi khi phiếu mở. Với tour Dịch vụ & chuồng, nó bấm tab Dịch vụ & bảng giá rồi Chuồng lưu trú và báo lỗi nếu popover
không sang bảng của tab. Trình duyệt chạy với `--lang=vi-VN`, `locale: 'vi-VN'`, múi giờ Asia/Ho_Chi_Minh; ngày trên
màn Hôm nay phải dạng dd/mm/yyyy. Mỗi lượt nhận tối đa 3 tài khoản: chạy hai lượt để phủ đủ 5 vai trò. Kịch bản chỉ
đọc, không ghi dữ liệu nghiệp vụ.

## Chép sang app HOLO khác

Xem `docs/onboarding.md` của HOLO POS (bản gốc). Những chỗ HOLO Petcare khác khuôn POS (giống HOLO Hotel):

- `MeDto` phẳng (`me.id`, `me.role`, `me.permissions`), không có `me.store`: `adapter.ts` dùng `storeId = 'main'`.
- `components/ui.tsx` không có `Alert`, `Switch` không có `hint`, `PageHeader` nhận `subtitle`: `components.tsx` có
  `Alert` và `SwitchRow` nhỏ riêng; `Badge` dùng màu `emerald` thay `green`.
- Màu chủ đạo là biến `--accent-raw-600/700`: `onboarding.css` dùng chuỗi dự phòng
  `var(--accent-600, var(--accent-raw-600, #0d9488))`.
- `apps/web/tsconfig.json` bỏ `src/**/*.test.ts` (Vitest vẫn chạy và kiểm kiểu lúc chạy), không cần thêm `@types/node`.
- Phiếu mở trong hộp (`components/OrderDetail.tsx`), không phải trang riêng: các bước trong phiếu không có `route`,
  vẫn thuộc màn Grooming / Lưu trú.

## Giới hạn hiện tại

- Trạng thái lưu theo máy: đổi máy/trình duyệt thì hành trình hiện lại và mất chỗ dừng (chấp nhận được, không sửa server).
- Tour Grooming / Lưu trú cần người dùng tự mở một phiếu; nút trong phiếu hiện theo trạng thái và quyền (đã nhận
  thì không có Nhận thú, chưa nhận thì không có Trả thú), bước không có nút tự bỏ qua.
- Dịch vụ & chuồng cần người dùng bấm tab (tab giữ trên địa chỉ `?tab=`, lõi khớp màn theo đường dẫn nên không tự mở tab).
- Hướng dẫn dạng chữ chỉ có tiếng Việt.
