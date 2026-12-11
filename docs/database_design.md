# MySQL database design

```mermaid
erDiagram
  USERS ||--o| USER_SETTINGS : configures
  USERS ||--o{ SESSIONS : signs_in
  USERS ||--o{ CATEGORIES : owns
  CATEGORIES ||--o{ PRODUCTS : classifies
  USERS ||--o{ PRODUCTS : owns
  USERS ||--o{ CUSTOMERS : owns
  CUSTOMERS ||--o{ ORDERS : places
  USERS ||--o{ ORDERS : owns
  ORDERS ||--|{ ORDER_ITEMS : contains
  PRODUCTS ||--o{ ORDER_ITEMS : appears_in
  USERS ||--o{ EXPENSES : records
  USERS ||--o{ SIMULATIONS : saves
  USERS ||--o{ BUSINESS_INSIGHTS : generates
  USERS ||--o{ UPLOAD_HISTORY : imports
  USERS ||--o{ REPORTS : generates
```

| Entity            | Key fields and indexes                                                                          |
| ----------------- | ----------------------------------------------------------------------------------------------- |
| users             | Unique email, password hash, display currency, timestamps and session version                   |
| categories        | Unique category name in a workspace and composite ownership key                                 |
| products          | Unique workspace SKU, category ownership key, current prices and archive status                 |
| customers         | Unique name and region per workspace and composite ownership key                                |
| orders            | Unique workspace reference, tenant customer key and date index                                  |
| order_items       | Order and product ownership keys, one row per product and order, historical prices and discount |
| expenses          | Type, category, amount and tenant-date index                                                    |
| simulations       | Named JSON snapshots of baseline, assumptions and outcomes                                      |
| business_insights | Rule, severity, supporting data, intended action and timestamp                                  |
| upload_history    | Filename, counts, final status and timestamp                                                    |
| user_settings     | One row per user with theme, notification preference and insight thresholds                     |
| reports           | Report type, period, rows and summary captured as JSON                                          |
| sessions          | UUID of each live JWT session and its expiration                                                |

Prices and amounts use `DECIMAL(14,2)`. Discounts use `DECIMAL(5,2)`. Composite foreign keys keep order items, orders, customers, products and categories within the same workspace. The API archives products to keep historical joins available.

## SQL examples

```sql
-- Monthly revenue and gross profit for one workspace, with an inclusive date range
SELECT DATE_FORMAT(o.order_date, '%Y-%m') AS month,
       SUM(ROUND(i.quantity * i.unit_selling_price * (1 - i.discount_percentage / 100), 2)) AS revenue,
       SUM(ROUND(i.quantity * i.unit_selling_price * (1 - i.discount_percentage / 100), 2)
           - i.quantity * i.unit_cost_price) AS gross_profit
FROM orders AS o
JOIN order_items AS i ON i.order_id = o.id AND i.user_id = o.user_id
WHERE o.user_id = 1 AND o.order_date BETWEEN '2025-01-01' AND '2025-12-31'
GROUP BY month
ORDER BY month;

-- Category sales by units
SELECT c.category_name, SUM(i.quantity) AS units
FROM order_items AS i
JOIN products AS p ON p.id = i.product_id AND p.user_id = i.user_id
JOIN categories AS c ON c.id = p.category_id AND c.user_id = p.user_id
WHERE i.user_id = 1
GROUP BY c.id, c.category_name
ORDER BY units DESC;

-- Workspace operating expenses by type
SELECT expense_type, SUM(amount) AS operating_cost
FROM expenses
WHERE user_id = 1 AND expense_date BETWEEN '2025-01-01' AND '2025-12-31'
GROUP BY expense_type;
```
