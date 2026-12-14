# Deployment and recovery

The Compose package targets a single VM. PostgreSQL runs on the Compose network. The gateway binds to loopback on port 3000. For an internet-facing trial, terminate HTTPS at a trusted host reverse proxy, keep the Compose binding private, set `APP_ORIGIN` and `NEXT_PUBLIC_SITE_URL` to the HTTPS URL, and set `COOKIE_SECURE=true`. Forward the original Host and Origin headers. Check the browser cookie flags, CSP, upload limits, and rate limits before inviting users.

The [Terraform configuration](../infrastructure/terraform/main.tf) provisions an encrypted, SSM-managed EC2 host using an existing VPC, public subnet, and operator-supplied AMI. It opens HTTPS only. Terraform does not deploy the application or provision a certificate. Select region and AMI, run `terraform init` and `terraform plan`, and review the estimated cloud costs before applying. Store cloud secrets outside Terraform state. Copy a vetted release onto the instance, write the Compose environment using your secret manager, deploy through SSM, and bring up the gateway behind TLS. The deployment and recovery workflow requires an operator-supervised rehearsal before accepting public users.

## Stripe sandbox

Create recurring test prices for the billing intervals you want to expose and configure the Stripe customer portal. Add the server test key, signing secret, and Price IDs to the deployment environment. Subscribe the webhook to checkout completion and expiry, subscription create/update/delete, and invoice payment success/failure. Route it to `/api/v1/webhooks/stripe`. The endpoint verifies the raw signed request, stores event IDs, and resolves subscription state using Stripe's subscription API. The return page does not grant access by itself. See [Stripe Checkout](https://docs.stripe.com/api/checkout/sessions/create) and [Stripe webhook management](https://docs.stripe.com/events/manage-webhook-endpoints).

Verify checkout, duplicate events, portal access, cancellation, and the entitlement update forward and backward in the sandbox. Live Stripe keys are rejected. Razorpay, StoreKit, Play Billing, taxes, and production subscriptions are outstanding.

## Monitoring

Start the monitoring profile with `docker compose --profile monitoring up -d`. Prometheus binds to loopback on 9090 and Grafana on 3001. Install operator credentials before exposing them through an administrative tunnel. Metrics use route templates and HTTP statuses. Provider configuration readiness is displayed through the application status page. The Prometheus rules surface API availability and dictation server errors. An alert delivery endpoint is an operator setup step.

For observed p95 batch request latency, query:

```promql
histogram_quantile(0.95,
  sum by (le) (rate(voiceflow_http_request_duration_seconds_bucket{route="/api/v1/dictation/upload"}[15m]))
)
```

Use `0.50` and `0.99` for p50 and p99. Capture samples on representative hardware and record provider, network, and workload. No reference performance benchmark has been published.

## Backups and rollback

Run `scripts/backup-db.sh /trusted/encrypted/backup-directory` under the deployment account. Schedule it through the operator's job scheduler, copy backups to encrypted off-host storage, and confirm restore on a separate database before deleting older backups. A backup includes retained transcripts and all account metadata. Apply the same controls and retention policy as the primary database.

Record the running image digests and Alembic revision before each release. Back up, run migrations and checks against staging, then deploy. A compatible application rollback can restore the previous images. For incompatible schema changes, restore a backup into a fresh database and move isolated staging or production traffic only after verification. The downgrade migrations drop feature tables, so use them on disposable databases and planned destructive rollbacks only.
