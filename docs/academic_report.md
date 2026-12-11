# BizLens

## Business Performance & Decision Analytics Dashboard

### Abstract

BizLens turns transaction and expense data into charts, financial indicators and scenario comparisons. It accepts CSV and Excel files and allows users to maintain records manually. The application uses React for the interface, Express for the REST API and MySQL for persistent storage and analytics. Its decision-support features include a what-if simulator, a configurable rule engine and statistical revenue forecasting. A labeled synthetic dataset supports reproducible demonstrations.

### Introduction and problem statement

Small businesses commonly collect sales and expense records across spreadsheets and channels. A sales total alone cannot explain whether growth is profitable. Manual reconciliation also slows comparisons between products, regions and time periods. The project addresses the need for an integrated system that connects source records, financial performance and decisions such as a discount or cost change.

### Existing and proposed systems

| Existing workflow                            | Proposed BizLens workflow                                                               |
| -------------------------------------------- | --------------------------------------------------------------------------------------- |
| Store monthly sales in separate spreadsheets | Import and validate transactions in a shared relational structure within one workspace  |
| Track revenue and expenses manually          | Compute costs and profitability from historic transaction prices and operating expenses |
| Estimate decisions in an ad hoc spreadsheet  | Use an explicit baseline and compare three parameterized scenarios                      |
| Interpret changes and future sales manually  | Generate explainable rule-based findings and compare basic forecasting methods          |

### Objectives

1. Build a responsive analytics dashboard using live SQL records.
2. Capture and validate sales, product, customer and expense data with workspace isolation.
3. Compare business performance across periods, categories, products, channels and regions.
4. Quantify the projected effect of user-specified demand, price and cost assumptions.
5. Provide explainable recommendations, sales projections and exportable reports.

### System requirements

Node.js 22.13 or newer, npm, MySQL 8.4 and a modern browser. Docker Compose is an optional way to start MySQL. An installed database provides an equivalent path. The solution runs locally without subscriptions. The frontend uses React Router, Context API, Tailwind CSS, Framer Motion and Recharts. The backend uses Express, MySQL2, JWT, bcrypt, Multer, Papa Parse, SheetJS and PDFKit.

### Architecture and data flow

[System architecture, import flow and use cases](architecture.md) show how a browser request reaches Express and MySQL. During import, the user selects a file and worksheet, maps columns, reviews validation results, and commits valid records. The server checks the live workspace for duplicate order references or expense rows. The accepted dataset and import history are written in one database transaction.

### Database design

[Full ER diagram, key relationships and SQL examples](database_design.md) document the normalized schema. The orders and order-items tables preserve the order header and line items. Products store current list values while order items store sale-time prices and costs. Composite foreign keys enforce matching account ownership across related rows.

### Frontend implementation

Public visitors can explore the landing page and open a shared demonstration session. Private accounts can import, manage and export their own data. React Context supplies user identity, theme and refresh notifications. Analytics pages display loading, error and empty states. Charts use Recharts, and Framer Motion provides entry transitions, animated counters, dialog transitions and reduced-motion support.

### Backend implementation and API communication

The API uses Express routers and validation middleware. JWT session claims identify the user and a revocable session row. Passwords are hashed with bcrypt. Ownership comes from the verified session. Queries scope resources using the account ID and use parameterized SQL. HTTP-only cookies and an allowed-origin check protect browser authentication. The API returns a consistent JSON envelope for data and errors. Binary export responses use their corresponding content types. See the [REST API documentation](api_documentation.md).

### Business analytics methodology

| Measure             | Calculation                                                              |
| ------------------- | ------------------------------------------------------------------------ |
| Line revenue        | Quantity × selling price × (1 − discount ÷ 100), rounded to two decimals |
| COGS                | Quantity × historical unit cost                                          |
| Gross profit        | Net revenue − COGS                                                       |
| Net profit          | Gross profit − operating expenses                                        |
| Net margin          | Net profit ÷ net revenue × 100                                           |
| Average order value | Net revenue ÷ distinct order count                                       |
| Revenue growth      | (Current revenue − previous revenue) ÷ previous revenue × 100            |
| Break-even quantity | Round up fixed costs ÷ positive contribution per unit                    |

For the multi-product estimate, contribution equals historical realised gross profit less variable operating expenses, divided by units. The estimate assumes the observed sales mix remains steady. Sales filters apply to orders and COGS. Workspace operating expenses are dated but unassigned to sales dimensions. Pareto analysis orders products by revenue and plots their cumulative share.

### What-if simulator

The initial controls use observed revenue per unit, COGS per unit, quantity, fixed and variable costs, and marketing outlay. The operator can change all eight assumptions. Projected units equal expected volume adjusted by user-entered demand growth. Projected gross profit deducts unit cost, and projected net profit also deducts operating costs. Best- and worst-case demand assumptions vary by ten percentage points subject to the app's bounds. If the unit contribution is zero or negative, no finite break-even is shown.

### Rule-based recommendation engine

The server evaluates thresholds for revenue decline, low product margin, product volume growth, high operating cost ratio and sales concentration. It also detects loss-making products and divergent trends between revenue and net profit. Each result records its trigger, evidence, severity, date and possible response. Rules can be reviewed and interpreted directly from their conditions.

### Forecasting methodology

The application supports a recursive three-month moving average, simple least-squares regression and an average historical growth rate. It needs at least three monthly observations. The rolling backtest only uses months occurring before the observation being predicted. MAE gives the average absolute error in currency units. MAPE uses only positive actual values. Partial months, changing sales mix and seasonality can make these projections volatile.

### Testing methodology

Unit tests check amounts, zero denominators, dated inputs, forecasts and dataset properties. Supertest exercises authenticated endpoints with MySQL, including registration, ownership, product and order modifications, import validation, exports, scenario snapshots and password changes. Vitest checks presentation formats. GitHub Actions installs the locked dependencies, starts MySQL, initializes the schema and runs lint, tests and the production build.

### Advantages

- Historical product costs survive catalogue updates.
- Readable evidence accompanies every insight.
- The simulator separates explicit demand changes from price changes.
- Rule-based insights and basic forecasting require no paid AI service.
- The demo dataset can be regenerated and imported into a private account for evaluation.

### Limitations

- The dataset is synthetic, and forecast performance on real data will vary.
- Operating expenses lack regional, product and channel allocations.
- Currency selection changes formatting only.
- A single workspace identity owns the business records. Team roles and approvals are future extensions.
- Forecast methods model only historical revenue. They do not account for external events.

### Future scope

Add category-level expense allocation, monthly reconciliation, team permissions, audit trails, scheduled reports, more advanced seasonal models and integration with ERP or point-of-sale systems.

### Conclusion

BizLens connects validated transaction data to financial analysis and explainable decisions in one application. It shows how frontend visualizations, a REST API and a relational database can support business intelligence, backed by reproducible sample data and automated tests.
