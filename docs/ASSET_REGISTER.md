# Asset register and reference checklist

Status: M00 inventory of required inputs, not an approval record. Public research sources are inventoried in [M05.1 reference register](./campus/REFERENCE_REGISTER.md); permissions and approval remain unverified, and no source photographs are included as game assets. Do not infer campus geometry from this checklist. Only original or appropriately licensed assets with documented approval may be used; never copy reference website code or assets. Unverified development placeholders must be labeled in UI and documentation and must not be called authentic.

| Required reference or asset | Source | License / permission | Approval | Placeholder / status |
|---|---|---|---|---|
| Public campus overview | Public research sources listed in M05.1 reference register; approved overview not supplied | Unknown | Pending | No approved factual map |
| Aerial images | Not supplied | Unknown; public availability alone is not permission | Pending | Missing; use only approved public-scope reference |
| School uniform | Not supplied | Unknown | Pending | Unverified; labeled generic placeholder until approved reference supports a CVP-inspired design |
| Student card | Not supplied | Unknown; personal details must be redacted | Pending | Unverified; original fan-made virtual card, with school styling only if authorized |
| Logos / insignia | Not supplied | Unknown | Pending | Missing; no official marks or impersonation |
| Public landmarks | Research descriptions listed in M05.1 reference register; visual verification incomplete | Unknown | Pending | No authenticity claim |
| Classroom references | Not supplied | Unknown; restricted details excluded | Pending | Missing; generic templates only |
| Original game art, audio, fonts and UI assets | Not supplied | To be recorded per asset | Pending | None approved |
| M02 CVPverse wordmark and favicon | Original project CSS and SVG, created for M02 | Project-original; no third-party source | Maintainer review pending | Original independent identity; not an official school mark |
| M02.1 landing concept `apps/web/public/art/m02-school-concept.png` | Generated for this project with OpenAI built-in image generation on 2026-12-03; no reference image supplied | AI-generated project asset; usage subject to applicable OpenAI terms; no third-party source or campus reference | Maintainer review pending; no campus fidelity approval | Temporary fictional, unverified school scene; labeled in UI; not a campus map, uniform or authentic CVP depiction. Unedited generated image. |
| M03 demonstration world and character | Original procedural geometry and generated textures in `apps/web/src/game/`, created for this project; no external references | Project-original code artwork; no third-party asset | Maintainer review pending | Temporary fictional paths, grass, buildings, trees, benches and four-direction character; not a CVP map or uniform. Replace world pipeline in M04/M05 and character assets in M07. |
| M04 demo and fixture maps; `terrain.png`, `objects.png` | Project-original JSON and colored rectangle artwork generated with Python standard library for M04; no external reference | Project-original placeholder; no third-party source | Maintainer review pending | Fictional, not a CVP campus depiction or school insignia. PNGs are source assets; the one-off generator is not retained. Replace with approved assets when appropriate. |

For each future asset record its identifier, creator/source and link, license and permitted uses, proof of permission, approving person and date, modifications, and placeholder status. Review privacy and public suitability as well as copyright. Before M05 obtain an approved public overview and landmark references; before M07/M08 obtain approved, redacted uniform/card references if fidelity is intended. Missing references block authenticity sign-off, not generic labeled development work. Never publish restricted building details or identifiable personal data.

M05 replacement pipeline: obtain permission and maintainer approval for public-scope references, create a separately versioned replacement image with recorded provenance and license, review fidelity and privacy with a human, then update the isolated hero asset reference and its label. The M02.1 concept is presentation artwork only and must not be reused as a game map or evidence of real campus geometry.

M05.1 proposes original modular assets in the [campus manifest](./campus/ASSET_MANIFEST.md); the M05.2 originals and approval are recorded below. Public source availability does not grant reuse rights. Each future output requires an individual provenance, license, approval and placeholder record before use.

M05.2: [quy trình xử lý candidate](./campus/ASSET_WORKFLOW.md) ghi provenance và biến đổi cho từng artwork được cung cấp. Maintainer duyệt 22 sheet PNG nguyên gốc ngày 03/12/2026 cho tích hợp CVPverse. [Manifest M05.2](./campus/M05.2_ASSET_MANIFEST.json) ghi ID, nguồn, kích thước, SHA-256 frame gốc và bản ghi duyệt. Codex vẽ trên lưới pixel bằng Python/Pillow; crop toàn khung, giữ nguyên kích thước, ghép sheet theo ID. Ảnh nghiên cứu chỉ dùng tham khảo. Quyền phân phối ngoài dự án chưa được ghi nhận. Màu, tỷ lệ, chi tiết và hiện trạng campus vẫn chưa xác minh. Map thử là bố cục kiểm tra hư cấu.

