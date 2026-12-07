require("dotenv").config();
const axios = require("axios");

// ============================================================
// CONFIG
// ============================================================

const SHOPIFY_STORE = process.env.SHOP;
const SHOPIFY_ACCESS_TOKEN = process.env.SHOPIFY_ACCESS_TOKEN_DISCOUNT;
const SHOPIFY_API_VERSION = "2025-07";

// Where radial-bundle.js's Express server is listening - a deployed
// URL (e.g. your Render web service) or http://localhost:3000 for a
// local run. This scanner only finds candidate orders and POSTs to
// it; it does not touch Shopify orders directly.
const BUNDLE_SERVER_URL =
  process.env.BUNDLE_SERVER_URL || "http://localhost:3000";

// Must match radial-bundle.js's BUNDLE_API_TOKEN exactly.
const BUNDLE_API_TOKEN = process.env.BUNDLE_API_TOKEN;

if (!BUNDLE_API_TOKEN) {
  console.error("Missing BUNDLE_API_TOKEN in .env - refusing to start without an auth secret.");
  process.exit(1);
}

// Regions where the bundling process applies.
const TARGET_COUNTRY_CODES = [
  "PL", // Poland
  "CZ", // Czech Republic
  "SK", // Slovakia
  "LT", // Lithuania
  "LV", // Latvia
  "EE", // Estonia
  "HU", // Hungary
  "RO", // Romania
  "BG", // Bulgaria
  "HR", // Croatia
  "SI", // Slovenia
];

// Orders are tagged with one of these once they're queued for bundling.
// If an order still carries the tag AND is unfulfilled/partially
// fulfilled, bundling was likely missed or left incomplete.
const TARGET_TAGS = ["Radial_Ready", "Simple Bundles - Bundle Order"];

const DELAY_BETWEEN_ORDERS_MS = 1000;
const MAX_ORDERS_PER_SCAN = 250;

// Posts a message for every order this scan processes, plus a run
// summary, to this Slack Incoming Webhook URL - for tracking only.
// Set SLACK_WEBHOOK_URL in .env; leave it unset to skip Slack entirely.
const SLACK_WEBHOOK_URL = process.env.SLACK_WEBHOOK_URL;

// ============================================================
// TEST OVERRIDE (optional)
// ============================================================
//
// Leave this empty to run the full automatic scan: every order
// tagged with one of TARGET_TAGS, unfulfilled/partially fulfilled,
// shipping to one of TARGET_COUNTRY_CODES.
//
// To instead test against specific orders only (ignoring the
// tag/country/fulfillment scan), list their Shopify order Names here,
// e.g. "#384910".
//
// ============================================================

const TEST_ORDER_NAMES = [];

if (!SHOPIFY_STORE) {
  console.error("Missing SHOP in .env");
  process.exit(1);
}

if (!SHOPIFY_ACCESS_TOKEN) {
  console.error("Missing SHOPIFY_ACCESS_TOKEN_DISCOUNT in .env");
  process.exit(1);
}

// ============================================================
// SHOPIFY GRAPHQL
// ============================================================

async function shopifyGraphQL(query, variables = {}) {
  const url = `https://${SHOPIFY_STORE}/admin/api/${SHOPIFY_API_VERSION}/graphql.json`;

  const response = await axios.post(
    url,
    { query, variables },
    {
      headers: {
        "Content-Type": "application/json",
        "X-Shopify-Access-Token": SHOPIFY_ACCESS_TOKEN,
      },
    }
  );

  if (response.data.errors) {
    console.error("Shopify GraphQL errors:", JSON.stringify(response.data.errors, null, 2));
    throw new Error("Shopify GraphQL request failed");
  }

  return response.data.data;
}

function getNumericId(gid) {
  if (!gid) {
    return null;
  }

  return gid.split("/").pop();
}

// ============================================================
// TODAY'S DATE RANGE
// ============================================================
//
// "Same day" = order created_at falls within the current calendar
// day (UTC). Only today's orders are scanned - anything older is
// left alone, even if it still matches every other criterion.
//
// ============================================================

