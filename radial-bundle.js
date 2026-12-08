require("dotenv").config();
const express = require("express");


const app = express();


app.use(express.json());


// Render (and most hosts) assign the port via PORT - fall back to
// 3000 for local runs.
const PORT = process.env.PORT || 3000;
const axios = require("axios");


// ============================================================
// CONFIG
// ============================================================


const SHOPIFY_STORE = process.env.SHOP;
const SHOPIFY_ACCESS_TOKEN = process.env.SHOPIFY_ACCESS_TOKEN_DISCOUNT;


const SHOPIFY_API_VERSION = "2025-07";


// IMPORTANT:
// true  = calculate and display changes, but DO NOT modify Shopify
// false = actually modify the Shopify order
const TEST_MODE = false;


// Only orders carrying one of these tags may be processed. This is
// the gate that keeps this endpoint from editing an arbitrary live
// order - it must match scan-missed-bundle-orders.js's TARGET_TAGS.
const TARGET_TAGS = ["Radial_Ready", "Simple Bundles - Bundle Order"];


// Shared secret required on every request once this is reachable
// from outside localhost (e.g. deployed on Render). Must match the
// same value scan-missed-bundle-orders.js sends.
const BUNDLE_API_TOKEN = process.env.BUNDLE_API_TOKEN;

if (!BUNDLE_API_TOKEN) {
  console.error("Missing BUNDLE_API_TOKEN in .env - refusing to start without an auth secret.");
  process.exit(1);
}


// ============================================================
// POLAND BUNDLE MAP
// ============================================================
//
// Key = bundle Shopify Variant ID
//
// baseVariantId = the 1-unit Shopify Variant ID
// baseSku       = SKU of the 1-unit variant
// multiplier    = number of individual products in bundle
//
// ============================================================


const POLAND_BUNDLE_MAP = {
 // ----------------------------------------------------------
 // Collagen Hair Renewal Serum
 // ----------------------------------------------------------


 // 2 Tubes - 15% Off
 55458438906231: {
   baseVariantId: "55458438873463",
   baseSku: "600028",
   multiplier: 2,
 },


 // 3 Tubes - 20% Off
 55458438938999: {
   baseVariantId: "55458438873463",
   baseSku: "600028",
   multiplier: 3,
 },


 // ----------------------------------------------------------
 // Neck Tightening Cream
 // ----------------------------------------------------------


 // 2 Jars - 15% Off
 42230842818696: {
   baseVariantId: "42230842785928",
   baseSku: "600024",
   multiplier: 2,
 },


 // 3 Jars - 20% Off
 42642790547592: {
   baseVariantId: "42230842785928",
   baseSku: "600024",
   multiplier: 3,
 },


 // ----------------------------------------------------------
 // Deep Wrinkle Filler Gel
 // ----------------------------------------------------------


 // 2 Tubes - 15% Off
 42231420518536: {
   baseVariantId: "42231420485768",
   baseSku: "600014",
   multiplier: 2,
 },


 // 3 Tubes - 20% Off
 42739674939528: {
   baseVariantId: "42231420485768",
   baseSku: "600014",
   multiplier: 3,
 },


 // ----------------------------------------------------------
 // Jawline Contour Tightening Cream
 // ----------------------------------------------------------


 // 2 Jars - 15% Off
 42650025525384: {
   baseVariantId: "42650025492616",
   baseSku: "600021",
   multiplier: 2,
 },


 // 3 Jars - 20% Off
 42739675037832: {
   baseVariantId: "42650025492616",
   baseSku: "600021",
   multiplier: 3,
 },


 // ----------------------------------------------------------
 // Advanced Lip Plumping Formula
 // ----------------------------------------------------------


 // 2 Sticks - 10% Off
 42669170163848: {
   baseVariantId: "42669170131080",
   baseSku: "600004",
   multiplier: 2,
 },


 // 3 Sticks - 15% Off
 42739679723656: {
   baseVariantId: "42669170131080",
   baseSku: "600004",
   multiplier: 3,
 },


 // ----------------------------------------------------------
 // Advanced Anti-Cellulite Cream
 // ----------------------------------------------------------


 // 2 Jars - 15% Off
 42676708606088: {
   baseVariantId: "42676708573320",
   baseSku: "600000",
   multiplier: 2,
 },


 // 3 Jars - 20% Off
 42739680313480: {
   baseVariantId: "42676708573320",
   baseSku: "600000",
   multiplier: 3,
 },


 // ----------------------------------------------------------
 // Eye Lifting Serum
 // ----------------------------------------------------------


 // 2 Droppers - 15% Off
 42685773807752: {
   baseVariantId: "42685773774984",
   baseSku: "600018",
   multiplier: 2,
 },


 // 3 Droppers - 20% Off
 42739675136136: {
   baseVariantId: "42685773774984",
   baseSku: "600018",
   multiplier: 3,
 },


 // ----------------------------------------------------------
 // Body Wrinkle Cream
 // ----------------------------------------------------------


 // 2 Jars - 15% Off
 42686740824200: {
   baseVariantId: "42686740791432",
   baseSku: "600008",
   multiplier: 2,
 },


 // 3 Jars - 20% Off
 42739679559816: {
   baseVariantId: "42686740791432",
   baseSku: "600008",
   multiplier: 3,
 },


 // ----------------------------------------------------------
 // Cellular Renewal Cream
 // ----------------------------------------------------------


 // 2 Jars - 15% Off
 42692253679752: {
   baseVariantId: "42692253646984",
   baseSku: "600011",
   multiplier: 2,
 },


 // 3 Jars - 20% Off
 42739675168904: {
   baseVariantId: "42692253646984",
   baseSku: "600011",
   multiplier: 3,
 },


 // ----------------------------------------------------------
 // Advanced Glow Reset Serum
 // ----------------------------------------------------------


 // 2 Droppers - 15% Off
 57162941006199: {
   baseVariantId: "57162940973431",
   baseSku: "600034",
   multiplier: 2,
 },


 // 3 Droppers - 20% Off
 57162941038967: {
   baseVariantId: "57162940973431",
   baseSku: "600034",
   multiplier: 3,
 },


 // ----------------------------------------------------------
 // Dark Spot Precision Corrector
 // ----------------------------------------------------------


 // 2 Tubes - 15% Off
 56912236085623: {
   baseVariantId: "56912236052855",
   baseSku: "600031",
   multiplier: 2,
 },


 // 3 Tubes - 20% Off
 56912236118391: {
   baseVariantId: "56912236052855",
   baseSku: "600031",
   multiplier: 3,
 },
};


