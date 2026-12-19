// SPDX-License-Identifier: GPL-3.0-or-later
// Nội dung các tour của HOLO Petcare. Chỉ là dữ liệu: câu tiếng Việt gốc (dịch ở ../i18n.ts) + tên data-tour.
// Thêm tour mới: viết một TourDef, thêm vào TOURS, gắn data-tour="..." vào JSX của màn tương ứng,
// thêm bản dịch tiếng Anh vào ../i18n.en.ts. onboarding.test.ts tự kiểm tra selector có trong mã nguồn.
import type { ChecklistItemDef, JourneyDef, TourDef } from '../types.ts';

const welcome: TourDef = {
  id: 'welcome',
  title: 'Chào mừng đến HOLO Petcare',
  screen: 'Hôm nay',
  summary: 'Làm quen menu, màn Hôm nay và danh sách việc cần làm.',
  routes: ['/today'],
  perms: ['pet.view'],
  steps: [
    {
      route: '/today',
      title: 'Chào mừng đến HOLO Petcare',
      body: 'Hướng dẫn đi lần lượt qua các màn chính theo thứ tự làm việc của cửa hàng: cài đặt, bảng giá, khách và thú cưng, grooming, lưu trú, thu tiền, báo cáo. Bấm Tiếp để xem, Bỏ qua để dừng; mở lại và đi tiếp bất cứ lúc nào ở mục Hướng dẫn.',
    },
    {
      target: ['nav-main', 'nav-mobile-menu'],
      title: 'Menu chính',
      body: 'Grooming, lưu trú, khách và thú cưng, bán hàng, phiếu, báo cáo và các màn quản trị. Bạn chỉ thấy các màn tài khoản được phép dùng.',
      side: 'right',
    },
    {
      target: 'onb-checklist',
      optional: true,
      title: 'Việc cần làm để bắt đầu',
      body: 'Các việc tự đánh dấu khi bạn làm xong (tính từ dữ liệu của cửa hàng). Bấm một việc để được hướng dẫn từng bước.',
      side: 'bottom',
    },
    {
      target: 'today-stats',
      title: 'Hôm nay ở cửa hàng',
      body: 'Số bé đang làm grooming, số chuồng đang có thú, doanh thu và tiền đã thu trong ngày. Bấm một ô để mở màn tương ứng.',
      side: 'bottom',
    },
    {
      target: 'today-reminders',
      optional: true,
      title: 'Nhắc lịch',
      body: 'Lịch hẹn sắp tới, thú sắp hết ngày lưu trú, quá ngày trả và mũi tiêm sắp đến hạn. Bấm một dòng để mở phiếu hoặc hồ sơ thú cưng.',
      side: 'top',
    },
    {
      target: 'onb-help',
      title: 'Cần trợ giúp?',
      body: 'Nút ❓ ở góc màn hình mở hướng dẫn từ màn đang xem đến hết, hoặc chỉ màn đó. Trang Hướng dẫn trong menu cho xem lại toàn bộ hoặc đi tiếp từ chỗ dừng.',
      side: 'left',
    },
  ],
};

const settings: TourDef = {
  id: 'settings',
  title: 'Thông tin cửa hàng và quy tắc',
  screen: 'Cài đặt',
  summary: 'Tên, địa chỉ, số điện thoại in trên phiếu; ngưỡng hạng cân, phụ thu lông dài, giờ mở cửa, vắc xin bắt buộc.',
  routes: ['/settings'],
  perms: ['settings.manage'],
  steps: [
    {
      target: 'settings-tabs',
      route: '/settings',
      title: 'Các nhóm cài đặt',
      body: 'Cửa hàng: thông tin in trên phiếu, quy tắc nghiệp vụ, tài khoản nhận chuyển khoản, sao lưu. Dịch vụ & bảng giá, Chuồng lưu trú: khai báo trước khi nhận khách. Giao diện & ngôn ngữ: màu, chế độ tối, menu ngang hoặc dọc.',
      side: 'bottom',
    },
    {
      target: 'settings-shop',
      optional: true,
      title: 'Thông tin cửa hàng',
      body: 'Điền tên, địa chỉ, số điện thoại. Múi giờ quyết định ngày của phiếu và báo cáo; để trống là theo giờ của máy.',
      side: 'bottom',
    },
    {
      target: 'settings-rules',
      optional: true,
      title: 'Quy tắc nghiệp vụ',
      body: 'Ngưỡng cân của từng hạng S, M, L, XL (nặng hơn là XXL) quyết định giá và thời lượng dịch vụ. Thêm phụ thu lông dài, số ngày nhắc tiêm, giờ mở cửa và vắc xin bắt buộc khi nhận lưu trú.',
      side: 'top',
    },
    {
      target: 'settings-save',
      optional: true,
      title: 'Lưu thay đổi',
      body: 'Sửa xong bấm Lưu thay đổi. Một nút lưu cho cả tab.',
      side: 'bottom',
    },
  ],
};

