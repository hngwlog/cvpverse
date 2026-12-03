# Prompt sản xuất pixel art gốc

Chưa chạy generation. Chỉ dùng nguồn được maintainer duyệt làm tài liệu nghiên cứu, không đưa ảnh nguồn làm texture; không yêu cầu tái tạo ảnh nguyên bản. Mỗi lần tạo một module hoặc bộ frame cùng kích thước; xử lý alpha, chia lưới và kiểm tra thủ công trước khi nhập Tiled. AI có thể tạo sai pixel/kích thước: không coi output là sheet hợp lệ đến khi kiểm tra. Ghi công cụ/model, ngày, prompt, seed nếu có, chỉnh sửa, license/terms, nguồn tham khảo và người duyệt vào [asset register](../ASSET_REGISTER.md).

Tiền tố chung cho mọi prompt: “Original modular 2D pixel art for an independent Vietnamese community game, orthogonal top-down 3/4 view, crisp integer pixels, consistent upper-left light and restrained blue-green, ivory and leafy-green palette. No text, logo, people, official insignia, photo texture, perspective vanishing point, anti-aliasing, watermark or flattened campus. Isolated reusable component, exact requested canvas and transparent exterior where specified. Architecture is an artistic approximation pending reference review.”

| Bộ | Prompt bổ sung |
|---|---|
| terrain_grass, terrain_soil | “Create separate 32×32 opaque seamless grass and earth tiles; restrained low-frequency texture, four edges tile cleanly, player remains legible.” |
| path_paving, path_steps | “Create individual 32×32 opaque modular paving straight, corner, junction, end and visual terrace-step tiles, consistent joints, walkable readable surface; no physical elevation implied.” |
| academic_bay, academic_end, hall_bay, residential_dining | “Create one 64×96 transparent canvas per repeatable modern academic façade bay, end, solid auditorium bay, and generic residential/dining exterior. White/ivory horizontal volumes, sparse blue-green glazing and sunshades; common lower baseline and compatible seams; no interior or private detail.” |
| main_entry | “Create a 128×96 transparent modular grand entrance silhouette with generous modern canopy and a clear visual threshold, light massing, no logo or text. Leave navigability to separate collision shapes.” |
| library_pier, library_curve | “Create separate 64×96 transparent end/pier and 64×64 transparent curved elevated library span modules. Read as a gentle connected arc from 3/4 overhead; joining edges and baseline align. Decorative silhouette only, no implied traversable underpass.” |
| water_fill, pond_edge, terrace_edge | “Create 32×32 opaque calm water tile plus separate transparent curved pond rim and grass terrace edge tiles with repeatable edges and corners. Circular pond is a proposed artistic motif, not a documented measurement.” |
| court_tile, sports_roof | “Create 32×32 opaque modular outdoor sport court and 64×96 transparent long-span arched sports hall roof/end segments. Strong simple silhouette, matching seams; no interior or logos.” |
| shrub, tree | “Create isolated 32×32 transparent shrub and 64×96 transparent broad-canopy tree, trunk foot at bottom edge, distinct silhouette and sparse foliage; consistent light.” |
| bench_bin, wayfinding | “Create separate transparent 32×32 bench and bin and 32×64 generic wayfinding board, clear foot baseline, no readable text or official marks.” |
| ground_shadow, canopy_overlay | “Create separate 32×32 transparent pixel-stepped ground shadow and sparse foreground foliage overlay; clean alpha, preserve player visibility and consistent light.” |

Revoir chaque sortie contre sources approuvées et [manifest](./ASSET_MANIFEST.md), vérifier aucun détail inventé présenté comme réel, aucune ressemblance littérale avec une photo et aucune information sensible. Les dimensions réelles, alpha et raccords doivent être vérifiés automatiquement et dans Tiled; les textes et collisions restent séparés des images.
