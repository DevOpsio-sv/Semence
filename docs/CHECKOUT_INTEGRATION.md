# SEMENCE — Production checkout implementation and verification
Scope: domestic Bulgaria initially, Speedy office/locker/address + online card + COD.
The private design prototype has simulated all three destinations and both methods with
fictional locations, illustrative tariffs and synthetic read-only recipient data. It is not
a backend, a provider sandbox, or an operational order system.

## Integration architecture (conditional on WooCommerce fit-gap)
Browser -> custom lightweight checkout theme -> WooCommerce server (authoritative
product price, quantity, inventory, order total, checkout session)
  -> supported official Speedy plugin -> server-side Speedy APIs
  -> supported myPOS plugin -> hosted payment page -> validated gateway notification
  -> native order admin and fulfilment.

Review plugin compatibility with the chosen WordPress/WooCommerce/PHP releases,
checkout blocks vs classic checkout, HPOS, cache/session, currencies, active supported
services and security maintenance. Confirm support with the providers before pinning.
If official plugin requires classic checkout, custom-theme classic checkout is preferred
over custom replacements or headless checkout for this small store. No API names or
configuration values are invented; follow the selected version's official documentation.

## Define the owner-approved delivery rule before implementation
1. Retrieve actual city/site IDs and valid office and automated station IDs, using official
   integration. For address delivery, verify locality, postal code, street/number where supported.
   Validate the chosen destination server-side at order submission.
2. Product catalogue must include sellable package weight and dimensions, plus actual packaging
   overhead and any parcel limits. Owner confirms packing policy. No guessed production weights.
3. Calculate accepted delivery service and total for cart weight/dimensions, destination and
   payment method, including COD and all other applicable fees. Present final price before
   order confirmation; no silent fallback to EUR 0 or a demo tariff.
4. Existing public policy suggests delivery free for orders ABOVE EUR 25 to office/locker.
   Owner confirms exact > versus >=, calculation base (e.g. post-discount merchandise
   subtotal), taxes, exclusions and whether COD fees are separately payable. Address service
   remains chargeable unless approved otherwise. Carrier contractual price and amount charged
   to consumer are separate amounts; a merchant-funded discount is not a zero carrier cost.
5. Locker COD can be supported by Speedy via card at the station where available; do not
   promise cash payment at lockers. Determine eligibility dynamically from current service,
   contract, destination and carrier restrictions. Show failure and alternative method.
6. If quote changes or expires between review and submission, reprice and require
   customer's acceptance before order/payment; unavailable provider/office yields clear
   retry or alternative. Do not silently substitute destination.

## Order/data requirements
Use native WooCommerce order IDs, status and meta; do not create a competing order store.
Required values: order ID; immutable accepted currency, line SKU/variant, quantity, unit prices,
discounts and tax breakdown; shipping quoted amount, method, site/office/locker ID or validated
address, contract service identifier; status; provider transaction ID and payment amount/currency;
fulfilment mode; carrier shipment ID, tracking ref, COD amount and settlement status.
Recipient contact details (name, phone, email, address if needed) held in access-controlled
merchant storage with necessary privacy notice, appropriate retention and access logging.
Separate payment records from shipment records and account settlements.

## Card-payment flow
1. Server rebuilds cart from current catalogue/availability, validates quantities and shipping,
   establishes immutable quote and idempotent order intent. Reserve inventory atomically
   through the commerce engine and release expired reservations per approved policy.
2. Create pending-payment order and initiate hosted gateway checkout, only server-side.
   Amount/currency come from accepted order total, never browser inputs.
3. Use trusted provider-supported callback/webhook confirmation and verification specified
   by the integration. Verify identity/signature as supported and compare expected order
   reference, currency, amount and transaction state. Browser redirect alone is not evidence.
4. Deduplicate provider events/transactions, store durable acknowledgement and update order only
   once via atomic/native transitions. Handle delayed notifications, failed/cancelled payment,
   pending states, browser abandonment, and reconciliation on provider outage.
