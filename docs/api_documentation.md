# REST API reference

The interactive Swagger UI is available at `http://localhost:4000/docs/`. The machine-readable contract is [openapi.json](openapi.json), also served at `/openapi.json`.

| Group          | Path                                      | Purpose                                                                   |
| -------------- | ----------------------------------------- | ------------------------------------------------------------------------- |
| System         | GET /api/health                           | Database readiness                                                        |
| Authentication | /api/auth                                 | Registration, login, demo, account and logout                             |
| Records        | /api/products, /api/orders, /api/expenses | Search, pagination, details and record changes                            |
| Market research | /api/market | Published industry sales, topic matching and dated product interest |
| Analytics      | /api/analytics                            | Overview, sales, products, profitability, filter dimensions and forecasts |
| Imports        | /api/upload                               | Multipart preview, commit and paginated history                           |
| Export         | GET /api/export                           | CSV or XLSX for orders, products and expenses                             |
| Simulations    | /api/simulations                          | Baseline, calculation, saved snapshots and PDF/CSV/XLSX exports           |
| Insights       | /api/insights                             | Live rules, stored findings and rule generation                           |
| Reports        | /api/reports                              | Types, preview, snapshots and downloads                                   |
| Preferences    | /api/settings                             | Profile, currency, thresholds, notifications and password                 |

JSON success responses use `{"data":...}`. Errors use `{"error":{"message":"..."}}` with validation details when applicable. Successful deletion returns HTTP 204. Invalid records and cross-workspace IDs receive appropriate 4xx responses.

Authentication sets an HTTP-only cookie. Use a cookie jar for CLI requests.

```sh
curl -c /tmp/bizlens.cookies -X POST http://localhost:4000/api/auth/demo
curl -b /tmp/bizlens.cookies "http://localhost:4000/api/analytics/sales?grain=month&region=Bengaluru"
curl -b /tmp/bizlens.cookies -F "kind=sales" -F "file=@datasets/sample_sales.csv" http://localhost:4000/api/upload/preview
```

Record lists accept `q`, `page` and `limit`. Analytics supports inclusive `from` and `to` dates and the `category`, `product`, `channel` and `region` dimensions. Use `compareFrom` and `compareTo` for a custom comparison. Forecasts accept `method=moving|linear|growth` and `horizon=1..18`. File contributions are limited to 5 MB and 6,000 rows. The import API accepts `file`, `kind`, `sheet` and `mapping` as multipart fields.


## Market research and product drilldown

- `GET /api/market/industry?industry=hardware` returns the latest published U.S. retail series, date coverage, year-over-year change and a monthly index.
- `GET /api/market/topics?q=cordless%20drill` lists Wikipedia topics. Pass a returned key to `GET /api/market/interest?topic=Drill` for the two 28-day windows, trend and source.
- `GET /api/analytics/product-catalog` lists products with their categories. `GET /api/analytics/product-detail?productId=1` returns scoped sales, gross profit and monthly activity for an owned product.
- `POST /api/auth/demo` opens a separate editable workspace without preloaded business records. It uses the same session and record routes as a registered workspace.
