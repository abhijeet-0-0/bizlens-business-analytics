import { HttpError, text } from "../middleware/http.js";

const industries = {
  hardware: {
    name: "Hardware & home improvement",
    fred: "RSBMGESD",
    etf: "XHB",
    products: [
      { key: "Cordless_drill", title: "Cordless drill", note: "Power tools" },
      { key: "Smart_thermostat", title: "Smart thermostat", note: "Smart home" },
      { key: "Heat_pump", title: "Heat pump", note: "HVAC & energy" },
      { key: "Pressure_washer", title: "Pressure washer", note: "Outdoor tools" },
      { key: "Circular_saw", title: "Circular saw", note: "Woodworking" },
      { key: "Paint_roller", title: "Paint roller", note: "Painting" },
      { key: "Hand_saw", title: "Hand saw", note: "Hand tools" },
      { key: "Workbench", title: "Workbench", note: "Workshop" },
    ],
  },
  retail: {
    name: "General retail & essentials",
    fred: "RSAFS",
    etf: "XRT",
    products: [
      { key: "Reusable_water_bottle", title: "Reusable water bottle", note: "Everyday gear" },
      { key: "Portable_charger", title: "Portable charger", note: "Accessories" },
      { key: "LED_lamp", title: "LED lamp", note: "Home lighting" },
      { key: "Backpack", title: "Backpack", note: "Carry goods" },
      { key: "Stainless_steel", title: "Stainless steel tumbler", note: "Drinkware" },
      { key: "Umbrella", title: "Umbrella", note: "Seasonal" },
    ],
  },
  grocery: {
    name: "Grocery & specialty food",
    fred: "RSGCS",
    etf: "XLP",
    products: [
      { key: "Matcha", title: "Matcha", note: "Specialty tea" },
      { key: "Oat_milk", title: "Oat milk", note: "Plant-based" },
      { key: "Cold_brew_coffee", title: "Cold brew coffee", note: "Beverages" },
      { key: "Olive_oil", title: "Olive oil", note: "Pantry" },
      { key: "Sourdough", title: "Sourdough", note: "Bakery" },
      { key: "Granola", title: "Granola", note: "Breakfast" },
    ],
  },
  restaurants: {
    name: "Restaurants, cafes & food service",
    fred: "RSFSDP",
    etf: "XLY",
    products: [
      { key: "Espresso", title: "Espresso", note: "Coffee bar" },
      { key: "Bubble_tea", title: "Bubble tea", note: "Specialty drinks" },
      { key: "Ramen", title: "Ramen", note: "Quick dining" },
      { key: "Taco", title: "Taco", note: "Street food" },
      { key: "Smoothie", title: "Smoothie", note: "Fresh drinks" },
      { key: "Pizza", title: "Pizza", note: "Takeout staple" },
    ],
  },
  clothing: {
    name: "Clothing & accessories",
    fred: "RSCCAS",
    etf: "XRT",
    products: [
      { key: "Running_shoes", title: "Running shoes", note: "Footwear" },
      { key: "Hoodie", title: "Hoodie", note: "Casualwear" },
      { key: "Denim_jacket", title: "Denim jacket", note: "Outerwear" },
      { key: "Sunglasses", title: "Sunglasses", note: "Accessories" },
      { key: "Linen", title: "Linen shirt", note: "Apparel" },
      { key: "Tote_bag", title: "Tote bag", note: "Bags" },
    ],
  },
  electronics: {
    name: "Electronics & gadgets",
    fred: "RSEAS",
    etf: "XLK",
    products: [
      { key: "Mechanical_keyboard", title: "Mechanical keyboard", note: "Peripherals" },
      { key: "Smartwatch", title: "Smartwatch", note: "Wearables" },
      { key: "Wireless_earbuds", title: "Wireless earbuds", note: "Audio" },
      { key: "USB-C", title: "USB-C hub", note: "Accessories" },
      { key: "Webcam", title: "Webcam", note: "Remote work" },
      { key: "Power_bank", title: "Power bank", note: "Charging" },
    ],
  },
  furniture: {
    name: "Furniture & home furnishings",
    fred: "RSFHFS",
    etf: "XHB",
    products: [
      { key: "Standing_desk", title: "Standing desk", note: "Home office" },
      { key: "Office_chair", title: "Office chair", note: "Ergonomics" },
      { key: "Cast-iron_cookware", title: "Cast-iron cookware", note: "Kitchen" },
      { key: "Air_purifier", title: "Air purifier", note: "Home care" },
      { key: "Sofa", title: "Sofa", note: "Living room" },
      { key: "Bookshelf", title: "Bookshelf", note: "Storage" },
    ],
  },
  sporting: {
    name: "Sporting goods & fitness",
    fred: "RSSGHBMS",
    etf: "XLY",
    products: [
      { key: "Pickleball", title: "Pickleball gear", note: "Racquet sports" },
      { key: "Yoga_mat", title: "Yoga mat", note: "Home fitness" },
      { key: "Dumbbell", title: "Dumbbell", note: "Strength" },
      { key: "Resistance_band", title: "Resistance band", note: "Mobility" },
      { key: "Bicycle", title: "Bicycle", note: "Cycling" },
      { key: "Treadmill", title: "Treadmill", note: "Cardio" },
    ],
  },
  online: {
    name: "Online & e-commerce store",
    fred: "RSNSR",
    etf: "IBUY",
    products: [
      { key: "LED_strip_light", title: "LED strip light", note: "Home decor" },
      { key: "Phone_case", title: "Phone case", note: "Mobile gear" },
      { key: "Portable_blender", title: "Portable blender", note: "Kitchen gadget" },
      { key: "Pet_grooming", title: "Pet grooming kit", note: "Pet care" },
      { key: "Tripod", title: "Phone tripod", note: "Creator gear" },
      { key: "Desk_mat", title: "Desk mat", note: "Workspace" },
    ],
  },
};