5. Mark paid only on validated provider confirmation. Avoid duplicate shipment and capture.
6. A refund requires merchant authorisation and provider-confirmed result. Track partial/full
   refunds, chargebacks and reconciliation; do not invent provider API capabilities.

## COD flow
Order payment method COD, status pending fulfilment subject to merchant rules (not paid).
On approved order, create carrier shipment with precisely the amount outstanding (confirm
carrier handling of shipping/COD charges). Do not set COD amount for paid card orders.
Track settlement/refusals/returns; mark settled only against reconciled provider/courier evidence.

## Fulfilment
Admin can create/print a waybill only for eligible orders (card: verified paid; COD: eligible
confirmed order). Require real shipping service and package data. Use a unique order reference,
persist shipment ID, and prevent repeated clicks or retries from creating duplicate labels.
On ambiguous response (timeout after possible creation), reconcile against provider before retry.
Track status, notify customer via approved channels (not via prototype), handle cancellation and return.

## Security / operations
- secrets managed in hosting secret store; no Git/localStorage/frontend exposure.
- TLS, least privilege and MFA; verified HTTPS callbacks; authentication, request validation,
  anti-CSRF and rate limiting on applicable surfaces; protect admin fulfilment actions.
- Never store card numbers, CVV or sensitive authentication data. Avoid raw provider request/response
  bodies in logs. Mask recipient PII and credentials. Confirm PCI responsibilities with acquirer.
- Confirm fiscal/receipt, tax, consumer and privacy obligations with Bulgarian accountant/legal adviser
  before go-live for card and COD; no assumed tax configuration.
- Separate test/production provider config. Production checkout disabled by default until credentials,
  contract rates, legal text, payment and carrier checks all pass, and owner gives release approval.
- Observe payment attempts by outcome, webhook rejection, amount mismatch, stale pending,
  quote errors, duplicate-label prevention, fulfilment failure and settlement discrepancies.
- If carrier fails, disable affected method or request re-quote; never change accepted paid order
  unilaterally. Rollback must preserve orders and reconcile external states.

## Acceptance matrix
| ID | Scenario | Required evidence |
|---|---|---|
| C01 | Office/locker/address selection | real authorised destination and calculated rate |
| C02 | Invalid/stale destination | no order submission, clear recovery |
| C03 | Merchant threshold just below / equal / above | approved policy and correct charged total |
| C04 | Cart price/stock changed | new accepted quote; no stale charge |
| C05 | Card success | verified matching provider notification; paid once |
| C06 | Card decline/cancel | no paid status/waybill; cart can retry |
| C07 | Forged callback/amount/currency mismatch | reject; alert; not paid |
| C08 | Duplicate or out-of-order callback | no duplicate capture/fulfilment; reconcile |
| C09 | Gateway timeout and delayed success | pending then reconcile, no second charge |
| C10 | COD office/address/eligible locker | not prepaid; confirmed COD amount; locker constraints |
| C11 | Card paid shipment | COD amount absent/zero; one valid waybill |
| C12 | Carrier timeout after label creation | reconcile before retry, only one shipment |
| C13 | Refused delivery / returned parcel / refund | order/shipment states and settlement reconcile |
| C14 | Viewport 320–1920px / keyboard | readable choices, clear total, focusable controls |
| C15 | Provider/test config missing | fail closed; no real charge or shipment |
| C16 | Privacy/security | merchant-authorised data, no PAN/CVC in browser/store/log |
| C17 | Staging rollback | restore and reconcile without duplicate orders |

## Implementation order
M0: merchant data/access, fit-gap and signed-off rules.
M1: configure plugin integration in private staging; sandbox catalog SKU, packaging and actual
service IDs verified. M2: gateway-approved test payments, courier test workflow (never assume
a test shipment is no-fee; use provider-approved test procedure), webhooks and order reconciliation.
M3: security, accessibility, mobile, logging, operational instructions and owner acceptance.
M4: controlled live configuration and release after consent; no DNS change before gate.
