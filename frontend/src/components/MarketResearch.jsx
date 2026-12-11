import { useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import {
  ArrowRight,
  CheckCircle2,
  FlaskConical,
  Plus,
  Search,
  Sparkles,
  Trash2,
  TrendingDown,
  TrendingUp,
} from "lucide-react";
import { useWorkspace } from "../context/Workspace";
import { percent, prettyDate } from "../services/format";
import { useData } from "../services/hooks";
import { Trend } from "./Charts";
import { Button, Card, Empty, Feedback, Field } from "./ui";

const industries = [
  ["hardware", "Hardware & home improvement"],
  ["retail", "General retail & essentials"],
  ["grocery", "Grocery & specialty food"],
  ["restaurants", "Restaurants, cafes & food service"],
  ["clothing", "Clothing & accessories"],
  ["electronics", "Electronics & gadgets"],
  ["furniture", "Furniture & home furnishings"],
  ["sporting", "Sporting goods & fitness"],
  ["online", "Online & e-commerce store"],
];

const monthLabel = (value) =>
  new Intl.DateTimeFormat("en-GB", {
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(value + "-01"));

const signed = (change) =>
  change == null ? "—" : (change > 0 ? "+" : "") + percent(change);

function useWatchlist() {
  const { user } = useWorkspace();
  const storageKey = `bizlens-research-${user.id}`;
  const [list, setList] = useState(() => {
    try {
      const stored = JSON.parse(localStorage.getItem(storageKey));
      return Array.isArray(stored) ? stored : [];
    } catch {
      return [];
    }
  });
  function update(next) {
    setList(next);
    try {
      localStorage.setItem(storageKey, JSON.stringify(next));
    } catch {
      // Research remains available when browser storage is disabled.
    }
  }
  return [list, update];
}

function SavedTopic({ topic, onOpen, onRemove }) {
  const signal = useData("/market/interest", { topic: topic.key });
  const change = signal.data?.change;
  return (
    <li>
      <button
        type="button"
        className="watch-topic"
        onClick={() => onOpen(topic)}
      >
        <strong>{topic.title}</strong>
        <span>
          {signal.loading
            ? "Checking…"
            : change == null
              ? "No comparable data"
              : signed(change)}
        </span>
      </button>
      <button
        type="button"
        className="icon-button"
        onClick={() => onRemove(topic.key)}
        aria-label={`Remove ${topic.title}`}
      >
        <Trash2 size={15} />
      </button>
    </li>
  );
}

export function MarketResearch({ compact = false }) {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const initialIndustry = industries.some(
    ([key]) => key === params.get("industry"),
  )
    ? params.get("industry")
    : "hardware";

  const [industry, setIndustry] = useState(initialIndustry);
  const [entry, setEntry] = useState(() => params.get("q") || "");
  const [query, setQuery] = useState(() => params.get("q") || "");
  const [topic, setTopic] = useState(() => {
    const key = params.get("topic");
    return key
      ? { key, title: params.get("name") || key.replaceAll("_", " ") }
      : null;
  });
  const [quickPrice, setQuickPrice] = useState("100");
  const [quickCost, setQuickCost] = useState("60");
  const [quickUnits, setQuickUnits] = useState("50");
  const [list, updateList] = useWatchlist();

  const status = useData("/market/status", {}, !compact);
  const market = useData("/market/industry", { industry }, !compact);
  const signals = useData("/market/signals", { industry }, !compact);
  const matches = useData(
    "/market/topics",
    { q: query },
    Boolean(query) && !compact,
  );
  const singleMatch =
    !topic &&
    !matches.loading &&
    !matches.error &&
    matches.data?.length === 1
      ? matches.data[0]
      : null;
  const activeTopic = topic || singleMatch;

  const evaluation = useData(
    "/market/evaluate",
    { industry, topic: activeTopic?.key, title: activeTopic?.title },
    Boolean(activeTopic) && !compact,
  );

  const industryData = !market.loading && !market.error && market.data;
  const signalData = !signals.loading && !signals.error && signals.data;
  const evalData = !evaluation.loading && !evaluation.error && evaluation.data;
  const product = evalData?.interest;
  const change = product?.change;
  const watched = list.some((item) => item.key === activeTopic?.key);
  const dataFromYear =
    industryData?.fromYear || status.data?.dataFromYear || 2024;

  function search(term) {
    const cleaned = term.trim();
    if (!cleaned) return;
    setTopic(null);
    if (cleaned === query) matches.reload();
    setQuery(cleaned);
  }

  function pickProduct(item) {
    setEntry(item.title);
    setTopic({ key: item.key, title: item.title });
    setTimeout(() => {
      document
        .getElementById("idea-results")
        ?.scrollIntoView({ behavior: "smooth", block: "nearest" });
    }, 50);
  }

  function remove(key) {
    updateList(list.filter((item) => item.key !== key));
  }

  const watchlist = (
    <Card
      title="Saved product ideas"
      caption="Compare live 8-week public interest across ideas you are considering."
    >
      {list.length ? (
        <ul className="watch-list">
          {list.map((item) => (
            <SavedTopic
              key={item.key}
              topic={item}
              onOpen={(chosen) => {
                if (compact) {
                  navigate(
                    "/app?" +
                      new URLSearchParams({
                        topic: chosen.key,
                        name: chosen.title,
                      }),
                  );
                  return;
                }
                pickProduct(chosen);
              }}
              onRemove={remove}
            />
          ))}
        </ul>
      ) : (
        <p className="muted small">
          Pick a trending product above or search your own idea to compare it.
        </p>
      )}
      {compact && (
        <Link className="btn secondary" to="/app">
          Research a product <ArrowRight size={15} />
        </Link>
      )}
    </Card>
  );

  if (compact) return watchlist;

  return (
    <>
      <section className="research-entry" aria-labelledby="research-title">
        <div className="market-year-bar">
          <span className="chart-pill">
            Real-time market data · Showing from {dataFromYear} – present
          </span>
          {status.data?.feeds
            ?.filter((f) => f.active)
            .map((feed) => (
              <span key={feed.id} className="feed-badge">
                <CheckCircle2 size={12} /> {feed.name}
              </span>
            ))}
        </div>
        <h1 id="research-title">
          1. Select your business approach & product idea
        </h1>
        <p>
          Choose the type of business you want to run to see live industry
          momentum, which products are selling well vs. cooling, and whether
          your product idea is worth stocking.
        </p>
        <form
          className="research-form"
          onSubmit={(event) => {
            event.preventDefault();
            search(entry);
          }}
        >
          <Field label="Business approach">
            <select
              value={industry}
              onChange={(event) => setIndustry(event.target.value)}
            >
              {industries.map(([key, label]) => (
                <option key={key} value={key}>
                  {label}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Product idea">
            <input
              type="search"
              value={entry}
              onChange={(event) => setEntry(event.target.value)}
              placeholder="e.g. cordless drill"
              maxLength={100}
              required
            />
          </Field>
          <Button type="submit" variant="primary" disabled={!entry.trim()}>
            <Search size={16} /> Check product
          </Button>
        </form>
      </section>

      {query && (
        <Card
          title="2. Choose the matching product topic"
          caption={`Live results for “${query}”`}
        >
          <Feedback {...matches} />
          {!matches.loading &&
            !matches.error &&
            (matches.data?.length ? (
              <div
                className="topic-options"
                aria-label="Matching product topics"
              >
                {matches.data.map((item) => (
                  <button
                    type="button"
                    key={item.key}
                    aria-pressed={topic?.key === item.key}
                    onClick={() => setTopic(item)}
                  >
                    <strong>{item.title}</strong>
                    {item.description && <small>{item.description}</small>}
                  </button>
                ))}
              </div>
            ) : (
              <p className="muted">
                No matching topics found. Try a broader term like “drill” or
                “power tool”.
              </p>
            ))}
        </Card>
      )}

      {activeTopic && (
        <div id="idea-results" className="research-card">
          <Card
            title={activeTopic.title}
            caption="Live product feasibility & 8-week demand trend"
            aside={
              <div className="actions">
                <Button
                  disabled={watched || list.length >= 8}
                  onClick={() => updateList([...list, activeTopic])}
                >
                  <Plus size={15} />{" "}
                  {watched
                    ? "Saved"
                    : list.length >= 8
                      ? "List full"
                      : "Save idea"}
                </Button>
                <Link
                  className="btn primary"
                  to={
                    "/app/simulator?" +
                    new URLSearchParams({ product: activeTopic.title })
                  }
                >
                  <FlaskConical size={15} /> Test profit & loss
                </Link>
              </div>
            }
          >
            <Feedback {...evaluation} />
            {evalData && (
              <>
                <div className={`verdict-banner verdict-${evalData.status}`}>
                  <div>
                    <strong>{evalData.verdict}</strong>
                    <p>{evalData.summary}</p>
                  </div>
                  {change != null && (
                    <span className="chart-pill">
                      {signed(change)} vs. prior 28 days
                    </span>
                  )}
                </div>

                {product?.trend?.length ? (
                  <>
                    <p className="muted small">
                      Live interest window: {prettyDate(product.from)} –{" "}
                      {prettyDate(product.to)} (8-week mean = 100)
                    </p>
                    <Trend
                      data={product.trend}
                      unit="number"
                      type="line"
                      domain={["dataMin - 5", "dataMax + 5"]}
                      height={210}
                      series={[["index", "Interest index"]]}
                    />
                  </>
                ) : (
                  <Empty title="No complete 8-week interest series">
                    Try a broader product term or test pricing directly in the
                    Profit Simulator.
                  </Empty>
                )}

                {evalData.serp?.marketPrices && (
                  <div className="market-extra-box">
                    <strong>Live retail price range (Google Shopping)</strong>
                    <p className="small muted">
                      Low: {evalData.serp.marketPrices.min} · Median:{" "}
                      {evalData.serp.marketPrices.median} · High:{" "}
                      {evalData.serp.marketPrices.max} (
                      {evalData.serp.marketPrices.samples} listings)
                    </p>
                  </div>
                )}

                {evalData.sentiment && (
                  <div className="market-extra-box">
                    <strong>
                      Alpha Vantage Market Sentiment: {evalData.sentiment.label}
                    </strong>
                    <p className="small muted">
                      Sentiment score: {evalData.sentiment.score}
                    </p>
                  </div>
                )}

                {!!evalData.betterAlternatives?.length && (
                  <div className="alternatives-box">
                    <h3>
                      <Sparkles size={15} /> Compare with stronger-trending
                      products in this business
                    </h3>
                    <Trend
                      data={[
                        {
                          label: activeTopic.title.slice(0, 18),
                          momentum: change ?? 0,
                        },
                        ...evalData.betterAlternatives.map((alt) => ({
                          label: alt.title.slice(0, 18),
                          momentum: alt.change ?? 0,
                        })),
                      ]}
                      type="bar"
                      unit="number"
                      height={180}
                      series={[["momentum", "8-week interest change (%)"]]}
                    />
                    <div className="signal-grid">
                      {evalData.betterAlternatives.map((alt) => (
                        <button
                          key={alt.key}
                          type="button"
                          className="signal-item positive"
                          onClick={() => pickProduct(alt)}
                        >
                          <div>
                            <strong>{alt.title}</strong>
                            <small>{alt.note}</small>
                          </div>
                          <span className="signal-change up">
                            <TrendingUp size={14} /> {signed(alt.change)}
                          </span>
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {!!evalData.headlines?.length && (
                  <div className="headlines-box">
                    <h3>Recent live market news</h3>
                    <ul>
                      {evalData.headlines.map((item, idx) => (
                        <li key={idx}>
                          <a href={item.link} target="_blank" rel="noreferrer">
                            {item.title}
                          </a>
                          {item.pubDate && <small>{item.pubDate}</small>}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                <div className="market-extra-box">
                  <h3>Quick profit & margin check</h3>
                  <div className="form-grid" style={{ marginTop: 8 }}>
                    <Field label="Selling price">
                      <input
                        type="number"
                        min={0}
                        step={0.01}
                        value={quickPrice}
                        onChange={(e) => setQuickPrice(e.target.value)}
                      />
                    </Field>
                    <Field label="Unit cost">
                      <input
                        type="number"
                        min={0}
                        step={0.01}
                        value={quickCost}
                        onChange={(e) => setQuickCost(e.target.value)}
                      />
                    </Field>
                    <Field label="Est. units">
                      <input
                        type="number"
                        min={1}
                        step={1}
                        value={quickUnits}
                        onChange={(e) => setQuickUnits(e.target.value)}
                      />
                    </Field>
                  </div>
                  {(() => {
                    const rev = Number(quickPrice || 0) * Number(quickUnits || 0);
                    const cost = Number(quickCost || 0) * Number(quickUnits || 0);
                    const net = rev - cost;
                    const margin = rev > 0 ? (net / rev) * 100 : null;
                    return (
                      <p
                        className={`small ${net >= 0 ? "text-profit" : "text-loss"}`}
                        style={{ marginTop: 8, fontWeight: 600 }}
                      >
                        Est. sale value: {rev.toFixed(0)} ·{" "}
                        {net >= 0 ? "Est. profit" : "Est. loss"}:{" "}
                        {Math.abs(net).toFixed(0)}
                        {margin != null ? ` (${margin.toFixed(1)}% margin)` : ""}
                      </p>
                    );
                  })()}
                </div>

                <div className="actions">
                  <Link
                    className="btn secondary"
                    to={
                      "/app/products?" +
                      new URLSearchParams({ add: activeTopic.title })
                    }
                  >
                    <Plus size={15} /> Add to my product catalogue
                  </Link>
                  {product?.source && (
                    <a
                      className="btn quiet"
                      href={product.source}
                      target="_blank"
                      rel="noreferrer"
                    >
                      Wikimedia source
                    </a>
                  )}
                </div>
              </>
            )}
          </Card>
        </div>
      )}

      <div className="grid-area two">
        <Card
          title="Live industry sales trend"
          caption={`Data shown from ${dataFromYear} · U.S. Census retail sales`}
        >
          <Feedback {...market} />
          {industryData && (
            <>
              <div className="research-signal">
                <strong>{industryData.name}</strong>
                <span className="chart-pill">
                  {signed(industryData.yearlyChange)} year over year
                </span>
              </div>
              <p className="muted small">
                {monthLabel(industryData.from)} – {monthLabel(industryData.to)}{" "}
                · Source: {industryData.apiMode}
                {industryData.sectorBenchmark &&
                  ` · ${industryData.sectorBenchmark.symbol} ETF ${signed(industryData.sectorBenchmark.yearlyChange)} YoY`}
              </p>
              <Trend
                data={industryData.trend}
                unit="number"
                type="line"
                domain={["dataMin - 5", "dataMax + 5"]}
                height={220}
                series={[["index", "Sales index (start = 100)"]]}
              />
              <p className="market-source">
                Start month indexed to 100.{" "}
                <a href={industryData.source} target="_blank" rel="noreferrer">
                  View series on FRED
                </a>
              </p>
            </>
          )}
        </Card>

        <Card
          title="What sells well vs. cooling now"
          caption={
            signalData
              ? `Live 8-week product momentum in ${signalData.industryName} (click any to test)`
              : "Checking live product signals…"
          }
        >
          <Feedback {...signals} />
          {signalData &&
            (signalData.signals?.length ? (
              <div className="signals-columns">
                <div>
                  <h3 className="signal-heading up">
                    <TrendingUp size={15} /> Trending up (likely to sell well)
                  </h3>
                  <div className="signal-list">
                    {signalData.sellingWell.map((item) => (
                      <button
                        key={item.key}
                        type="button"
                        className="signal-item positive"
                        onClick={() => pickProduct(item)}
                      >
                        <div>
                          <strong>{item.title}</strong>
                          <small>{item.note}</small>
                        </div>
                        <span className="signal-change up">
                          {signed(item.change)}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
                <div>
                  <h3 className="signal-heading down">
                    <TrendingDown size={15} /> Cooling / slower demand
                  </h3>
                  <div className="signal-list">
                    {signalData.cooling.map((item) => (
                      <button
                        key={item.key}
                        type="button"
                        className="signal-item negative"
                        onClick={() => pickProduct(item)}
                      >
                        <div>
                          <strong>{item.title}</strong>
                          <small>{item.note}</small>
                        </div>
                        <span className="signal-change down">
                          {signed(item.change)}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            ) : (
              <Empty title="Live product signals temporarily unavailable">
                Search any product above to check its individual demand trend.
              </Empty>
            ))}
        </Card>
      </div>

      {watchlist}
    </>
  );
}