const day = 86_400_000;
const iso = (time) => new Date(time).toISOString().slice(0, 10);
const percentChange = (current, previous) =>
  previous > 0 ? Math.round(((current - previous) / previous) * 1000) / 10 : null;
const cache = new Map();

async function cached(key, lifetime, read) {
  const current = cache.get(key);
  if (current?.until > Date.now()) return current.value;
  const value = Promise.resolve().then(read);
  const entry = { value, until: Date.now() + lifetime };
  cache.delete(key);
  cache.set(key, entry);
  if (cache.size > 240) cache.delete(cache.keys().next().value);
  try {
    return await value;
  } catch (error) {
    if (cache.get(key) === entry) cache.delete(key);
    throw error;
  }
}

async function fetchSource(url) {
  try {
    return await fetch(url, {
      headers: { "User-Agent": "BizLens/2.0 (real-time market research)" },
      signal: AbortSignal.timeout(8500),
    });
  } catch {
    throw new HttpError(
      503,
      "The public data source is temporarily unavailable. Try again in a moment.",
    );
  }
}

export function marketStatus() {
  return {
    dataFromYear: Math.max(2024, new Date().getUTCFullYear() - 2),
    feeds: [
      {
        id: "fred",
        name: process.env.FRED_API_KEY
          ? "FRED Official API (API key active)"
          : "FRED / U.S. Census Public Feed",
        keyed: Boolean(process.env.FRED_API_KEY),
        active: true,
      },
      {
        id: "wikimedia",
        name: "Wikimedia Live Attention API",
        keyed: false,
        active: true,
      },
      {
        id: "googlenews",
        name: "Google News Live RSS",
        keyed: false,
        active: true,
      },
      {
        id: "alphavantage",
        name: "Alpha Vantage Sector & Sentiment API",
        keyed: Boolean(process.env.ALPHAVANTAGE_API_KEY),
        active: Boolean(process.env.ALPHAVANTAGE_API_KEY),
      },
      {
        id: "serpapi",
        name: "SerpApi Google Trends & Shopping",
        keyed: Boolean(process.env.SERPAPI_KEY),
        active: Boolean(process.env.SERPAPI_KEY),
      },
    ],
  };
}