// ============================================================
// VALIDATE ENVIRONMENT
// ============================================================


if (!SHOPIFY_STORE) {
 console.error("Missing SHOPIFY_STORE in .env");
 process.exit(1);
}


if (!SHOPIFY_ACCESS_TOKEN) {
 console.error("Missing SHOPIFY_ACCESS_TOKEN in .env");
 process.exit(1);
}


// ============================================================
// SHOPIFY GRAPHQL
// ============================================================


async function shopifyGraphQL(query, variables = {}) {
 const url = `https://${SHOPIFY_STORE}/admin/api/${SHOPIFY_API_VERSION}/graphql.json`;


 try {
   const response = await axios.post(
     url,
     {
       query,
       variables,
     },
     {
       headers: {
         "Content-Type": "application/json",
         "X-Shopify-Access-Token": SHOPIFY_ACCESS_TOKEN,
       },
     }
   );


   if (response.data.errors) {
     console.error("\nShopify GraphQL errors:");


     console.error(JSON.stringify(response.data.errors, null, 2));


     throw new Error("Shopify GraphQL request failed");
   }


   return response.data.data;
 } catch (error) {
   console.error("\nShopify API error:");


   console.error(
     JSON.stringify(error.response?.data || error.message, null, 2)
   );


   throw error;
 }
}


// ============================================================
// FETCH ORDER
// ============================================================


async function fetchOrder(orderId) {
 console.log("\n========================================");
 console.log("FETCHING SHOPIFY ORDER");
 console.log("========================================");


 console.log(`Order ID: ${orderId}`);


 const query = `
   query GetOrder($id: ID!) {
     order(id: $id) {
       id
       name
       tags
       displayFinancialStatus
       totalOutstandingSet {
         presentmentMoney {
           amount
           currencyCode
         }
       }


       shippingAddress {
         country
         countryCodeV2
       }


       lineItems(first: 100) {
 nodes {
   id
   title
   quantity


   discountedTotalSet {
 presentmentMoney {
   amount
   currencyCode
 }
}


   variant {
     id
     title
     sku
   }
 }
}
     }
   }
 `;


 const data = await shopifyGraphQL(query, {
   id: `gid://shopify/Order/${orderId}`,
 });


 if (!data.order) {
   throw new Error(`Order ${orderId} was not found`);
 }


 return data.order;
}
// ============================================================
// CHECK SUPPORTED COUNTRIES
// ============================================================


const ALLOWED_COUNTRY_CODES = [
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
        "SI",
        "CA",
        "FI",
        "US"
];


function isSupportedOrder(order) {
 return ALLOWED_COUNTRY_CODES.includes(order.shippingAddress?.countryCodeV2);
}

function isOrderTaggedForBundling(order) {
  const tags = order.tags || [];

  return TARGET_TAGS.some((tag) => tags.includes(tag));
}

function isUSOrderEligibleForBundling(order) {
  const countryCode = order.shippingAddress?.countryCodeV2;

  // Only apply this check to US orders
  if (countryCode !== "US") {
    return true;
  }

  const eligibleVariantIds = [
    // Advanced Glow Reset Serum
    "57162940973431",
    "57162941006199",
    "57162941038967",

    // Dark Spot Precision Corrector
    "56912236052855",
    "56912236085623",
    "56912236118391"
  ];

  return order.lineItems.nodes.some((lineItem) =>
    eligibleVariantIds.includes(getNumericId(lineItem.variant?.id))
  );
}
function getNumericId(gid) {
 if (!gid) {
   return null;
 }


 return gid.split("/").pop();
}


