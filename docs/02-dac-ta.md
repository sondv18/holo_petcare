# 02 · Đặc tả nghiệp vụ và kỹ thuật — HOLO Petcare

Tiền lưu **số nguyên đồng**. Thời gian lưu **mili-giây UTC**. "Ngày" (ngày phiếu, ngày thu, ngày chốt, ngày lưu
trú) tính theo **múi giờ của cửa hàng** (Cài đặt), không theo múi giờ máy. Cân nặng lưu **gam**.

Mỗi quy tắc có mã **BR-xx**; test tự động trong `tests/petcare.test.ts` đặt tên theo mã này.

---

## 1. Chủ nuôi và hồ sơ thú cưng
- Chủ nuôi: tên, số điện thoại, ghi chú. Thú cưng: loài (chó, mèo, khác), giống, giới tính, ngày sinh (tính tuổi
  theo tháng), cân nặng, lông dài, màu lông, triệt sản, tính cách (thân thiện, nhút nhát, dữ dễ cắn), cảnh báo cắn,
  dị ứng, sức khỏe do chủ cung cấp, yêu cầu chăm sóc, ảnh đại diện, ngừng theo dõi.
- Tiêm phòng: tên vắc xin, ngày tiêm, ngày hết hạn, ghi chú, người ghi.

| Mã | Quy tắc |
|---|---|
| BR-01 | Tìm chủ nuôi theo số điện thoại (bỏ ký tự khác số), tên chủ hoặc tên thú cưng; tìm không phân biệt dấu. |
| BR-02 | Số điện thoại chủ nuôi không trùng. |
| BR-03 | Hạng cân theo cân nặng: ≤5 kg S, ≤10 kg M, ≤20 kg L, ≤35 kg XL, nặng hơn XXL (ngưỡng sửa ở Cài đặt, phải tăng dần; bằng ngưỡng thuộc hạng nhỏ hơn). |
| BR-06 | Thú có tính cách *dữ, dễ cắn* thì luôn bật **cảnh báo cắn**; cảnh báo cắn và dị ứng hiện đỏ trên mọi phiếu, phiếu in. |
| BR-07 | Ngày hết hạn tiêm phải sau ngày tiêm. |

## 2. Bảng giá
- Dịch vụ: loại (grooming, dịch vụ thêm, phụ thu lưu trú), giá mặc định, thời lượng mặc định, có phụ thu lông dài
  không, hoa hồng (% hoặc số tiền), bảng giá **loài × hạng cân** (mỗi ô: giá, phút; ô trống dùng mặc định).

| Mã | Quy tắc |
|---|---|
| BR-04 | Giá dịch vụ lấy theo ô loài × hạng cân của thú; không có ô thì dùng giá mặc định. |
| BR-05 | Thú lông dài + dịch vụ có đánh dấu phụ thu lông: cộng % phụ thu (mặc định 20%) vào giá và thời lượng. |

## 3. Grooming
Luồng: **Đã đặt → Đã nhận → Đang tắm → Đang sấy → Cắt tỉa → Kiểm tra → Chờ giao → Hoàn tất**; nhánh *Đã hủy*,
*Không đến*. Khách vào thẳng tạo phiếu ở trạng thái Đã nhận.

| Mã | Quy tắc |
|---|---|
| BR-08 | Một thợ không nhận hai lịch grooming trùng giờ (giờ hẹn + thời lượng). Thợ khác cùng giờ thì được. |
| BR-09 | Thời lượng phiếu = tổng thời lượng các dịch vụ theo loài + hạng cân (+ phụ thu lông). |
| BR-10 | Chuyển công đoạn tuần tự từng bước, không nhảy cóc; mỗi lần chuyển ghi nhật ký người, lúc nào. |
| BR-11 | Nhận thú: cân lại, ghi tình trạng lúc nhận (lông rối, ve, vết thương), ảnh; hạng cân đổi thì giá và thời lượng tính lại; cân mới cập nhật vào hồ sơ. |
| BR-12 | Phải phân thợ trước khi bắt đầu tắm. Groomer chỉ chuyển công đoạn phiếu của mình (quản lý, lễ tân chuyển được mọi phiếu). |
| BR-13 | Dòng thêm khi còn Đã đặt tính ngay. Dòng thêm **sau khi đã nhận thú là phát sinh**: chờ chủ đồng ý (ghi cách chủ xác nhận) mới tính tiền; chủ từ chối thì không tính. |
| BR-14 | Sự cố trong lúc chăm sóc (trầy xước, dị ứng da, bỏ ăn) phải ghi lại và **báo chủ, ghi xác nhận** trước khi giao/trả. |
| BR-15 | Chỉ giao thú khi đã Chờ giao (kiểm tra xong), không còn phát sinh chờ chủ, mọi sự cố đã báo chủ; giao là thu nốt và chốt phiếu. |

