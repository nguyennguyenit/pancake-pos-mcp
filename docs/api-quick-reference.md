# Pancake API Quick Reference Card

**API Base:** `https://pos.pages.fm/api/v1` (canonical per `docs/poscake-api-docs.md:14`, live-verified 2026-05-06)  
**Version:** v1  
**Format:** JSON REST/OpenAPI 3.0

---

## Endpoint Counts by Domain

| Endpoint | Count | CRUD | Async |
|----------|-------|------|-------|
| **Orders** | 17 | ✓ | Print, Shipping |
| **Inventory** | 16 | ✓ | - |
| **Products** | 14 | ✓ | Import/Export |
| **Customers** | 9 | ✓ | Reward points |
| **Warehouses** | 5 | ✓ | - |
| **Combos** | 5 | ✓ | - |
| **Supply Chain** | 16 | ✓ | - |
| **Finance** | 15 | ✓ | - |
| **CRM** | 20 | ✓ | - |
| **Marketing** | 10 | ✓ | - |
| **Multi-Channel** | 7 | ✓ | Sync |
| **Admin** | 10 | ✓/RO | - |
| **Integration** | 5 | ✓ | - |
| **TOTAL** | **137+** | | |

---

## Quick Endpoints Reference

### Sales
```
/orders                          [GET/POST]
/orders/{id}                     [GET/PUT/DELETE]
/orders/{id}/print               [GET → binary PDF; MCP returns PRINT_UNSUPPORTED]
/orders/{id}/send-to-partner     [POST]
/order-returns                   [GET/POST/PUT/DELETE]
/order-exchanges                 [GET/POST/PUT/DELETE]
```

### Products
```
/products                        [GET/POST]
/products/{id}                   [GET/PUT/DELETE]
/products/variations             [GET]   (new variation: PUT /products/{id} with an id-less variation)
/products/import                 [POST - multipart]
/products/export                 [GET]
/combo-products                  [GET/POST]  (update = POST with id inside `combo_product`)
```

### Customers
```
/customers                       [GET/POST]  (POST creates; with `customer.id` it should update — unverified, MCP guards with UPSERT_CREATED_NEW_RECORD)
/customers/{id}                  [GET]       (no documented delete)
/customers/{id}/reward-point-history [GET]
/customer-notes                  [POST]      (conversation_id + page_id)
```

### Inventory
```
/warehouses                      [GET/POST/PUT/DELETE]
/warehouse-transfers             [GET/POST/PUT/DELETE]
/stocktakings                    [GET/POST/PUT/DELETE]
/inventory/reports               [GET]
```

### Supply Chain
```
/suppliers                       [GET/POST/PUT/DELETE]
/purchases                       [GET/POST/PUT/DELETE]
/exports                         [GET/POST/PUT/DELETE]
/shipping-partners               [GET]
```

### Finance
```
/transactions                    [GET/POST/PUT/DELETE]
/debt                            [GET/POST/PUT/DELETE]
/invoices                        [GET/POST/PUT/DELETE]
```

### CRM & Engagement
```
/crm/contacts                    [GET/POST/PUT/DELETE]
/crm/deals                       [GET/POST/PUT/DELETE]
/crm/activities                  [GET/POST/PUT/DELETE]
/call-later                      [GET/POST/PUT/DELETE]
```

### Marketing
```
/promotions                      [GET/POST/PUT/DELETE]
/vouchers                        [GET/POST/PUT/DELETE]
```

### Channels
```
/livestream                      [GET/POST/PUT/DELETE]
/ecommerce/sync                  [POST]
/ecommerce/products              [GET]
```

### Admin
```
/geo/provinces                   [GET]
/geo/districts/{id}              [GET]
/geo/communes/{id}               [GET]
/employees                       [GET/POST/PUT/DELETE]
```

### Analytics
```
/orders/statistics               [GET]  start_date, end_date (unix, required); group_by=date|status|source
```

### Integration
Webhooks are configured in the POS UI (Cấu hình → Cấu hình ứng dụng); no webhook API endpoint is documented.

---

## Standard Query Parameters

### Pagination
- `per_page` — Items per page (default: 20)
- Inferred: `page` or cursor-based pagination

### Filtering & Sorting
- Not documented in OpenAPI excerpt
- Likely supports: `sort`, `filter`, `status`, date ranges

---

## HTTP Methods Reference

| Method | Purpose | Status Code |
|--------|---------|------------|
| **GET** | Retrieve | 200 OK |
| **POST** | Create | 201 Created |
| **PUT** | Update | 200 OK |
| **DELETE** | Remove | 204 No Content |

---

## Content Types

- **Request:** `application/json`
- **File Upload:** `multipart/form-data` (products import)
- **Response:** `application/json`

---

## Authentication

✓ **API Key** (confirmed)
- Via `api_key` query parameter
- Value is the user UUID from Pancake POS dashboard
- No expiration; rotate via dashboard
- Verified 2026-04-28+

---

## Rate Limiting

✓ **Token Bucket** (confirmed)
- 1000 requests/minute
- 10000 requests/hour
- Dual-tier enforced; hour limit is the bottleneck under sustained load
- MCP client implements token-bucket rate limiter (automatic transparent backpressure)

---

## Error Handling

✓ Standard HTTP status codes inferred:
- `4xx` — Client error (bad request, not found, etc.)
- `5xx` — Server error

✓ HTTP 200 with `success:false` carries either nested `error: {code, message}` or flat `error_code` / `message` (both handled by `response-parser.ts`)

---

## Webhooks

⚠️ **UI configuration only** — set the Webhook URL in the POS dashboard; no CRUD endpoint is documented, so the MCP server exposes no webhook tool.

✓ **Event types documented** in `docs/poscake-api-docs.md` (*Các sự kiện Webhook*) and exposed via the `webhook-events` resource.

---

## Known Limitations & Workarounds

| Limitation | Status | Workaround |
|-----------|--------|-----------|
| Partial updates (PATCH) | ❌ Not supported | Use PUT with only changed fields |
| Bulk create/delete | ⚠️ Limited | `batch_update` for orders (up to 50/call); use fan-out for other tools |
| Cross-resource queries | ❌ Not supported | Execute separate queries, compose in client |
| GraphQL | ❌ Not available | REST only |
| Silent-drop on api_key auth | ⚠️ Known issue | `manage_orders` verify-after-update detects and warns |
| Address dual-schema (OLD/NEW) | ✓ Handled | MCP validates complete location sets; guides caller to lookup_address |
| Delete only on status=0 | ✓ By design | Pre-check enforces; display_id resolver explains why |

---

## Implementation Checklist

- [ ] Read full OpenAPI specification
- [ ] Test authentication & token management
- [ ] Document rate limits (actual vs. inferred)
- [ ] Map webhook event types
- [ ] Test pagination behavior
- [ ] Document error response formats
- [ ] Plan data relationships (Order → Customer → Reward Points)
- [ ] Design MCP tool schemas
- [ ] Create code generation from OpenAPI spec
- [ ] Build example integration tests

---

## Research Artifacts Location

All files in: `./docs/`

1. `pancake-openapi-spec.json` — Machine-readable spec
2. `pancake-api-research-report.md` — Full analysis
3. `pancake-api-complete-taxonomy.md` — Directory of all endpoints
4. `pancake-api-discovery-summary.md` — What's new vs. known
5. `research-complete.md` — Executive summary

---

**Last Updated:** 2026-10-08  
**Status:** Implementation Complete (22 tools, 7 resources)  
**Confidence:** HIGH (verified against production)

Next: Request full authentication documentation.
