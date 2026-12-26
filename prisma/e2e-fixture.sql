-- Fully synthetic E2E stress fixture for TrackCrow.
-- Loaded by `node scripts/local-db.mjs e2e-reset` into `trackcrow_e2e_test`.
-- Zero real personal data. Deterministic UUIDs and frozen IST timestamps anchored
-- at 2026-12-26T10:30:00+05:30 (2026-12-26T05:00:00Z) so charts, MoM deltas, and
-- screenshots never drift.

BEGIN;

CREATE OR REPLACE FUNCTION fixture_uuid(label text) RETURNS uuid LANGUAGE sql IMMUTABLE AS $$
  SELECT (
    substr(md5(label), 1, 8) || '-' ||
    substr(md5(label), 9, 4) || '-4' ||
    substr(md5(label), 14, 3) || '-8' ||
    substr(md5(label), 18, 3) || '-' ||
    substr(md5(label), 21, 12)
  )::uuid
$$;

-- Two synthetic users: primary stress user and empty Day-1 user.
INSERT INTO "user" (uuid, email, name, provider, "createdAt", "updatedAt")
VALUES
  (
    'e2e00000-0000-4000-8000-000000000001',
    'e2e-stress@trackcrow.invalid',
    'E2E Stress User',
    'e2e-fixture',
    '2026-11-01 00:00:00+00',
    '2026-12-26 05:00:00+00'
  ),
  (
    'e2e00000-0000-4000-8000-000000000002',
    'e2e-empty@trackcrow.invalid',
    'E2E Empty User',
    'e2e-fixture',
    '2026-12-26 05:00:00+00',
    '2026-12-26 05:00:00+00'
  );

-- Primary stress user accounts.
INSERT INTO account (uuid, user_uuid, name, normalized_name, "createdAt", "updatedAt")
SELECT
  fixture_uuid('account:' || a.name),
  'e2e00000-0000-4000-8000-000000000001',
  a.name,
  lower(a.name),
  '2026-11-01 00:00:00+00',
  '2026-12-26 05:00:00+00'
FROM (VALUES ('Everyday Savings'), ('Rewards Credit Card'), ('Cash')) AS a(name);

-- Standard categories for both users.
INSERT INTO category (uuid, user_uuid, name, "createdAt", "updatedAt")
SELECT
  fixture_uuid('category:' || u.uuid || ':' || c.name),
  u.uuid,
  c.name,
  '2026-11-01 00:00:00+00',
  '2026-12-26 05:00:00+00'
FROM "user" u
CROSS JOIN (
  VALUES ('Food'), ('Essentials'), ('Transport'), ('Shopping'), ('Housing'), ('Utilities')
) AS c(name)
WHERE u.uuid IN (
  'e2e00000-0000-4000-8000-000000000001',
  'e2e00000-0000-4000-8000-000000000002'
);

-- Standard subcategories for both users.
INSERT INTO subcategory (uuid, user_uuid, "categoryId", name, "createdAt", "updatedAt")
SELECT
  fixture_uuid('subcategory:' || c.user_uuid || ':' || c.name || ':' || s.name),
  c.user_uuid,
  c.id,
  s.name,
  '2026-11-01 00:00:00+00',
  '2026-12-26 05:00:00+00'
FROM category c
JOIN (
  VALUES
    ('Food', 'Breakfast'),
    ('Food', 'Lunch'),
    ('Food', 'Dinner'),
    ('Food', 'Snacks'),
    ('Essentials', 'Groceries'),
    ('Essentials', 'Household'),
    ('Essentials', 'Pharmacy'),
    ('Essentials', 'Others'),
    ('Transport', 'Cab'),
    ('Transport', 'Auto'),
    ('Transport', 'Fuel'),
    ('Transport', 'Others'),
    ('Shopping', 'Apparel'),
    ('Shopping', 'Gadgets'),
    ('Shopping', 'Gifts'),
    ('Shopping', 'Others'),
    ('Housing', 'Rent'),
    ('Housing', 'Maintenance'),
    ('Housing', 'Repairs'),
    ('Utilities', 'Electricity'),
    ('Utilities', 'Internet'),
    ('Utilities', 'Mobile'),
    ('Utilities', 'Water')
) AS s(category_name, name)
  ON c.name = s.category_name
