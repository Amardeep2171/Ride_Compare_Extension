// ─── RideCompare India — content_rapido.js ──────────────────────────────────
// Injected into rapido.bike pages to scrape live price data

(function () {
  function scrapeRapidoPrice() {
    const selectors = [
      '[class*="fare"]',
      '[class*="price"]',
      '[class*="amount"]',
      '[class*="cost"]'
    ];

    let priceText = null;
    for (const sel of selectors) {
      const elements = document.querySelectorAll(sel);
      for (const el of elements) {
        if (el.innerText && el.innerText.includes('₹')) {
          priceText = el.innerText;
          break;
        }
      }
      if (priceText) break;
    }

    if (priceText) {
      const match = priceText.match(/[\d,]+/);
      if (match) {
        const price = parseInt(match[0].replace(',', ''));
        chrome.runtime.sendMessage({
          type: 'PRICE_DATA',
          platform: 'rapido',
          price: price,
          raw: priceText
        });
      }
    }
  }

  setTimeout(scrapeRapidoPrice, 2000);
  setTimeout(scrapeRapidoPrice, 4000);

  const observer = new MutationObserver(() => {
    setTimeout(scrapeRapidoPrice, 500);
  });
  observer.observe(document.body, { childList: true, subtree: true });
})();
