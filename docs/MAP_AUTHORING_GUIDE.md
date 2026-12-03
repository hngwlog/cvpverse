# Hướng dẫn tạo bản đồ thử nghiệm

M04 chỉ cung cấp hạ tầng và cảnh giả tưởng; đây không phải sơ đồ CVP. Chỉ dùng tài sản có nguồn gốc và quyền sử dụng được ghi trong [sổ tài sản](./ASSET_REGISTER.md). Bản đồ ngoài trời trung thực thuộc M05 và cần nguồn công khai được phê duyệt; không đưa chi tiết khu vực hạn chế vào bản đồ.

## Mở và chỉnh sửa

1. Cài [Tiled](https://www.mapeditor.org/) theo hướng dẫn của nhà phát hành. Mở `apps/web/src/game/maps/demo.json` bằng Tiled. JSON này vừa là nguồn chỉnh sửa vừa là dữ liệu runtime; không có bản xuất thứ hai cần đồng bộ. `fixture.json` là bản đồ nhỏ thứ hai để kiểm thử.
2. Bản đồ hữu hạn, orthogonal, ô 32×32 pixel. Gốc tọa độ ở góc trên trái, x tăng sang phải, y tăng xuống dưới. Thuộc tính map `mapId` là định danh chữ thường và `schemaVersion` là số nguyên 1. Ảnh tileset nhúng tham chiếu bằng đường dẫn tương đối `../tilesets/*.png`.
3. Vẽ nền trong `Ground`, đường và mặt trang trí trong `Paths`; đặt tile object trong `Objects` cho nhà, cây và ghế. Các object được sắp xếp cùng nhân vật theo tọa độ chân (y); `Foreground` được vẽ trên cùng. Kích thước và vị trí hình ảnh không tự tạo va chạm.
4. Chỉnh các hình chữ nhật không xoay trong `Collision` để điều khiển vùng chặn độc lập với hình ảnh. Tạo điểm trong `Spawns`, đặt tên duy nhất; bắt buộc có `default`. Điểm là vị trí chân nhân vật, và phần thân va chạm phải nằm trong bản đồ và ngoài các ô va chạm. `Interactions` chứa các điểm đánh dấu; `Portals` chứa hình chữ nhật với thuộc tính chuỗi `destinationMap` và `destinationSpawn`. Portal chỉ là metadata, chưa chuyển cảnh.
5. Giữ đủ tám lớp đúng tên: `Ground`, `Paths`, `Objects`, `Collision`, `Spawns`, `Interactions`, `Portals`, `Foreground`. Dùng object ID dương duy nhất do Tiled cấp; tên object phải duy nhất trong lớp. Không dùng lớp nhóm, map vô hạn, tile lật/xoay hoặc hình va chạm khác hình chữ nhật trong tập con M04.
6. Lưu trực tiếp dưới dạng JSON Tiled, với tileset nhúng và dữ liệu tile dạng mảng số không nén. Giữ các đường dẫn ảnh tương đối. Chạy `pnpm validate:maps` từ thư mục gốc, rồi `pnpm dev` và vào Game Mode để kiểm tra kết quả. Thử thay điểm spawn hoặc vị trí object, lưu, tải lại và xác nhận thay đổi; hoàn tác chỉnh sửa thử trước khi bàn giao.

Để thêm bản đồ hoặc ảnh, đặt JSON và PNG vào các thư mục tương ứng; runtime và lệnh kiểm tra tự phát hiện chúng. `mapId` phải trùng tên file JSON không có đuôi. Đặt tên spawn và đích portal nhất quán, rồi chạy kiểm tra. Không cần thay logic vẽ hay di chuyển. Các thay đổi cấu trúc format cần nâng phiên bản và cập nhật validator, hướng dẫn và kiểm thử cùng nhau. Khi chuyển tài liệu tham khảo công khai đã được phép thành bản đồ ở milestone sau, ghi nguồn, quyền, tỉ lệ và lựa chọn tọa độ trong sổ tài sản; duyệt thủ công độ trung thực và phạm vi công khai trước khi tuyên bố xác thực.

## Asset campus ứng viên

Xem [quy trình M05.2](./campus/ASSET_WORKFLOW.md) để xử lý artwork gốc ngoài runtime, kiểm tra PNG và phê duyệt trước khi tích hợp. Công cụ không đổi định dạng map hoặc tạo collision.