WHERE c.user_uuid IN (
  'e2e00000-0000-4000-8000-000000000001',
  'e2e00000-0000-4000-8000-000000000002'
);

-- 1,350 payees for the stress user: 6 realistic/edge-case payees + 1,344 generated payees.
INSERT INTO recipient (uuid, user_uuid, "displayName", normalized_name, note, "createdAt", "updatedAt")
SELECT
  fixture_uuid('recipient:' || r.key),
  'e2e00000-0000-4000-8000-000000000001',
  r.display_name,
  lower(r.display_name),
  r.note,
  '2026-11-01 00:00:00+00',
  '2026-12-26 05:00:00+00'
FROM (
  SELECT
    'named:swiggy-upi' AS key,
    'Swiggy UPI' AS display_name,
    'Primary food delivery UPI handle.' AS note
  UNION ALL
  SELECT
    'named:swiggy-bangalore',
    'SWIGGY*BANGALORE',
    'Duplicate merchant label from card/UPI gateway.'
  UNION ALL
  SELECT
    'named:swiggy-ltd',
    'Swiggy Ltd',
    'Corporate settlement name for duplicate payee testing.'
  UNION ALL
  SELECT
    'named:long-merchant',
    'The International House of Extremely Long Merchant Names and Payment Aliases Pvt Ltd',
    'Alias: International House Merchant Services Bengaluru — long note for truncation checks.'
  UNION ALL
  SELECT
    'named:heavy-payee',
    'Metro Market',
    'High-frequency daily grocery and household payee (>100 payments).'
  UNION ALL
  SELECT
    'named:rent-payee',
    'Skyline Apartments Rent',
    'Monthly apartment rent transfer.'
  UNION ALL
  SELECT
    'generated:' || lpad(i::text, 4, '0'),
    'Synthetic Merchant ' || lpad(i::text, 4, '0'),
    CASE WHEN i % 25 = 0 THEN 'Synthetic neighbourhood merchant #' || i ELSE NULL END
  FROM generate_series(1, 1344) AS i
) AS r;

-- Payee identifiers including duplicate UPI VPAs and long aliases.
INSERT INTO recipient_identifier (
  uuid, user_uuid, recipient_id, kind, value, normalized_value, "createdAt", "updatedAt"
)
SELECT
  fixture_uuid('identifier:' || i.display_name || ':' || i.kind || ':' || i.value),
  r.user_uuid,
  r.id,
  i.kind::"RecipientIdentifierKind",
  i.value,
  lower(i.value),
  '2026-11-01 00:00:00+00',
  '2026-12-26 05:00:00+00'
FROM (
  VALUES
    ('Swiggy UPI', 'UPI_ID', 'swiggy@icici'),
    ('Swiggy UPI', 'TEXT', 'SWIGGY INSTAMART'),
    ('SWIGGY*BANGALORE', 'TEXT', 'SWIGGY*BANGALORE'),
    ('SWIGGY*BANGALORE', 'UPI_ID', 'swiggy.blr@icici'),
    ('Swiggy Ltd', 'CARD_MERCHANT', 'Swiggy Ltd'),
    (
      'The International House of Extremely Long Merchant Names and Payment Aliases Pvt Ltd',
      'TEXT',
      'INTL HOUSE OF EXTREMELY LONG MERCHANT NAMES AND PAYMENT ALIASES BENGALURU'
    ),
    (
      'The International House of Extremely Long Merchant Names and Payment Aliases Pvt Ltd',
      'UPI_ID',
      'extremely.long.merchant.alias.bengaluru.payments@okicici'
    ),
    ('Metro Market', 'UPI_ID', 'metro.market@okdemo'),
    ('Metro Market', 'TEXT', 'METRO MARKET RETAIL'),
    ('Skyline Apartments Rent', 'UPI_ID', 'skyline.rent@okdemo')
) AS i(display_name, kind, value)
JOIN recipient r
  ON r.user_uuid = 'e2e00000-0000-4000-8000-000000000001'
 AND r.normalized_name = lower(i.display_name);