const catalog: TourDef = {
  id: 'catalog',
  title: 'Dịch vụ, bảng giá và chuồng',
  screen: 'Dịch vụ & chuồng',
  summary: 'Bảng giá grooming theo loài và hạng cân, hoa hồng của thợ; khai báo chuồng lưu trú theo cỡ và giá ngày.',
  routes: ['/settings'],
  perms: ['catalog.manage'],
  steps: [
    {
      target: 'tab-services',
      route: '/settings',
      title: 'Dịch vụ & bảng giá',
      body: 'Bấm tab này để mở bảng giá. Hướng dẫn tự đi tiếp khi bảng hiện ra.',
      side: 'bottom',
      advanceWhen: { appear: 'svc-list' },
    },
    {
      target: 'svc-list',
      optional: true,
      title: 'Bảng giá theo loài và hạng cân',
      body: 'Mỗi dịch vụ có giá và số phút mặc định, sửa riêng được cho chó, mèo ở từng hạng cân. Số phút dùng để xếp lịch thợ không trùng giờ; hoa hồng tính theo phần trăm hoặc số tiền cố định.',
      side: 'top',
    },
    {
      target: 'svc-add',
      optional: true,
      title: 'Thêm dịch vụ',
      body: 'Tắm, cắt tỉa, vệ sinh tai, cắt móng, dịch vụ cộng thêm. Bấm một dòng để sửa giá hoặc ngưng dùng; phiếu đã tạo giữ giá cũ.',
      side: 'left',
    },
    {
      target: 'tab-kennels',
      title: 'Chuồng lưu trú',
      body: 'Bấm tab này để khai báo chuồng. Hướng dẫn tự đi tiếp khi danh sách chuồng hiện ra.',
      side: 'bottom',
      advanceWhen: { appear: 'kennel-list' },
    },
    {
      target: 'kennel-list',
      optional: true,
      title: 'Danh sách chuồng',
      body: 'Mỗi chuồng có cỡ (hạng cân lớn nhất chứa được), loài và giá mỗi ngày. Máy chỉ cho xếp thú vừa cỡ chuồng và không trùng ngày.',
      side: 'top',
    },
  ],
};

const products: TourDef = {
  id: 'products',
  title: 'Hàng hóa và kho',
  screen: 'Hàng và kho',
  summary: 'Thức ăn, phụ kiện, sản phẩm chăm sóc; nhập kho, kiểm kho có lý do.',
  routes: ['/products'],
  perms: ['product.manage'],
  steps: [
    {
      target: 'products-add',
      route: '/products',
      title: 'Thêm hàng',
      body: 'Khai báo tên, mã, nhóm, đơn vị, giá bán và giá vốn. Hàng bán ở màn Bán hàng hoặc ghi thêm vào phiếu grooming, lưu trú.',
      side: 'left',
    },
    {
      target: 'products-list',
      optional: true,
      title: 'Tồn kho',
      body: 'Nút kho để nhập hàng hoặc kiểm kho; chênh lệch phải ghi lý do. Máy không cho bán quá số tồn.',
      side: 'top',
    },
  ],
};

