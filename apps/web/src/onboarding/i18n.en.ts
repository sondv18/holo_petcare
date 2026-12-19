// SPDX-License-Identifier: GPL-3.0-or-later
// Bản dịch tiếng Anh của module Hướng dẫn. Khóa = câu tiếng Việt gốc (như packages/shared/src/i18n/en).
// Để riêng trong module để chép sang app HOLO khác chỉ cần chép cả thư mục onboarding/.
const en: Record<string, string> = {
  // Giao diện chung
  'Hướng dẫn': 'Guide',
  'Hướng dẫn màn này': 'Guide for this screen',
  'Tiếp': 'Next',
  'Trước': 'Back',
  'Xong': 'Done',
  'Đóng': 'Close',
  'Bước {current}/{total}': 'Step {current}/{total}',
  'Xem': 'Start',
  'Xem lại': 'Replay',
  'Đã xem': 'Viewed',
  'Có cập nhật': 'Updated',
  'Mới': 'New',
  'Tất cả hướng dẫn': 'All guides',
  'Hướng dẫn từng bước': 'Step-by-step guides',
  'Bấm "Xem" để được chỉ từng bước ngay trên màn hình. Chỉ liệt kê các màn tài khoản của bạn được dùng.':
    'Click "Start" for an on-screen walkthrough. Only screens your account can use are listed.',
  'Hiện lại hướng dẫn cho người mới': 'Show beginner guides again',
  'Đã bật lại hướng dẫn cho người mới.': 'Beginner guides are back on.',
  'Bật hướng dẫn và mẹo trên màn hình': 'Show on-screen guides and tips',
  'Tắt thì không tự hiện hướng dẫn, ẩn nút ❓ và danh sách việc cần làm. Lưu riêng trên máy này cho tài khoản của bạn.':
    'When off, guides no longer start on their own and the ❓ button and to-do list are hidden. Saved on this device for your account.',
  'Hướng dẫn đang tắt. Bật lại để dùng nút ❓ và danh sách việc cần làm.': 'Guides are turned off. Turn them on to use the ❓ button and the to-do list.',
  'Hướng dẫn đã bị tắt khi đóng gói phần mềm.': 'Guides were disabled when this build was made.',
  'Hướng dẫn nhanh (văn bản)': 'Quick guide (text)',
  'Bản hướng dẫn dạng chữ hiện có bằng tiếng Việt.': 'The text guide is currently available in Vietnamese only.',
  'Không mở được hướng dẫn trên màn này.': 'Could not open the guide on this screen.',
  'Màn này chưa có hướng dẫn từng bước. Xem tất cả hướng dẫn?': 'This screen has no walkthrough yet. See all guides?',
  // Checklist
  'Việc cần làm để bắt đầu': 'Getting started',
  'Bấm một việc để được hướng dẫn từng bước.': 'Click a task for a step-by-step walkthrough.',
  '{done}/{total} việc': '{done}/{total} tasks',
  'Thu gọn': 'Collapse',
  'Mở rộng': 'Expand',
  'Ẩn': 'Hide',
  'Hiện danh sách việc cần làm': 'Show the to-do list',
  'Đã ẩn danh sách việc cần làm. Mở lại ở trang Hướng dẫn.': 'To-do list hidden. Reopen it from the Guide page.',
  'Tuyệt vời! Bạn đã hoàn thành các bước bắt đầu.': 'Great! You have finished getting started.',
  'Điền thông tin cửa hàng': 'Fill in shop details',
  'Khai báo dịch vụ, bảng giá và chuồng': 'Set up services, prices and kennels',
  'Thêm nhân viên': 'Add staff',
  'Đặt lịch grooming hoặc lưu trú đầu tiên': 'Make your first grooming or boarding booking',
  'Giao thú, chốt phiếu đầu tiên': 'Hand back a pet and close your first ticket',
  'Xem báo cáo': 'View reports',
  'Có gì mới': "What's new",
  // Tour: Hôm nay
  'Chào mừng đến HOLO Petcare': 'Welcome to HOLO Petcare',
  'Hôm nay': 'Today',
  'Làm quen menu, màn Hôm nay và danh sách việc cần làm.': 'Get to know the menu, the Today screen and the to-do list.',
  'Hướng dẫn đi lần lượt qua các màn chính theo thứ tự làm việc của cửa hàng: cài đặt, bảng giá, khách và thú cưng, grooming, lưu trú, thu tiền, báo cáo. Bấm Tiếp để xem, Bỏ qua để dừng; mở lại và đi tiếp bất cứ lúc nào ở mục Hướng dẫn.':
    'The guide walks through the main screens in the order the shop works: settings, price list, customers and pets, grooming, boarding, payments, reports. Click Next to continue or Skip to stop; reopen it and carry on any time from the Guide page.',
  'Menu chính': 'Main menu',
  'Grooming, lưu trú, khách và thú cưng, bán hàng, phiếu, báo cáo và các màn quản trị. Bạn chỉ thấy các màn tài khoản được phép dùng.':
    'Grooming, boarding, customers and pets, sales, tickets, reports and admin screens. You only see the screens your account may use.',
  'Các việc tự đánh dấu khi bạn làm xong (tính từ dữ liệu của cửa hàng). Bấm một việc để được hướng dẫn từng bước.':
    "Tasks tick themselves off when you finish them (based on your shop's data). Click a task for a step-by-step walkthrough.",
  'Hôm nay ở cửa hàng': 'Today at the shop',
  'Số bé đang làm grooming, số chuồng đang có thú, doanh thu và tiền đã thu trong ngày. Bấm một ô để mở màn tương ứng.':
    'Pets in grooming, occupied kennels, revenue and money collected today. Click a tile to open that screen.',
  'Nhắc lịch': 'Reminders',
  'Lịch hẹn sắp tới, thú sắp hết ngày lưu trú, quá ngày trả và mũi tiêm sắp đến hạn. Bấm một dòng để mở phiếu hoặc hồ sơ thú cưng.':
    'Upcoming appointments, stays ending soon or overdue, and vaccinations coming due. Click a line to open the ticket or pet profile.',
  'Cần trợ giúp?': 'Need help?',
  'Nút ❓ ở góc màn hình mở hướng dẫn từ màn đang xem đến hết, hoặc chỉ màn đó. Trang Hướng dẫn trong menu cho xem lại toàn bộ hoặc đi tiếp từ chỗ dừng.':
    'The ❓ button in the corner runs the guide from the current screen to the end, or just that screen. The Guide page in the menu replays everything or continues where you stopped.',
  // Tour: Cài đặt
  'Thông tin cửa hàng và quy tắc': 'Shop details and rules',
  'Cài đặt': 'Settings',
  'Tên, địa chỉ, số điện thoại in trên phiếu; ngưỡng hạng cân, phụ thu lông dài, giờ mở cửa, vắc xin bắt buộc.':
    'Name, address and phone printed on tickets; weight class limits, long-coat surcharge, opening hours, required vaccines.',
  'Các nhóm cài đặt': 'Settings groups',
  'Cửa hàng: thông tin in trên phiếu, quy tắc nghiệp vụ, tài khoản nhận chuyển khoản, sao lưu. Dịch vụ & bảng giá, Chuồng lưu trú: khai báo trước khi nhận khách. Giao diện & ngôn ngữ: màu, chế độ tối, menu ngang hoặc dọc.':
    'Shop: details printed on tickets, business rules, bank account for transfers, backups. Services & prices, Kennels: set these up before taking customers. Appearance & language: colour, dark mode, top or side menu.',
  'Thông tin cửa hàng': 'Shop details',
  'Điền tên, địa chỉ, số điện thoại. Múi giờ quyết định ngày của phiếu và báo cáo; để trống là theo giờ của máy.':
    "Enter the name, address and phone. The time zone decides the date of tickets and reports; leave it empty to use the computer's clock.",
  'Quy tắc nghiệp vụ': 'Business rules',
  'Ngưỡng cân của từng hạng S, M, L, XL (nặng hơn là XXL) quyết định giá và thời lượng dịch vụ. Thêm phụ thu lông dài, số ngày nhắc tiêm, giờ mở cửa và vắc xin bắt buộc khi nhận lưu trú.':
    'The weight limit of each class S, M, L, XL (heavier is XXL) sets service prices and durations. Also the long-coat surcharge, vaccine reminder days, opening hours and vaccines required for boarding.',
  'Lưu thay đổi': 'Save changes',
  'Sửa xong bấm Lưu thay đổi. Một nút lưu cho cả tab.': 'When done, click Save changes. One button saves the whole tab.',
  // Tour: Dịch vụ & chuồng
  'Dịch vụ, bảng giá và chuồng': 'Services, prices and kennels',
  'Dịch vụ & chuồng': 'Services & kennels',
  'Bảng giá grooming theo loài và hạng cân, hoa hồng của thợ; khai báo chuồng lưu trú theo cỡ và giá ngày.':
    'Grooming prices by species and weight class, groomer commission; boarding kennels by size and daily rate.',
  'Dịch vụ & bảng giá': 'Services & prices',
  'Bấm tab này để mở bảng giá. Hướng dẫn tự đi tiếp khi bảng hiện ra.': 'Click this tab to open the price list. The guide moves on once it appears.',
  'Bảng giá theo loài và hạng cân': 'Prices by species and weight class',
  'Mỗi dịch vụ có giá và số phút mặc định, sửa riêng được cho chó, mèo ở từng hạng cân. Số phút dùng để xếp lịch thợ không trùng giờ; hoa hồng tính theo phần trăm hoặc số tiền cố định.':
    'Each service has a default price and duration, adjustable for dogs and cats in each weight class. Durations keep groomer bookings from overlapping; commission is a percentage or a fixed amount.',
  'Thêm dịch vụ': 'Add a service',
  'Tắm, cắt tỉa, vệ sinh tai, cắt móng, dịch vụ cộng thêm. Bấm một dòng để sửa giá hoặc ngưng dùng; phiếu đã tạo giữ giá cũ.':
    'Bath, haircut, ear cleaning, nail trim, add-ons. Click a row to change the price or retire it; existing tickets keep their price.',
  'Chuồng lưu trú': 'Kennels',
  'Bấm tab này để khai báo chuồng. Hướng dẫn tự đi tiếp khi danh sách chuồng hiện ra.': 'Click this tab to set up kennels. The guide moves on once the kennel list appears.',
  'Danh sách chuồng': 'Kennel list',
  'Mỗi chuồng có cỡ (hạng cân lớn nhất chứa được), loài và giá mỗi ngày. Máy chỉ cho xếp thú vừa cỡ chuồng và không trùng ngày.':
    'Each kennel has a size (the largest weight class it fits), species and daily rate. Pets are only placed in kennels that fit them, without overlapping dates.',
  // Tour: Hàng và kho
  'Hàng hóa và kho': 'Products and stock',
  'Hàng và kho': 'Products & stock',
  'Thức ăn, phụ kiện, sản phẩm chăm sóc; nhập kho, kiểm kho có lý do.': 'Food, accessories, care products; receiving stock and stock counts with reasons.',
  'Thêm hàng': 'Add a product',
  'Khai báo tên, mã, nhóm, đơn vị, giá bán và giá vốn. Hàng bán ở màn Bán hàng hoặc ghi thêm vào phiếu grooming, lưu trú.':
    'Enter the name, code, group, unit, selling price and cost. Products are sold on the Sales screen or added to grooming and boarding tickets.',
  'Tồn kho': 'Stock',
  'Nút kho để nhập hàng hoặc kiểm kho; chênh lệch phải ghi lý do. Máy không cho bán quá số tồn.':
    'Use the stock button to receive goods or count stock; differences need a reason. You cannot sell more than is in stock.',
  // Tour: Nhân viên
  'Nhân viên và tài khoản': 'Staff and accounts',
  'Nhân viên': 'Staff',
  'Thợ grooming, lễ tân, nhân viên chăm sóc; lương cứng, tài khoản đăng nhập theo vai trò.': 'Groomers, receptionists, caretakers; base pay and sign-in accounts by role.',
  'Thợ grooming được phân phiếu và tính hoa hồng. Tạo tài khoản đăng nhập khi người đó cần dùng phần mềm, chọn vai trò: Quản lý, Lễ tân thu ngân, Thợ grooming hoặc Nhân viên chăm sóc.':
    'Groomers are assigned tickets and earn commission. Create a sign-in account when the person needs the software and pick a role: Manager, Receptionist/cashier, Groomer or Caretaker.',
  'Danh sách nhân viên': 'Staff list',
  'Bấm một người để sửa số điện thoại, lương cứng, đổi vai trò hoặc đặt lại mật khẩu. Người nghỉ việc thì bỏ chọn Đang làm, lịch sử vẫn giữ.':
    'Click a person to edit the phone, base pay, change the role or reset the password. For someone who left, untick Working; their history is kept.',
  // Tour: Khách & thú cưng
  'Khách và hồ sơ thú cưng': 'Customers and pet profiles',
  'Khách & thú cưng': 'Customers & pets',
  'Chủ nuôi, hồ sơ thú cưng: cân nặng, tiêm phòng, dị ứng, cảnh báo cắn, lịch sử phiếu.': 'Owners and pet profiles: weight, vaccinations, allergies, bite warning, ticket history.',
  'Khách mới': 'New customer',
  'Nhập chủ nuôi và thú cưng một lần: loài, giống, cân nặng, lông dài, dị ứng. Thú hay cắn thì bật cảnh báo, phiếu nào của bé cũng hiện dòng đỏ.':
    'Enter the owner and pet once: species, breed, weight, long coat, allergies. Turn on the bite warning for pets that bite; every ticket of that pet shows a red line.',
  'Tìm khách': 'Find a customer',
  'Gõ số điện thoại, tên chủ hoặc tên thú cưng, không cần dấu.': "Type a phone number, the owner's name or the pet's name; accents are optional.",
  'Hồ sơ thú cưng': 'Pet profile',
  'Bấm một khách để xem các bé, sổ tiêm phòng (máy nhắc trước ngày đến hạn) và lịch sử phiếu grooming, lưu trú.':
    'Click a customer to see their pets, vaccination records (with reminders before they are due) and grooming and boarding history.',
  // Tour: Grooming
  'Đặt lịch và làm grooming': 'Booking and grooming',
  'Grooming': 'Grooming',
  'Đặt lịch, nhận thú vào thẳng, theo dõi từng công đoạn, ghi phát sinh, thu tiền và giao thú.':
    'Book appointments, take walk-ins, follow each stage, add extras, take payment and hand back the pet.',
  'Đặt lịch': 'Book',
  'Chọn thú cưng, dịch vụ, giờ hẹn và thợ. Giá tự lấy theo loài, hạng cân; máy chặn xếp một thợ hai bé cùng giờ. Có thể thu cọc ngay.':
    'Pick the pet, services, time and groomer. Prices follow species and weight class; one groomer cannot get two pets at the same time. You can take a deposit right away.',
  'Khách vào thẳng': 'Walk-in',
  'Khách mang thú tới không hẹn trước: tạo phiếu và nhận thú ngay.': 'A customer arrives without an appointment: create a ticket and check the pet in at once.',
  'Chọn ngày': 'Pick a day',
  'Xem lịch của hôm nay, hôm trước hoặc hôm sau.': 'See the schedule for today, the day before or the day after.',
  'Bảng công đoạn': 'Stage board',
  'Mỗi cột là một công đoạn: đã đặt, đã nhận, đang tắm, sấy, cắt tỉa, kiểm tra, chờ giao, đã giao. Bấm một thẻ để mở phiếu; hướng dẫn tự đi tiếp khi phiếu mở ra.':
    'Each column is a stage: booked, checked in, bathing, drying, trimming, checking, ready, done. Click a card to open the ticket; the guide moves on once it opens.',
  'Thông tin phiếu': 'Ticket details',
  'Thú cưng, chủ nuôi, giờ hẹn, thợ, cân lúc nhận và hạng cân. Dòng đỏ là cảnh báo cắn, dòng vàng là dị ứng.':
    'Pet, owner, appointment time, groomer, weight at check-in and weight class. A red line is a bite warning, a yellow line an allergy.',
  'Nhận thú và chuyển công đoạn': 'Check in and move stages',
  'Nhận thú: cân lại (giá tính lại theo hạng cân mới) và ghi tình trạng lúc nhận. Sau đó bấm chuyển sang công đoạn kế; làm xong thì giao thú và thu tiền. Có nút in phiếu.':
    'Check in: weigh again (prices follow the new weight class) and note the condition on arrival. Then move to the next stage; when finished, hand the pet back and take payment. There is a print button.',
  'Dịch vụ, hàng, phụ thu': 'Services, products, surcharges',
  'Thêm dịch vụ phát sinh (gỡ rối lông, trị ve), hàng bán kèm hoặc phụ thu. Tiền cộng thẳng vào phiếu.':
    'Add extra services (dematting, tick treatment), products or surcharges. They go straight onto the ticket.',
  'Thanh toán': 'Payment',
  'Tạm tính, giảm giá, đã thu và còn phải thu. Thu cọc hoặc thu tiền bằng tiền mặt, chuyển khoản (có mã VietQR đúng số tiền) hoặc thẻ.':
    'Subtotal, discount, paid and amount due. Take a deposit or payment in cash, bank transfer (with a VietQR code for the exact amount) or card.',
  // Tour: Lưu trú
  'Lưu trú theo chuồng': 'Boarding by kennel',
  'Lưu trú': 'Boarding',
  'Đặt chuồng, nhận thú, nhật ký chăm sóc hằng ngày, đổi chuồng, trả thú và thu tiền.': 'Book kennels, check pets in, daily care log, change kennels, check out and take payment.',
  'Đặt chuồng': 'Book a kennel',
  'Chọn thú cưng, ngày đến, ngày về và chuồng còn trống vừa cỡ. Máy kiểm vắc xin bắt buộc còn hạn trước khi nhận.':
    'Pick the pet, arrival and departure dates and a free kennel of the right size. Required vaccines are checked before check-in.',
  'Sơ đồ chuồng': 'Kennel map',
  'Xanh lá là đang ở, xanh dương là đã đặt, viền đỏ là quá ngày trả, nét đứt là trống. Bấm chuồng trống để đặt nhanh, bấm chuồng có thú để mở phiếu.':
    'Green is occupied, blue is booked, a red border is overdue, dashed is free. Click a free kennel to book it, an occupied one to open its ticket.',
  'Đang lưu trú và đặt trước': 'In house and upcoming',
  'Danh sách kèm số tiền còn phải thu. Bấm một dòng để mở phiếu; hướng dẫn tự đi tiếp khi phiếu mở ra.': 'The list shows the amount still due. Click a row to open the ticket; the guide moves on once it opens.',
  'Thông tin lưu trú': 'Stay details',
  'Chuồng, ngày ở, giá mỗi ngày, lịch ăn và lưu ý chăm sóc mà chủ dặn.': "Kennel, dates, daily rate, feeding schedule and the owner's care notes.",
  'Nhận, đổi chuồng, trả thú': 'Check in, change kennel, check out',
  'Nhận thú khi chủ mang tới; đổi chuồng nếu cần; về sớm hay ở thêm thì tiền tự tính lại. Trả thú là thu nốt tiền và chốt phiếu.':
    'Check the pet in when the owner arrives; change kennels if needed; leaving early or staying longer recalculates the price. Checking out takes the rest of the payment and closes the ticket.',
  'Nhật ký chăm sóc': 'Care log',
  'Nhân viên ghi bữa ăn, đi vệ sinh, uống thuốc, tình trạng trong ngày, kèm ảnh. Bản tin cuối ngày chép ra gửi chủ nuôi.':
    "Staff record meals, toileting, medication and the pet's condition, with photos. Copy the end-of-day update and send it to the owner.",
  'Tiền chuồng theo số ngày cộng dịch vụ, hàng, trừ cọc đã thu. Thu nốt khi trả thú.': 'Kennel fee by number of days plus services and products, minus the deposit. Collect the rest at check-out.',
  // Tour: Bán hàng
  'Bán hàng tại quầy': 'Counter sales',
  'Bán hàng': 'Sales',
  'Bán thức ăn, phụ kiện cho khách lẻ; thu tiền, in phiếu, tự trừ kho.': 'Sell food and accessories to walk-in customers; take payment, print, stock updates itself.',
  'Chọn hàng': 'Pick products',
  'Tìm theo tên, mã hoặc nhóm rồi bấm vào hàng để thêm vào đơn. Hàng hết tồn bị mờ, không bán được.':
    'Search by name, code or group and click a product to add it. Out-of-stock products are greyed out and cannot be sold.',
  'Đơn bán và thu tiền': 'Sale and payment',
  'Sửa số lượng, gắn khách nếu có, chọn hình thức thu rồi bấm Thu tiền và in. Kho tự trừ ngay.':
    'Adjust quantities, attach a customer if any, choose the payment method and click to take payment and print. Stock is reduced at once.',
  // Tour: Phiếu
  'Tra cứu phiếu': 'Find tickets',
  'Phiếu': 'Tickets',
  'Tìm mọi phiếu grooming, lưu trú, bán hàng; lọc theo loại, trạng thái, ngày; xuất Excel.': 'Search every grooming, boarding and sales ticket; filter by type, status and date; export to Excel.',
  'Tìm và lọc phiếu': 'Search and filter',
  'Gõ mã phiếu, tên thú, chủ nuôi hoặc số điện thoại; lọc theo loại, trạng thái (đang mở, đã chốt, đã hủy) và khoảng ngày.':
    'Type a ticket code, pet name, owner or phone; filter by type, status (open, closed, cancelled) and date range.',
  'Danh sách phiếu': 'Ticket list',
  'Bấm một phiếu để xem chi tiết, thu tiền, in lại. Phiếu đã chốt chỉ sửa bằng điều chỉnh có lý do, nhật ký ghi rõ ai làm.':
    'Click a ticket to see details, take payment or reprint. Closed tickets can only be changed by an adjustment with a reason; the log records who did it.',
  'Xuất Excel': 'Export to Excel',
  'Tải danh sách phiếu đang lọc để đối chiếu hoặc gửi kế toán.': 'Download the filtered tickets to reconcile or send to your accountant.',
  // Tour: Thu chi
  'Thu chi và kiểm két': 'Cash book and till count',
  'Thu chi': 'Cash book',
  'Sổ quỹ tiền mặt, phiếu thu chi khác, kiểm két cuối ngày.': 'Cash book, other income and expenses, end-of-day till count.',
  'Sổ quỹ tiền mặt': 'Cash book',
  'Tồn đầu, tiền mặt thu từ phiếu (tự vào sổ), thu chi khác và tồn cuối của ngày đang xem.':
    'Opening balance, cash from tickets (recorded automatically), other income and expenses and closing balance for the day.',
  'Phiếu thu, phiếu chi': 'Income and expense entries',
  'Ghi các khoản ngoài phiếu: tiền điện, mua dầu tắm, thu khác. Báo cáo lãi lỗ tính cả các khoản này.':
    'Record amounts outside tickets: electricity, shampoo purchases, other income. The profit report includes them.',
  'Kiểm két': 'Till count',
  'Cuối ngày đếm tiền thực tế, máy ghi chênh lệch kèm ghi chú. Số đếm được là tồn đầu ngày sau.':
    "At the end of the day count the cash; any difference is recorded with a note. The counted amount becomes the next day's opening balance.",
  // Tour: Tiền công
  'Tiền công': 'Pay',
  'Hoa hồng theo phiếu đã giao, thưởng, phạt, tạm ứng, lương cứng; chốt kỳ.': 'Commission on completed tickets, bonuses, deductions, advances, base pay; closing a period.',
  'Chọn kỳ': 'Pick a period',
  'Chọn tháng này, tháng trước hoặc khoảng ngày tùy ý.': 'Pick this month, last month or any date range.',
  'Bảng tiền công': 'Pay table',
  'Còn nhận = hoa hồng + thưởng + lương cứng − phạt − tạm ứng. Hoa hồng tính trên phiếu grooming đã giao. Nhân viên chỉ thấy tiền công của mình.':
    'Net pay = commission + bonus + base pay − deductions − advances. Commission is counted on completed grooming tickets. Staff only see their own pay.',
  'Chốt kỳ': 'Close period',
  'Chốt để khóa số liệu của kỳ; mở chốt phải ghi lý do.': "Closing locks the period's figures; reopening needs a reason.",
  // Tour: Báo cáo
  'Báo cáo': 'Reports',
  'Doanh thu theo ngày, theo mảng, theo thợ; công suất chuồng; lãi lỗ; xuất Excel.': 'Revenue by day, by line of business, by groomer; kennel occupancy; profit; Excel export.',
  'Chọn kỳ báo cáo': 'Pick the report period',
  'Hôm nay, tuần này, tháng này hoặc khoảng ngày tùy ý. Có nút in và xuất Excel.': 'Today, this week, this month or any date range. You can print or export to Excel.',
  'Chỉ số chính': 'Key figures',
  'Doanh thu (tính theo ngày chốt phiếu), số phiếu, công suất chuồng và lãi lỗ sau thu chi. Bên dưới là doanh thu theo ngày, theo mảng, theo thợ, dịch vụ và hàng bán chạy.':
    'Revenue (by ticket closing date), ticket count, kennel occupancy and profit after income and expenses. Below: revenue by day, by line of business, by groomer, and best-selling services and products.',
  'Tải số liệu của kỳ đang xem để lưu hoặc gửi kế toán.': 'Download the figures for the period to keep or send to your accountant.',
  // Hành trình
  'Đi lần lượt qua các màn chính, từ cài đặt, bảng giá, chuồng tới grooming, lưu trú, thu tiền và báo cáo.':
    'Goes through the main screens in order, from settings, price list and kennels to grooming, boarding, payments and reports.',
  'Hướng dẫn đầy đủ': 'Complete walkthrough',
  'Tiếp: {screen} →': 'Next: {screen} →',
  'Màn {screen}/{screens} · Bước {current}/{total}': 'Screen {screen}/{screens} · Step {current}/{total}',
  'Bỏ qua': 'Skip',
  'Dừng hướng dẫn': 'Stop the guide',
  'Xem toàn bộ từ đầu': 'Start from the beginning',
  'Tiếp tục từ chỗ dừng': 'Continue where you left off',
  'Đang dừng ở: {screen}': 'Stopped at: {screen}',
  'Từ màn này đến hết': 'From this screen to the end',
  'Chỉ màn này': 'This screen only',
  'Hướng dẫn theo từng màn': 'Guides by screen',
  'Xem lại một màn riêng lẻ.': 'Replay a single screen.',
  'Chạy liền mạch qua {n} màn; màn tài khoản của bạn không dùng sẽ tự bỏ qua.': 'Runs through {n} screens in one go; screens your account cannot use are skipped.',
};

export default en;
