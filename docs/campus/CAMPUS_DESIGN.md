# Thiết kế campus sơ bộ M05.1

Trạng thái: thiết kế đề xuất, chờ QA thủ công và duyệt nguồn; chưa có sơ đồ vị trí xác thực. Xem [nghiên cứu](./CAMPUS_RESEARCH.md). Phác thảo khái niệm dưới đây là **nhóm chủ đề**, không phải bản đồ, hướng, khoảng cách hay quan hệ kề nhau:

```text
[Học + sảnh]    [Cầu thư viện cong]    [Sân thể thao + mái vòm]
[Cây + bậc cảnh quan]    [Mặt nước / hồ tròn đề xuất]    [Ngoại thất ở + ăn]
                     [Đường công cộng cách điệu]
```

## Tỷ lệ và kỹ thuật

Orthogonal top-down 3/4, tile 32×32 như M04. Bản thử đề xuất 40×30 đến 64×48 ô, không phải kích thước campus hoặc cam kết hiệu năng; mặt đứng được rút gọn theo nhịp, đường chính ban đầu 2–3 ô. Avatar hiện 32×36, thân chân 16×10; camera zoom 1.5–2. Cần chụp desktop/mobile và thử tương phản, tầm nhìn, che khuất trước khi chốt kích thước. Không suy diễn hướng bắc, lối vào hay thứ tự landmark từ sơ đồ.

Dùng một Tiled JSON hữu hạn schemaVersion 1, `mapId` khớp tên tệp và đúng tám lớp theo [hướng dẫn](../MAP_AUTHORING_GUIDE.md): Ground nền, Paths lát, Objects tile object, Collision chữ nhật riêng, Spawns, Interactions điểm, Portals chữ nhật metadata, Foreground tile phủ trên cùng. Tileset PNG nhúng, frame cùng kích thước trong mỗi sheet, không margin/spacing; không nhóm, lật/xoay hoặc nén. Không thêm format. Asset Objects neo trái dưới, depth bằng y chân; chia mặt đứng thành mô-đun cùng baseline. Player neo giữa dưới, depth bằng y chân; khi cùng y với object, thứ tự hòa depth cần thử trực tiếp và tránh phụ thuộc vào kết quả hòa chưa được quy định. Foreground luôn che player: chỉ dùng nơi cố ý che. Bóng trên mặt đất không đặt Foreground nếu không muốn che người. Collision là chữ nhật không xoay, raster 8 px bảo thủ; kiểm tra chân và lối đi, `default` spawn hợp lệ. Chi tiết ở [manifest](./ASSET_MANIFEST.md).

Cầu chỉ là điểm nhấn trang trí, chặn footprint và không hứa đi trên/dưới tại cùng XY: runtime M04 không có tầng độ cao. Chỉ marker Interactions dạng điểm tên duy nhất; chưa có hành vi hay thuộc tính tùy ý. Quy ước tương lai `landmark-<id>` là tên đề xuất, không tự tạo prompt; portal chỉ metadata và đích phải hợp lệ. M05.2 phải kiểm tra validator và mở/lưu bằng Tiled thật.

## Ngân sách thử nghiệm

Runtime tạo một Phaser Image cho mỗi tile khác 0, không có chunk/culling; giới hạn validator 512×512 không phải mục tiêu. Prototype ≤64×48, ≤4.000 tile hiển thị tổng ba lớp tile, ≤200 object là ngân sách khởi đầu cần đo, không phải kết quả đo. Mục tiêu 60 FPS desktop, ≥30 FPS ổn định trên thiết bị mobile mục tiêu, tải cảnh <3 giây sau khi asset đã tải trên thiết bị kiểm thử; ghi thiết bị, viewport, thời gian, số image, FPS và bộ nhớ, hạ mật độ nếu trượt. Không tối ưu engine trong M05.1.

## Bước tiếp theo

**M05.2:** (1) maintainer duyệt nguồn công khai, quyền và phạm vi; xin bổ sung ảnh có ngày và đối chiếu landmark, nhất là hồ; (2) sản xuất từng module gốc theo prompt, ghi creator, công cụ, nguồn, license, phê duyệt, sửa đổi vào asset register; (3) thử sheet đồng frame, baseline, alpha và collision trên map thử có nhãn, mở/lưu Tiled thật, validate và đo ngân sách; (4) review desktop/mobile và thay placeholder sau duyệt. Không coi ảnh do AI tạo là bằng chứng.

**M05.3:** chỉ sau khi đủ nguồn/duyệt, xây bản đồ ngoài trời game-scale trong pipeline M04, ghi từng lựa chọn vị trí đối chiếu nguồn và phần giản lược; thiết lập đường đi, va chạm, spawn và marker trong khả năng hiện có; kiểm thử tự động, validate, đo và QA thủ công cùng người biết campus. Nếu bằng chứng thiếu, giữ nhãn hư cấu và chặn nghiệm thu độ trung thực. Minimap, nhãn và hành vi tương tác theo phạm vi M05 gốc cần thiết kế/kiểm thử riêng, không được giả định đã có. Không chấp nhận M05 đến khi maintainer xác nhận.
