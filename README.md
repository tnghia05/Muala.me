<p align="center">
  <img src="./mobile/docs/cover.svg" width="100%" alt="Mualame · MIXI AI — Tìm bằng ảnh, so sánh và thử đồ cùng AI">
</p>

<p align="center">
  <a href="#mixi-ai"><b>MIXI AI</b></a> &nbsp; · &nbsp;
  <a href="#app">Ứng dụng</a> &nbsp; · &nbsp;
  <a href="#source">Mã nguồn</a> &nbsp; · &nbsp;
  <a href="#expo-go">Quét QR</a> &nbsp; · &nbsp;
  <a href="#run">Cài đặt</a> &nbsp; · &nbsp;
  <a href="./AI/README.md">Tài liệu AI</a>
</p>

**Mualame** là đồ án thương mại điện tử đa gian hàng về thời trang và làm đẹp. Trên ứng dụng **MIXI**, người mua có thể hỏi bằng tiếng Việt, tìm sản phẩm từ một bức ảnh, so sánh các mẫu rồi chọn đúng màu và kích cỡ để đặt hàng.

| Khám phá | Hỏi MIXI AI | Bàn cân AI | Phòng thử đồ A/B |
|:---:|:---:|:---:|:---:|
| ![Trang chủ và lối tắt mua sắm](mobile/docs/home.png) | ![Trò chuyện và mở sản phẩm được gợi ý](mobile/docs/chat.png) | ![So sánh hai mẫu áo sơ mi](mobile/docs/compare.png) | ![Đặt hai phương án mặc thử cạnh nhau](mobile/docs/try-on.png) |

<a id="expo-go"></a>

<h2 align="center">Mở MIXI bằng Expo Go</h2>

<p align="center">
  <a href="./mobile/docs/expo-go.png"><img src="./mobile/docs/expo-go.png" width="240" height="240" alt="Mã QR mở MIXI bằng Expo Go trên mạng nội bộ"></a>
  <br>
  <b>Expo SDK 58</b> &nbsp; · &nbsp; <code>exp://192.168.1.2:8081</code>
</p>

Kết nối điện thoại với cùng mạng nội bộ của máy chạy Expo. Trên Android, mở **Expo Go → Scan QR code**. Trên iPhone, dùng **Camera** quét mã rồi chọn mở bằng Expo Go.

