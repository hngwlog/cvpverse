# CVPverse

Dự án trò chơi trình duyệt độc lập do cộng đồng thực hiện, lấy cảm hứng từ THPT Chuyên Vĩnh Phúc; không phải sản phẩm chính thức của nhà trường. M03 bổ sung thế giới thử nghiệm hư cấu một người chơi; đây không phải bản đồ khuôn viên CVP.

## Chuẩn bị

Dùng Node.js 22.15.0 trở lên trong dòng 22 và pnpm 10.10.0 (có thể dùng Corepack đi kèm Node: `corepack enable` và `corepack prepare pnpm@10.10.0 --activate`). CI kiểm tra với Node 22.15.0 và pnpm 10.10.0; manifest khai báo phạm vi Node `>=22.15.0 <23` và pnpm `>=10.10.0 <11`, đồng thời ghim package manager ở pnpm 10.10.0. Trên macOS, cài Node theo hướng dẫn chính thức hoặc trình quản lý phiên bản của bạn; cần Command Line Tools/Git hoạt động.

```sh
pnpm install --frozen-lockfile
pnpm dev
```

Workspace chỉ cho phép script cài đặt của `esbuild` thông qua `onlyBuiltDependencies`; thay đổi danh sách này cần được rà soát trước khi chạy cài đặt.

Mở <http://127.0.0.1:5173>; API mặc định tại <http://127.0.0.1:3001/health>. Dừng cả hai bằng Ctrl+C. Máy chủ phát triển chỉ lắng nghe trên loopback. Vite chuyển tiếp `/health` tới API mặc định; thay đổi cổng API cũng cần cập nhật proxy Vite. Bản build web cần reverse proxy cùng origin chuyển `/health` tới API; Vite proxy chỉ hoạt động trong chế độ dev.

Cấu hình tùy chọn: sao chép `.env.example` thành `.env` ở thư mục gốc, chỉnh giá trị rồi nạp vào shell trước `pnpm dev` bằng `set -a; source .env; set +a` (zsh/bash). Ứng dụng không tự nạp tệp `.env`. Không đưa bí mật vào biến dùng bởi trình duyệt. Không cần cơ sở dữ liệu hay migration.

```sh
pnpm lint
pnpm typecheck
pnpm test
pnpm build
pnpm exec playwright install chromium
pnpm test:e2e
```

Trong thế giới thử nghiệm, chọn vùng trò chơi rồi dùng WASD hoặc phím mũi tên; trên màn hình cảm ứng, giữ và kéo cần điều khiển. Playwright tự khởi động web và API trên các cổng mặc định; dừng các tiến trình đang dùng cổng 5173 và 3001 trước khi chạy. Xem [hướng dẫn kiểm thử M03](docs/qa/M03.md), [M02](docs/qa/M02.md), [M01](docs/qa/M01.md) và [kiến trúc](docs/ARCHITECTURE.md).