export function industryMarket(key) {
  if (!Object.hasOwn(industries, key))
    throw new HttpError(422, "Select a supported industry.");
  return cached("industry:" + key, 3_600_000, async () => {
    const { name, fred: series, etf } = industries[key];
    const startYear = Math.max(2024, new Date().getUTCFullYear() - 2);
    const startDate = `${startYear}-01-01`;
    let rows = [];
    let apiMode = "FRED public feed";

    if (process.env.FRED_API_KEY) {
      try {
        const apiUrl = `https://api.stlouisfed.org/fred/series/observations?series_id=${series}&observation_start=${startDate}&api_key=${encodeURIComponent(process.env.FRED_API_KEY)}&file_type=json`;
        const response = await fetchSource(apiUrl);
        if (response.ok) {
          const json = await response.json();
          rows = (json.observations || [])
            .filter(
              (obs) =>
                /^\d{4}-\d{2}-01$/.test(obs.date) && Number(obs.value) > 0,
            )
            .map((obs) => ({
              label: obs.date.slice(0, 7),
              sales: Number(obs.value),
            }));
          apiMode = "FRED official API";
        }
      } catch {
        rows = [];
      }
    }

    if (!rows.length) {
      const request = await fetchSource(
        `https://fred.stlouisfed.org/graph/fredgraph.csv?id=${series}&cosd=${startDate}`,
      );
      if (!request.ok)
        throw new HttpError(503, "Industry sales are temporarily unavailable.");
      rows = (await request.text())
        .trim()
        .split(/\r?\n/)
        .slice(1)
        .map((line) => line.split(","))
        .filter(
          ([date, amount]) =>
            /^\d{4}-\d{2}-01$/.test(date) && Number(amount) > 0,
        )
        .map(([date, amount]) => ({
          label: date.slice(0, 7),
          sales: Number(amount),
        }));
    }

    const latest = rows.at(-1);
    if (!latest)
      throw new HttpError(503, "No published observations were returned.");
    const visible = rows.slice(-24);
    const lastYear =
      Number(latest.label.slice(0, 4)) - 1 + latest.label.slice(4);
    const sectorBenchmark = await alphaVantageSector(etf);

    return {
      key,
      name,
      source: `https://fred.stlouisfed.org/series/${series}`,
      apiMode,
      fromYear: Number(visible[0].label.slice(0, 4)),
      from: visible[0].label,
      to: latest.label,
      yearlyChange: percentChange(
        latest.sales,
        rows.find((row) => row.label === lastYear)?.sales,
      ),
      trend: visible.map(({ label, sales }) => ({
        label,
        index: Math.round((sales / visible[0].sales) * 1000) / 10,
      })),
      sectorBenchmark,
    };
  });
}

async function alphaVantageSector(symbol) {
  const apiKey = process.env.ALPHAVANTAGE_API_KEY;
  if (!apiKey || !symbol) return null;
  return cached("av:etf:" + symbol, 3_600_000, async () => {
    try {
      const url = `https://www.alphavantage.co/query?function=TIME_SERIES_MONTHLY&symbol=${encodeURIComponent(symbol)}&apikey=${encodeURIComponent(apiKey)}`;
      const res = await fetch(url, { signal: AbortSignal.timeout(7000) });
      if (!res.ok) return null;
      const json = await res.json();
      const series = json["Monthly Time Series"];
      if (!series) return null;
      const dates = Object.keys(series).sort().slice(-13);
      if (dates.length < 2) return null;
      const first = Number(series[dates[0]]["4. close"]);
      const latest = Number(series[dates.at(-1)]["4. close"]);
      return {
        symbol,
        yearlyChange: percentChange(latest, first),
        asOf: dates.at(-1).slice(0, 7),
      };
    } catch {
      return null;
    }
  });
}