-- Rules covering enabled, paused, ignore, and NEEDS_REPAIR states.
INSERT INTO rule (
  uuid, user_uuid, recipient_id, category_id, subcategory_id,
  name, is_enabled, action_status, action_type, "createdAt", "updatedAt"
)
SELECT
  fixture_uuid('rule:' || rr.name),
  r.user_uuid,
  r.id,
  c.id,
  s.id,
  rr.name,
  rr.enabled,
  rr.status::"RuleActionStatus",
  rr.action::"RuleActionType",
  '2026-11-05 00:00:00+00',
  '2026-12-20 00:00:00+00'
FROM (
  VALUES
    ('Swiggy dinners', 'Swiggy UPI', 'Food', 'Dinner', true, 'VALID', 'CATEGORIZE'),
    ('Metro Market groceries', 'Metro Market', 'Essentials', 'Groceries', true, 'VALID', 'CATEGORIZE'),
    ('Paused Swiggy Bangalore rule', 'SWIGGY*BANGALORE', 'Food', 'Lunch', false, 'VALID', 'CATEGORIZE'),
    ('Ignore Swiggy Ltd duplicates', 'Swiggy Ltd', NULL, NULL, true, 'VALID', 'IGNORE'),
    (
      'Broken long-merchant rule',
      'The International House of Extremely Long Merchant Names and Payment Aliases Pvt Ltd',
      NULL,
      NULL,
      false,
      'NEEDS_REPAIR',
      'CATEGORIZE'
    )
) AS rr(name, display_name, category_name, subcategory_name, enabled, status, action)
JOIN recipient r
  ON r.user_uuid = 'e2e00000-0000-4000-8000-000000000001'
 AND r.normalized_name = lower(rr.display_name)
LEFT JOIN category c
  ON c.user_uuid = r.user_uuid
 AND c.name = rr.category_name
LEFT JOIN subcategory s
  ON s."categoryId" = c.id
 AND s.name = rr.subcategory_name;

-- 1) 140 uncategorized payments across Nov & Dec 2026 with payee clusters for Review testing.
--    Cluster 1 (Swiggy UPI, 45 rows) includes an unusual outlier (₹12,450.00) at i = 1.
INSERT INTO "transaction" (
  uuid, user_uuid, recipient_id, category_id, subcategory_id, account_id,
  classification_source, classification_rule_id, classification_changed_at,
  amount, currency, type, source, recipient_raw, recipient_name, reference, remarks,
  "timestamp", "createdAt", "updatedAt"
)
SELECT
  fixture_uuid('tx:uncat:' || lpad(i::text, 3, '0')),
  r.user_uuid,
  r.id,
  NULL,
  NULL,
  a.id,
  NULL,
  NULL,
  NULL,
  CASE
    WHEN i = 1 THEN 12450.00
    WHEN i % 15 = 0 THEN (110 + ((i * 23) % 420))::numeric + 0.50
    WHEN i % 17 = 0 THEN (90 + ((i * 19) % 380))::numeric + 0.75
    ELSE (45 + ((i * 37) % 515))::numeric
  END,
  'INR',
  CASE
    WHEN i % 11 = 0 THEN 'CARD'::"TransactionType"
    WHEN i % 19 = 0 THEN 'CASH'::"TransactionType"
    ELSE 'UPI'::"TransactionType"
  END,
  CASE WHEN i % 19 = 0 THEN 'MANUAL'::"TransactionSource" ELSE 'SMS'::"TransactionSource" END,
  raw_label,
  r."displayName",
  'E2E-UNCAT-' || lpad(i::text, 4, '0'),
  CASE
    WHEN i = 1 THEN 'Team dinner catering outlier'
    WHEN i % 20 = 0 THEN 'Quick unfiled check'
    ELSE NULL
  END,
  ('2026-12-26 10:15:00+05:30'::timestamptz)
    - make_interval(days => ((i - 1) % 52), mins => ((i * 17) % 360)),
  '2026-12-26 05:00:00+00',
  '2026-12-26 05:00:00+00'