## 4. Lưu trú theo chuồng
- Chuồng: tên, cỡ (hạng cân lớn nhất chứa được), loài (mọi loài, chó, mèo), giá ngày, thứ tự, đang dùng.
- Phiếu lưu trú: thú, chuồng, ngày nhận, ngày trả, giá ngày (theo chuồng hoặc sửa nếu có quyền), lịch ăn.

| Mã | Quy tắc |
|---|---|
| BR-20 | Một chuồng không có hai phiếu lưu trú chồng ngày (ngày trả của phiếu trước được là ngày nhận của phiếu sau). |
| BR-21 | Chuồng phải đúng loài và đủ cỡ cho hạng cân của thú; chuồng ngừng dùng không đặt được. |
| BR-22 | Đổi chuồng cần lý do; chuồng mới phải trống và vừa cỡ cho phần ngày còn lại. |
| BR-23 | **Chặn nhận thú** nếu vắc xin bắt buộc của loài (Cài đặt; mặc định chó: Dại, Đa giá) thiếu hoặc hết hạn trước ngày trả. Không có nút bỏ qua: cập nhật tiêm phòng rồi nhận. |
| BR-24 | Số ngày tính tiền = số đêm giữa ngày nhận và ngày trả, tối thiểu 1. |
| BR-25 | Trả chuồng tính lại theo ngày thực ở (từ ngày nhận thật tới hôm nay, tối thiểu 1). |
| BR-26 | Một thú không ở hai chuồng cùng lúc (không có hai phiếu lưu trú chồng ngày). |
| BR-27 | Nhật ký chăm sóc (ăn, vệ sinh, cho uống thuốc, dắt đi dạo, ghi chú, ảnh) chỉ ghi khi thú đang ở; bản tin ngày chép để gửi chủ. |
| BR-28 | Thuốc chỉ cho uống theo chỉ dẫn hợp lệ ghi rõ nguồn (đơn thú y, chủ dặn), liều, giờ; ghi *cho uống thuốc* phải chọn thuốc trong chỉ dẫn đang dùng. |

## 5. Tiền trên phiếu
Một bảng `orders` cho cả grooming (GR-), lưu trú (LT-), bán hàng (BH-); mã `XX-yyMMdd-NNN`.

| Mã | Quy tắc |
|---|---|
| BR-30 | Giảm giá cần quyền sửa giá (`order.price`) và lý do; lưu người, thời điểm. Giảm không quá tiền phiếu. |
| BR-31 | Thu cọc trước khi chốt; thu, hoàn tiền ghi theo ngày thu; hoàn không quá số đã thu. |
| BR-32 | Chốt phiếu: thu nốt phần còn thiếu, hoặc tự hoàn phần cọc dư. |
| BR-34 | Hủy phiếu chưa chốt cần lý do (quyền `order.cancel`); đã có cọc thì chọn **hoàn lại** hoặc **giữ cọc** (tính doanh thu ngày hủy). Khách không đến ghi trạng thái riêng. |
| BR-35 | Phiếu đã chốt hoặc đã hủy không sửa được. |
| BR-36 | Trả lại khách trên phiếu đã chốt bằng **chứng từ điều chỉnh** liên kết phiếu gốc (lý do, cách trả); trừ doanh thu ngày điều chỉnh; tổng điều chỉnh không vượt tiền phiếu. |

## 6. Bán lẻ, kiểm soát chung
| Mã | Quy tắc |
|---|---|
| BR-40 | Bán hàng trừ kho ngay; tồn kho không âm (không bán quá tồn). Nhập kho số dương; kiểm kho ghi chênh lệch kèm lý do. |
| BR-41 | Chống gửi trùng: mỗi lần tạo phiếu bán, thu tiền, ghi sự cố, nhật ký mang `clientKey`; gửi lại cùng mã trả kết quả cũ, không ghi hai lần. |
| BR-42 | Tìm phiếu theo mã, tên thú, tên/số điện thoại chủ; lọc loại, trạng thái, khoảng ngày; xuất Excel đúng danh sách đang lọc. |
| BR-43 | Phân quyền theo vai trò (mục 8); máy chủ kiểm quyền mọi thao tác. |
| BR-44 | Nhật ký thao tác: tạo, sửa, chuyển công đoạn, giảm giá, hủy, điều chỉnh, đổi chuồng đều ghi người, lúc nào, lý do. |
| BR-45 | Nhắc lịch trên màn Hôm nay: grooming sắp tới, nhận chuồng và trả chuồng hôm nay, quá ngày trả, tiêm phòng sắp hết hạn (mặc định 30 ngày), phiếu còn nợ. |

