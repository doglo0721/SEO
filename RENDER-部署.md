# 福氣｜收寶紀錄 Render 部署

本包以 ChatGPT Sites 原始碼 commit 3d7cb17d37ed1bb998cfc343b84f4a0a4fb18823 為基礎，另加 Node.js 24 的 Render 執行入口。原本的 Sites 專案仍可獨立運行。

1. 解壓縮，將專案根目錄推到新的 **私人 GitHub repository**。ZIP 內有網頁原始素材，請勿改為公開 repository。
2. 在 Render 新增 Web Service，連接該 repo，選 Node。Build Command 填 `npm run build`，Start Command 填 `npm start`。
3. 使用可掛載持久磁碟的方案，掛載路徑 `/var/data`，環境變數 `DATA_DIR=/var/data`。SQLite 同時保存小考題庫、紀錄、管理帳號與上傳圖片。請在開放使用前確認磁碟已掛載。
4. 在 Render 設定 `ADMIN_INITIAL_PASSWORD` 與 `ADMIN_SETUP_KEY` 為兩組不同的高強度值。開啟部署網址的 `/admin/login`，以 `admin` 登入，填入初始化密碼與設定金鑰，依頁面提示換密碼。這兩組值請留在 Render 的環境變數。
5. 自訂網域可設定 `PUBLIC_ORIGIN` 為完整 HTTPS 網址（例如 `https://records.example.com`），供登入請求來源驗證。內建 SEO 網址目前沿用 Sites 的網址，正式切換網域時同步更新 `editorial/build.mjs` 和 `worker/index.js`。

## 備份範圍

ZIP 包含 Git 原始碼、SQL 結構及 Git 內的圖片、影片與動畫。Sites 正式環境的 D1 資料及 R2 上傳檔沒有包含，需從原平台取得獨立匯出再轉入。新站會以內建種子資料初始化。瀏覽器本機儲存依網域隔離，新站不會繼承舊站瀏覽器中的資料。
