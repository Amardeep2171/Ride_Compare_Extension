// ─── RideCompare India — popup.js (Real Distance Version) ───────────────────
//
// HOW REAL DISTANCE WORKS:
// 1. User types location → Google Places Autocomplete API suggests addresses
// 2. User picks a suggestion → we store the place_id
// 3. On Compare → Google Distance Matrix API gives real km + travel time
// 4. Prices calculated on real distance
//
// SETUP: Add your Google Maps API key in the CONFIG section below.
// Get free key at: https://console.cloud.google.com
// Enable: Places API + Distance Matrix API
// ─────────────────────────────────────────────────────────────────────────────

// ── CONFIG — ADD YOUR API KEY HERE ───────────────────────────────────────────
var CONFIG = {
  GOOGLE_API_KEY: 'YOUR_GOOGLE_API_KEY_HERE',  // <-- Replace this
  CACHE_TTL: 120000,   // 2 minutes cache
  DEBOUNCE_MS: 400     // wait 400ms after typing before calling API
};

// ── Platform Data ─────────────────────────────────────────────────────────────
var PLATFORMS = {
  uber: {
    name: 'Uber',
    logoClass: 'uber-logo',
    logoText: 'UBER',
    baseFare: { car: 50, bike: 25, auto: 30 },
    perKm:    { car: 14, bike: 8,  auto: 11 },
    waitTime: { car: [3,8], bike: [2,5], auto: [4,10] }
  },
  ola: {
    name: 'Ola',
    logoClass: 'ola-logo',
    logoText: 'OLA',
    baseFare: { car: 45, bike: 20, auto: 28 },
    perKm:    { car: 13, bike: 7,  auto: 10 },
    waitTime: { car: [4,9], bike: [2,6], auto: [3,8] }
  },
  rapido: {
    name: 'Rapido',
    logoClass: 'rapido-logo',
    logoText: 'R',
    baseFare: { car: 55, bike: 15, auto: 25 },
    perKm:    { car: 15, bike: 6,  auto: 9  },
    waitTime: { car: [5,12], bike: [1,4], auto: [2,6] }
  },
  namma: {
    name: 'Namma Yatri',
    logoClass: 'namma-logo',
    logoText: 'NY',
    baseFare: { car: 40, bike: 18, auto: 22 },
    perKm:    { car: 12, bike: 7,  auto: 9  },
    waitTime: { car: [5,15], bike: [3,7], auto: [2,7] }
  }
};

// ── State ─────────────────────────────────────────────────────────────────────
var currentType = 'car';
var sortAsc = true;
var lastResults = [];
var realDistanceKm = null;   // set after Google API call
var realDurationMin = null;
var fromPlaceId = null;      // Google place_id for pickup
var toPlaceId = null;        // Google place_id for drop
var debounceTimer = null;
var hasApiKey = CONFIG.GOOGLE_API_KEY !== 'YOUR_GOOGLE_API_KEY_HERE';