FROM (
  SELECT
    i,
    CASE
      WHEN i <= 45 THEN 'Swiggy UPI'
      WHEN i <= 80 THEN 'SWIGGY*BANGALORE'
      WHEN i <= 110 THEN 'Swiggy Ltd'
      WHEN i <= 130 THEN 'The International House of Extremely Long Merchant Names and Payment Aliases Pvt Ltd'
      ELSE 'Synthetic Merchant ' || lpad((i - 130)::text, 4, '0')
    END AS target_name,
    CASE
      WHEN i <= 45 THEN 'swiggy@icici'
      WHEN i <= 80 THEN 'SWIGGY*BANGALORE'
      WHEN i <= 110 THEN 'Swiggy Ltd'
      WHEN i <= 130 THEN 'INTL HOUSE OF EXTREMELY LONG MERCHANT NAMES AND PAYMENT ALIASES BENGALURU'
      ELSE 'merchant' || lpad((i - 130)::text, 4, '0') || '@okdemo'
    END AS raw_label,
    CASE
      WHEN i % 19 = 0 THEN 'Cash'
      WHEN i % 11 = 0 THEN 'Rewards Credit Card'
      ELSE 'Everyday Savings'
    END AS account_name
  FROM generate_series(1, 140) AS i
) AS spec
JOIN recipient r
  ON r.user_uuid = 'e2e00000-0000-4000-8000-000000000001'
 AND r.normalized_name = lower(spec.target_name)
JOIN account a
  ON a.user_uuid = r.user_uuid
 AND a.name = spec.account_name;

-- 2) Equal-amount payments spanning pagination boundaries (₹250.00 repeated 58 times)
--    plus explicit paise precision rows (₹184.50, ₹99.75) and mixed classification sources.
INSERT INTO "transaction" (
  uuid, user_uuid, recipient_id, category_id, subcategory_id, account_id,
  classification_source, classification_rule_id, classification_changed_at,
  amount, currency, type, source, recipient_raw, recipient_name, reference, remarks,
  "timestamp", "createdAt", "updatedAt"
)
SELECT
  fixture_uuid('tx:page:' || lpad(i::text, 3, '0')),
  r.user_uuid,
  r.id,
  c.id,
  s.id,
  a.id,
  CASE
    WHEN i % 3 = 0 THEN 'MANUAL'::"ClassificationSource"
    WHEN i % 3 = 1 THEN 'SUGGESTION'::"ClassificationSource"
    ELSE 'RULE'::"ClassificationSource"
  END,
  CASE WHEN i % 3 = 2 THEN ru.id ELSE NULL END,
  '2026-12-26 04:00:00+00',
  CASE
    WHEN i <= 58 THEN 250.00
    WHEN i = 59 THEN 184.50
    ELSE 99.75
  END,
  'INR',
  'UPI'::"TransactionType",
  'SMS'::"TransactionSource",
  'swiggy@icici',
  r."displayName",
  'E2E-PAGE-' || lpad(i::text, 3, '0'),
  CASE WHEN i = 59 THEN 'Paise test 184.50' WHEN i = 60 THEN 'Paise test 99.75' ELSE NULL END,
  ('2026-12-25 21:00:00+05:30'::timestamptz)
    - make_interval(days => ((i - 1) % 24), mins => (i * 7)),
  '2026-12-26 05:00:00+00',
  '2026-12-26 05:00:00+00'
