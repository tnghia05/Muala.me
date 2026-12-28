[← Mualame](../README.md) &nbsp; / &nbsp; **MIXI AI**

# Từ câu hỏi của người mua đến sản phẩm trong giỏ

Người mua hỏi *“Có áo thun dưới 200k không?”*. Trợ lý tra danh mục, lọc theo ngân sách và trả thẻ sản phẩm. Khi khách hỏi tiếp *“Màu trắng có size M không?”*, ứng dụng có thể gửi lại mã phiên và mã sản phẩm để giữ ngữ cảnh.

## Thử một câu hỏi ngay trên máy

Khởi động [dịch vụ FastAPI](../README.md#run) với cấu hình mẫu ở thư mục gốc. Trong [Swagger](http://localhost:8000/docs), chọn **POST** `/api/v1/ai/harness/chat`, bấm **Try it out** và gửi nội dung sau.

```json
{
  "message": "Có áo thun dưới 200k không?",
  "contextScope": "PLATFORM_WIDE",
  "role": "BUYER",
  "sessionId": "readme-demo"
}
```

Danh mục mẫu có **Áo Thun Cotton Compact Form Rộng** giá **199.000đ**. Xem `reply` để đọc câu trả lời, `recommendedProducts` để lấy các thẻ sản phẩm và `llmUsed` để biết dịch vụ có gọi mô hình ngôn ngữ hay không.

### Ba quyết định phía sau câu trả lời

1. **Hiểu nhu cầu.** [Bộ phân tích câu hỏi](src/harness/query_understanding.py) và [công cụ tra cứu](src/harness/tools_rag.py) xử lý từ khóa, mức giá và phạm vi gian hàng. “Dưới 200k” loại sản phẩm giá đúng 200.000đ. “Tối đa 200k” vẫn cho phép mức giá đó.
2. **Trình bày bằng chứng.** [Bàn cân AI](src/harness/compare_service.py) đặt các lựa chọn cạnh nhau. Với câu “Chất vải mềm mát nhưng giao hàng hơi chậm”, [bộ phân tích khía cạnh](src/model_absa/service.py) có thể ghi nhận phản hồi tích cực về vải và tiêu cực về vận chuyển trong cùng một đánh giá.
3. **Hỗ trợ quyết định.** [Bộ tổng hợp đánh giá](src/review_trust/summarizer.py) giúp đọc nhanh trải nghiệm của khách. [Phòng thử đồ](src/harness/tryon_service.py) minh họa cách phối. Khi thêm giỏ và đặt hàng, ứng dụng kiểm tra lại thông tin biến thể qua API của sàn.

## Bản đồ API

Các đường dẫn dưới đây dùng chung tiền tố `/api/v1/ai`. [Tài liệu tương tác](http://localhost:8000/docs) hiển thị cấu trúc dữ liệu đầu vào và đầu ra.

| Nhu cầu | Điểm vào | Mã xử lý |
|---|---|---|
| Hiển thị tiến trình trả lời trong chat | `POST /harness/chat/stream` | [Luồng sự kiện SSE](src/harness/router.py) |
| Tư vấn từ ảnh | `POST /harness/visual-chat` · `POST /visual/crop-embed` | [Khoanh vùng món đồ và tạo vector ảnh](src/visual_search/service.py) |
| So sánh và mặc thử | `POST /harness/compare-summary` · `POST /harness/try-on` | [So sánh](src/harness/compare_service.py) · [Thử đồ](src/harness/tryon_service.py) |
| Đọc phản hồi tiếng Việt | `POST /absa/analyze` · `GET /absa/models` | [BamiBERT cho thời trang, son và chăm sóc da](src/model_absa/) |
| Ước tính độ tin cậy | `POST /reviews/evaluate` · `POST /reviews/summarize` | [Review Trust](src/review_trust/service.py) |
| Xem nhanh tình hình shop | `GET /seller/pulse` · `POST /seller/chat` | [Seller Sidekick](src/seller_ai/service.py) |

**Cách đọc độ tin cậy.** Hệ thống kết hợp các tín hiệu như nội dung lặp, sự nhất quán giữa điểm sao với nhận xét và dữ liệu hành vi khi có. Điểm này dùng để cân nhắc trọng số. Một nhận xét bị gắn cờ vẫn có thể là trải nghiệm thật.

## Chọn cấu hình

Sao chép [mẫu cấu hình](../.env.example) thành `.env` ở gốc repo. Khởi động lại dịch vụ sau khi đổi giá trị.

| Mục đích | Thiết lập |
|---|---|
| Xem phản hồi mẫu | `HARNESS_OFFLINE=true`, `HARNESS_LLM_MODE=mock`, `ENABLE_DB=false`. Dịch vụ dùng [danh mục mẫu](src/harness/tools_rag.py). |
| Đọc danh mục MongoDB | Đặt `ENABLE_DB=true`, `HARNESS_OFFLINE=false` và `MONGODB_URI` có tên cơ sở dữ liệu. Dùng chung cơ sở dữ liệu với backend. |
| Sinh câu trả lời | Đặt `HARNESS_LLM_MODE=auto` và cấu hình Gemini hoặc Vertex AI ở máy chủ. Chọn mô hình mà tài khoản có quyền sử dụng qua `GEMINI_MODEL`. |
| Tạo ảnh mặc thử | Cần dịch vụ sinh ảnh khả dụng và `GEMINI_IMAGE_MODEL` tương thích. Chỉ gửi ảnh khi có quyền sử dụng. Có thể phát sinh phí từ nhà cung cấp. |
| Phân tích bằng BamiBERT | Đặt checkpoint trong `AI/models/skincare_v3_all080_epoch003/` hoặc trỏ `ABSA_CKPT_DIR` tới thư mục có `config.json`, `classifier.pt`, `encoder/` và `tokenizer/tokenizer.json`. Kiểm tra `checkpointAvailable` tại [danh sách mô hình](http://localhost:8000/api/v1/ai/absa/models). |
| Tìm kiếm thị giác | Cấu hình `YOLO_WEIGHTS_PATH`, `CLIP_MODEL_ID` và vector ảnh tương ứng trong danh mục. Mặc định dùng YOLOv8n và CLIP ViT-B/32. Lần đầu chạy có thể cần tải trọng số. |

Cờ `HARNESS_OFFLINE` điều khiển nguồn dữ liệu danh mục. Các tính năng dùng mô hình ảnh hoặc nhà cung cấp bên ngoài có cấu hình riêng. Không đưa thông tin truy cập dịch vụ vào ứng dụng di động.

<a id="tests"></a>

## Kiểm thử và huấn luyện

Trong thư mục `AI`, sau khi cài [các thư viện](requirements.txt), dùng PowerShell để chạy thử với danh mục mẫu.

```powershell
$env:HARNESS_OFFLINE = "true"
$env:HARNESS_LLM_MODE = "mock"
.\.venv\Scripts\python.exe -m pytest -q tests -k "not test_absa_model_inventory and not test_semantic_duplicate_seeding"
```

Khi đã đặt trọng số BamiBERT, chạy lại với `-m pytest -q tests` để kiểm tra cả [thông tin mô hình](tests/test_absa_endpoint.py) và [phát hiện đánh giá trùng nghĩa bằng vector 768 chiều](tests/test_review_trust.py). Hai bài này cần trọng số thật.

| Mã huấn luyện | Nội dung |
|---|---|
| [Chuẩn bị dữ liệu](training/ai/combined_data.py) | Hợp nhất các nguồn và ánh xạ nhãn cảm xúc theo khía cạnh. |
| [Huấn luyện](training/ai/train_absa.py) | Huấn luyện bộ phân loại và lưu checkpoint. |
| [Hiệu chỉnh](training/ai/logit_calibration.py) | Điều chỉnh dự đoán theo từng khía cạnh. |
| [Notebook 19–21](training/notebooks/train_only/) | Quy trình huấn luyện, xuất biểu đồ và trình bày kết quả. |

Cài thêm `training/requirements.txt` nếu cần huấn luyện. Chạy kiểm thử từ thư mục `AI/training` bằng `..\.venv\Scripts\python.exe -m pytest -q tests`. Bài kiểm tra tính toàn vẹn của dữ liệu cần hai bộ dữ liệu v2, v3 và gói Colab tương ứng. Repo chỉ lưu mã và notebook đã xóa đầu ra. Tập dữ liệu, trọng số và gói huấn luyện được quản lý riêng.