M05.3 · `library-diagonal.png` được vẽ nguyên gốc bằng pixel raster với Python/Pillow, tích hợp theo yêu cầu của maintainer. Bốn frame 176×56 px, RGBA, neo trái dưới. [Sơ đồ tổng mặt bằng](https://vienkientruc.vn/wp-content/uploads/2022/06/image006-2.jpg) cho hướng tương đối; [hồ sơ Viện Kiến trúc](https://vienkientruc.vn/truong-thpt-chuyen-vinh-phuc-tp-vinh-yen/) cho mô-típ mặt ngoài. Ảnh công khai chỉ dùng đối chiếu, không sao chép pixel. Góc, hình học và hiện trạng chưa xác minh. SHA-256 atlas: `6a096bd826cb033c57da32b0632f060cbf444eded064b42d7728f9203e0a435b`.

M05.3 · `track-oval.png` là pixel art nguyên gốc, vẽ bằng Python/Pillow, tích hợp theo yêu cầu của maintainer. Atlas 224×160 px RGBA, 35 tile 32×32 px, 7 cột theo hàng. [Ảnh trên cao dịp khánh thành 2020](https://vietnamnet.vn/khanh-thanh-truong-chuyen-473-ty-o-vinh-phuc-667560.html) và [ảnh ngoại thất của Viện Kiến trúc](https://vienkientruc.vn/wp-content/uploads/2022/06/image054.jpg) chỉ dùng làm tham chiếu; số làn, kích thước và hiện trạng chưa xác minh. SHA-256: `e715cb0e45810825ce7c834e10e4e1e7f4e51f71e8cdf391566a83c3d243942e`.

M05.3 · `pond-round.png` và `pond-terrace.png` là pixel art nguyên gốc vẽ bằng Python/Pillow, tích hợp theo yêu cầu của maintainer. Atlas hồ RGBA 128×128 px, 16 ô 32×32 px, 4 cột. Atlas bậc RGBA 64×160 px, 10 ô 32×32 px, 2 cột. Thứ tự theo hàng. [Sơ đồ tổng mặt bằng](https://vienkientruc.vn/wp-content/uploads/2022/06/image006-2.jpg) được dùng làm tham chiếu hình bố cục. Tỷ lệ, chi tiết và hiện trạng chưa xác minh. SHA-256 hồ `af9fe28e788d90a0a5533965cb528e05971c75d36ced554898b7c117901b09c7`, bậc `d08ddf3da732a0cdb36959960629f3143a37e77e69423299582ab7c5c550d923`.

M05.3 QA · `library-diagonal-depth.png` là bản chia dải từ artwork `library-diagonal.png` đã ghi ở trên. Atlas RGBA 72×448 px có 18 frame 8×224 px và 9 cột. Ghép theo neo đáy của từng dải tái tạo ảnh gốc đúng từng pixel. SHA-256: `abf6db86aab4289461d284f6ed5e47c8ac25eae00349c8cba3492adc0a268958`.

M05.3 Visual Overhaul (03/12/2026) · Toàn bộ 20 sheet PNG dùng trong `campus-cvp.json` (19 tileset runtime + `library-diagonal.png` nguồn) được vẽ lại nguyên gốc bằng script Python chuẩn (không sao chép mã hay asset từ website tham khảo; chỉ tham khảo định hướng mỹ thuật ánh sáng nắng ấm, bóng đổ mềm và độ tương phản sinh động; vẫn giữ nguyên hình học, kích thước khung, neo trái dưới và giới hạn va chạm M04; hiện trạng thực tế 2026 chưa xác minh, không vẽ huy hiệu hay đồng phục chính thức). Bản nhân vật chibi 4 hướng và lớp hiệu ứng cảnh quan (bóng đổ, mây trôi, lá rơi, sóng hồ) là đồ hoạ procedural nguyên gốc trong `apps/web/src/game/campusAtmosphere.ts`, chờ thay ở M07. SHA-256 sau nâng cấp:
- `terrain-grass.png`: `cbc0ef46cc785746a54762938f144cc5e46e0bc0d5d48c298a5aacb54994ba25`
- `terrain-soil.png`: `3577c0eb17787e4162c0cd13dc97bdeb33455dedbe94cb26eb8a38e0c3a31eab`
- `path-paving.png`: `c71fe7c69a95e39f0e8c4c38cff5f2e863907784778516bbe9c6ace13cd3a4ce`
- `path-steps.png`: `6783682396623f551fd20c6de766748c3de3bf19a5f40b5e5dcce7ee9b108868`
- `terrace-edge.png`: `5e92f90389fd0b805f44c3c4cb00e6f6e852b3e1a936cf34112186707b0377c6`
- `academic-bay.png`: `c8aca638ec81011d42ee912262e47d9f57e9c2007e4cdcb206512c3a70b44bb2`
- `academic-end.png`: `ccc78c4e75bca15786e239507dcfec3b27f033f13d6c2ae1d90e73b07af47212`
- `main-entry.png`: `40591eadaf75f6db9a251bd83738f24c0d4155da2d74f8c3be6c37ae5d713b83`
- `hall-bay.png`: `2b97f10a6051470d87170266365f8b3862e8c52e7c7470bd5c008ae54d7f8a99`
- `residential-dining.png`: `4cada5dd87e14deee5c3d19ba5b952368f27afa28a1d03fece378d9e6c7983c0`
- `sports-roof.png`: `8b661ac54bd32164f66769cfdbe87eb1f3133016dd42a44780bad724d93a5b57`
- `tree.png`: `3d31c88ebf26936a65539c5d471ba4bb80eb7e3907ff723fe6f331796d821926`
- `shrub.png`: `18c4ffbdbcc0ef59688b12b0ff2fae846f6b4ef3e50b3442d6da23a61b97e3c4`
- `bench-bin.png`: `d78a7402c8e76661dc29af541c556ef6f71a95a223766c161cc816d2a6adbc9a`
- `wayfinding.png`: `2d223e8dab22223878862125bdc1c1ea61811764a293caaf375453cb91324bdf`
- `track-oval.png`: `6492ae65ed647096151e7b82bf7f71a97f60c6863d9bd20522a493e5e51d9ba3`
- `pond-round.png`: `be5a31d6e4f67eae02b8a419321378337c056c6806f4f449712c942f58499565`
- `pond-terrace.png`: `96e19bba0a04d1f89065fae9320251d082805ee3e22c5ee5319f30db43ff6246`
- `library-diagonal.png`: `33de0e2f6c3b30092d01d25f01a3253e4136f569face2c8aa2810a3232bbc00e`
- `library-diagonal-depth.png`: `b2590f1f9640ad15c41513fae15fd51ed054418fc3c301c0e1d65001d185d875`
- `campus-frontage.png`: `7afeafda3454b25f76a0e15c7bf09b4f03e9278f56dbf3c570eed74159a2c36c`
- `academic-depth.png`: `9fc21603dc4cef92571e6db0515629fdcf401e477fcec5a100f1e7aeeb784696`
- `main-gate.png` (192×96 RGBA, 1 frame, neo trái dưới — cổng thép nan xám-xanh rộng cách điệu theo hình khối công khai 2020, không gắn chữ/huy hiệu chính thức): `858c456ed6bc4d1279f136481a93ce52fa832154d450b21d4c681dcc76b730c0`
- `road-campus.png` (128×64 RGBA, 8 ô 32×32, 4 cột — đường nhựa đại lộ vạch vàng, đường nội bộ, vạch sang đường, hàng rào mặt tiền): `8c567fb1b4e1e55484448577a3a9d5fe9087f23ca3a751ef8f56e4159b9baf81`
- `water-fill.png` (64×32 RGBA, 2 ô 32×32 — mặt nước hồ điều hòa phía Đông): `866ff495dcee3d99f604f40f5d06ca5bbe2350c162549be0263f2d7f38d15e57`

M05.3 · `campus-frontage.png` và `academic-depth.png` là pixel art gốc vẽ cho CVPverse bằng Python/Pillow. Atlas mặt tiền 384×96 RGBA có bốn khung 96×96 cho cổng, hai nửa hiệu bộ và nhịp nối sảnh–hội trường. Atlas nhà học 192×128 RGBA có ba khung 64×128 theo phối cảnh 3/4. Neo đất góc dưới trái. Tham chiếu [hồ sơ kiến trúc](https://vienkientruc.vn/truong-thpt-chuyen-vinh-phuc-tp-vinh-yen/) và [phối cảnh sảnh chính](https://vienkientruc.vn/wp-content/uploads/2022/06/image012-1.jpg) để vẽ nét quy mô trò chơi. Hiện trạng và chi tiết hình học chưa xác minh. SHA-256 mặt tiền: `76bfe65303a3dd4d72377c7ffc5e3eef0c67dad6d40826cdb41f5fd8489eff4b`; nhà học: `85258a7e840234ad754e231d53ba35467a64ae93ebf05eba303c3224e415952c`.
