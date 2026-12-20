# WarmPOS Android 試用版

此版本在 Android WebView 開啟雲端 POS。首次啟動可點選「POS 網址設定」填入門市 HTTPS POS 網址。

在 POS 設定的「接單與出餐」輸入 Xprinter LAN IP 與連接埠，按測試列印。平板與出單機需能互相連線，印表機需支援 ESC/POS 點陣列印。預設以 384 點寬度輸出，適用常見 58mm 紙張，實機相容性需確認。

GitHub Actions 的 Android POS APK 工作流程會產生測試用 debug APK。也可使用 JDK 17、Android SDK 35 與 Gradle 8.9 執行 `gradle -p android-pos :app:assembleDebug`。

網頁端的 Android 列印橋接更新需先部署，App 才會使用平板的列印功能。提示音與即時接單需保持 POS 畫面執行。
