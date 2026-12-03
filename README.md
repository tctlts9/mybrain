# MY BRAIN ACADEMY

Ứng dụng web học tập & rèn luyện trí não (Mental Math & Brain Training) xây dựng bằng **React + TypeScript + Vite + Tailwind CSS**, hỗ trợ PWA (cài đặt lên màn hình chính & dùng offline), sẵn sàng triển khai trên **Linux (Ubuntu / Nginx)** hoặc **GitHub Pages**.

---

## Yêu Cầu Hệ Thống

- **Node.js**: `>= 20.0.0` (khai báo trong `package.json` mục `"engines"`)
- **npm**: `>= 10.0.0`

---

## Cài Đặt & Chạy Thử

```bash
# 1. Cài đặt dependencies
npm install

# 2. (Tùy chọn) Tạo tệp biến môi trường cục bộ từ mẫu
cp .env.example .env.local

# 3. Chạy máy chủ phát triển (mặc định cổng 3000)
npm run dev

# 4. Kiểm tra TypeScript & đóng gói bản production (thư mục dist/)
npm run build

# 5. Xem trước bản build production
npm run preview
```

---

## Cấu Hình Ứng Dụng

Toàn bộ cấu hình mặc định của ứng dụng (tên ứng dụng, đường dẫn gốc `import.meta.env.BASE_URL`, email liên hệ mặc định, cấu hình đọc giọng nói) được tập trung tại **`src/config/app-config.ts`**. Ứng dụng không sử dụng biến `VITE_*` tùy tiện và tuyệt đối không lưu secret/private key trong mã nguồn client.

---

## Cấu Trúc Mã Nguồn Chuẩn (Linux `kebab-case`)

```text
├── public/                 # Tài nguyên tĩnh (icon PWA 192x192, 512x512, audio, 404.html)
├── src/
│   ├── assets/             # Hình ảnh & PDF được Vite đóng gói
│   ├── components/         # Component giao diện (brain-training/, mental-math/, common/, ...)
│   ├── config/             # app-config.ts, page-visibility.ts, card-visibility.ts, button-visibility.ts
│   ├── context/            # translations.tsx (đa ngôn ngữ VI/EN)
│   ├── hooks/              # use-pwa-install.ts
│   ├── types/              # Kiểu dữ liệu TypeScript
│   ├── utils/              # Hàm tiện ích âm thanh, giọng nói, tải PDF
│   ├── app.tsx             # Thành phần gốc của ứng dụng
│   ├── index.css           # Tailwind CSS v4 entry
│   └── main.tsx            # Entry point (ErrorBoundary + đăng ký PWA Service Worker)
├── index.html              # HTML gốc & thẻ meta PWA/mobile/iOS
├── package.json            # Scripts, dependencies thuần JS/TS và engines
├── tsconfig.json           # TypeScript strict + noUnusedLocals/Parameters
└── vite.config.ts          # Cấu hình Vite & vite-plugin-pwa
```

---

## Triển Khai Trên Ubuntu / Nginx (SPA)

1. Build ứng dụng:
   ```bash
   npm ci
   npm run build
   ```
2. Sao chép thư mục `dist/` lên máy chủ (ví dụ `/var/www/my-brain-academy`).
3. Cấu hình Nginx hỗ trợ điều hướng SPA bằng `try_files`:
   ```nginx
   server {
       listen 80;
       server_name example.com;
       root /var/www/my-brain-academy;
       index index.html;

       location / {
           try_files $uri $uri/ /index.html;
       }

       location ~* \.(?:js|css|png|jpg|jpeg|svg|woff2|mp3)$ {
           expires 1y;
           add_header Cache-Control "public, immutable";
       }
   }
   ```
