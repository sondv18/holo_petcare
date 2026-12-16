# 01 · Mô tả sản phẩm — HOLO Petcare

Phần mềm quản lý **spa thú cưng (grooming)** và **khách sạn thú cưng (lưu trú)** cho cửa hàng nhỏ và vừa,
kèm bán lẻ thức ăn, phụ kiện. Miễn phí, mã nguồn mở (GPL-3.0-or-later). Chạy trên một máy Windows ở quầy
(không cần Internet) hoặc trên VPS để xem từ xa.

## Vấn đề
- Hồ sơ thú cưng nằm rải rác trong sổ, Zalo: không biết con nào dữ dễ cắn, dị ứng gì, tiêm phòng tới đâu.
- Giá grooming phụ thuộc loài, cân nặng, lông dài: báo giá mỗi người một kiểu, cân lúc nhận khác lúc đặt.
- Lịch grooming chồng nhau vì không tính thời lượng theo cỡ thú; không biết thợ nào đang rảnh.
- Lưu trú: trùng chuồng, nhận nhầm thú chưa tiêm, quên cho uống thuốc, chủ hỏi tình hình mà không có ghi chép.
- Làm thêm dịch vụ rồi chủ không chịu trả; thú bị trầy xước mà không báo, sinh tranh chấp.
- Tiền cọc, hoàn cọc, giảm giá, sửa phiếu không có dấu vết; cuối ca không khớp két.

## Giải pháp
| Mảng | Có gì |
|---|---|
| Hồ sơ thú cưng | Gắn chủ nuôi (tìm theo số điện thoại, tên chủ, tên thú). Loài, giống, giới tính, ngày sinh (tính tuổi), cân nặng → hạng cân S/M/L/XL/XXL, lông dài, tính cách, **cảnh báo cắn** (đỏ trên mọi phiếu), dị ứng, sức khỏe, yêu cầu chăm sóc, ảnh, **tiêm phòng + hạn**, lịch sử phiếu. |
| Bảng giá | Dịch vụ grooming (tắm, cắt tỉa, vệ sinh tai, cắt móng…), dịch vụ thêm. Giá và **thời lượng theo loài × hạng cân**, phụ thu lông dài theo %. |
| Grooming | Đặt lịch hoặc khách vào thẳng; chống trùng lịch một thợ; nhận thú cân lại (tính lại giá), ghi tình trạng; công đoạn **Đã nhận → Tắm → Sấy → Cắt tỉa → Kiểm tra → Chờ giao → Hoàn tất**; phát sinh chờ chủ đồng ý; sự cố phải báo chủ; thu tiền và giao. |
| Lưu trú | Chuồng theo cỡ, loài, giá ngày; **chống trùng chuồng**; **chặn nhận nếu vắc xin bắt buộc thiếu/hết hạn**; nhận, đổi chuồng (có lý do), trả chuồng tính theo ngày thực ở; thuốc theo chỉ dẫn; **nhật ký ăn, vệ sinh, thuốc, dắt đi dạo kèm ảnh**; bản tin chép gửi chủ. |
| Bán lẻ | Thức ăn, phụ kiện; trừ kho, không bán quá tồn; nhập kho, kiểm kho có lý do. |
| Tiền | Cọc, thu, hoàn theo ngày thu; giảm giá cần quyền + lý do; hủy thì hoàn hoặc giữ cọc; phiếu đã chốt chỉ điều chỉnh bằng chứng từ trả lại liên kết. Sổ quỹ, kiểm két cuối ca, VietQR, in phiếu 58/80mm. |
| Quản lý | 5 vai trò, phân quyền từng việc; nhật ký ai/lúc nào/lý do; tìm kiếm, lọc, xuất Excel; tiền công (hoa hồng grooming, lương cứng, thưởng, phạt, tạm ứng, chốt kỳ); báo cáo theo mảng, công suất chuồng; sao lưu tự động và tải bản sao lưu. |

## Người dùng
| Vai trò | Việc chính |
|---|---|
| Chủ cửa hàng | Mọi việc; bảng giá, chuồng, cài đặt, tài khoản, chốt kỳ lương. |
| Quản lý | Điều hành: giảm giá, hủy, điều chỉnh, kho, thu chi, báo cáo, tiền công. |
| Lễ tân thu ngân | Khách và thú cưng, đặt lịch, nhận thú, đặt chuồng, thu tiền, bán hàng. |
| Groomer | Xem hồ sơ, chuyển công đoạn phiếu grooming **của mình**, ghi nhật ký chăm sóc, xem tiền công của mình. |
| Nhân viên chăm sóc | Xem hồ sơ, ghi nhật ký ăn uống, vệ sinh, cho uống thuốc. |

## Ngoài phạm vi bản 0.1
Nhiều chi nhánh; thẻ gói/thành viên; khám chữa bệnh thú y (hồ sơ bệnh án, kê đơn); gửi SMS/Zalo tự động
(bản 0.1 chép bản tin để dán vào tin nhắn); đặt lịch online cho khách; hóa đơn điện tử; camera chuồng.
