# YONOTE · Kế hoạch triển khai sau khi duyệt thiết kế

Ngày 02/12/2026. Chủ sản phẩm bỏ bước dựng Penpot và giao Codex triển khai trực tiếp. Đầu vào là phương án A của [#13](https://github.com/nttnguyen136/yonote/issues/13), [17 màn và hành vi](03-penpot-handoff-v1.md) của [#3](https://github.com/nttnguyen136/yonote/issues/3) và [logo B · Ngòi bút](04-logo-v0.1/README.md) của [#4](https://github.com/nttnguyen136/yonote/issues/4). Mốc nguồn là [main sau PR #18](https://github.com/nttnguyen136/yonote/commit/9a59c02e823885ca8ed1f284ac25e336058dd371). Các tên file có chữ Penpot vẫn là nguồn đặc tả v1 đã duyệt.

[#12](https://github.com/nttnguyen136/yonote/issues/12) đã đóng do bỏ Penpot. Phần tích hợp logo của [#11](https://github.com/nttnguyen136/yonote/issues/11) và các màn còn lại của [#15](https://github.com/nttnguyen136/yonote/issues/15) đã chuyển vào #5. Hai issue cũ đã đóng.

## Thứ tự thực hiện

Chỉ mở công việc kế tiếp sau khi issue trước đã hoàn thành. Giả định một người thực hiện và chủ sản phẩm duyệt ở cuối từng sprint. Mỗi sprint dự kiến 3–5 ngày làm việc. Cuối sprint, demo kết quả trên bản chạy, ghi phản hồi vào issue và điều chỉnh các việc còn lại.

| Sprint | Thứ tự | Kết quả demo và điều kiện hoàn tất |
| --- | --- | --- |
| 1 · Ứng dụng theo thiết kế | 1. [#5 Code UX/UI và logo](https://github.com/nttnguyen136/yonote/issues/5) | Tạo, lưu, đọc lại ghi chú trên mobile. Giao bản code có thể chạy với logo B, Cloud, share, diagram và PWA. Có kết quả typecheck, unit, build và smoke. |
| 1 | 2. [#14 Nghiệm thu trên app](https://github.com/nttnguyen136/yonote/issues/14) | Đối chiếu đủ 17 màn ở revision đã bàn giao, ghi vấn đề và kết quả kiểm lại. Chủ sản phẩm duyệt bản chạy. |
| 2 · Kiểm tra trước merge | 3. [#7 Check trên PR](https://github.com/nttnguyen136/yonote/issues/7) | Cho xem một PR lỗi rồi xanh sau khi sửa. Ghi trạng thái required checks trên GitHub. |
| 2 | 4. [#6 Smoke mobile](https://github.com/nttnguyen136/yonote/issues/6) | Kiểm riêng tư, lưu và F5 bằng một kịch bản. CI phát hiện được lỗi ở luồng này. |
| 2 | 5. [#2 Regression và giấy phép](https://github.com/nttnguyen136/yonote/issues/2) | Kiểm lỗi ghi bằng một regression tập trung, chủ repo ghi quyết định giấy phép. |
| 3 · Bàn giao bản phát hành | 6. [#8 Preview mỗi PR](https://github.com/nttnguyen136/yonote/issues/8) | Reviewer mở đúng bản build theo commit và kiểm được UI trong phạm vi hạ tầng cho phép. |
| 3 | 7. [#9 Deploy và smoke](https://github.com/nttnguyen136/yonote/issues/9) | Truy vết từ bản deploy về commit main, ghi bằng chứng smoke của môi trường đích. |
| 3 | 8. [#10 Rollback](https://github.com/nttnguyen136/yonote/issues/10) | Diễn tập phục hồi Worker và PWA trên staging, xác nhận ứng dụng hoạt động ở revision đã chọn. |

## Bằng chứng của #5

| Phạm vi | Kết quả trên bản build local |
| --- | --- |
| Màn chọn nơi lưu và Private Notes | Chromium ở 390, 768 và 1280 px, Light/Dark. Kiểm focus trường access key, quay lại, tạo ghi chú, sửa, Preview, F5, Exit và mở lại. Không ghi nhận request tới Notes API trong luồng private. |
| Lỗi ghi trên thiết bị | Giả lập lỗi khi ghi localStorage. Kiểm nội dung tệp xuất, giữ bản nháp khi chưa ghi được cờ Exit, Retry thành công khi cho ghi lại, F5 đọc đúng nội dung. |
| Cloud và chia sẻ | Worker + D1 local. Mở bằng key thử, sửa/lưu, tạo link, đọc ở tab riêng, Escape đóng dialog, thu hồi link. Giả lập 409 khi lưu, hủy Lock giữ bản đang sửa, xác nhận lấy bản cloud. |
| Import và hết phiên | Khi ghi đè ghi chú gặp 503, tệp nhập vẫn mở. Thử lại thành công. Khi lưu gặp 401, xuất được bản nháp đúng nội dung rồi quay lại nhập key. |
| PWA và Live Diagram | Sau khi service worker cache xong, ngắt mạng rồi reload trong context mới đã làm ấm cache. Mở Private Notes, render được cả PlantUML và Mermaid. Cloud bị vô hiệu hóa khi offline. |
| Kiểm tra mã nguồn | TypeScript, 14 unit test và production build đạt. Vite cảnh báo có chunk lớn hơn 500 kB. |

Ảnh chụp bản chạy với dữ liệu thử: [Chọn nơi lưu, mobile](implementation/storage-mobile.png) · [Soạn thảo, mobile tối](implementation/editor-mobile-dark.png) · [Tablet](implementation/editor-tablet.png) · [Desktop](implementation/editor-desktop.png).

Để xem lại luồng chính, chạy `npm run dev` theo [README](../../README.md#chạy-local), chọn **Open private notes → New note**, nhập nội dung rồi mở **Preview**. Cần bản build production và đã hoàn tất cache để thử reload khi ngắt mạng. Các thao tác cài PWA qua giao diện hệ điều hành trên iOS/Android và nghiệm thu trực quan của chủ sản phẩm còn chờ #14.
