export const vi = {
  app: {
    brand: "RealEstate CRM",
    subtitle: "Quản lý Nguồn hàng & Khách hàng",
    logout: "Đăng xuất",
    checkingAuth: "Đang kiểm tra trạng thái xác thực...",
  },
  navGroups: {
    workspace: "Điều hành",
    supply: "Nguồn hàng",
    crm: "Khách hàng",
    system: "Hệ thống",
  },
  navItems: {
    dashboard: "Tổng quan",
    properties: "Kho BĐS",
    shortlist: "Shortlist & So sánh",
    collection: "Thu thập dữ liệu",
    sources: "Nguồn hàng",
    customers: "Khách hàng",
    settings: "Cài đặt & Sao lưu",
    account: "Tài khoản & Bảo mật",
  },
  topbar: {
    searchPlaceholder: "Tìm kiếm toàn hệ thống...",
    searchShortcut: "Ctrl+K",
    quickActions: "Tạo mới",
    notifications: "Thông báo",
    openMenu: "Mở menu điều hướng",
    closeMenu: "Đóng menu điều hướng",
  },
  quickActions: {
    sectionTitle: "Thao tác nhanh",
    addProperty: "Thêm BĐS mới",
    addCustomer: "Thêm Khách hàng mới",
    logViewing: "Ghi nhận lượt xem BĐS",
    createDeal: "Tạo Giao dịch (Deal)",
    importExcel: "Nhập BĐS từ Excel/CSV",
    crawlUrl: "Thu thập từ URL",
  },
  searchModal: {
    title: "Tìm kiếm toàn hệ thống",
    placeholder: "Nhập từ khóa tìm kiếm BĐS, khách hàng hoặc nguồn hàng...",
    close: "Đóng",
    emptyTitle: "Không tìm thấy kết quả phù hợp",
    emptyDescription:
      "Thử nhập từ khóa khác như mã BĐS, địa chỉ, tên khách hàng hoặc tên nguồn hàng.",
    searching: "Đang tìm kiếm...",
  },
  notifications: {
    title: "Trung tâm Thông báo",
    placeholderTitle: "Chưa kích hoạt Notification Engine",
    placeholderDescription:
      "Thông báo cảnh báo Crawler, duyệt trùng lặp và nhắc việc sẽ hiển thị tại đây khi các module tương ứng được triển khai.",
  },
  placeholder: {
    badge: "Chưa triển khai nghiệp vụ",
    descriptionPrefix: "Module",
    descriptionSuffix:
      "hiện chưa được triển khai trong PBI-002 (App Shell & Navigation). Giao diện này là Placeholder Workspace phục vụ kiểm thử điều hướng và cấu trúc hệ thống.",
    accountLink: "Đi tới Cài đặt Tài khoản & Đổi mật khẩu (SET-003)",
  },
} as const;