const staff: TourDef = {
  id: 'staff',
  title: 'Nhân viên và tài khoản',
  screen: 'Nhân viên',
  summary: 'Thợ grooming, lễ tân, nhân viên chăm sóc; lương cứng, tài khoản đăng nhập theo vai trò.',
  routes: ['/staff'],
  perms: ['users.manage'],
  steps: [
    {
      target: 'staff-add',
      route: '/staff',
      title: 'Thêm nhân viên',
      body: 'Thợ grooming được phân phiếu và tính hoa hồng. Tạo tài khoản đăng nhập khi người đó cần dùng phần mềm, chọn vai trò: Quản lý, Lễ tân thu ngân, Thợ grooming hoặc Nhân viên chăm sóc.',
      side: 'left',
    },
    {
      target: 'staff-list',
      optional: true,
      title: 'Danh sách nhân viên',
      body: 'Bấm một người để sửa số điện thoại, lương cứng, đổi vai trò hoặc đặt lại mật khẩu. Người nghỉ việc thì bỏ chọn Đang làm, lịch sử vẫn giữ.',
      side: 'top',
    },
  ],
};

const pets: TourDef = {
  id: 'pets',
  title: 'Khách và hồ sơ thú cưng',
  screen: 'Khách & thú cưng',
  summary: 'Chủ nuôi, hồ sơ thú cưng: cân nặng, tiêm phòng, dị ứng, cảnh báo cắn, lịch sử phiếu.',
  routes: ['/pets'],
  perms: ['pet.view'],
  steps: [
    {
      target: 'pets-add',
      route: '/pets',
      optional: true,
      title: 'Khách mới',
      body: 'Nhập chủ nuôi và thú cưng một lần: loài, giống, cân nặng, lông dài, dị ứng. Thú hay cắn thì bật cảnh báo, phiếu nào của bé cũng hiện dòng đỏ.',
      side: 'left',
    },
    {
      target: 'pets-search',
      title: 'Tìm khách',
      body: 'Gõ số điện thoại, tên chủ hoặc tên thú cưng, không cần dấu.',
      side: 'bottom',
    },
    {
      target: 'pets-list',
      optional: true,
      title: 'Hồ sơ thú cưng',
      body: 'Bấm một khách để xem các bé, sổ tiêm phòng (máy nhắc trước ngày đến hạn) và lịch sử phiếu grooming, lưu trú.',
      side: 'top',
    },
  ],
};

const groom: TourDef = {
  id: 'groom',
  title: 'Đặt lịch và làm grooming',
  screen: 'Grooming',
  summary: 'Đặt lịch, nhận thú vào thẳng, theo dõi từng công đoạn, ghi phát sinh, thu tiền và giao thú.',
  routes: ['/groom'],
  perms: ['pet.view'],
  steps: [
    {
      target: 'groom-book',
      route: '/groom',
      optional: true,
      title: 'Đặt lịch',
      body: 'Chọn thú cưng, dịch vụ, giờ hẹn và thợ. Giá tự lấy theo loài, hạng cân; máy chặn xếp một thợ hai bé cùng giờ. Có thể thu cọc ngay.',
      side: 'bottom',
    },
    {
      target: 'groom-walkin',
      optional: true,
      title: 'Khách vào thẳng',
      body: 'Khách mang thú tới không hẹn trước: tạo phiếu và nhận thú ngay.',
      side: 'bottom',
    },
    {
      target: 'groom-day',
      title: 'Chọn ngày',
      body: 'Xem lịch của hôm nay, hôm trước hoặc hôm sau.',
      side: 'bottom',
    },
    {
      target: 'groom-board',
      title: 'Bảng công đoạn',
      body: 'Mỗi cột là một công đoạn: đã đặt, đã nhận, đang tắm, sấy, cắt tỉa, kiểm tra, chờ giao, đã giao. Bấm một thẻ để mở phiếu; hướng dẫn tự đi tiếp khi phiếu mở ra.',
      side: 'top',
      // Đi tiếp khi nội dung phiếu đã vẽ xong (không theo đường dẫn: phiếu mở trong hộp, dữ liệu tải sau).
      advanceWhen: { appear: 'od-info' },
    },
    {
      target: 'od-info',
      optional: true,
      title: 'Thông tin phiếu',
      body: 'Thú cưng, chủ nuôi, giờ hẹn, thợ, cân lúc nhận và hạng cân. Dòng đỏ là cảnh báo cắn, dòng vàng là dị ứng.',
      side: 'bottom',
    },
    {
      target: 'od-actions',
      optional: true,
      title: 'Nhận thú và chuyển công đoạn',
      body: 'Nhận thú: cân lại (giá tính lại theo hạng cân mới) và ghi tình trạng lúc nhận. Sau đó bấm chuyển sang công đoạn kế; làm xong thì giao thú và thu tiền. Có nút in phiếu.',
      side: 'bottom',
    },
    {
      target: 'od-lines',
      optional: true,
      title: 'Dịch vụ, hàng, phụ thu',
      body: 'Thêm dịch vụ phát sinh (gỡ rối lông, trị ve), hàng bán kèm hoặc phụ thu. Tiền cộng thẳng vào phiếu.',
      side: 'top',
    },
    {
      target: 'od-pay',
      optional: true,
      title: 'Thanh toán',
      body: 'Tạm tính, giảm giá, đã thu và còn phải thu. Thu cọc hoặc thu tiền bằng tiền mặt, chuyển khoản (có mã VietQR đúng số tiền) hoặc thẻ.',
      side: 'left',
    },
  ],
};