// ============================================================
// FIND BUNDLE CHANGES
// ============================================================


function getBundleChanges(order) {
 const changes = [];


 for (const lineItem of order.lineItems.nodes) {
   const variantId = getNumericId(lineItem.variant?.id);


   const mapping = POLAND_BUNDLE_MAP[variantId];


   // --------------------------------------------------------
   // Not one of our bundle variants
   // --------------------------------------------------------


   if (!mapping) {
     continue;
   }


   const originalQuantity = Number(lineItem.quantity);


   const newQuantity = originalQuantity * mapping.multiplier;


   changes.push({
     lineItemId: lineItem.id,


     lineItemTitle: lineItem.title,


     bundleVariantId: variantId,


     bundleVariantTitle: lineItem.variant?.title,


     bundleSku: lineItem.variant?.sku,


     originalQuantity,


     baseVariantId: mapping.baseVariantId,


     baseSku: mapping.baseSku,


     multiplier: mapping.multiplier,


     newQuantity,


     originalLineTotal:
       lineItem.discountedTotalSet?.presentmentMoney?.amount || "0.00",


     currencyCode: lineItem.discountedTotalSet?.presentmentMoney?.currencyCode,
   });
 }


 return changes;
}


// ============================================================
// PRINT CHANGES
// ============================================================


function printChanges(order, changes) {
 console.log("\n========================================");
 console.log("POLAND BUNDLE ANALYSIS");
 console.log("========================================");


 console.log(`Order: ${order.name}`);


 console.log(`Country: ${order.shippingAddress?.countryCodeV2}`);


 if (changes.length === 0) {
   console.log("\nNo bundle variants found.");


   return;
 }


 for (const change of changes) {
   console.log("\n----------------------------------------");


   console.log(`Product: ${change.lineItemTitle}`);


   console.log(`Bundle variant: ${change.bundleVariantTitle}`);


   console.log(`Bundle SKU: ${change.bundleSku}`);


   console.log(`Original quantity: ${change.originalQuantity}`);


   console.log(`Multiplier: ${change.multiplier}`);


   console.log(`Base variant ID: ${change.baseVariantId}`);


   console.log(`Base SKU: ${change.baseSku}`);


   console.log(`NEW quantity: ${change.newQuantity}`);


   console.log(
     `RESULT: ${change.bundleSku} × ${change.originalQuantity}` +
       ` → ${change.baseSku} × ${change.newQuantity}`
   );
 }
}


// ============================================================
// START ORDER EDIT
// ============================================================


async function beginOrderEdit(orderId) {
 const mutation = `
     mutation BeginOrderEdit($id: ID!) {
       orderEditBegin(id: $id) {
         calculatedOrder {
           id
            lineItems(first: 100) {
             nodes {
               id
                variant {
                 id
                 sku
               }
                quantity
             }
           }
         }
          userErrors {
           field
           message
         }
       }
     }
   `;


 const data = await shopifyGraphQL(mutation, {
   id: orderId,
 });


 const result = data.orderEditBegin;


 if (result.userErrors?.length > 0) {
   throw new Error(JSON.stringify(result.userErrors, null, 2));
 }


 return result.calculatedOrder;
}


// ============================================================
// REMOVE BUNDLE LINE
// ============================================================


async function removeLineItem(calculatedOrderId, lineItemId) {
 const mutation = `
     mutation RemoveLine(
       $id: ID!,
       $lineItemId: ID!
     ) {
        orderEditSetQuantity(
         id: $id,
         lineItemId: $lineItemId,
         quantity: 0
       ) {
          calculatedOrder {
           id
         }
          userErrors {
           field
           message
         }
       }
     }
   `;


 const data = await shopifyGraphQL(mutation, {
   id: calculatedOrderId,
   lineItemId,
 });


 const result = data.orderEditSetQuantity;


 if (result.userErrors && result.userErrors.length > 0) {
   throw new Error(JSON.stringify(result.userErrors, null, 2));
 }


 return result.calculatedOrder;
}


// ============================================================
// ADD BASE PRODUCT
// ============================================================

function moneyToCents(amount) {
 const normalizedAmount = String(amount ?? "0").trim();
 const negative = normalizedAmount.startsWith("-");
 const unsignedAmount = negative
   ? normalizedAmount.slice(1)
   : normalizedAmount;
 const [whole = "0", fractional = ""] = unsignedAmount.split(".");

 if (!/^\d+$/.test(whole) || !/^\d*$/.test(fractional)) {
   throw new Error(`Invalid money amount: ${amount}`);
 }

 return (
   (negative ? -1 : 1) *
   (Number(whole) * 100 + Number((fractional + "00").slice(0, 2)))
 );
}

function centsToMoney(amountInCents) {
 return (amountInCents / 100).toFixed(2);
}