function getTodayDateRangeQuery() {
  const now = new Date();
  const startOfDay = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  const startOfNextDay = new Date(startOfDay.getTime() + 24 * 60 * 60 * 1000);

  return `created_at:>='${startOfDay.toISOString()}' AND created_at:<'${startOfNextDay.toISOString()}'`;
}

// ============================================================
// FIND CANDIDATE ORDERS
// ============================================================
//
// Pulls today's orders carrying one of the bundling tags that are
// still unfulfilled or only partially fulfilled. Country is not part
// of the Shopify search query (country-name matching is unreliable
// across locales) - it's filtered client-side against
// TARGET_COUNTRY_CODES using the shipping address's ISO code.
//
// ============================================================

async function fetchCandidateOrders() {
  const tagFilter = TARGET_TAGS.map((tag) => `tag:'${tag}'`).join(" OR ");
  const searchQuery = `(${tagFilter}) AND (fulfillment_status:unfulfilled OR fulfillment_status:partial) AND (${getTodayDateRangeQuery()})`;

  const query = `
    query FindCandidateOrders($query: String!, $cursor: String) {
      orders(first: 50, after: $cursor, query: $query, sortKey: CREATED_AT) {
        pageInfo {
          hasNextPage
          endCursor
        }
        nodes {
          id
          name
          tags
          displayFulfillmentStatus
          shippingAddress {
            countryCodeV2
          }
        }
      }
    }
  `;

  const candidates = [];
  let cursor = null;

  do {
    const data = await shopifyGraphQL(query, { query: searchQuery, cursor });
    const { nodes, pageInfo } = data.orders;

    for (const order of nodes) {
      const countryCode = order.shippingAddress?.countryCodeV2;

      if (TARGET_COUNTRY_CODES.includes(countryCode)) {
        candidates.push(order);
      }
    }

    cursor = pageInfo.hasNextPage ? pageInfo.endCursor : null;
  } while (cursor && candidates.length < MAX_ORDERS_PER_SCAN);

  return candidates.slice(0, MAX_ORDERS_PER_SCAN);
}

// ============================================================
// FETCH EXPLICITLY LISTED TEST ORDERS
// ============================================================
//
// Looks up orders by Name (the #/O-number shown in Shopify admin),
// not by the tag/country/fulfillment criteria used in the full scan.
//
// ============================================================

async function fetchOrdersByName(names) {
  const nameFilter = names.map((name) => `name:'${name}'`).join(" OR ");

  const query = `
    query FindOrdersByName($query: String!) {
      orders(first: 50, query: $query) {
        nodes {
          id
          name
          tags
          displayFulfillmentStatus
          shippingAddress {
            countryCodeV2
          }
        }
      }
    }
  `;

  const data = await shopifyGraphQL(query, { query: nameFilter });
  const found = data.orders.nodes;

  const foundNames = new Set(found.map((order) => order.name));

  for (const name of names) {
    if (!foundNames.has(name) && !foundNames.has(`#${name}`)) {
      console.warn(`WARNING: order "${name}" was not found in Shopify.`);
    }
  }

  return found;
}

// ============================================================
// TRIGGER BUNDLING ON THE LOCAL SERVER
// ============================================================
//
// radial-bundle.js decides whether an order actually needs bundling
// (supported country + mapped bundle SKU still present) - this just
// calls it per candidate order and reports the result.
//
// ============================================================