async function alphaVantageSentiment(term) {
  const apiKey = process.env.ALPHAVANTAGE_API_KEY;
  if (!apiKey || !term) return null;
  return cached("av:news:" + term.toLowerCase(), 1_800_000, async () => {
    try {
      const url = `https://www.alphavantage.co/query?function=NEWS_SENTIMENT&tickers=XRT,XHB,AMZN&limit=10&apikey=${encodeURIComponent(apiKey)}`;
      const res = await fetch(url, { signal: AbortSignal.timeout(7000) });
      if (!res.ok) return null;
      const json = await res.json();
      const feed = json.feed || [];
      if (!feed.length) return null;
      const avg =
        feed.reduce((s, item) => s + Number(item.overall_sentiment_score || 0), 0) /
        feed.length;
      return {
        label: avg >= 0.15 ? "Bullish" : avg <= -0.15 ? "Bearish" : "Neutral",
        score: Math.round(avg * 100) / 100,
        articles: feed.slice(0, 3).map((item) => ({
          title: item.title,
          source: item.source,
          url: item.url,
        })),
      };
    } catch {
      return null;
    }
  });
}

async function serpApiSignals(term) {
  const apiKey = process.env.SERPAPI_KEY;
  if (!apiKey || !term) return null;
  return cached("serpapi:" + term.toLowerCase(), 1_800_000, async () => {
    try {
      const trendsUrl = `https://serpapi.com/search.json?engine=google_trends&q=${encodeURIComponent(term)}&date=today+12-m&api_key=${encodeURIComponent(apiKey)}`;
      const shoppingUrl = `https://serpapi.com/search.json?engine=google_shopping&q=${encodeURIComponent(term)}&api_key=${encodeURIComponent(apiKey)}`;
      const [trendsRes, shopRes] = await Promise.all([
        fetch(trendsUrl, { signal: AbortSignal.timeout(8000) }),
        fetch(shoppingUrl, { signal: AbortSignal.timeout(8000) }),
      ]);
      const trendsJson = trendsRes.ok ? await trendsRes.json() : null;
      const shopJson = shopRes.ok ? await shopRes.json() : null;
      const timeline = trendsJson?.interest_over_time?.timeline_data || [];
      const prices = (shopJson?.shopping_results || [])
        .map((r) => r.extracted_price)
        .filter((p) => Number.isFinite(p) && p > 0)
        .sort((a, b) => a - b);
      return {
        trendsCount: timeline.length,
        latestInterest: timeline.at(-1)?.values?.[0]?.extracted_value ?? null,
        marketPrices: prices.length
          ? {
              min: prices[0],
              median: prices[Math.floor(prices.length / 2)],
              max: prices.at(-1),
              samples: prices.length,
            }
          : null,
      };
    } catch {
      return null;
    }
  });
}