function getLineSubtotalCents(calculatedLineItem) {
 const amount =
   calculatedLineItem.editableSubtotalSet?.presentmentMoney?.amount;

 if (amount === undefined || amount === null) {
   throw new Error(
     `Missing editable subtotal for calculated line item ${calculatedLineItem.id}`
   );
 }

 return moneyToCents(amount);
}

function distributeDiscountCents(totalDiscountCents, lineItemCount) {
 if (totalDiscountCents < 0 || lineItemCount < 1) {
   throw new Error("Invalid bundle discount distribution");
 }

 // For whole-CAD differences, keep every discount in whole CAD so that
 // 70 across three units becomes 23.00, 23.00, and 24.00.
 const distributionUnit = totalDiscountCents % 100 === 0 ? 100 : 1;
 const distributableUnits = totalDiscountCents / distributionUnit;
 const baseAmount = Math.floor(distributableUnits / lineItemCount);
 const remainder = distributableUnits % lineItemCount;

 return Array.from({ length: lineItemCount }, (_, index) =>
   (baseAmount + (index >= lineItemCount - remainder ? 1 : 0)) *
   distributionUnit
 );
}

async function setLineItemQuantity(calculatedOrderId, lineItemId, quantity) {
 const mutation = `
   mutation SetLineQuantity($id: ID!, $lineItemId: ID!, $quantity: Int!) {
     orderEditSetQuantity(
       id: $id,
       lineItemId: $lineItemId,
       quantity: $quantity
     ) {
       calculatedLineItem {
         id
         editableSubtotalSet {
           presentmentMoney {
             amount
             currencyCode
           }
         }
       }
       userErrors {
         field
         message
       }
     }
   }
 `;

 const data = await shopifyGraphQL(mutation, {
   id: calculatedOrderId,
   lineItemId,
   quantity,
 });
 const result = data.orderEditSetQuantity;

 if (result.userErrors?.length > 0) {
   throw new Error(JSON.stringify(result.userErrors, null, 2));
 }

 return result.calculatedLineItem;
}


async function addBaseVariant(calculatedOrderId, variantId, quantity) {
 const mutation = `
     mutation AddVariant(
       $id: ID!,
       $variantId: ID!,
       $quantity: Int!
     ) {
        orderEditAddVariant(
         id: $id,
         variantId: $variantId,
         quantity: $quantity,
         allowDuplicates: true
       ) {
          calculatedLineItem {
           id
            editableSubtotalSet {
 presentmentMoney {
   amount
   currencyCode
 }
}
         }
          userErrors {
           field
           message
         }
       }
     }
   `;


 const data = await shopifyGraphQL(mutation, {
   id: calculatedOrderId,


   variantId: `gid://shopify/ProductVariant/${variantId}`,


   quantity,
 });


 const result = data.orderEditAddVariant;


 if (result.userErrors?.length > 0) {
   throw new Error(JSON.stringify(result.userErrors, null, 2));
 }


 return result.calculatedLineItem;
}


async function preserveOriginalLineValue(
 calculatedOrderId,
 calculatedLineItemId,
 adjustmentAmountCents,
 currencyCode
) {
 const mutation = `
   mutation PreserveOriginalValue(
     $id: ID!
     $lineItemId: ID!
     $discount: OrderEditAppliedDiscountInput!
   ) {
     orderEditAddLineItemDiscount(
       id: $id
       lineItemId: $lineItemId
       discount: $discount
     ) {
       calculatedLineItem {
         id
         originalUnitPriceSet {
           presentmentMoney {
             amount
             currencyCode
           }
         }
         editableSubtotalSet {
           presentmentMoney {
             amount
             currencyCode
           }
         }
         calculatedDiscountAllocations {
           discountApplication {
             id
           }
         }
       }
       userErrors {
         field
         message
       }
     }
   }
 `;


 console.log(
   `Applying fixed discount: ${centsToMoney(adjustmentAmountCents)}`
 );
 console.log(`Currency: ${currencyCode}`);


 const data = await shopifyGraphQL(mutation, {
   id: calculatedOrderId,


   lineItemId: calculatedLineItemId,


   discount: {
     description: "Bundle conversion value preservation",


     fixedValue: {
       amount: centsToMoney(adjustmentAmountCents),
       currencyCode: currencyCode,
     },
   },
 });


 const result = data.orderEditAddLineItemDiscount;


 if (result.userErrors?.length > 0) {
   throw new Error(JSON.stringify(result.userErrors, null, 2));
 }


 return result.calculatedLineItem;
}


