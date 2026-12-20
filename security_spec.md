# Security Specification — DokanFlow POS

## 1. Data Invariants
1. **Strict Multi-Tenant Isolation**: Every document inside `/users/{userId}/{collection}/{docId}` is readable and writable exclusively by `request.auth.uid == userId`.
2. **Verified Identity for Writes**: All write operations require `request.auth != null && request.auth.token.email_verified == true`.
3. **Owner & Timestamp Integrity**: `ownerId` must equal `request.auth.uid` on create and remain immutable on update. `createdAt` must equal `request.time` on create and remain immutable on update. `updatedAt` must equal `request.time` on create and update.
4. **No Shadow Fields**: Every `create` checks both `hasAll(...)` and `hasOnly(...)`. Every `update` wraps validation with `isValid[Entity](incoming())` and checks `affectedKeys().hasOnly(...)`.
5. **Path Hardening**: All document IDs (`userId`, `productId`, `customerId`, `paymentId`, `saleId`, `expenseId`, `settingId`) must pass `isValidId()` (`^[a-zA-Z0-9_\-]+$`, max 128 chars) on single-doc operations.
6. **Terminal State Lock on Invoices**: Once a sale `status` reaches `'voided'`, no further updates are permitted. Only `'completed' -> 'voided'` transitions are allowed on sale updates.
7. **Immutable Payment Records**: Due payment entries under `customers/{customerId}/payments/{paymentId}` are append-only (no update or delete) and require the parent customer document to exist.
8. **Bounded Arrays & Numbers**: Sale `items` list is bounded `1..100` entries, and the first item map is validated for required keys and types. All monetary quantities are bounded within sensible numeric ranges.

## 2. Adversarial Test Matrix ("Dirty Dozen")
1. Unauthenticated read of `/users/alice/products/p1` -> `PERMISSION_DENIED`
2. Cross-tenant read: `bob` reading `/users/alice/customers/c1` -> `PERMISSION_DENIED`
3. Unverified email write: `alice` (`email_verified: false`) creating a product -> `PERMISSION_DENIED`
4. Spoofed `ownerId`: `alice` creating `/users/alice/products/p1` with `ownerId: "bob"` -> `PERMISSION_DENIED`
5. Ghost/shadow field: `alice` creating a product with extra `isAdmin: true` -> `PERMISSION_DENIED`
6. Path ID poisoning: `alice` writing `/users/alice/products/bad id with spaces` -> `PERMISSION_DENIED`
7. Client timestamp spoofing: `alice` creating an expense with a hardcoded past `createdAt` -> `PERMISSION_DENIED`
8. Negative stock/price injection: `alice` updating a product with `sellPrice: -50` -> `PERMISSION_DENIED`
9. Re-opening voided invoice: `alice` updating a `status: 'voided'` sale back to `'completed'` -> `PERMISSION_DENIED`
10. Tampering with immutable payment: `alice` attempting to update or delete `/users/alice/customers/c1/payments/pay1` -> `PERMISSION_DENIED`
11. Unbounded items list: `alice` submitting a sale with 101 line items -> `PERMISSION_DENIED`
12. Unscoped root listing: any user listing `/users` or `/test/connection` -> `PERMISSION_DENIED`