const stays: TourDef = {
  id: 'stays',
  title: 'Lưu trú theo chuồng',
  screen: 'Lưu trú',
  summary: 'Đặt chuồng, nhận thú, nhật ký chăm sóc hằng ngày, đổi chuồng, trả thú và thu tiền.',
  routes: ['/stays'],
  perms: ['pet.view'],
  steps: [
    {
      target: 'stays-book',
      route: '/stays',
      optional: true,
      title: 'Đặt chuồng',
      body: 'Chọn thú cưng, ngày đến, ngày về và chuồng còn trống vừa cỡ. Máy kiểm vắc xin bắt buộc còn hạn trước khi nhận.',
      side: 'bottom',
    },
    {
      target: 'stays-board',
      title: 'Sơ đồ chuồng',
      body: 'Xanh lá là đang ở, xanh dương là đã đặt, viền đỏ là quá ngày trả, nét đứt là trống. Bấm chuồng trống để đặt nhanh, bấm chuồng có thú để mở phiếu.',
      side: 'top',
    },
    {
      target: 'stays-list',
      optional: true,
      title: 'Đang lưu trú và đặt trước',
      body: 'Danh sách kèm số tiền còn phải thu. Bấm một dòng để mở phiếu; hướng dẫn tự đi tiếp khi phiếu mở ra.',
      side: 'top',
      advanceWhen: { appear: 'od-info' },
    },
    {
      target: 'od-info',
      optional: true,
      title: 'Thông tin lưu trú',
      body: 'Chuồng, ngày ở, giá mỗi ngày, lịch ăn và lưu ý chăm sóc mà chủ dặn.',
      side: 'bottom',
    },
    {
      target: 'od-actions',
      optional: true,
      title: 'Nhận, đổi chuồng, trả thú',
      body: 'Nhận thú khi chủ mang tới; đổi chuồng nếu cần; về sớm hay ở thêm thì tiền tự tính lại. Trả thú là thu nốt tiền và chốt phiếu.',
      side: 'bottom',
    },
    {
      target: 'od-care',
      optional: true,
      title: 'Nhật ký chăm sóc',
      body: 'Nhân viên ghi bữa ăn, đi vệ sinh, uống thuốc, tình trạng trong ngày, kèm ảnh. Bản tin cuối ngày chép ra gửi chủ nuôi.',
      side: 'top',
    },
    {
      target: 'od-pay',
      optional: true,
      title: 'Thanh toán',
      body: 'Tiền chuồng theo số ngày cộng dịch vụ, hàng, trừ cọc đã thu. Thu nốt khi trả thú.',
      side: 'left',
    },
  ],
};

