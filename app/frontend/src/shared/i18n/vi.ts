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
    unavailableNotice:
      "Chức năng tạo mới sẽ khả dụng khi module tương ứng được triển khai.",
    addProperty: "Thêm BĐS mới (Sắp có)",
    addCustomer: "Thêm Khách hàng mới (Sắp có)",
    logInteraction: "Ghi nhận tương tác (Sắp có)",
    importExcel: "Nhập BĐS từ Excel/CSV (Sắp có)",
    crawlUrl: "Thu thập từ URL (Sắp có)",
  },
  searchModal: {
    title: "Tìm kiếm toàn hệ thống",
    placeholder: "Nhập từ khóa tìm kiếm BĐS, khách hàng hoặc nguồn hàng...",
    close: "Đóng",
    emptyTitle: "Chưa có dữ liệu tìm kiếm khả dụng",
    emptyDescription:
      "Các module dữ liệu nghiệp vụ (Kho BĐS, Nguồn hàng, Khách hàng) chưa được triển khai trong giai đoạn PBI-002.",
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
