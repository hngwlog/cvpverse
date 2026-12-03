# M05.2 — Quy trình xử lý artwork ứng viên

Công cụ chuẩn bị **candidate**, không tạo artwork, không duyệt nguồn, không sửa map hay tự đưa PNG vào runtime. Raw, config và output phải để ở ba vị trí riêng; output phải là thư mục mới, không ghi đè. Chỉ dùng artwork gốc do maintainer cung cấp, có quyền sử dụng; nguồn tham khảo kiến trúc không tự cấp quyền dùng ảnh. Không coi artwork là bằng chứng về hiện trạng campus.

## Chuẩn bị và chạy

Cần Python 3.9+ chuẩn (không cần Pillow), Node/pnpm để kiểm tra dự án. Đặt PNG raw ngoài `apps/web/src/game/`; lưu bản gốc bất biến. Công cụ nhận PNG RGB/RGBA 8-bit không interlace, tối đa 1024×1024 và 16 MiB; xuất từ công cụ vẽ sang định dạng này nếu ảnh indexed, 16-bit hoặc interlace. Đó là bước chỉnh sửa cần ghi lại; giữ nguyên file gốc. Tạo một JSON cấu hình riêng, ví dụ sau chỉ minh họa schema, không cung cấp artwork:

```json
{
  "asset_id": "academic_bay",
  "columns": 1,
  "firstgid": 100,
  "creator": "Tên tác giả hoặc công cụ và phiên bản",
  "source": "Nguồn gốc artwork và các nguồn tham khảo được phép",
  "license": "Quyền sử dụng hoặc đang chờ xác minh",
  "prompt": "Prompt đầy đủ hoặc không áp dụng",
  "modifications": "Mô tả các bước trước xử lý và lý do crop/scale",
  "approval": "pending",
  "alpha_cleanup": 0,
  "frames": [
    { "file": "bay.png", "crop": [0, 0, 64, 96], "size": [64, 96], "offset": [0, 0] }
  ]
}
```

Chạy `python3 scripts/campus_assets/process.py <config.json> <thu-muc-raw> <thu-muc-candidate-moi>`. `file` là đường dẫn tương đối bên trong raw; crop `[x,y,w,h]` theo pixel ảnh gốc, offset theo pixel frame đích. `size` tùy chọn mặc định bằng crop; chỉ cho phép scale nguyên đồng nhất lên hoặc xuống bằng nearest-neighbor. Không tự crop, kéo giãn hoặc tự loại nền. `alpha_cleanup` tùy chọn 0–254 biến pixel alpha nhỏ hơn hoặc bằng ngưỡng thành trong suốt hoàn toàn; 0 chỉ dọn RGB ẩn dưới alpha 0. Chọn ngưỡng có chủ đích, kiểm tra mất chi tiết trong contact sheet. Cắt, vị trí và scale là tọa độ nguyên; không tự căn lại nét vẽ bị lệch lưới trong ảnh gốc.

Một lần chạy là một ID từ [manifest](./ASSET_MANIFEST.md), một kích thước frame; nhiều frame theo thứ tự trong `frames`, số frame chia hết cho `columns`. Sheet candidate giới hạn 512×512. Mỗi object trong manifest bắt buộc đáy crop đã scale đặt tại đáy canvas và có ít nhất một pixel hiện ở hàng đáy. Đây chỉ là kiểm tra sơ bộ: người vẽ phải xác nhận đúng vị trí chân/độ sâu và baseline giữa các mô-đun. Với tile có nền kín toàn frame, mọi alpha phải 255; các ID alpha A/T phải có ít nhất một pixel trong suốt và một pixel nhìn thấy. Không bắt buộc alpha trung gian. Crop/đổi scale, offset, alpha, SHA-256 raw, creator, source, license, prompt, modifications và trạng thái pending được ghi trong `candidate.json`. Cập nhật trường modifications để ghi mọi thay đổi ngoài công cụ; có thể ghi `không áp dụng` cho prompt thủ công.

Output gồm PNG sheet, `contact-sheet.png` nền bàn cờ phóng 2× nearest-neighbor, `candidate.json` và `tileset.json`. Tool đọc lại PNG sheet, kiểm tra kích thước và pixel thực tế; từ chối CRC sai, crop ngoài ảnh, ảnh rỗng, alpha sai, ảnh méo hoặc lưới không nguyên. Nếu lỗi I/O sau khi tạo thư mục, output có thể chưa hoàn chỉnh: kiểm tra thủ công và tạo output mới, không coi kết quả dở dang đã qua kiểm tra. Không tạo output trong raw hoặc thư mục runtime. Tên PNG đổi `_` của ID thành `-` để tương thích loader; ID gốc vẫn trong metadata.

## Review và tích hợp về sau

1. So sánh contact sheet với raw, duyệt chất lượng pixel, alpha, seams, baseline, tương phản và không có chi tiết riêng tư. Contact sheet không kiểm tra ngữ nghĩa hoặc quyền; đánh giá ảnh ở kích thước thật và trên nền sáng/tối. Đối chiếu nguồn công khai được duyệt, ghi điều còn chưa xác minh.
2. Ghi creator, nguồn/giấy phép, prompt, hash, biến đổi, người duyệt, ngày, kết quả visual và kỹ thuật vào [asset register](../ASSET_REGISTER.md) cho từng output. `pending` của công cụ không tự chuyển thành phê duyệt; cần maintainer duyệt riêng. Kiểm tra thủ công quyền, tỷ lệ hình, baseline và khả năng nhận diện; không dùng output để suy luận hình học campus.
3. Sau khi được duyệt cho tích hợp, người phụ trách sao chép PNG đã duyệt vào `apps/web/src/game/tilesets/` và nhúng fragment `tileset.json` vào map Tiled trong milestone phù hợp. Chọn lại `firstgid` lớn hơn mọi khoảng GID hiện có, kiểm tra không chồng lấp và đường dẫn tên; fragment chưa phải map hoàn chỉnh. Chạy `pnpm validate:maps`, mở/lưu Tiled thật, kiểm tra runtime và regression. M04 validator chỉ kiểm tra metadata và sự tồn tại, còn công cụ này kiểm tra pixel PNG candidate.
4. Ground/Paths/Foreground chỉ dùng frame 32×32 theo runtime. Với tile object, đặt width/height bằng kích thước frame, neo trái dưới, y là chân; thử depth tie và ráp module. Lớp `Collision` là hình chữ nhật riêng, được thiết kế và kiểm thử độc lập, không suy từ alpha. Không thay assets gameplay cho tới khi visual và technical review đạt; không xây map M05.3 trong bước này.

Kiểm thử công cụ: `python3 -m unittest discover -s tests/campus_assets -v`. Test dùng ảnh tổng hợp trong thư mục tạm, không phải artwork campus. Tiled thực tế, hình thật của maintainer và review thị giác chưa được thực hiện.
