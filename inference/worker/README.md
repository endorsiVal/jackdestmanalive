# Freedom AI 0%-Margin At-Cost Proxy (Cloudflare Worker)

Deploy this zero-dependency Worker to serve **At-Cost Pass** (`$8/mo`, `$0.65` rolling 4h Base + `$7.35` Overage) and **Freedom Power** (`$50/mo`, `$4.00` rolling 4h Base + `$46.00` Overage) subscribers at **0% platform margin** without requiring them to bring their own OpenRouter key.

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
1. Add your deployed Worker webhook endpoint: `https://freedom-ai-proxy.<your-subdomain>.workers.dev/webhooks/stripe` listening for `checkout.session.completed`.
2. Paste your Stripe Payment Link URLs into `inference/js/config.js` (`STRIPE_LINKS`).