const sales: TourDef = {
  id: 'sales',
  title: 'Bán hàng tại quầy',
  screen: 'Bán hàng',
  summary: 'Bán thức ăn, phụ kiện cho khách lẻ; thu tiền, in phiếu, tự trừ kho.',
  routes: ['/sales'],
  perms: ['order.pay'],
  steps: [
    {
      target: 'sales-products',
      route: '/sales',
      title: 'Chọn hàng',
      body: 'Tìm theo tên, mã hoặc nhóm rồi bấm vào hàng để thêm vào đơn. Hàng hết tồn bị mờ, không bán được.',
      side: 'right',
    },
    {
      target: 'sales-cart',
      title: 'Đơn bán và thu tiền',
      body: 'Sửa số lượng, gắn khách nếu có, chọn hình thức thu rồi bấm Thu tiền và in. Kho tự trừ ngay.',
      side: 'left',
    },
  ],
};

const orders: TourDef = {
  id: 'orders',
  title: 'Tra cứu phiếu',
  screen: 'Phiếu',
  summary: 'Tìm mọi phiếu grooming, lưu trú, bán hàng; lọc theo loại, trạng thái, ngày; xuất Excel.',
  routes: ['/orders'],
  perms: ['order.pay'],
  steps: [
    {
      target: 'orders-filter',
      route: '/orders',
      title: 'Tìm và lọc phiếu',
      body: 'Gõ mã phiếu, tên thú, chủ nuôi hoặc số điện thoại; lọc theo loại, trạng thái (đang mở, đã chốt, đã hủy) và khoảng ngày.',
      side: 'bottom',
    },
    {
      target: 'orders-list',
      optional: true,
      title: 'Danh sách phiếu',
      body: 'Bấm một phiếu để xem chi tiết, thu tiền, in lại. Phiếu đã chốt chỉ sửa bằng điều chỉnh có lý do, nhật ký ghi rõ ai làm.',
      side: 'top',
    },
    {
      target: 'orders-export',
      optional: true,
      title: 'Xuất Excel',
      body: 'Tải danh sách phiếu đang lọc để đối chiếu hoặc gửi kế toán.',
      side: 'bottom',
    },
  ],
};

const cash: TourDef = {
  id: 'cash',
  title: 'Thu chi và kiểm két',
  screen: 'Thu chi',
  summary: 'Sổ quỹ tiền mặt, phiếu thu chi khác, kiểm két cuối ngày.',
  routes: ['/cash'],
  perms: ['cash.manage'],
  steps: [
    {
      target: 'cash-book',
      route: '/cash',
      optional: true,
      title: 'Sổ quỹ tiền mặt',
      body: 'Tồn đầu, tiền mặt thu từ phiếu (tự vào sổ), thu chi khác và tồn cuối của ngày đang xem.',
      side: 'right',
    },
    {
      target: 'cash-in',
      title: 'Phiếu thu, phiếu chi',
      body: 'Ghi các khoản ngoài phiếu: tiền điện, mua dầu tắm, thu khác. Báo cáo lãi lỗ tính cả các khoản này.',
      side: 'bottom',
    },
    {
      target: 'cash-count',
      title: 'Kiểm két',
      body: 'Cuối ngày đếm tiền thực tế, máy ghi chênh lệch kèm ghi chú. Số đếm được là tồn đầu ngày sau.',
      side: 'bottom',
    },
  ],
};

const payroll: TourDef = {
  id: 'payroll',
  title: 'Tiền công',
  screen: 'Tiền công',
  summary: 'Hoa hồng theo phiếu đã giao, thưởng, phạt, tạm ứng, lương cứng; chốt kỳ.',
  routes: ['/payroll'],
  steps: [
    {
      target: 'payroll-period',
      route: '/payroll',
      title: 'Chọn kỳ',
      body: 'Chọn tháng này, tháng trước hoặc khoảng ngày tùy ý.',
      side: 'bottom',
    },
    {
      target: 'payroll-table',
      optional: true,
      title: 'Bảng tiền công',
      body: 'Còn nhận = hoa hồng + thưởng + lương cứng − phạt − tạm ứng. Hoa hồng tính trên phiếu grooming đã giao. Nhân viên chỉ thấy tiền công của mình.',
      side: 'top',
    },
    {
      target: 'payroll-close',
      optional: true,
      title: 'Chốt kỳ',
      body: 'Chốt để khóa số liệu của kỳ; mở chốt phải ghi lý do.',
      side: 'bottom',
    },
  ],
};

