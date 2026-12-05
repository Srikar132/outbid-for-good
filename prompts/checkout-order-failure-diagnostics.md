# Make checkout-start failures diagnosable and stop the "Try again" loop

## Goal

A donor submits the claim form, clicks "Continue to checkout", and sees
"Couldn't start checkout. Try again." Each retry fails the same way, so the
donor gives up. The `claim_failed` event shows `ORDER_CREATE_FAILED` only.
No `order_created` event exists in production yet.

`createClaim` puts the Razorpay order call, the Sanity patch and the PostHog
flush in one `try`, and the `catch` discards the error. Thus:

- Nobody can see why Razorpay rejected the order (bad keys, inactive
  account, invalid params, or an outage).
- A failed telemetry flush after a good order also shows as
  `ORDER_CREATE_FAILED`, and the donor loses a valid checkout.
- The UI tells the donor to try again even when the cause is permanent.

## Skills / docs read

- AGENTS.md (sections 2, 5, 7, 9, 12, 13).
- `node_modules/razorpay/dist/api.js`: the SDK rejects API errors with a
  plain `{ statusCode, error: { code, description } }` object, not an
  `Error`. A network failure gives a `TypeError`.
- `@posthog/core` `flush()`: it can reject on a network error.

## Code inspected

- `app/donate/actions.ts` (`createClaim`, `fail()`).
- `components/leaderboard/ConfirmClaim.tsx` (`claimErrorMessage`).

## Decisions

- Split the one `try` into three steps: order create, entry link (Sanity
  patch), telemetry.
- Order create failure: record `stage`, `entry_id`, `razorpay_status`,
  `razorpay_error_code` and `razorpay_error_description` on `claim_failed`.
  Razorpay error text has no donor data.
- `ORDER_CREATE_FAILED` gets a `retryable` flag. 4xx (except 429) is not
  retryable. 429, 5xx and network errors are retryable.
- Entry link failure stays a failure (the future webhook keys on
  `razorpayOrderId`), with `stage: "entry_link"`.
- Telemetry flush errors are swallowed. Telemetry never decides the outcome.
- No change to the floor, the amount checks, the entry status rules or the
  confirmed-only rule.

## Files

- `app/donate/actions.ts`
- `components/leaderboard/ConfirmClaim.tsx`

## Security

- No secret goes to the client. The client gets only `retryable`.
- Razorpay error details go only to server-side PostHog telemetry.

## Acceptance criteria

- A 4xx from Razorpay shows "Checkout is unavailable right now. Nothing was
  charged. Please come back later."
- A 5xx or network error still shows "Couldn't start checkout. Try again."
- `claim_failed` for `ORDER_CREATE_FAILED` carries the stage and the Razorpay
  status, code and description.
- A PostHog outage does not block checkout.

## Checks

- `npx next typegen && npx tsc --noEmit`
- `npm run lint`

## Manual test (Razorpay test mode)

1. Set `RAZORPAY_KEY_SECRET` to a wrong value. Submit a claim. Expect the
   "unavailable" message, and a `claim_failed` event with
   `razorpay_status: 401`.
2. Restore the correct test keys. Submit a claim. Expect the Razorpay modal
   and an `order_created` event.
3. Unset `NEXT_PUBLIC_POSTHOG_HOST` only on the server. Submit a claim.
   Expect the Razorpay modal to open.