Mã này hoạt động khi máy ở địa chỉ trên đang chạy Expo. Nếu bạn dùng mạng khác hoặc IP đã đổi, hãy [chạy dự án trên máy của bạn](#run) và quét mã mới trong terminal.

<a id="mixi-ai"></a>

## MIXI AI giúp người mua chọn đồ như thế nào?

> “Mình cần áo sơ mi đi làm dưới 350.000đ, thích vải đứng phom. Hai mẫu này chênh nhau bao nhiêu, khách mua rồi nói gì về size?”

Trong [ảnh Bàn cân AI](mobile/docs/compare.png), mẫu LADOS giá **259.000đ**, thấp hơn mẫu POLOMANOR **70.000đ**. MIXI AI giải thích vì sao người ưu tiên tiết kiệm có thể chọn LADOS, đồng thời chỉ ra mẫu POLOMANOR đạt **4,2 sao** với độ tin cậy **86%**. Từ đó, người mua có thể xem các cỡ còn hàng và thử cả hai mẫu trên cùng một ảnh.

| Tính năng | Người mua có thể làm gì? | Cách hoạt động |
|---|---|---|
| **MIXI AI** | Nêu nhu cầu, hỏi tiếp về một mẫu vừa xem và mở thẻ sản phẩm trong chat. | [Trợ lý mua sắm](AI/src/harness/orchestrator.py) tra cứu danh mục, giá, biến thể còn hàng và chính sách shop. App nhận tiến trình và câu trả lời qua SSE. |
| **Tìm bằng ảnh** | Chụp một món đồ hoặc chọn ảnh trong máy để tìm mẫu tương tự. | [YOLOv8n và CLIP](AI/src/visual_search/service.py) xác định vùng sản phẩm rồi đối chiếu đặc trưng hình ảnh với danh mục. |
| **Bàn cân AI** | Đặt các lựa chọn cạnh nhau, xem chênh lệch giá và đọc tóm tắt trước khi chọn. | [Dịch vụ so sánh](AI/src/harness/compare_service.py) tổng hợp dữ liệu của các sản phẩm đã chọn. |
| **Đọc nhanh đánh giá** | Xem điểm khách khen, điểm cần cân nhắc và lọc nhận xét theo chủ đề. | [BamiBERT](AI/src/model_absa/) phân tích cảm xúc theo từng khía cạnh. [Review Trust](AI/src/review_trust/) giảm trọng số nhận xét có dấu hiệu bất thường. |
| **Phòng thử đồ A/B** | Dùng cùng một ảnh để xem hai cách phối đồ cạnh nhau. | [Dịch vụ thử đồ](AI/src/harness/tryon_service.py) tạo ảnh tham khảo. Khi chọn size, hãy đối chiếu thêm bảng số đo của shop. |

**Phía người bán** có [Seller Sidekick](AI/src/seller_ai/) để xem biến thể sắp hết hàng, tìm điểm cần sửa trong tin đăng, ưu tiên phản hồi đánh giá và soạn nháp câu trả lời. Repo này chứa dịch vụ AI và API cho shop. Giao diện người bán và quản trị viên nằm ở dự án web.

[Đọc sâu hơn về mô hình, dữ liệu mẫu và cách chạy AI →](AI/README.md)

<a id="app"></a>

## Từ giỏ hàng đến lúc nhận hàng

- **Khám phá** · Duyệt danh mục, ghé gian hàng, xem Flash Sale, lưu sản phẩm và voucher.
- **Thanh toán** · Chọn biến thể, địa chỉ và phương thức vận chuyển. Giỏ hàng được tách theo shop để tính phí và áp mã giảm giá của shop cùng voucher sàn.
- **Đơn mua** · Đặt COD hoặc mở QR SePay Sandbox. Khi quay lại app, người mua xem trạng thái do backend xác nhận. Việc quay về từ trang QR tự nó chưa xác nhận đã thanh toán.
- **Sau mua** · Theo dõi đơn, xác nhận đã nhận hàng, mua lại và viết đánh giá khi đủ điều kiện.

<a id="source"></a>

## Ba phần của dự án

| Thư mục | Công nghệ | Trách nhiệm |
|---|---|---|
| [**mobile/**](mobile/) | TypeScript · React Native · Expo Router · TanStack Query | Ứng dụng người mua, lưu phiên bằng SecureStore, chọn ảnh, trò chuyện và mua hàng. |
| [**backend/**](backend/) | NestJS · Mongoose · MongoDB | Tài khoản, danh mục, giá, tồn kho, vận chuyển, voucher, đơn hàng và thông báo thanh toán. |
| [**AI/**](AI/) | Python · FastAPI · PyTorch · Transformers | Tư vấn, tìm bằng ảnh, phân tích đánh giá, thử đồ, công cụ cho shop và [mã huấn luyện](AI/training/). |

Backend quyết định giá cuối cùng, tồn kho và quyền đánh giá. AI đưa ra gợi ý để người mua cân nhắc. Ảnh trong README chụp trên ứng dụng với danh mục đầy đủ. Cấu hình mẫu bên dưới dùng một danh mục nhỏ và câu trả lời mô phỏng.

<a id="run"></a>

## Chạy trên điện thoại với Expo Go

Dùng **Node.js 24.3+**, npm, **Python 3.12** và Expo Go tương thích **Expo SDK 58**. Các lệnh bên dưới dùng PowerShell. Máy tính và điện thoại cần kết nối cùng mạng Wi-Fi.

```powershell
git clone https://github.com/tnghia05/Mualame.git
cd Mualame
Copy-Item .env.example .env
Copy-Item mobile/.env.example mobile/.env
```

Mở ba cửa sổ terminal tại thư mục `Mualame`. Có thể bắt đầu với **backend và mobile** để xem danh mục trước khi cài thư viện AI.

### 1. API của sàn

```powershell
cd backend
npm ci
npm run start:dev
```

Mở [danh mục mẫu](http://localhost:3000/api/v1/catalog/products). Với `ENABLE_DB=false`, dữ liệu được lưu trong bộ nhớ và sẽ đặt lại khi khởi động lại backend.

### 2. Dịch vụ AI

```powershell
cd AI
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\.venv\Scripts\python.exe -m uvicorn src.main:app --host 0.0.0.0 --port 8000
```

Kiểm tra [trạng thái AI](http://localhost:8000/health) và [Swagger](http://localhost:8000/docs). Thử hỏi **“Có áo thun dưới 200k không?”** trong chế độ mẫu. Tìm kiếm thị giác, phân tích bằng trọng số BamiBERT và tạo ảnh cần thêm [cấu hình AI](AI/README.md).

### 3. Ứng dụng người mua

Trong `mobile/.env`, thay `192.168.1.10` ở **cả hai dòng** bằng địa chỉ IPv4 của máy tính trên Wi-Fi. Chạy `ipconfig` để xem địa chỉ. Trên điện thoại, `localhost` trỏ về chính điện thoại.

```powershell
cd mobile
npm ci
npm run start:go
```

Quét mã QR trong terminal bằng Expo Go. Nếu đổi địa chỉ API, hãy khởi động lại Expo.

> [!IMPORTANT]
> Khi thiếu cấu hình API, app có thể kết nối máy chủ Muala đang hoạt động. Kiểm tra `mobile/.env` trước khi đặt đơn. Đơn SePay Sandbox trên hệ thống dùng chung vẫn có thể trừ tồn kho, dùng lượt voucher và chuyển sang luồng xử lý của shop.

<details>
<summary><b>Thanh toán và cấu hình riêng</b></summary>

Dùng COD để thử quy trình đặt hàng cục bộ. SePay Sandbox mặc định tắt. Để thử QR, cấu hình các biến `SEPAY_SANDBOX_*` trong [mẫu cấu hình](.env.example), đăng ký URL nhận IPN mà SePay truy cập được và chuẩn bị trang quay về app. Giao diện web cho bước quay về nằm ngoài repo này.

Chỉ lưu thông tin riêng ở phía máy chủ. Các biến `EXPO_PUBLIC_*` đi vào ứng dụng và có thể được người dùng đọc.

</details>

<details>
<summary><b>Kiểm tra sau khi cài đặt</b></summary>

Chạy lệnh trong từng thư mục tương ứng.

| Thư mục | Lệnh |
|---|---|
| `mobile` | `npm run typecheck`, `npm run test:chat`, `npm run test:ai`, `npm run test:purchase` |
| `backend` | `npm run build`, `npm run test:e2e -- --runInBand` |
| `AI` | `.\.venv\Scripts\python.exe -m pytest -q tests -k "not test_absa_model_inventory and not test_semantic_duplicate_seeding"` |

Bộ kiểm thử backend mặc định chạy với dữ liệu mẫu. Các kịch bản ghi vào MongoDB cần cơ sở dữ liệu kiểm thử riêng. Ví dụ, để chạy vòng đời đánh giá trong [DAC-19](backend/test/us6-reviews-trustscore.e2e-spec.ts), đặt `DAC19_DB_TEST=true` và `MONGODB_URI` trỏ tới cơ sở dữ liệu đã nạp dữ liệu mẫu, có tên dạng `dac19_1234abcd`. Tránh dùng cơ sở dữ liệu của sàn đang hoạt động.

Xem [cách kiểm tra AI khi chưa có trọng số](AI/README.md#tests).

</details>