// ── Helpers ───────────────────────────────────────────────────────────────────
function rand(min, max) {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

function calcPrice(platformKey, type, distanceKm) {
  var p = PLATFORMS[platformKey];
  // Small random variation per platform (±5%) for realism
  var variation = 0.95 + Math.random() * 0.10;
  var surge = Math.random() < 0.25;
  var multiplier = surge ? parseFloat((1.2 + Math.random() * 0.6).toFixed(1)) : 1;
  var raw = Math.round((p.baseFare[type] + p.perKm[type] * distanceKm) * multiplier * variation);
  var wait = rand(p.waitTime[type][0], p.waitTime[type][1]);
  return { price: raw, surge: surge, multiplier: multiplier, wait: wait };
}

function buildBookingUrl(platformKey, from, to) {
  var enc = encodeURIComponent;
  var urls = {
    uber:   'https://m.uber.com/ul/?action=setPickup&pickup[formatted_address]=' + enc(from) + '&dropoff[formatted_address]=' + enc(to),
    ola:    'https://book.olacabs.com/?serviceType=p2p&pickup_name=' + enc(from) + '&drop_name=' + enc(to),
    rapido: 'https://www.rapido.bike/',
    namma:  'https://nammayatri.in/'
  };
  return urls[platformKey] || '#';
}

function getRideLabel(type, key) {
  var labels = {
    car:  { uber:'UberGo',    ola:'Ola Mini',  rapido:'Rapido Cab',  namma:'Yatri Car'  },
    bike: { uber:'UberMoto',  ola:'Ola Bike',  rapido:'Rapido Bike', namma:'Yatri Bike' },
    auto: { uber:'Uber Auto', ola:'Ola Auto',  rapido:'Rapido Auto', namma:'Yatri Auto' }
  };
  return (labels[type] && labels[type][key]) ? labels[type][key] : type;
}

// ── Google Places Autocomplete ────────────────────────────────────────────────
function fetchSuggestions(query, boxEl, onSelect) {
  if (!hasApiKey || query.length < 3) {
    boxEl.style.display = 'none';
    return;
  }

  // Google Places Autocomplete API — biased to India
  var url = 'https://maps.googleapis.com/maps/api/place/autocomplete/json' +
    '?input=' + encodeURIComponent(query) +
    '&components=country:in' +
    '&key=' + CONFIG.GOOGLE_API_KEY;

  fetch(url)
    .then(function(r) { return r.json(); })
    .then(function(data) {
      if (!data.predictions || data.predictions.length === 0) {
        boxEl.style.display = 'none';
        return;
      }
      boxEl.innerHTML = '';
      data.predictions.slice(0, 5).forEach(function(p) {
        var item = document.createElement('div');
        item.className = 'suggestion-item';
        item.innerHTML =
          '<div class="suggestion-main">' + p.structured_formatting.main_text + '</div>' +
          '<div class="suggestion-sub">' + (p.structured_formatting.secondary_text || '') + '</div>';
        item.addEventListener('click', function() {
          onSelect(p.description, p.place_id);
          boxEl.style.display = 'none';
        });
        boxEl.appendChild(item);
      });
      boxEl.style.display = 'block';
    })
    .catch(function() {
      boxEl.style.display = 'none';
    });
}

// ── Google Distance Matrix ────────────────────────────────────────────────────
function fetchRealDistance(fromText, toText, callback) {
  if (!hasApiKey) {
    // No API key — use smart fallback estimate
    var fallback = estimateDistanceFallback(fromText, toText);
    callback(fallback.km, fallback.min, false);
    return;
  }

  setLoadingText('Getting real distance...');

  // Use place_ids if available, else text
  var origin      = fromPlaceId ? 'place_id:' + fromPlaceId : encodeURIComponent(fromText);
  var destination = toPlaceId   ? 'place_id:' + toPlaceId   : encodeURIComponent(toText);

  var url = 'https://maps.googleapis.com/maps/api/distancematrix/json' +
    '?origins=' + origin +
    '&destinations=' + destination +
    '&mode=driving' +
    '&region=in' +
    '&key=' + CONFIG.GOOGLE_API_KEY;

  fetch(url)
    .then(function(r) { return r.json(); })
    .then(function(data) {
      var el = data.rows[0].elements[0];
      if (el.status === 'OK') {
        var km  = parseFloat((el.distance.value / 1000).toFixed(1));
        var min = Math.round(el.duration.value / 60);
        callback(km, min, true);
      } else {
        // API returned error — fallback
        var fb = estimateDistanceFallback(fromText, toText);
        callback(fb.km, fb.min, false);
      }
    })
    .catch(function() {
      var fb = estimateDistanceFallback(fromText, toText);
      callback(fb.km, fb.min, false);
    });
}

// ── Smart Fallback Distance (no API key) ─────────────────────────────────────
// Uses character-based heuristic + India city average distances
function estimateDistanceFallback(from, to) {
  var fromLower = from.toLowerCase();
  var toLower   = to.toLowerCase();

  // Known Indian city-pair distances (km)
  var cityPairs = [
    [['airport','terminal'], ['city','centre','center','station'], 25, 45],
    [['airport','terminal'], ['hotel','mall','market'],            18, 35],
    [['station','railway'],  ['market','mall','city'],             8,  20],
    [['station','railway'],  ['airport','terminal'],               22, 40],
  ];

  for (var i = 0; i < cityPairs.length; i++) {
    var pair = cityPairs[i];
    var matchFrom = pair[0].some(function(k) { return fromLower.indexOf(k) > -1; });
    var matchTo   = pair[1].some(function(k) { return toLower.indexOf(k) > -1; });
    var matchRev  = pair[1].some(function(k) { return fromLower.indexOf(k) > -1; }) &&
                    pair[0].some(function(k) { return toLower.indexOf(k) > -1; });
    if (matchFrom && matchTo || matchRev) {
      var km  = rand(pair[2], pair[3]);
      var min = Math.round(km * 3.5); // avg 17 km/h in city traffic
      return { km: km, min: min };
    }
  }

  // Generic fallback: 4–20 km based on text difference
  var seed = Math.abs(from.length - to.length) + (from.charCodeAt(0) || 0) % 10;
  var km   = Math.max(3, (seed % 18) + rand(3, 8));
  var min  = Math.round(km * 3.5);
  return { km: km, min: min };
}

// ── GPS — Use Current Location ────────────────────────────────────────────────
function getGPSLocation() {
  if (!navigator.geolocation) {
    alert('Geolocation not supported in this browser.');
    return;
  }
  var gpsBtn = document.getElementById('gpsBtn');
  gpsBtn.textContent = '⏳';
  gpsBtn.disabled = true;

  navigator.geolocation.getCurrentPosition(
    function(pos) {
      var lat = pos.coords.latitude;
      var lng = pos.coords.longitude;

      if (!hasApiKey) {
        // No API — just show coordinates
        var fromInput = document.getElementById('fromInput');
        fromInput.value = 'My Location (' + lat.toFixed(4) + ', ' + lng.toFixed(4) + ')';
        fromPlaceId = null;
        gpsBtn.textContent = '📍';
        gpsBtn.disabled = false;
        return;
      }

      // Reverse geocode to get address
      var url = 'https://maps.googleapis.com/maps/api/geocode/json' +
        '?latlng=' + lat + ',' + lng +
        '&key=' + CONFIG.GOOGLE_API_KEY;

      fetch(url)
        .then(function(r) { return r.json(); })
        .then(function(data) {
          if (data.results && data.results[0]) {
            var result = data.results[0];
            document.getElementById('fromInput').value = result.formatted_address;
            fromPlaceId = result.place_id;
          }
          gpsBtn.textContent = '📍';
          gpsBtn.disabled = false;
        })
        .catch(function() {
          gpsBtn.textContent = '📍';
          gpsBtn.disabled = false;
        });
    },
    function(err) {
      alert('Could not get location: ' + err.message);
      gpsBtn.textContent = '📍';
      gpsBtn.disabled = false;
    }
  );
}

// ── Cache ─────────────────────────────────────────────────────────────────────
function getCache(from, to, type) {
  return new Promise(function(resolve) {
    var key = 'cache_' + (from + '_' + to + '_' + type).replace(/\s+/g, '_').substring(0, 80);
    chrome.storage.local.get(key, function(data) {
      var entry = data[key];
      if (entry && (Date.now() - entry.time) < CONFIG.CACHE_TTL) {
        resolve(entry);
      } else {
        resolve(null);
      }
    });
  });
}

function setCache(from, to, type, results, distKm, distMin) {
  var key = 'cache_' + (from + '_' + to + '_' + type).replace(/\s+/g, '_').substring(0, 80);
  var obj = {};
  obj[key] = { results: results, distKm: distKm, distMin: distMin, time: Date.now() };
  chrome.storage.local.set(obj);
}

// ── Generate price results ────────────────────────────────────────────────────
function generateResults(from, to, distanceKm) {
  return Object.keys(PLATFORMS).map(function(key) {
    var calc = calcPrice(key, currentType, distanceKm);
    return {
      key:        key,
      name:       PLATFORMS[key].name,
      price:      calc.price,
      surge:      calc.surge,
      multiplier: calc.multiplier,
      wait:       calc.wait,
      distance:   distanceKm
    };
  });
}

// ── Render Cards ──────────────────────────────────────────────────────────────
function renderCards(results, from, to) {
  var container = document.getElementById('cardsContainer');
  var savingsBar = document.getElementById('savingsBar');
  if (!container) return;

  var sorted = results.slice().sort(function(a, b) {
    return sortAsc ? a.price - b.price : b.price - a.price;
  });

  var savings = sorted[sorted.length - 1].price - sorted[0].price;
  if (savings > 0 && savingsBar) {
    savingsBar.style.display = 'block';
    savingsBar.textContent = '💰 Save up to ₹' + savings + ' by choosing ' + sorted[0].name;
  }

  container.innerHTML = '';

  sorted.forEach(function(item, index) {
    var isCheapest = (index === 0 && sortAsc);
    var p = PLATFORMS[item.key];
    var bookUrl = buildBookingUrl(item.key, from, to);

    var card = document.createElement('div');
    card.className = 'ride-card' + (isCheapest ? ' cheapest' : '');
    card.innerHTML =
      (isCheapest ? '<div class="cheapest-tag">BEST PRICE</div>' : '') +
      (item.surge && !isCheapest ? '<div class="surge-tag">SURGE</div>' : '') +
      '<div class="card-top">' +
        '<div class="platform-info">' +
          '<div class="platform-logo ' + p.logoClass + '">' + p.logoText + '</div>' +
          '<div>' +
            '<div class="platform-name">' + p.name + '</div>' +
            '<div class="platform-type">' + getRideLabel(currentType, item.key) + '</div>' +
          '</div>' +
        '</div>' +
        '<div class="price-block">' +
          '<div class="price">₹' + item.price + '</div>' +
          '<div class="price-note">' + (item.surge ? item.multiplier + 'x surge' : 'Normal fare') + '</div>' +
        '</div>' +
      '</div>' +
      '<div class="card-bottom">' +
        '<div class="ride-meta">' +
          '<div class="meta-item"><span class="meta-icon">⏱️</span><span>' + item.wait + ' min away</span></div>' +
          '<div class="meta-item"><span class="meta-icon">📍</span><span>' + item.distance + ' km</span></div>' +
        '</div>' +
        '<button class="book-btn" data-url="' + bookUrl + '">Book →</button>' +
      '</div>';

    card.querySelector('.book-btn').addEventListener('click', function(e) {
      e.stopPropagation();
      chrome.tabs.create({ url: this.getAttribute('data-url') });
    });
    card.addEventListener('click', function() {
      chrome.tabs.create({ url: this.querySelector('.book-btn').getAttribute('data-url') });
    });

    container.appendChild(card);
  });
}

// ── Show Distance Bar ─────────────────────────────────────────────────────────
function showDistanceBar(km, min, isReal) {
  var bar = document.getElementById('distanceBar');
  var distText = document.getElementById('distanceText');
  var durText  = document.getElementById('durationText');
  if (!bar) return;
  bar.style.display = 'flex';
  distText.textContent = '📏 ' + km + ' km' + (isReal ? '' : ' (est.)');
  durText.textContent  = '🕐 ~' + min + ' min drive';
}

// ── UI Helpers ────────────────────────────────────────────────────────────────
function showResults() {
  document.getElementById('loadingDiv').style.display = 'none';
  document.getElementById('resultsDiv').style.display = 'block';
  document.getElementById('emptyState').style.display = 'none';
}

function showLoading(msg) {
  document.getElementById('loadingDiv').style.display = 'block';
  document.getElementById('resultsDiv').style.display = 'none';
  document.getElementById('emptyState').style.display = 'none';
  setLoadingText(msg || 'Getting real distance...');
}

function setLoadingText(msg) {
  var el = document.getElementById('loadingText');
  if (el) el.textContent = msg;
}

function showEmpty(msg) {
  var el = document.getElementById('emptyState');
  el.innerHTML = '<div class="empty-icon">⚠️</div><p>' + msg + '</p>';
  el.style.display = 'block';
  document.getElementById('loadingDiv').style.display = 'none';
  document.getElementById('resultsDiv').style.display = 'none';
}

// ── Main Compare ──────────────────────────────────────────────────────────────
function comparePrices(silent) {
  var from = document.getElementById('fromInput').value.trim();
  var to   = document.getElementById('toInput').value.trim();

  if (!from || !to) {
    if (!silent) showEmpty('Please enter both pickup and drop locations!');
    return;
  }

  // Check cache first
  getCache(from, to, currentType).then(function(cached) {
    if (cached) {
      // Instant from cache
      realDistanceKm  = cached.distKm;
      realDurationMin = cached.distMin;
      showResults();
      showDistanceBar(cached.distKm, cached.distMin, hasApiKey);
      renderCards(cached.results, from, to);
      lastResults = cached.results;
      return;
    }

    // No cache — fetch real distance
    if (!silent) showLoading('Getting real distance...');

    fetchRealDistance(from, to, function(km, min, isReal) {
      realDistanceKm  = km;
      realDurationMin = min;

      setLoadingText('Calculating prices...');

      // Small delay so user sees loading message
      setTimeout(function() {
        var results = generateResults(from, to, km);
        lastResults = results;
        setCache(from, to, currentType, results, km, min);
        saveSearch(from, to, results);
        showResults();
        showDistanceBar(km, min, isReal);
        renderCards(results, from, to);
      }, 200);
    });
  });
}

// ── Save History ──────────────────────────────────────────────────────────────
function saveSearch(from, to, results) {
  var sorted = results.slice().sort(function(a, b) { return a.price - b.price; });
  var record = {
    from: from, to: to, type: currentType,
    cheapest: sorted[0].name,
    distKm: realDistanceKm,
    time: new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })
  };
  chrome.storage.local.get(['history'], function(data) {
    var history = data.history || [];
    history.unshift(record);
    chrome.storage.local.set({ history: history.slice(0, 10) });
  });
}

