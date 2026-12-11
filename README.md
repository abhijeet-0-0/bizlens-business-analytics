# BizLens

**Test a product idea with real-time market data — built on the MERN stack.**

BizLens helps aspiring store owners and small businesses follow a simple 4-step decision workflow:

1. **Select a business approach** (e.g., Hardware store, Grocery, Electronics, Retail, Restaurants) to inspect live U.S. Census retail sales trends from **2024 – present** and see which products are **selling well vs. cooling** right now.
2. **Select or search a product** to check its live 8-week consumer interest, news headlines, and whether it is a good opportunity or risky compared to alternatives.
3. **Track sale value, profit or loss** in **Product Profit** — categories are grouped cleanly, and charts activate only when you pick a product.
4. **Compare better products** side by side in Market Explorer and Product Profit, or test pricing and costs in the **Profit Simulator**.

## Stack (MERN)

- **MongoDB** & **Mongoose 9** (`backend/models/schemas.js`)
- **Express 5** REST API (`backend/app.js`, `backend/routes/api.js`)
- **React 19**, Vite, Tailwind CSS, Recharts, Framer Motion (`frontend/`)
- **Node.js 22+**, JWT cookie sessions, bcrypt, Helmet, Multer, Papa Parse, SheetJS, PDFKit

## Real-Time Market APIs

BizLens works out of the box with live public data and supports optional API keys in `.env` for deeper signals:

| Source | Role | Config |
| :--- | :--- | :--- |
| **FRED / U.S. Census Bureau** | Live monthly industry retail sales (from 2024 onwards) | Built-in public feed, or set `FRED_API_KEY` for official JSON API |
| **Wikimedia Pageviews & Search** | Live 8-week product attention & business-type winners vs. cooling | Built-in public API (no key needed) |
| **Google News Live RSS** | Recent market headlines for your searched product | Built-in public feed (no key needed) |
| **Alpha Vantage** *(optional)* | Sector ETF benchmark & live market news sentiment | Set `ALPHAVANTAGE_API_KEY` in `.env` |
| **SerpApi** *(optional)* | Google Trends & Google Shopping live retail price range | Set `SERPAPI_KEY` in `.env` |

## Quick Start

1. Copy `.env.example` to `.env` in the repository root and set `JWT_SECRET` (32+ chars) and `MONGODB_URI` (defaults to `mongodb://127.0.0.1:27017/bizlens`).
2. Start MongoDB (via Docker Compose or a local MongoDB instance), install dependencies, and run:

   ```sh
   npm install
   docker compose up -d --wait mongo
   npm run db:init
   npm run dev
   ```

3. Open `http://localhost:5173` and click **Open editable demo** for full evaluator access (add, edit, import, delete products/sales/expenses, or reset the demo anytime).

## Tests & Verification

```sh
npm run lint
npm test
npm run build
```

To run MongoDB integration tests against a dedicated `_test` database:

```sh
MONGODB_URI=mongodb://127.0.0.1:27017/bizlens_test RUN_DB_TESTS=1 node --env-file=.env --test backend/tests/*.test.js
```

Source released under the [MIT license](LICENSE).
