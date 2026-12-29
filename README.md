# Product Feed Optimizer

**Make your product catalogue sell better on Meta and Google.**

For Shopify and WooCommerce stores. It cleans up product titles, improves catalogue images and prepares feeds for Meta and Google Merchant Center, so your products look better and get approved faster.

**Before installing:** see https://ansaridanish.com/tools/product-feed-optimizer. Start with a small product set, check the before and after, then roll it out.

By [Mohd Danish](https://ansaridanish.com), Head of Performance Marketing. Free and open source, MIT licence.


**Free, open-source, self-hosted product feed management and catalogue creative automation.** Connect a Shopify store, a WooCommerce store, any product feed or simply a website. Fix feed issues and write Google-ready titles with AI. Turn a layered **PSD template into an ad image for every product**, then publish to **Meta catalogues** and **Google Merchant Center**. It stays up to date on a schedule.

A self-hosted alternative to paid feed tools and catalogue-template tools. You run it on your own subdomain, with your own keys, and the images are hosted by you.

**[About the tool →](https://ansaridanish.com/tools/product-feed-optimizer)** · Built by [Mohd Danish](https://ansaridanish.com)

---

## How it works

```
Store or feed ──► Products ──► Feed health + AI copy ──► PSD template ──► Images on your server ──► Meta & Google feeds
   (sync every N hours)                                   (one per product)     https://feeds.yourbrand.com/img/…
```

1. **Connect your store.** Paste a URL and it detects the best connection:
   - **Shopify (standard):** every product and variant from the store's public catalogue, with prices, sale prices, stock, images, vendor and SKU. Variants are grouped with `item_group_id`.
   - **WooCommerce (standard):** the WooCommerce Store API.
   - **Custom: feed link.** Google XML (RSS/Atom), CSV, TSV or JSON, using Google, Meta or common column names.
   - **Custom: website.** Finds product pages in the sitemap and reads schema.org `Product` data (or Open Graph price tags) from each page. Works with most custom-built stores. It respects robots.txt and paces requests.
2. **Fix the feed.** A health score and checks based on Google Merchant Center and Meta requirements:
   - missing images, prices or currency;
   - promotional or all-caps titles;
   - invalid GTINs and missing brand, GTIN/MPN or category;
   - variants without colour or size;
   - single-image products.
3. **AI copy (optional, your own key).** Gemini, OpenAI or Claude writes:
   - search-friendly titles (brand + product type + attributes, no promo text);
   - a **short title and one-line description sized to your template's text boxes**;
   - missing colour, gender, material and Google product category.

   Hand edits are never overwritten.
4. **PSD template → images.** Upload a PSD with layers named `product`, `title`, `description`, `price`, `sale_price`, `offer`, `logo`, `background` and `cta`. For each product:
   - the photo is fitted into the `product` box;
   - text uses the PSD's font, size, colour and alignment, and shrinks or wraps to fit;
   - the original price is crossed out on sale items;
   - the offer badge hides itself when there's no offer.

   Upload one PSD per size (1:1, 4:5, 9:16).
5. **Publish.**
   - **Meta:** a scheduled feed URL for Commerce Manager, or instant pushes through the Catalog Batch API. Template images are the main catalogue image, so Advantage+ catalogue ads show them.
   - **Google:** a scheduled feed URL for Merchant Center, or pushes through Merchant API v1. Google gets the optimised data with the **clean product photo**, because Merchant Center disapproves main images with promotional overlays.
   - **Everything else:** a ZIP of all images and a CSV of every image URL, for bulk ad uploads or other tools.
6. **Stays in sync.** Every few hours (configurable) it re-reads the store. Only new or changed products are re-rendered. It can optionally write AI copy and push to Meta and Google automatically.

## PSD templates

Read the **[PSD prep guide](docs/psd-template-guide.md)** and try the **[sample PSD](docs/sample-template.psd)**. The short version:

| Layer | Type | Becomes |
|---|---|---|
| `product` | any / rectangle | Product photo, fitted inside its bounds |
| `title` | text (paragraph) | Product name or AI short title |
| `description` | text (paragraph) | One-line description |
| `price` / `sale_price` | text | Prices; regular price crossed out when on sale |
| `offer` | text or group | Offer line such as "20% OFF"; hidden when there's no offer |
| `logo`, `background`, `cta`, anything else | any | Kept as designed |

The template check on upload flags anything that needs attention, such as layer effects to rasterize, missing layers or fonts to upload.

## Run it

It needs a small always-on server with a disk. It stores the catalogue database, templates and generated images, runs the schedule, and serves images and feeds to Meta and Google. Serverless hosts such as Vercel are not a fit.

### Docker (recommended)

```bash
git clone https://github.com/thenish444/product-feed-optimizer.git
cd product-feed-optimizer
cp .env.example .env        # set PUBLIC_URL and DASHBOARD_PASSWORD at least
docker compose up -d
```

Point a subdomain such as `feeds.yourbrand.com` at the server, put HTTPS in front of it (Caddy, Nginx, Cloudflare), and set `PUBLIC_URL` to that address.

Good places to run it:
- **Any VPS** (Hetzner, DigitalOcean, Lightsail; 1 vCPU / 2 GB is enough for tens of thousands of products).
- **[Railway](https://railway.app)**, **[Render](https://render.com)** or **[Fly.io](https://fly.io)** with a persistent volume mounted at `/data`.

### Without Docker

```bash
npm install
npm run build
DATA_DIR=./data PUBLIC_URL=https://feeds.yourbrand.com DASHBOARD_PASSWORD=… npm start
```

Node 20 or newer. The image libraries (`@napi-rs/canvas`, `better-sqlite3`) ship prebuilt binaries, so no system packages are needed.

## Settings

All settings live in `.env` (see [.env.example](.env.example)).

| Variable | Needed for |
|---|---|
| `PUBLIC_URL`, `DASHBOARD_PASSWORD`, `DATA_DIR` | Always |
| `AI_PROVIDER`, `AI_API_KEY`, `AI_MODEL` | AI titles and copy |
| `REMOVE_BG_API_KEY` | Cutting products out of lifestyle photos ([remove.bg](https://www.remove.bg/api)) |
| `META_ACCESS_TOKEN`, `META_CATALOG_ID` | Instant pushes to a Meta catalogue (the feed URL works without them) |
| `GOOGLE_MERCHANT_ID`, `GOOGLE_MERCHANT_DATA_SOURCE_ID`, `GOOGLE_SERVICE_ACCOUNT_JSON` | Instant pushes to Merchant Center (the feed URL works without them) |

### Meta catalogue

- **Feed URL (simplest):**
  1. Commerce Manager → Catalogue → Data sources → Data feed → Use a URL.
  2. Paste the Meta feed link from the Publish tab and schedule it hourly or daily.
- **API:**
  1. Business Settings → System users. Create a token with `catalog_management` and assign the catalogue.
  2. Set `META_ACCESS_TOKEN` and `META_CATALOG_ID`.
  3. Use **Push to Meta**, or switch on automatic pushes.

### Google Merchant Center

- **Feed URL (simplest):**
  1. Merchant Center → Data sources → Add product source → Add products from a file → Enter a link.
  2. Paste the Google feed link and schedule a daily fetch.
- **API (Merchant API v1):**
  1. In Google Cloud, enable the **Merchant API**, create a service account and download its JSON key.
  2. In Merchant Center, add the service account's email as a user with Standard access.
  3. Add a data source of type **API** and note its ID.
  4. Register your Cloud project with Merchant API once. This is a one-time `registerGcp` call, see Google's [registration guide](https://developers.google.com/merchant/api/guides/quickstart).
  5. Set the three `GOOGLE_MERCHANT_*` variables.

## FAQ

**Can it make Shopify catalogue ads with my own design?**
Yes. Upload your PSD and every product gets an image in that design. The Meta feed uses those images, so catalogue ads show your design.

**Does it work for stores that aren't on Shopify?**
Yes. WooCommerce is detected automatically. For other platforms, use a feed link, or let it read product pages from the website.

**Will Google accept the designed images?**
Google Merchant Center disapproves main product images with promotional text, logos or overlays, so by default Google gets the clean photo. The designed images can still go to Google Ads as image assets, using the image-links CSV.

**How often does it update?**
Every 6 hours by default (1–24 hours, or off). Only changed products are re-rendered, so runs are quick.

**How many products can it handle?**
Tested with thousands of variants. Rendering takes roughly 10–20 images per second per CPU core after photos are cached.

**What does it cost?**
The software is free (MIT). You pay for your server and any optional API usage (LLM, remove.bg).

## Similar tools

Feed management: Feedonomics, Channable, Productsup, DataFeedWatch, GoDataFeed. Catalogue creative templates: Smartly, Confect, Hunch, Marpipe. Product Feed Optimizer covers the core of both, self-hosted and free.

## Development

```bash
npm run dev         # local server
npm test            # sources, feeds, PSD parsing and rendering, API payloads
npm run sample-psd  # regenerate docs/sample-template.psd
```

The code is organised as follows:

- `src/lib/sources/`: store connectors.
- `src/lib/template/`: PSD parsing and rendering.
- `src/lib/publish/`: Meta and Google.
- `src/lib/pipeline.ts`: sync, AI, render and schedule.

## License

[MIT](LICENSE) © Mohd Danish. The bundled Inter font is under the SIL Open Font License (see `assets/fonts/LICENSE.txt`).