## 7. Tiền công, sổ quỹ, báo cáo
| Mã | Quy tắc |
|---|---|
| BR-50 | Hoa hồng tính trên dòng dịch vụ grooming của thợ, sau phân bổ giảm giá; mức riêng của từng thợ được ưu tiên hơn mức chung. |
| BR-51 | Hoa hồng khóa trên phiếu khi chốt; đổi mức sau đó không ảnh hưởng phiếu cũ. |
| BR-52 | Bảng tiền công theo kỳ: số phiếu, doanh thu, hoa hồng, lương cứng (chia theo ngày), thưởng, phạt, tạm ứng, còn nhận. Nhân viên chỉ xem của mình. |
| BR-53 | Chốt kỳ lương thì không thêm, xóa khoản trong kỳ; mở lại cần lý do. |
| BR-55 | Sổ quỹ tiền mặt theo ngày thu (cọc, thu, hoàn), không theo ngày chốt; cộng thu chi khác. |
| BR-56 | Kiểm két cuối ca: nhập số đếm thực tế, lưu chênh lệch, người, lúc nào; tồn đầu ngày sau = số kiểm gần nhất. |
| BR-60 | Doanh thu ghi nhận theo ngày chốt phiếu; cọc giữ lại tính vào ngày hủy; điều chỉnh trừ vào ngày điều chỉnh. |
| BR-61 | Công suất chuồng = số đêm-chuồng có thú / (số chuồng đang dùng × số ngày trong kỳ). |

## 8. Phân quyền
| Quyền | Chủ | Quản lý | Lễ tân thu ngân | Groomer | Chăm sóc |
|---|:-:|:-:|:-:|:-:|:-:|
| Xem hồ sơ, lịch (`pet.view`) | ✓ | ✓ | ✓ | ✓ | ✓ |
| Sửa chủ nuôi, thú cưng (`pet.manage`) | ✓ | ✓ | ✓ | | |
| Đặt lịch, nhận thú grooming (`groom.book`) | ✓ | ✓ | ✓ | | |
| Chuyển công đoạn, phát sinh, sự cố (`groom.work`) | ✓ | ✓ | ✓ | ✓ (phiếu mình) | |
| Đặt chuồng, nhận, đổi, trả (`stay.manage`) | ✓ | ✓ | ✓ | | |
| Nhật ký chăm sóc, thuốc (`stay.care`) | ✓ | ✓ | ✓ | ✓ | ✓ |
| Thu tiền, bán hàng (`order.pay`) | ✓ | ✓ | ✓ | | |
| Sửa giá, giảm giá (`order.price`) | ✓ | ✓ | | | |
| Hủy, điều chỉnh (`order.cancel`) | ✓ | ✓ | | | |
| Hàng, kho (`product.manage`) | ✓ | ✓ | | | |
| Thu chi, kiểm két (`cash.manage`) | ✓ | ✓ | | | |
| Tiền công mọi người, nhập khoản (`payroll.view_all`, `payroll.manage`) | ✓ | ✓ | | | |
| Chốt kỳ lương (`payroll.close`) | ✓ | | | | |
| Báo cáo, xuất Excel (`report.view`) | ✓ | ✓ | | | |
| Bảng giá, chuồng (`catalog.manage`), cài đặt, tài khoản | ✓ | | | | |

## 9. Dữ liệu chính (SQLite, `db/migrations.ts`)
`customers`, `pets`, `vaccinations`, `photos`, `services`, `service_prices`, `staff`, `staff_service_rates`,
`kennels`, `products`, `stock_moves`, `orders`, `groom_jobs`, `stays`, `order_lines` (approval none/pending/approved/declined),
`payments` (deposit/payment/refund), `order_events`, `incidents`, `adjustments`, `stay_meds`, `care_logs`,
`cash_entries`, `cash_counts`, `payroll_items`, `payroll_periods`, `staff_salaries`, cùng bảng khuôn chung
(`users`, `sessions`, `audit_log`, `settings`).

## 10. Kiểm thử
- `tests/petcare.test.ts`: một test cho mỗi nhóm mã BR, đồng hồ cố định 2026-12-16, múi giờ cửa hàng Asia/Ho_Chi_Minh.
  Chạy `TZ=UTC pnpm test` để chắc không phụ thuộc múi giờ máy.
- `tests/api.test.ts`: đăng nhập, phiên, CSRF, phân quyền chung. `tests/i18n.test.ts`: mọi câu giao diện có bản tiếng Anh.