async function updateLineItemDiscount(
 calculatedOrderId,
 discountApplicationId,
 adjustmentAmountCents,
 currencyCode
) {
 const mutation = `
   mutation UpdateLineItemDiscount(
     $id: ID!
     $discountApplicationId: ID!
     $discount: OrderEditAppliedDiscountInput!
   ) {
     orderEditUpdateDiscount(
       id: $id
       discountApplicationId: $discountApplicationId
       discount: $discount
     ) {
       calculatedOrder {
         id
       }
       userErrors {
         field
         message
       }
     }
   }
 `;

 const data = await shopifyGraphQL(mutation, {
   id: calculatedOrderId,
   discountApplicationId,
   discount: {
     description: "Bundle conversion final payment reconciliation",
     fixedValue: {
       amount: centsToMoney(adjustmentAmountCents),
       currencyCode,
     },
   },
 });
 const result = data.orderEditUpdateDiscount;

 if (result.userErrors?.length > 0) {
   throw new Error(JSON.stringify(result.userErrors, null, 2));
 }

 return result.calculatedOrder;
}


async function addValueAdjustment(
 calculatedOrderId,
 adjustmentAmountCents,
 currencyCode
) {
 const mutation = `
     mutation AddValueAdjustment(
       $id: ID!,
       $title: String!,
       $price: MoneyInput!,
       $quantity: Int!
     ) {
        orderEditAddCustomItem(
         id: $id,
         title: $title,
         price: $price,
         quantity: $quantity,
         requiresShipping: false,
         taxable: false
       ) {
          calculatedLineItem {
           id
           title
            editableSubtotalSet {
             presentmentMoney {
               amount
               currencyCode
             }
           }
         }
          userErrors {
           field
           message
         }
       }
     }
   `;


 const data = await shopifyGraphQL(mutation, {
   id: calculatedOrderId,


   title: "Bundle conversion value adjustment",


   price: {
     amount: centsToMoney(adjustmentAmountCents),
     currencyCode,
   },


   quantity: 1,
 });


 const result = data.orderEditAddCustomItem;


 if (result.userErrors?.length > 0) {
   throw new Error(JSON.stringify(result.userErrors, null, 2));
 }


 return result.calculatedLineItem;
}


async function preserveBundleFinancialValue(
 calculatedOrderId,
 change,
 addedLineItem
) {
 const originalBundleTotalCents = moneyToCents(change.originalLineTotal);
 let replacementLineItems = [addedLineItem];
 let replacementTotalCents = getLineSubtotalCents(addedLineItem);
 let differenceCents = replacementTotalCents - originalBundleTotalCents;

 // A fixed line-item discount is a per-unit value. Split only an
 // expensive multi-unit replacement so each allocation has quantity one.
 if (differenceCents > 0 && change.newQuantity > 1) {
   replacementLineItems = [
     await setLineItemQuantity(calculatedOrderId, addedLineItem.id, 1),
   ];

   for (let unit = 1; unit < change.newQuantity; unit += 1) {
     replacementLineItems.push(
       await addBaseVariant(calculatedOrderId, change.baseVariantId, 1)
     );
   }

   replacementTotalCents = replacementLineItems.reduce(
     (total, lineItem) => total + getLineSubtotalCents(lineItem),
     0
   );
   differenceCents = replacementTotalCents - originalBundleTotalCents;
 }

 console.log(`Original bundle total: ${centsToMoney(originalBundleTotalCents)}`);
 console.log(`Replacement total: ${centsToMoney(replacementTotalCents)}`);
 console.log(`Difference: ${centsToMoney(differenceCents)}`);

 if (differenceCents > 0) {
   const discountAllocations = distributeDiscountCents(
     differenceCents,
     replacementLineItems.length
   );

   console.log(
     `Fixed discount allocations: ${discountAllocations
       .map(centsToMoney)
       .join(", ")}`
   );

   const discountedLineItems = [];

   for (let index = 0; index < replacementLineItems.length; index += 1) {
     const lineItem = replacementLineItems[index];
     const discountCents = discountAllocations[index];

     discountedLineItems.push(
       discountCents === 0
         ? lineItem
         : await preserveOriginalLineValue(
             calculatedOrderId,
             lineItem.id,
             discountCents,
             change.currencyCode
           )
     );
   }

   const adjustedReplacementTotalCents = discountedLineItems.reduce(
     (total, lineItem) => total + getLineSubtotalCents(lineItem),
     0
   );

   if (adjustedReplacementTotalCents !== originalBundleTotalCents) {
     throw new Error(
       "Bundle replacement discount did not preserve the original product value"
     );
   }

   return discountedLineItems;
 }

 if (differenceCents < 0) {
   const adjustmentCents = Math.abs(differenceCents);

   console.log(
     `Replacement is cheaper. Adding value adjustment: ${centsToMoney(
       adjustmentCents
     )}`
   );

   await addValueAdjustment(
     calculatedOrderId,
     adjustmentCents,
     change.currencyCode
   );

   return replacementLineItems;
 }

 console.log(
   "Replacement value already matches original value. No adjustment required."
 );

 return replacementLineItems;
}


