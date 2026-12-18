# 福氣｜收寶紀錄
將 ZIP 解壓縮，將內容上傳至 GitHub。Render 選 Web Service、Node.js 24。Build Command 填 npm run build，Start Command 填 npm start。
若使用 Render 持久磁碟，掛載到 /var/data，設定 DATA_DIR=/var/data。未掛載時，重新部署可能清除 SQLite 紀錄和上傳檔案。
在 Render 設定 ADMIN_INITIAL_PASSWORD 與 ADMIN_SETUP_KEY 為兩組不同的強密碼，開啟 /admin/login 以 admin 初始化。自訂域名可設定 PUBLIC_ORIGIN 為完整 HTTPS 來源。
本包包含 Git 原始碼、素材與資料庫結構。Sites 正式 D1 紀錄和 R2 上傳檔案需另外匯出。