FROM generate_series(1, 60) AS i
JOIN recipient r
  ON r.user_uuid = 'e2e00000-0000-4000-8000-000000000001'
 AND r.normalized_name = 'swiggy upi'
JOIN account a
  ON a.user_uuid = r.user_uuid
 AND a.name = 'Rewards Credit Card'
JOIN category c
  ON c.user_uuid = r.user_uuid
 AND c.name = 'Food'
JOIN subcategory s
  ON s."categoryId" = c.id
 AND s.name = 'Dinner'
LEFT JOIN rule ru
  ON ru.user_uuid = r.user_uuid
 AND ru.recipient_id = r.id
 AND ru.name = 'Swiggy dinners';

-- 3) Heavy payee with 120 payments across Nov & Dec 2026 (ordinary ₹40–₹600 daily spend).
INSERT INTO "transaction" (
  uuid, user_uuid, recipient_id, category_id, subcategory_id, account_id,
  classification_source, classification_rule_id, classification_changed_at,
  amount, currency, type, source, recipient_raw, recipient_name, reference, remarks,
  "timestamp", "createdAt", "updatedAt"
)
SELECT
  fixture_uuid('tx:heavy:' || lpad(i::text, 3, '0')),
  r.user_uuid,
  r.id,
  c.id,
  s.id,
  a.id,
  CASE
    WHEN i % 3 = 0 THEN 'MANUAL'::"ClassificationSource"
    WHEN i % 3 = 1 THEN 'SUGGESTION'::"ClassificationSource"
    ELSE 'RULE'::"ClassificationSource"
  END,
  CASE WHEN i % 3 = 2 THEN ru.id ELSE NULL END,
  '2026-12-26 04:00:00+00',
  (40 + ((i * 29) % 561))::numeric
    + CASE WHEN i % 9 = 0 THEN 0.50 WHEN i % 13 = 0 THEN 0.75 ELSE 0 END,
  'INR',
  'UPI'::"TransactionType",
  'SMS'::"TransactionSource",
  'metro.market@okdemo',
  r."displayName",
  'E2E-HEAVY-' || lpad(i::text, 3, '0'),
  NULL,
  CASE
    WHEN i <= 60 THEN ('2026-11-01 09:30:00+05:30'::timestamptz) + make_interval(days => ((i - 1) % 29), mins => (i * 11) % 600)
    ELSE ('2026-12-01 09:30:00+05:30'::timestamptz) + make_interval(days => ((i - 61) % 25), mins => (i * 11) % 600)
  END,
  '2026-12-26 05:00:00+00',
  '2026-12-26 05:00:00+00'
FROM generate_series(1, 120) AS i
JOIN recipient r
  ON r.user_uuid = 'e2e00000-0000-4000-8000-000000000001'
 AND r.normalized_name = 'metro market'
JOIN account a
  ON a.user_uuid = r.user_uuid
 AND a.name = 'Everyday Savings'
JOIN category c
  ON c.user_uuid = r.user_uuid
 AND c.name = 'Essentials'
JOIN subcategory s
  ON s."categoryId" = c.id
 AND s.name = 'Groceries'
LEFT JOIN rule ru
  ON ru.user_uuid = r.user_uuid
 AND ru.recipient_id = r.id
 AND ru.name = 'Metro Market groceries';

