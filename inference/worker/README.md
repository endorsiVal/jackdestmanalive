# Pip & Verve Paid-Tier Proxy (Cloudflare Worker)

Deploy this zero-dependency Worker to serve Pro (`$8/mo`) and Premier (`$50/mo`) subscribers without requiring them to bring their own OpenRouter key.

## 3-Minute Deployment

```bash
cd inference/worker
npx wrangler login
npx wrangler kv namespace create USERS_KV
# Paste the returned KV ID into wrangler.toml
npx wrangler secret put OPENROUTER_API_KEY
npx wrangler secret put STRIPE_WEBHOOK_SECRET
npx wrangler deploy
```

Then in your Stripe Dashboard:
1. Add your deployed Worker webhook endpoint: `https://pip-verve-proxy.<your-subdomain>.workers.dev/webhooks/stripe` listening for `checkout.session.completed`.
2. Paste your Stripe Payment Link URLs into `inference/js/config.js` (`STRIPE_LINKS`).
