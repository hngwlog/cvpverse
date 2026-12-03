# Danh mục sản xuất asset M05.1

Tất cả là **đề xuất, chưa tạo, chưa duyệt**; kích thước tính bằng pixel/frame. Nguồn R1–R4 ở [sổ nguồn](./REFERENCE_REGISTER.md); nguồn chỉ hỗ trợ nghiên cứu, không cấp phép chép ảnh. Màu, hình và vị trí cụ thể cần ảnh cùng phê duyệt. P0 là prototype cốt lõi; P1 sau khi đối chiếu; P2 trang trí. Mỗi sheet chỉ chứa frame cùng kích thước. Với object neo trái dưới, y chân = depth; mỗi module có baseline chung. `N` = không va chạm, `C` = chữ nhật Collision riêng theo footprint, không theo toàn ảnh. `O` = nền kín; `A` = alpha trong suốt ngoài hình; `T` = alpha trong suốt một phần. Terrain/Paths vẽ theo lưới, Foreground luôn trên player; chúng không có depth object.

| Nhóm | ID | Mô tả | Nguồn | Frame | Neo/depth | Collision | Alpha | Xác minh | Ưu tiên |
|---|---|---|---|---|---|---|---|---|---|
| Terrain | terrain_grass | cỏ xanh thưa, lặp liền | R1 địa hình; nghệ thuật | 32×32 | lưới Ground | N | O | đề xuất | P0 |
| Terrain | terrain_soil | đất viền cỏ | R1; nghệ thuật | 32×32 | Ground | N | O | đề xuất | P1 |
| Paths | path_paving | lát thẳng, góc, giao, mép; frame riêng | R1 sân đường | 32×32 | Paths | N | O | đề xuất | P0 |
| Paths | path_steps | bậc cảnh quan giả, không đổi cao độ | R1, R2 | 32×32 | Paths | N | O | đề xuất | P1 |
| Academic | academic_bay | nhịp mặt đứng sáng, cửa lam xanh | R1; màu chưa xác minh | 64×96 | chân trái dưới | C | A | đề xuất | P0 |
| Academic | academic_end | đầu hồi nối nhịp | R1 | 64×96 | chân trái dưới | C | A | đề xuất | P1 |
| Academic | main_entry | khối sảnh lớn và mái đón giản lược | R1 | 128×96 | chân trái dưới | C, giữ lối đi công khai giả | A | đề xuất | P0 |
| Academic | hall_bay | khối hội trường đặc và nhịp ngang | R1 | 64×96 | chân trái dưới | C | A | đề xuất | P1 |
| Academic | residential_dining | mặt đứng ở/ăn khái quát, không chi tiết riêng tư | R1 | 64×96 | chân trái dưới | C | A | đề xuất | P2 |
| Library | library_pier | đầu cầu/trụ thư viện | R1 | 64×96 | chân trái dưới | C | A | đề xuất | P0 |
| Library | library_curve | đoạn thân cầu cong ghép được | R1 | 64×64 | chân trái dưới cùng baseline | C; không đi dưới/trên | A | đề xuất | P0 |
| Water/terrace | water_fill | mặt nước tĩnh lặp | R1 mặt nước | 32×32 | Ground | C riêng theo hồ | O | đề xuất | P0 |
| Water/terrace | pond_edge | mép hồ tròn cách điệu, các góc | hồ tròn theo yêu cầu; chưa xác minh | 32×32 | Paths | C riêng | T | đề xuất | P0 |
| Water/terrace | terrace_edge | mép bậc cỏ | R1, R2 | 32×32 | Paths | C nếu bờ không đi qua | T | đề xuất | P1 |
| Sports | court_tile | sân thể thao và vạch ghép | R1 | 32×32 | Paths | N | O | đề xuất | P1 |
| Sports | sports_roof | mô-đun mái vòm rộng và đầu hồi | R1; chi tiết chưa xác minh | 64×96 | chân trái dưới | C | A | đề xuất | P1 |
| Vegetation | shrub | bụi cây thấp | R1 | 32×32 | chân trái dưới | tùy footprint | A | đề xuất | P1 |
| Vegetation | tree | cây tán rộng, thân rõ | R1 | 64×96 | chân trái dưới | C tại gốc | A | đề xuất | P0 |
| Props | bench_bin | ghế và thùng rác, frame riêng | nghệ thuật | 32×32 | chân trái dưới | C | A | đề xuất | P2 |
| Signage | wayfinding | bảng định hướng hư cấu, không logo/chữ nhỏ | nghệ thuật | 32×64 | chân trái dưới | C | A | đề xuất | P2 |
| Shadows/overlays | ground_shadow | bóng mặt đất đặt Paths | nghệ thuật | 32×32 | lưới Paths | N | T | đề xuất | P1 |
| Shadows/overlays | canopy_overlay | tán che có chủ đích | nghệ thuật | 32×32 | lưới Foreground, luôn trên player | N | T | đề xuất | P2 |

Mỗi ID là bộ frame, không bắt buộc một file cho mỗi frame. Không ghép kích thước khác nhau vào một sheet M04. Collision không nằm trong PNG. Kiểm tra seams, baseline, mask alpha, kích thước sheet, tương phản nhân vật và khả năng đi lại trước khi phê duyệt. Cần thêm frame góc/kết thúc thực tế sau thử ghép; không coi danh mục là asset đã tồn tại.
