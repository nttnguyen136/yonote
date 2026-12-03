# Retro phiên làm việc YONOTE · Sprint 1–4

Phạm vi gồm khám phá repo, lập backlog, triển khai và merge Sprint 1–3, sau đó review Sprint 4. Mục tiêu là giữ lại những cách làm đã hiệu quả và chặn lỗi lặp lại ngay tại bước phát sinh.

| Giai đoạn | Điều đã quan sát | Thay đổi quy trình |
| --- | --- | --- |
| Khám phá và lập kế hoạch | Checkout, `main` của remote và một PR redesign đã merge trong lịch sử trỏ tới các mốc khác nhau. Một số tính năng trong đề bài đã có sẵn. | Ghi SHA nền đã xác minh, đối chiếu mã và issue đang có, cập nhật một backlog với tiêu chí nghiệm thu và quan hệ phụ thuộc. |
| Làm việc song song | Các Sprint có phần chuẩn bị trên nhiều worktree. Sprint 2 và 3 cùng đụng đường dẫn Preview và trạng thái workspace. Một lượt smoke test gặp cổng đã có preview khác và nhận HTML thay vì JS. | Phân công theo file hoặc module, chốt giao diện bàn giao, tách môi trường build và cổng chạy, rồi kiểm tra lại nhánh sau tích hợp. |
| Kiểm thử renderer và dependency | Production smoke test phát hiện cache `Vary: Origin` và font KaTeX bị nhúng inline. Audit giữa Sprint dẫn tới nâng KaTeX và Mermaid, cần kiểm tra lại diagram và PWA trên bản cuối. | Test offline lần đầu trên production build khi máy chủ đã dừng, quan sát request thực tế, và chạy lại luồng bị ảnh hưởng sau đổi lockfile. |
| Độ tin cậy của dữ liệu | Test hai tab và quota bắt các tình huống lưu thất bại. Review luồng async phát hiện phản hồi Cloud có thể đến sau khi chuyển sang Private Offline Mode. | Xác minh migration bằng cách đọc lại, giữ nguồn cũ, dùng revision khi lưu và kiểm tra phiên khi áp dụng kết quả async. Giữ bài kiểm tra về bản nháp và khôi phục. |
| Merge và bàn giao | Ba PR xếp chồng cần đổi base và kiểm tra lại theo thứ tự trước khi vào `main`. Phần thử nghiệm các Sprint sau vẫn ở worktree cục bộ khi có yêu cầu dừng ở Sprint 3. | Tách trạng thái viết xong, đã kiểm chứng, đang ở PR, đã merge và đã triển khai. Xác nhận head, base, CI và phạm vi dừng trước khi báo cáo. |
| Review Sprint 4 | CI xanh nhưng HTML làm mất callout và đổi ký hiệu MathML. Preview tạo cả canvas ngoài màn hình. | Đọc hoặc mở chính artifact đã xuất, so nội dung với Preview, và đo tải tổng trên ghi chú chứa nhiều thành phần cùng loại. |

Tiếp tục dùng issue có tiêu chí nghiệm thu, PR theo phạm vi liên quan, kiểm thử Chromium desktop và mobile, và báo cáo giới hạn theo workspace. [`AGENTS.md`](../../AGENTS.md) quy định cách làm việc. [`CODING_STANDARDS.md`](../../CODING_STANDARDS.md) ghi các quy tắc kỹ thuật.

Bằng chứng từ phiên làm việc nằm trong [PR Sprint 1](https://github.com/nttnguyen136/yonote/pull/35), [PR Sprint 2](https://github.com/nttnguyen136/yonote/pull/67), [PR Sprint 3](https://github.com/nttnguyen136/yonote/pull/68), và [review Sprint 4](https://github.com/nttnguyen136/yonote/pull/69#issuecomment-7382963406).
