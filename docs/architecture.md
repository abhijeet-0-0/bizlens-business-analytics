# System architecture

```mermaid
flowchart LR
  A["Business user"] --> B["React, Vite and Recharts"]
  B --> C["Express REST API"]
  C --> D["MySQL 8.4"]
  C --> E["CSV, Excel and PDF"]
```

React Router loads public pages and protects the application workspace using the account context. Axios sends credentialed requests. Express authenticates, validates and routes each request to domain functions. MySQL computes financial aggregates using tenant-scoped joins and date filters. The report service streams generated PDFs and returns Excel or CSV files through authenticated routes.

| Layer                  | Responsibilities                                                                             |
| ---------------------- | -------------------------------------------------------------------------------------------- |
| Frontend               | Charts, filters, forms, keyboard navigation, theme, user feedback and live scenario controls |
| Routes and controllers | HTTP status codes, authorization, request decoding and response envelopes                    |
| Middleware             | Session verification, request limits, allowed origins and consistent errors                  |
| Services               | SQL analytics, import validation, scenarios, rules, forecasting and reports                  |
| Data models            | Parameterized queries, transactional writes and ownership checks                             |
| MySQL                  | Normalized records, DECIMAL values, foreign keys, unique constraints and durable state       |

## Import data flow

```mermaid
flowchart TD
  A["CSV or XLSX"] --> B["Read sheet and map columns"]
  B --> C["Validate rows and check duplicates"]
  C --> D{"Import confirmed"}
  D -->|Yes| E["Write valid rows and history in one transaction"]
  D -->|Review| F["Show preview and rejection reasons"]
  E --> G["Refresh dashboard analytics"]
```

## Use cases

```mermaid
flowchart LR
  A["Visitor"] --> B["Register, sign in or open demo"]
  B --> C["Explore analytics and forecasts"]
  C --> D["Run scenarios and export reports"]
  B --> E["Private account"]
  E --> F["Manage records and settings"]
  E --> G["Save scenarios and reports"]
```

## Financial scope

- Net sales are rounded per historical order item after discount. COGS is quantity times historical unit cost.
- Fixed and variable operating expenses are workspace-level records. Product, category, channel and region filters affect sales and COGS. Operating expenses still follow the chosen dates because their source records have no sales dimensions.
- Profitability uses net profit divided by revenue. Product-level margins use gross profit because operating expenses are not allocated to individual products.
- The multi-product break-even estimate assumes the same historical unit mix, average realised prices, direct costs and variable operating cost per unit.
- An absent or zero prior revenue produces an unavailable growth metric. Nonpositive contribution per unit produces an unavailable break-even estimate.
- Volume and demand growth are separate simulator inputs. Best and worst cases modify demand growth by ten percentage points from the base case within the input bounds.