async function getCalculatedOrderFinancials(calculatedOrderId) {
 const query = `
   query GetCalculatedOrderFinancials($id: ID!) {
     node(id: $id) {
       ... on CalculatedOrder {
         totalOutstandingSet {
           presentmentMoney {
             amount
             currencyCode
           }
         }
         originalOrder {
           displayFinancialStatus
           totalOutstandingSet {
             presentmentMoney {
               amount
               currencyCode
             }
           }
         }
       }
     }
   }
 `;

 const data = await shopifyGraphQL(query, { id: calculatedOrderId });
 const calculatedOrder = data.node;

 if (!calculatedOrder) {
   throw new Error("Could not load calculated order for payment safety check");
 }

 return calculatedOrder;
}


async function reconcileFinalPayment(
 calculatedOrderId,
 order,
 replacementLineItems
) {
 const calculatedOrder = await getCalculatedOrderFinancials(calculatedOrderId);
 const expectedOutstanding = order.totalOutstandingSet?.presentmentMoney;
 const calculatedOutstanding = calculatedOrder.totalOutstandingSet?.presentmentMoney;

 if (!expectedOutstanding || !calculatedOutstanding) {
   throw new Error("Missing outstanding balance for final payment reconciliation");
 }

 if (expectedOutstanding.currencyCode !== calculatedOutstanding.currencyCode) {
   throw new Error("Cannot reconcile a payment difference across currencies");
 }

 const outstandingDifferenceCents =
   moneyToCents(calculatedOutstanding.amount) -
   moneyToCents(expectedOutstanding.amount);

 if (outstandingDifferenceCents === 0) {
   return;
 }

 if (outstandingDifferenceCents < 0) {
   throw new Error(
     "Calculated order would reduce the customer's outstanding balance; refusing to add a charge"
   );
 }

 // Shopify reports this staged fixed line-item discount as a direct reduction
 // of the calculated outstanding balance, so use the exact balance difference.
 const compensationCents = outstandingDifferenceCents;

 let remainingCompensationCents = compensationCents;

 for (const lineItem of replacementLineItems) {
   const discountCents = Math.min(
     getLineSubtotalCents(lineItem),
     remainingCompensationCents
   );

   if (discountCents > 0) {
     const discountApplicationId =
       lineItem.calculatedDiscountAllocations?.[0]?.discountApplication?.id;
     const originalUnitPrice =
       lineItem.originalUnitPriceSet?.presentmentMoney?.amount;

     if (discountApplicationId && originalUnitPrice !== undefined) {
       const existingDiscountCents =
         moneyToCents(originalUnitPrice) - getLineSubtotalCents(lineItem);

       await updateLineItemDiscount(
         calculatedOrderId,
         discountApplicationId,
         existingDiscountCents + discountCents,
         expectedOutstanding.currencyCode
       );
     } else {
       await preserveOriginalLineValue(
         calculatedOrderId,
         lineItem.id,
         discountCents,
         expectedOutstanding.currencyCode
       );
     }

     remainingCompensationCents -= discountCents;
   }

   if (remainingCompensationCents === 0) {
     break;
   }
 }

 if (remainingCompensationCents !== 0) {
   throw new Error(
     "Replacement lines do not have enough value for final payment reconciliation"
   );
 }

 console.log(
   `Applying final payment reconciliation discount: ${centsToMoney(
     compensationCents
   )}.`
 );
}


async function verifyPaymentSafety(calculatedOrderId, order) {
 const calculatedOrder = await getCalculatedOrderFinancials(calculatedOrderId);

 const expectedOutstanding = order.totalOutstandingSet?.presentmentMoney;
 const originalOutstanding =
   calculatedOrder.originalOrder?.totalOutstandingSet?.presentmentMoney;
 const calculatedOutstanding = calculatedOrder.totalOutstandingSet?.presentmentMoney;

 console.log("Payment safety comparison:", {
   fetchedFinancialStatus: order.displayFinancialStatus,
   calculatedOriginalFinancialStatus:
     calculatedOrder.originalOrder?.displayFinancialStatus,
   fetchedOutstanding: expectedOutstanding,
   calculatedOriginalOutstanding: originalOutstanding,
   calculatedOutstanding,
 });

 if (
   !expectedOutstanding ||
   !originalOutstanding ||
   !calculatedOutstanding ||
   calculatedOrder.originalOrder.displayFinancialStatus !==
     order.displayFinancialStatus ||
   originalOutstanding.currencyCode !== expectedOutstanding.currencyCode ||
   calculatedOutstanding.currencyCode !== expectedOutstanding.currencyCode ||
   moneyToCents(originalOutstanding.amount) !==
     moneyToCents(expectedOutstanding.amount) ||
   moneyToCents(calculatedOutstanding.amount) !==
     moneyToCents(expectedOutstanding.amount)
 ) {
   throw new Error(
     "Payment safety check failed: calculated order would change the customer's financial obligation or payment status"
   );
 }

 console.log(
   `Payment safety check passed. Outstanding balance remains ${expectedOutstanding.amount} ${expectedOutstanding.currencyCode}.`
 );
}


// ============================================================
// COMMIT ORDER EDIT
// ============================================================


