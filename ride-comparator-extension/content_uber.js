// ─── RideCompare India — content_uber.js ────────────────────────────────────
// Injected into uber.com pages to scrape live price data

(function () {
  function scrapUberPrice() {
    // Uber Web selectors (update if Uber changes their DOM)
    const selectors = [
      '[data-testid="fare-estimate"]',
      '.fare-estimate',
      '[class*="FareDisplay"]',
      '[class*="price"]'
    ];

    let priceText = null;
    for (const sel of selectors) {
      const el = document.querySelector(sel);
      if (el) {
        priceText = el.innerText;
        break;
      }
    }

    if (priceText) {
      // Extract number from text like "₹145 - ₹180"
      const match = priceText.match(/[\d,]+/);
      if (match) {
        const price = parseInt(match[0].replace(',', ''));
        chrome.runtime.sendMessage({
          type: 'PRICE_DATA',
          platform: 'uber',
          price: price,
          raw: priceText
        });
      }
    }
  }

  // Run on page load and after dynamic content loads
  setTimeout(scrapUberPrice, 2000);
  setTimeout(scrapUberPrice, 4000);

  // Also observe DOM changes for single-page app navigation
  const observer = new MutationObserver(() => {
    setTimeout(scrapUberPrice, 500);
  });

  observer.observe(document.body, { childList: true, subtree: true });
})();