const reports: TourDef = {
  id: 'reports',
  title: 'Báo cáo',
  screen: 'Báo cáo',
  summary: 'Doanh thu theo ngày, theo mảng, theo thợ; công suất chuồng; lãi lỗ; xuất Excel.',
  routes: ['/dashboard'],
  perms: ['report.view'],
  steps: [
    {
      target: 'reports-period',
      route: '/dashboard',
      title: 'Chọn kỳ báo cáo',
      body: 'Hôm nay, tuần này, tháng này hoặc khoảng ngày tùy ý. Có nút in và xuất Excel.',
      side: 'bottom',
    },
    {
      target: 'reports-tiles',
      optional: true,
      title: 'Chỉ số chính',
      body: 'Doanh thu (tính theo ngày chốt phiếu), số phiếu, công suất chuồng và lãi lỗ sau thu chi. Bên dưới là doanh thu theo ngày, theo mảng, theo thợ, dịch vụ và hàng bán chạy.',
      side: 'bottom',
    },
    {
      target: 'reports-export',
      optional: true,
      title: 'Xuất Excel',
      body: 'Tải số liệu của kỳ đang xem để lưu hoặc gửi kế toán.',
      side: 'bottom',
    },
  ],
};

export const TOURS: TourDef[] = [welcome, settings, catalog, products, staff, pets, groom, stays, sales, orders, cash, payroll, reports];

/**
 * Hành trình đầy đủ: đi liền mạch qua các màn theo thứ tự nghiệp vụ cửa hàng thú cưng
 * (cài đặt → dịch vụ, bảng giá, chuồng → hàng → nhân viên → khách, thú cưng → grooming → lưu trú → bán hàng
 * → phiếu, thanh toán → thu chi → tiền công → báo cáo). Màn người dùng không có quyền thì tự bỏ qua.
 */
export const FULL_JOURNEY: JourneyDef = {
  id: 'journey-full',
  title: 'Hướng dẫn đầy đủ',
  summary: 'Đi lần lượt qua các màn chính, từ cài đặt, bảng giá, chuồng tới grooming, lưu trú, thu tiền và báo cáo.',
  tourIds: ['welcome', 'settings', 'catalog', 'products', 'staff', 'pets', 'groom', 'stays', 'sales', 'orders', 'cash', 'payroll', 'reports'],
  autoStartRoles: ['owner'],
};
export const JOURNEYS: JourneyDef[] = [FULL_JOURNEY];

/** Checklist người mới (chỉ hiện cho chủ cửa hàng, xem CHECKLIST_PERM). */
export const CHECKLIST: ChecklistItemDef[] = [
  { id: 'shop-info', title: 'Điền thông tin cửa hàng', tourId: 'settings', fact: 'shopInfo' },
  { id: 'services', title: 'Khai báo dịch vụ, bảng giá và chuồng', tourId: 'catalog', fact: 'hasCatalog' },
  { id: 'staff', title: 'Thêm nhân viên', tourId: 'staff', fact: 'hasStaff' },
  { id: 'first-booking', title: 'Đặt lịch grooming hoặc lưu trú đầu tiên', tourId: 'groom', fact: 'hasBooking' },
  { id: 'first-close', title: 'Giao thú, chốt phiếu đầu tiên', tourId: 'groom', fact: 'hasClosed' },
  { id: 'reports', title: 'Xem báo cáo', tourId: 'reports', events: ['visit:/dashboard'] },
];

/** Quyền cần có để thấy checklist người mới (chủ cửa hàng). */
export const CHECKLIST_PERM = 'settings.manage';