async function commitOrderEdit(calculatedOrderId) {
 const mutation = `
   mutation CommitEdit($id: ID!) {


     orderEditCommit(
       id: $id,
       notifyCustomer: false
     ) {


       order {
         id
         name
       }


       userErrors {
         field
         message
       }
     }
   }
 `;


 const data = await shopifyGraphQL(mutation, {
   id: calculatedOrderId,
 });


 const result = data.orderEditCommit;


 if (result.userErrors && result.userErrors.length > 0) {
   throw new Error(JSON.stringify(result.userErrors, null, 2));
 }


 return result.order;
}


// ============================================================
// APPLY SHOPIFY CHANGES
// ============================================================


async function applyChanges(order, changes) {
 if (changes.length === 0) {
   console.log("\nNo Shopify changes required.");


   return;
 }


 // ----------------------------------------------------------
 // TEST MODE
 // ----------------------------------------------------------


 if (TEST_MODE) {
   const testPayload = {
     success: true,
     testMode: true,
     orderId: order.id,
     orderNumber: order.name,
     country: order.shippingAddress?.countryCodeV2,


     transformedLineItems: changes.map((change) => ({
       originalVariantId: change.bundleVariantId,
       originalSku: change.bundleSku,
       originalQuantity: change.originalQuantity,


       baseVariantId: change.baseVariantId,
       baseSku: change.baseSku,
       finalQuantity: change.newQuantity,
     })),
   };


   console.log("\nTEST RESULT:");


   console.log(JSON.stringify(testPayload, null, 2));


   return res.status(200).json(testPayload);
 }


 // ----------------------------------------------------------
 // LIVE MODE
 // ----------------------------------------------------------


 console.log("\n========================================");
 console.log("LIVE SHOPIFY ORDER EDIT");
 console.log("========================================");


 // Begin edit


 const calculatedOrder = await beginOrderEdit(order.id);


 const calculatedOrderId = calculatedOrder.id;


 console.log(`Calculated order: ${calculatedOrderId}`);


 // ----------------------------------------------------------
 // Apply every bundle change
 // ----------------------------------------------------------


 const replacementLineItems = [];


 for (const change of changes) {
   console.log(`\nRemoving bundle line: ${change.bundleSku}`);


   await removeLineItem(calculatedOrderId, change.lineItemId);


   console.log(`Adding base variant: ${change.baseSku}`);


   const addedLineItem = await addBaseVariant(
     calculatedOrderId,
     change.baseVariantId,
     change.newQuantity
   );


   replacementLineItems.push(
     ...(await preserveBundleFinancialValue(
       calculatedOrderId,
       change,
       addedLineItem
     ))
   );
 }


 // ----------------------------------------------------------
 // Commit
 // ----------------------------------------------------------


 await reconcileFinalPayment(calculatedOrderId, order, replacementLineItems);
 await verifyPaymentSafety(calculatedOrderId, order);


 console.log("\nCommitting Shopify order edit...");


 const updatedOrder = await commitOrderEdit(calculatedOrderId);


 console.log("\n========================================");


 console.log("SHOPIFY ORDER UPDATED");


 console.log("========================================");


 console.log(`Order: ${updatedOrder.name}`);
}


// ============================================================
// MAIN
// ============================================================


