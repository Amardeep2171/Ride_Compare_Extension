// ─── RideCompare India — content_ola.js ─────────────────────────────────────
// Injected into olacabs.com pages to scrape live price data

(function () {
  function scrapeOlaPrice() {
    const selectors = [
      '[class*="fare"]',
      '[class*="price"]',
      '[class*="amount"]',
      '.booking-fare'
    ];

    let priceText = null;
    for (const sel of selectors) {
      const el = document.querySelector(sel);
      if (el && el.innerText.includes('₹')) {
        priceText = el.innerText;
        break;
      }
    }

    if (priceText) {
      const match = priceText.match(/[\d,]+/);
      if (match) {
        const price = parseInt(match[0].replace(',', ''));
        chrome.runtime.sendMessage({
          type: 'PRICE_DATA',
          platform: 'ola',
          price: price,
          raw: priceText
        });
      }
    }
  }

  setTimeout(scrapeOlaPrice, 2000);
  setTimeout(scrapeOlaPrice, 4000);

  const observer = new MutationObserver(() => {
    setTimeout(scrapeOlaPrice, 500);
  });
  observer.observe(document.body, { childList: true, subtree: true });
})();