// ── API Key Check Banner ──────────────────────────────────────────────────────
function showApiNotice() {
  if (!hasApiKey) {
    var notice = document.createElement('div');
    notice.className = 'api-notice';
    notice.style.display = 'block';
    notice.innerHTML =
      '⚠️ <b>No API Key:</b> Using estimated distances. ' +
      'Add your Google Maps key in popup.js → CONFIG for real distances.';
    var locationSection = document.querySelector('.location-section');
    locationSection.parentNode.insertBefore(notice, locationSection.nextSibling);
  }
}

// ── ALL EVENT LISTENERS ───────────────────────────────────────────────────────
window.onload = function() {

  showApiNotice();

  var fromInput      = document.getElementById('fromInput');
  var toInput        = document.getElementById('toInput');
  var fromSuggestions = document.getElementById('fromSuggestions');
  var toSuggestions   = document.getElementById('toSuggestions');
  var compareBtn     = document.getElementById('compareBtn');
  var gpsBtn         = document.getElementById('gpsBtn');
  var sortBtn        = document.getElementById('sortBtn');

  // GPS button
  if (gpsBtn) gpsBtn.addEventListener('click', getGPSLocation);

  // Compare button
  if (compareBtn) compareBtn.addEventListener('click', function() { comparePrices(false); });

  // Enter key
  if (toInput) {
    toInput.addEventListener('keydown', function(e) {
      if (e.key === 'Enter') {
        toSuggestions.style.display = 'none';
        comparePrices(false);
      }
    });
  }

  // FROM input — autocomplete with debounce
  if (fromInput) {
    fromInput.addEventListener('input', function() {
      fromPlaceId = null; // reset if user types manually
      clearTimeout(debounceTimer);
      debounceTimer = setTimeout(function() {
        fetchSuggestions(fromInput.value, fromSuggestions, function(desc, placeId) {
          fromInput.value = desc;
          fromPlaceId = placeId;
        });
      }, CONFIG.DEBOUNCE_MS);
      chrome.storage.local.set({ lastFrom: fromInput.value });
    });
    fromInput.addEventListener('blur', function() {
      setTimeout(function() { fromSuggestions.style.display = 'none'; }, 200);
    });
  }

  // TO input — autocomplete with debounce
  if (toInput) {
    toInput.addEventListener('input', function() {
      toPlaceId = null;
      clearTimeout(debounceTimer);
      debounceTimer = setTimeout(function() {
        fetchSuggestions(toInput.value, toSuggestions, function(desc, placeId) {
          toInput.value = desc;
          toPlaceId = placeId;
        });
      }, CONFIG.DEBOUNCE_MS);
      chrome.storage.local.set({ lastTo: toInput.value });
    });
    toInput.addEventListener('blur', function() {
      setTimeout(function() { toSuggestions.style.display = 'none'; }, 200);
    });
  }

  // Ride type tabs
  var tabBtns = document.querySelectorAll('.tab-btn');
  tabBtns.forEach(function(btn) {
    btn.addEventListener('click', function() {
      tabBtns.forEach(function(b) { b.classList.remove('active'); });
      btn.classList.add('active');
      currentType = btn.getAttribute('data-type');
      if (lastResults.length > 0 && realDistanceKm) {
        var from = fromInput.value.trim();
        var to   = toInput.value.trim();
        var results = generateResults(from, to, realDistanceKm);
        lastResults = results;
        renderCards(results, from, to);
      }
    });
  });

  // Sort toggle
  if (sortBtn) {
    sortBtn.addEventListener('click', function() {
      sortAsc = !sortAsc;
      sortBtn.textContent = sortAsc ? 'Sort by Price ↑' : 'Sort by Price ↓';
      if (lastResults.length > 0) {
        renderCards(lastResults, fromInput.value, toInput.value);
      }
    });
  }

  // Preload last search
  chrome.storage.local.get(['lastFrom', 'lastTo'], function(data) {
    if (data.lastFrom && fromInput) fromInput.value = data.lastFrom;
    if (data.lastTo   && toInput)   toInput.value   = data.lastTo;
    if (data.lastFrom && data.lastTo) comparePrices(true);
  });

};