app.post("/test-order/:orderId", async (req, res) => {
 try {
   const { orderId } = req.params;

   // ========================================================
   // AUTH CHECK
   // Required so this endpoint can be safely reachable over the
   // network (e.g. deployed on Render), not just from localhost.
   // ========================================================

   if (req.get("x-bundle-automation-token") !== BUNDLE_API_TOKEN) {
     return res.status(401).json({
       success: false,
       error: "Missing or invalid automation token",
     });
   }

   console.log("\n========================================");
   console.log("TEST ORDER REQUEST RECEIVED");
   console.log("========================================");


   console.log(`Requested Order ID for bundling: ${orderId}`);


  //  if (!isUSOrderReadyForBundling(order)) {
  //   console.log("US order does not have AA_Ready tag. No changes made.");

  //   return res.status(200).json({
  //     success: true,
  //     modified: false,
  //     message: "US order does not have the AA_Ready tag. No changes made.",
  //     country: "US",
  //     requiredTag: "AA_Ready"
  //   });
  // }
   // ========================================================
   // FETCH ORDER
   // ========================================================


   const order = await fetchOrder(orderId);

   // ========================================================
   // TAG CHECK
   // Only orders queued for bundling are allowed through, so this
   // endpoint can't be used to edit an arbitrary live order.
   // ========================================================

   if (!isOrderTaggedForBundling(order)) {
     console.log(`Order tags ${JSON.stringify(order.tags)} do not include a bundling tag. No changes made.`);

     return res.status(200).json({
       success: true,
       modified: false,
       message: "Order does not carry a bundling tag. No changes made.",
       requiredTags: TARGET_TAGS,
     });
   }

   if (!isUSOrderEligibleForBundling(order)) {
    console.log(
      "US order does not contain Advanced Glow Reset Serum or Dark Spot Precision Corrector. No changes made."
    );

    return res.status(200).json({
      success: true,
      modified: false,
      message:
        "US order does not contain an eligible product for bundling. No changes made.",
      country: "US"
    });
  }

   // ========================================================
   // COUNTRY CHECK
   // Only PL, CZ and SK are supported
   // ========================================================


   const countryCode = order.shippingAddress?.countryCodeV2;


   console.log(`Order country: ${countryCode}`);


   if (!isSupportedOrder(order)) {
     console.log(`Country ${countryCode} is not supported. No changes made.`);


     return res.status(200).json({
       success: true,
       modified: false,
       message: "Order country is not supported. No changes made.",
       country: countryCode,
       supportedCountries: [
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
        "SI",
        "CA",
        "FI",
        "US"
       ],
     });
   }


   // ========================================================
   // FIND BUNDLE CHANGES
   // ========================================================


   const changes = getBundleChanges(order);


   printChanges(order, changes);


   if (changes.length === 0) {
     return res.status(200).json({
       success: true,
       modified: false,
       testMode: true,
       message: "No mapped bundle variants found. No changes made.",
     });
   }


   // ========================================================
   // BEGIN SHOPIFY ORDER EDIT
   // ========================================================


   console.log("\n========================================");
   console.log("MODIFYING ALLOWED TEST ORDER");
   console.log("========================================");


   // beginOrderEdit now returns the FULL calculated order
   const calculatedOrder = await beginOrderEdit(order.id);


   const calculatedOrderId = calculatedOrder.id;


   console.log(`Order edit started: ${calculatedOrderId}`);


   // ========================================================
   // PROCESS EACH BUNDLE
   // ========================================================


   const replacementLineItems = [];


   for (const change of changes) {
     console.log("\n----------------------------------------");


     console.log(`Removing bundle SKU: ${change.bundleSku}`);


     // IMPORTANT:
     // Match CalculatedLineItem using the bundle variant ID.
     // Shopify variant IDs are GIDs here.


     const bundleVariantGid = `gid://shopify/ProductVariant/${change.bundleVariantId}`;


     const calculatedLineItem = calculatedOrder.lineItems.nodes.find(
       (item) => item.variant?.id === bundleVariantGid
     );


     if (!calculatedLineItem) {
       console.log("Available calculated line items:");


       console.log(
         calculatedOrder.lineItems.nodes.map((item) => ({
           calculatedLineItemId: item.id,
           variantId: item.variant?.id,
           sku: item.variant?.sku,
         }))
       );


       throw new Error(
         `Could not find calculated line item for bundle SKU ${change.bundleSku}`
       );
     }


     console.log(`Calculated Line Item ID: ${calculatedLineItem.id}`);


     // Remove bundle line
     await removeLineItem(calculatedOrderId, calculatedLineItem.id);


     console.log(`Adding base SKU: ${change.baseSku}`);


     console.log(`Quantity: ${change.newQuantity}`);


     const addedLineItem = await addBaseVariant(
       calculatedOrderId,
       change.baseVariantId,
       change.newQuantity
     );


     replacementLineItems.push(
       ...(await preserveBundleFinancialValue(
         calculatedOrderId,
         change,
         addedLineItem
       ))
     );
   }


   // ========================================================
   // COMMIT SHOPIFY ORDER EDIT
   // ========================================================


   await reconcileFinalPayment(calculatedOrderId, order, replacementLineItems);
   await verifyPaymentSafety(calculatedOrderId, order);


   console.log("\nCommitting Shopify order edit...");


   const updatedOrder = await commitOrderEdit(calculatedOrderId);


   console.log("\n========================================");
   console.log("TEST ORDER SUCCESSFULLY MODIFIED");
   console.log("========================================");


   console.log(`Updated order: ${updatedOrder.name}`);


   return res.status(200).json({
     success: true,


     modified: true,


     testMode: true,


     message: "Allowed test order was successfully modified in Shopify.",


     orderId: updatedOrder.id,


     orderNumber: updatedOrder.name,


     transformations: changes.map((change) => ({
       original: {
         sku: change.bundleSku,
         quantity: change.originalQuantity,
         variantId: change.bundleVariantId,
       },


       transformed: {
         sku: change.baseSku,
         quantity: change.newQuantity,
         variantId: change.baseVariantId,
       },
     })),
   });
 } catch (error) {
   console.error("\n========================================");
   console.error("SCRIPT ERROR");
   console.error("========================================");


   console.error(error.response?.data || error.message || error);


   return res.status(500).json({
     success: false,


     error: error.message || "Internal server error",
   });
 }
});






// ============================================================
// START SERVER
// ============================================================


app.listen(PORT, () => {
 console.log("\n========================================");
 console.log("POLAND BUNDLE TEST SERVER RUNNING");
 console.log("========================================");


 console.log(`Accepting orders tagged: ${TARGET_TAGS.join(", ")}`);
 console.log(`Listening on port ${PORT} - POST /test-order/:orderId (requires x-bundle-automation-token header)`);
});