-- 4) Single-day ₹45,000 rent outlier in Dec 2026 amidst ₹40–₹600 daily UPI transactions
--    spanning Nov & Dec 2026 for MoM comparison.
INSERT INTO "transaction" (
  uuid, user_uuid, recipient_id, category_id, subcategory_id, account_id,
  classification_source, classification_rule_id, classification_changed_at,
  amount, currency, type, source, recipient_raw, recipient_name, reference, remarks,
  "timestamp", "createdAt", "updatedAt"
)
SELECT
  fixture_uuid('tx:rent:dec-2026'),
  r.user_uuid,
  r.id,
  c.id,
  s.id,
  a.id,
  'MANUAL'::"ClassificationSource",
  NULL,
  '2026-12-05 05:00:00+00',
  45000.00,
  'INR',
  'NETBANKING'::"TransactionType",
  'MANUAL'::"TransactionSource",
  'skyline.rent@okdemo',
  r."displayName",
  'E2E-RENT-202612',
  'Monthly apartment rent',
  '2026-12-05 10:15:00+05:30'::timestamptz,
  '2026-12-26 05:00:00+00',
  '2026-12-26 05:00:00+00'
FROM recipient r
JOIN account a
  ON a.user_uuid = r.user_uuid
 AND a.name = 'Everyday Savings'
JOIN category c
  ON c.user_uuid = r.user_uuid
 AND c.name = 'Housing'
JOIN subcategory s
  ON s."categoryId" = c.id
 AND s.name = 'Rent'
WHERE r.user_uuid = 'e2e00000-0000-4000-8000-000000000001'
  AND r.normalized_name = 'skyline apartments rent';

INSERT INTO "transaction" (
  uuid, user_uuid, recipient_id, category_id, subcategory_id, account_id,
  classification_source, classification_rule_id, classification_changed_at,
  amount, currency, type, source, recipient_raw, recipient_name, reference, remarks,
  "timestamp", "createdAt", "updatedAt"
)
SELECT
  fixture_uuid('tx:daily:' || lpad(i::text, 3, '0')),
  r.user_uuid,
  r.id,
  c.id,
  s.id,
  a.id,
  CASE WHEN i % 2 = 0 THEN 'MANUAL'::"ClassificationSource" ELSE 'SUGGESTION'::"ClassificationSource" END,
  NULL,
  '2026-12-26 04:00:00+00',
  (40 + ((i * 41) % 561))::numeric,
  'INR',
  'UPI'::"TransactionType",
  'SMS'::"TransactionSource",
  'merchant' || lpad(((i % 20) + 1)::text, 4, '0') || '@okdemo',
  r."displayName",
  'E2E-DAILY-' || lpad(i::text, 3, '0'),
  NULL,
  CASE
    WHEN i <= 30 THEN ('2026-11-01 11:00:00+05:30'::timestamptz) + make_interval(days => (i - 1), mins => (i * 13) % 480)
    ELSE ('2026-12-01 11:00:00+05:30'::timestamptz) + make_interval(days => ((i - 31) % 25), mins => (i * 13) % 480)
  END,
  '2026-12-26 05:00:00+00',
  '2026-12-26 05:00:00+00'
FROM generate_series(1, 55) AS i
JOIN recipient r
  ON r.user_uuid = 'e2e00000-0000-4000-8000-000000000001'
 AND r.normalized_name = 'synthetic merchant ' || lpad(((i % 20) + 1)::text, 4, '0')
JOIN account a
  ON a.user_uuid = r.user_uuid
 AND a.name = CASE WHEN i % 5 = 0 THEN 'Cash' ELSE 'Everyday Savings' END
JOIN category c
  ON c.user_uuid = r.user_uuid
 AND c.name = CASE
   WHEN i % 4 = 0 THEN 'Transport'
   WHEN i % 4 = 1 THEN 'Food'
   WHEN i % 4 = 2 THEN 'Utilities'
   ELSE 'Shopping'
 END
JOIN subcategory s
  ON s."categoryId" = c.id
 AND s.name = CASE
   WHEN i % 4 = 0 THEN 'Auto'
   WHEN i % 4 = 1 THEN 'Snacks'
   WHEN i % 4 = 2 THEN 'Mobile'
   ELSE 'Others'
 END;

DROP FUNCTION fixture_uuid(text);

COMMIT;
