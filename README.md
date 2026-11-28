# 🐱 喵食口袋

截圖就能收藏的貓咪美食口袋名單。看到 IG／廣告上的好店 → 截圖上傳 → AI 讀出店名、地址、分類 → 存進口袋。
靠近口袋名單（預設方圓 2 公里）時，會提醒你「現在離這家口袋名單很近，可以進去吃」。

**線上版：https://summerpomelo-alina.github.io/meow-food/**
（iPhone 用 Safari 開啟 → 分享 → 加入主畫面）

### 之後要更新 App

改完檔案後，更新版本號：

- `sw.js` 第一行的 `meowfood-v11` 數字加 1
- `app.js` 的 `APP_VERSION`、`index.html` 裡的 `?v=1.9` 和設定頁底部的版本號，改成新版本

然後：

```powershell
git add -A
git commit -m "說明這次改了什麼"
git push
```

約 1 分鐘後網站就會更新。手機上的 App 每次切回來都會檢查新版，裝好後會自動重新載入，並跳出「已更新到新版」。

## 功能

| 功能 | 說明 |
|---|---|
| 📸 截圖解析 | 上傳截圖，由 Claude 讀出店名、分店、地址、分類、招牌品項（截圖只用來解析，不會存下來） |
| 🖼 封面照片 | 新增店家時就能放幾張想吃的照片（之後也能在詳情裡加），店家詳情最上方全幅顯示、可左右滑；點開看整張照片；「調整・刪除」可上下拖曳決定顯示的位置或刪除照片 |
| 🐾 想吃分數 | 去之前用 1–5 顆貓掌打分數 |
| 🍽 想吃 Top 3 | 先寫好前三名品項；到店可勾選，或開「點餐小抄」給店員看 |
| 😻 拜訪評分 | 去過之後評整體感覺（1–5）、寫心得，並上傳照片當美食回憶 |
| 🏷 分類標籤 | 早午餐、咖啡廳、甜點、西式、日式…，也能自訂；每個分類都有一張插畫當縮圖；一家店可以標多個分類（例如咖啡廳＋早午餐），篩選時類型也可複選 |
| 📍 縣市篩選 | 依地址自動歸到縣市，可和類型篩選一起用 |
| 🗺 地圖 | 用 OpenStreetMap 顯示所有店家與你的位置 |
| 🔔 靠近提醒 | GPS 進到提醒範圍內就跳通知（同一家 6 小時內只提醒一次） |
| 🐈 四貓主題 | 家裡四隻貓各有一套配色，點頭像就切換；名字可在設定裡改 |
| 💾 備份 | 匯出／匯入 JSON（包含回憶照片） |

## 檔案

```
index.html             主頁面
style.css              莫蘭迪奶茶色、文青風樣式與四貓主題配色
app.js                 所有功能邏輯
sw.js                  Service Worker（離線快取、通知點擊）
manifest.webmanifest   加到主畫面用的設定
assets/cats/           四隻貓的頭像、全身、貓掌（從 cats/ 原圖裁切縮小）
icons/                 App 圖示（四隻貓頭像拼成）
cats/                  原始插畫（App 不直接使用，可不上傳）
```

更換貓咪插畫：把新圖放進 `assets/cats/`，檔名維持 `c1-head.jpg`、`c1-body.jpg`、`c1-paw.jpg`（c1～c4）。

不需要任何建置工具，直接把整個資料夾放上網就能用。

## 本機試用

在這個資料夾開 PowerShell：

```powershell
python -m http.server 8080
```

然後用瀏覽器開 http://localhost:8080 。（定位和通知需要 `localhost` 或 `https`，直接雙擊 html 檔部分功能會失效。）

## 發布到 GitHub Pages（讓手機可以加到主畫面）

1. 到 https://github.com/signup 註冊帳號。
2. 右上角 **＋ → New repository**，名稱例如 `meow-food`，選 **Public**，按 **Create repository**。
3. 在新 repository 頁面點 **uploading an existing file**，把這個資料夾裡的所有檔案（包含 `icons` 資料夾）拖進去，按 **Commit changes**。
4. 進 **Settings → Pages**，Source 選 **Deploy from a branch**，Branch 選 `main`、資料夾 `/ (root)`，按 **Save**。
5. 等 1–2 分鐘，網址會是 `https://你的帳號.github.io/meow-food/`。

### 加到手機主畫面

- **iPhone（Safari）**：開網址 → 分享按鈕 → **加入主畫面**。要收到系統通知，必須從主畫面圖示開啟，再到 ⚙️ 設定按「開啟通知權限」（iOS 16.4 以上）。
- **Android（Chrome）**：開網址 → 右上選單 → **加到主畫面／安裝應用程式**。

## 設定 AI 截圖解析

1. 到 https://console.anthropic.com 註冊並建立 API Key。
2. 在 App 右上角 ⚙️ 貼上 Key，選模型後儲存。
   - Opus 5.5：最準（預設）
   - Sonnet 5.5：平衡
   - Haiku 5.5：最便宜
3. Key 只存在你這支手機的瀏覽器裡。

> ⚠️ 這個做法適合**自己使用**。如果要給別人用或上架，Key 不能放在前端，需要改成自己的後端伺服器代為呼叫 Claude（見下方「上架前要做的事」）。

## 目前網頁版的限制

- **背景定位**：網頁無法在 App 完全關閉時追蹤位置。App 開著、或剛切到背景時會持續檢查；切回 App 時也會馬上檢查一次。真正的「關閉也能提醒」需要原生 App 的地理圍欄（Geofencing）。
- **地址找座標**：使用免費的 OpenStreetMap Nominatim，台灣門牌有時找不到，會退而找路段或店名；找不到時可在店家詳情按「手動點位置」在地圖上點選。
- **資料只存在這支裝置**：清除瀏覽器資料會消失，換手機前請匯出備份。

## 上架 App Store 前要做的事（之後的方向）

1. **後端 API 代理**：把 Claude 呼叫移到自己的伺服器（例如 Cloudflare Workers、Vercel），Key 放伺服器，並加上使用次數限制。
2. **帳號與雲端同步**：讓使用者換手機資料還在（例如 Supabase、Firebase）。
3. **原生包裝**：用 Capacitor 把這個網頁包成 iOS／Android App，就能用原生的地理圍欄與推播通知。
4. **地圖與地址服務**：商用量大時改用 Google Maps / Apple MapKit 的地點搜尋，定位更準。
5. **Apple 開發者帳號**（每年 US$99）、隱私權政策頁面、App 截圖與說明。
6. **收費模式**：例如免費版限制每月 AI 解析次數，訂閱解鎖無限次與雲端同步。