async function triggerBundling(orderId) {
  const response = await axios.post(
    `${BUNDLE_SERVER_URL}/test-order/${orderId}`,
    {},
    {
      headers: { "x-bundle-automation-token": BUNDLE_API_TOKEN },
      validateStatus: () => true,
    }
  );

  return { status: response.status, body: response.data };
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

// ============================================================
// SLACK TRACKING
// ============================================================

async function postToSlack(text) {
  if (!SLACK_WEBHOOK_URL) {
    return;
  }

  try {
    await axios.post(SLACK_WEBHOOK_URL, { text });
  } catch (error) {
    console.error("Failed to post to Slack:", error.response?.data || error.message);
  }
}

// ============================================================
// RUN ONE SCAN
// ============================================================

async function runScan() {
  console.log("\n========================================");
  console.log(`BUNDLE SCAN STARTED: ${new Date().toISOString()}`);
  console.log("========================================");

  const usingTestOverride = TEST_ORDER_NAMES.length > 0;
  let candidates;

  try {
    if (usingTestOverride) {
      console.log(`TEST OVERRIDE: processing only ${TEST_ORDER_NAMES.length} explicitly listed order(s):`);
      console.log(TEST_ORDER_NAMES.join(", "));

      candidates = await fetchOrdersByName(TEST_ORDER_NAMES);

      console.log(`Resolved ${candidates.length} of ${TEST_ORDER_NAMES.length} listed order(s) in Shopify.`);
    } else {
      candidates = await fetchCandidateOrders();

      console.log(`Found ${candidates.length} candidate order(s) in target regions.`);
    }
  } catch (error) {
    console.error("Failed to fetch candidate orders:", error.response?.data || error.message);
    return;
  }

  const summary = { triggered: 0, modified: 0, skipped: 0, failed: 0 };

  for (const order of candidates) {
    const orderId = getNumericId(order.id);
    const countryCode = order.shippingAddress?.countryCodeV2;

    console.log(`\n----------------------------------------`);
    console.log(`Order ${order.name} (${orderId}) - ${countryCode} - ${order.displayFulfillmentStatus}`);

    try {
      const { status, body } = await triggerBundling(orderId);
      summary.triggered += 1;

      if (status >= 200 && status < 300 && body?.success) {
        if (body.modified === false) {
          console.log(`SKIPPED: ${body.message || "No bundle changes needed."}`);
          summary.skipped += 1;
        } else {
          console.log("MODIFIED: bundle processed successfully.");
          summary.modified += 1;
          // Slack is only notified for orders actually processed -
          // skipped/failed/errored orders are console/log only.
          await postToSlack(`:white_check_mark: Bundle processed for order *${order.name}* (${countryCode}).`);
        }
      } else {
        console.error(`FAILED (HTTP ${status}):`, body?.error || body);
        summary.failed += 1;
      }
    } catch (error) {
      console.error(`ERROR calling bundling server for order ${orderId}:`, error.message);
      summary.failed += 1;
    }

    await sleep(DELAY_BETWEEN_ORDERS_MS);
  }

  console.log("\n========================================");
  console.log("BUNDLE SCAN COMPLETE");
  console.log(`Triggered: ${summary.triggered} | Modified: ${summary.modified} | Skipped: ${summary.skipped} | Failed: ${summary.failed}`);
  console.log("========================================");
}

// ============================================================
// RUN ONCE AND EXIT
// ============================================================
//
// Timing is owned externally now (a Render Cron Job running on
// schedule "0 2,10,18 * * *" UTC, or you running this by hand) - this
// script just does one scan per invocation and exits. No internal
// scheduler/long-running process needed.
//
// ============================================================

console.log("\n========================================");
console.log("MISSED BUNDLE ORDER SCANNER");
console.log("========================================");
console.log(`Target countries: ${TARGET_COUNTRY_CODES.join(", ")}`);
console.log(`Target tags: ${TARGET_TAGS.join(", ")}`);
console.log(`Bundling server: ${BUNDLE_SERVER_URL}`);
console.log("Only scans orders created today - older orders are never touched.");
console.log(`Slack tracking: ${SLACK_WEBHOOK_URL ? "enabled (successes only)" : "disabled (SLACK_WEBHOOK_URL not set)"}`);
if (TEST_ORDER_NAMES.length > 0) {
  console.log(`TEST OVERRIDE ACTIVE: only processing ${TEST_ORDER_NAMES.join(", ")}`);
} else {
  console.log("Running full automatic scan - will act on any matching live order created today.");
}

runScan().then(() => process.exit(0));