async function liveNewsHeadlines(term) {
  return cached("gnews:" + term.toLowerCase(), 1_800_000, async () => {
    try {
      const url = `https://news.google.com/rss/search?q=${encodeURIComponent(term + " market OR retail")}&hl=en-US&gl=US&ceid=US:en`;
      const res = await fetch(url, {
        headers: { "User-Agent": "BizLens/2.0" },
        signal: AbortSignal.timeout(5000),
      });
      if (!res.ok) return [];
      const xml = await res.text();
      const items = [...xml.matchAll(/<item>([\s\S]*?)<\/item>/g)].slice(0, 4);
      const decode = (str) =>
        str
          .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
          .replace(/&amp;/g, "&")
          .replace(/&lt;/g, "<")
          .replace(/&gt;/g, ">")
          .replace(/&quot;/g, '"')
          .replace(/&#39;/g, "'")
          .trim();
      return items
        .map((m) => {
          const block = m[1];
          const title = decode(block.match(/<title>([\s\S]*?)<\/title>/)?.[1] || "");
          const link = decode(block.match(/<link>([\s\S]*?)<\/link>/)?.[1] || "");
          const pubDate = decode(block.match(/<pubDate>([\s\S]*?)<\/pubDate>/)?.[1] || "");
          return title ? { title, link, pubDate: pubDate.slice(0, 16) } : null;
        })
        .filter(Boolean);
    } catch {
      return [];
    }
  });
}

export function findTopics(query) {
  const term = text(query, 100, "Product name");
  return cached("topics:" + term.toLowerCase(), 3_600_000, async () => {
    try {
      const restRes = await fetchSource(
        `https://en.wikipedia.org/w/rest.php/v1/search/page?q=${encodeURIComponent(term)}&limit=5`,
      );
      if (restRes.ok) {
        const result = await restRes.json();
        const pages = (result.pages || []).map(({ key, title, description }) => ({
          key,
          title,
          description,
        }));
        if (pages.length) return pages;
      }
    } catch {
      // Fall back to Action API if REST search is rate-limited or blocked.
    }

    try {
      const actionRes = await fetchSource(
        `https://en.wikipedia.org/w/api.php?action=opensearch&search=${encodeURIComponent(term)}&limit=5&namespace=0&format=json`,
      );
      if (actionRes.ok) {
        const [, titles = [], descriptions = []] = await actionRes.json();
        const pages = titles.map((title, i) => ({
          key: title.replaceAll(" ", "_"),
          title,
          description: descriptions[i] || "",
        }));
        if (pages.length) return pages;
      }
    } catch {
      // Fall back to direct topic lookup so evaluation still works.
    }

    const titled = term.replace(/\b\w/g, (c) => c.toUpperCase());
    return [
      {
        key: titled.replaceAll(" ", "_"),
        title: titled,
        description: "Direct product lookup",
      },
    ];
  });
}

export function productInterest(topic) {
  const title = text(topic, 240, "Topic");
  return cached("interest:" + title, 900_000, async () => {
    const now = Date.now();
    const start = iso(now - 64 * day).replaceAll("-", "");
    const end = iso(now - day).replaceAll("-", "");
    const article = encodeURIComponent(title.replaceAll(" ", "_"));
    const url = `https://wikimedia.org/api/rest_v1/metrics/pageviews/per-article/en.wikipedia.org/all-access/user/${article}/daily/${start}/${end}`;
    const response = await fetchSource(url);
    if (response.status === 404 || !response.ok) return { trend: [] };
    let result;
    try {
      result = await response.json();
    } catch {
      return { trend: [] };
    }
    const items = (result.items || []).slice(-56);
    if (items.length < 14) return { trend: [] };
    const dates = items.map(
      ({ timestamp }) =>
        `${timestamp.slice(0, 4)}-${timestamp.slice(4, 6)}-${timestamp.slice(6, 8)}`,
    );
    const weeks = Math.min(8, Math.floor(items.length / 7));
    if (weeks < 2) return { trend: [] };
    const used = items.slice(-weeks * 7);
    const usedDates = dates.slice(-weeks * 7);
    const trend = Array.from({ length: weeks }, (_, i) => ({
      label: usedDates[i * 7],
      views: used
        .slice(i * 7, i * 7 + 7)
        .reduce((sum, item) => sum + item.views, 0),
    }));
    const mid = Math.floor(weeks / 2);
    const before = trend.slice(0, mid).reduce((sum, week) => sum + week.views, 0);
    const recent = trend.slice(mid).reduce((sum, week) => sum + week.views, 0);
    const mean = (before + recent) / weeks;
    if (mean === 0) return { trend: [] };
    return {
      trend: trend.map(({ label, views }) => ({
        label,
        index: Math.round((views / mean) * 1000) / 10,
      })),
      change: percentChange(recent, before),
      recentViews: recent,
      from: usedDates[0],
      to: usedDates.at(-1),
      source: url,
    };
  });
}

export async function industrySignals(industryKey) {
  if (!Object.hasOwn(industries, industryKey))
    throw new HttpError(422, "Select a supported industry.");
  const cachedEntry = cache.get("signals:" + industryKey);
  if (cachedEntry?.until > Date.now()) {
    const val = await cachedEntry.value;
    if (val?.signals?.length) return val;
  }
  return cached("signals:" + industryKey, 1_800_000, async () => {
    const spec = industries[industryKey];
    const market = await industryMarket(industryKey).catch(() => null);
    const rawSignals = [];
    for (let i = 0; i < spec.products.length; i += 3) {
      const batch = await Promise.all(
        spec.products.slice(i, i + 3).map(async (item) => {
          try {
            const data = await productInterest(item.key);
            if (!data.trend?.length) return null;
            return {
              key: item.key,
              title: item.title,
              note: item.note,
              change: data.change,
              recentViews: data.recentViews,
              from: data.from,
              to: data.to,
              trend: data.trend,
            };
          } catch {
            return null;
          }
        }),
      );
      rawSignals.push(...batch);
    }

    const signals = rawSignals
      .filter(Boolean)
      .sort((a, b) => (b.change ?? -999) - (a.change ?? -999));

    const sellingWell = signals.filter((s) => s.change >= 0).slice(0, 4);
    const cooling = [...signals]
      .reverse()
      .filter((s) => s.change < 0)
      .slice(0, 4);

    return {
      industry: industryKey,
      industryName: spec.name,
      fromYear: market?.fromYear || Math.max(2024, new Date().getUTCFullYear() - 2),
      industryChange: market?.yearlyChange ?? null,
      signals,
      sellingWell: sellingWell.length ? sellingWell : signals.slice(0, 3),
      cooling: cooling.length ? cooling : signals.slice(-2).reverse(),
    };
  });
}

export async function evaluateProduct(industryKey, topicKey, title) {
  const cleanTopic = text(topicKey, 240, "Topic");
  const label = text(title || cleanTopic.replaceAll("_", " "), 160, "Product");
  const hasIndustry = Object.hasOwn(industries, industryKey);

  const [market, interest, signals, headlines, serp, sentiment] =
    await Promise.all([
      hasIndustry ? industryMarket(industryKey).catch(() => null) : null,
      productInterest(cleanTopic).catch(() => ({ trend: [] })),
      hasIndustry ? industrySignals(industryKey).catch(() => null) : null,
      liveNewsHeadlines(label),
      serpApiSignals(label),
      alphaVantageSentiment(label),
    ]);

  const prodChange = interest.change;
  const indChange = market?.yearlyChange ?? null;
  let score = 0;
  if (prodChange != null) score += prodChange >= 5 ? 2 : prodChange >= 0 ? 1 : -1;
  if (indChange != null) score += indChange >= 2 ? 1 : indChange < 0 ? -1 : 0;
  if (sentiment?.score > 0.15) score += 1;

  let verdict = "Moderate / steady";
  let status = "steady";
  let summary =
    "Demand is stable. Margin and pricing discipline will decide profitability.";

  if (prodChange == null) {
    verdict = "Limited signal";
    status = "unknown";
    summary =
      "Not enough public attention data for this exact article. Try a broader category term or run the Profit Simulator.";
  } else if (score >= 2) {
    verdict = "Good opportunity";
    status = "good";
    summary =
      "Both product interest and sector conditions show positive momentum. Test your target sale price and unit cost next.";
  } else if (score <= -1) {
    verdict = "Cooling demand — compare alternatives";
    status = "caution";
    summary =
      "Public interest is currently cooling. Compare against rising products in this business approach before committing inventory.";
  }

  const betterAlternatives = (signals?.signals || [])
    .filter(
      (s) =>
        s.key.toLowerCase() !== cleanTopic.toLowerCase() &&
        (prodChange == null || s.change > prodChange),
    )
    .slice(0, 3);

  return {
    topic: cleanTopic,
    title: label,
    verdict,
    status,
    summary,
    interest,
    industry: market
      ? {
          name: market.name,
          fromYear: market.fromYear,
          from: market.from,
          to: market.to,
          yearlyChange: market.yearlyChange,
        }
      : null,
    betterAlternatives,
    headlines,
    serp,
    sentiment,
  };
}
