# 🛵 RideCompare India — Chrome Extension

Compare Uber, Ola, Rapido & Namma Yatri prices side by side. Book the cheapest ride instantly.

---

## 📁 File Structure

```
ride-comparator-extension/
├── manifest.json        ← Extension config (required by Chrome)
├── popup.html           ← UI shown when you click extension icon
├── popup.js             ← Price comparison logic & rendering
├── background.js        ← Background service worker
├── content_uber.js      ← Scrapes price from Uber website
├── content_ola.js       ← Scrapes price from Ola website
├── content_rapido.js    ← Scrapes price from Rapido website
├── icons/               ← Extension icons (add your own PNG files)
│   ├── icon16.png
│   ├── icon48.png
│   └── icon128.png
└── README.md
```

---

## 🚀 How to Install in Chrome (Developer Mode)

1. Download/unzip this folder on your computer
2. Open Chrome browser
3. Go to: `chrome://extensions/`
4. Turn ON **Developer mode** (top right toggle)
5. Click **"Load unpacked"**
6. Select this folder (`ride-comparator-extension`)
7. Done! You'll see the extension icon in your toolbar

---

## 🎯 How to Use

1. Click the RideCompare icon in Chrome toolbar
2. Enter **Pickup** location
3. Enter **Drop** location
4. Select ride type: Car / Bike / Auto
5. Click **"Compare All Prices"**
6. See all 4 platforms side by side
7. Click **"Book →"** on your preferred platform

---

## ⚙️ How Prices Work (Current Version)

Currently uses **smart mock prices** based on:
- Distance estimation from location text
- Each platform's real base fare + per km rates
- Random surge simulation (25% chance)

**To get real prices:** The content scripts (content_uber.js etc.) are already 
set up to scrape live prices when user visits those websites. Future versions
will auto-open tabs and collect real prices.

---

## 🔮 Future Upgrades

- [ ] Auto-open 4 tabs, collect real prices
- [ ] Google Maps Distance Matrix API integration
- [ ] Price history graph
- [ ] Surge alert notifications
- [ ] Android app (React Native)
- [ ] Save favourite routes

---

## 📝 Icons Needed

Add these PNG files to the `icons/` folder:
- `icon16.png` — 16x16 pixels
- `icon48.png` — 48x48 pixels  
- `icon128.png` — 128x128 pixels

You can create these at: https://www.canva.com or use any image editor.

---

## 💡 Built by Amardeep | RideCompare India v1.0
