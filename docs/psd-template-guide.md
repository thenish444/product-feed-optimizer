# Preparing a PSD template

One PSD becomes an image for every product in your catalogue. The tool reads the PSD's layers and replaces some of them with each product's photo, name, price and offer. Everything else stays exactly as you designed it.

This takes about ten minutes the first time. [Download the sample PSD](sample-template.psd) to see a working example.

## 1. Canvas

| Placement | Size (px) | Ratio |
|---|---|---|
| Feed (square) | 1080 × 1080 | 1:1 |
| Feed (portrait) | 1080 × 1350 | 4:5 |
| Stories and Reels | 1080 × 1920 | 9:16 |

- Use **RGB colour mode** (Image → Mode → RGB Color) at 72 ppi.
- Make one PSD per size and upload each one. The one marked "Main image in Meta feed" becomes the catalogue image; the others are added as extra images.
- For 9:16, keep text and the product out of the top 14% and bottom 20%, where Instagram and Facebook draw their interface.

## 2. Name the layers

Layer names are not case-sensitive. Spaces, `#`, `_` and `-` are ignored, so `Product Image`, `#product` and `product_image` all work.

| Layer name | Layer type | What happens |
|---|---|---|
| `product` | Any layer or a plain rectangle | Replaced by the product photo, fitted inside this layer's bounds |
| `title` | **Text** | Product name, or the AI short title |
| `description` | **Text** | One-line description |
| `price` | **Text** | Regular price. When the product is on sale, it is crossed out |
| `sale_price` | **Text** | The price to pay. With both layers, a product not on sale shows its price here and hides `price` |
| `offer` | **Text**, or a **group** | The offer line, e.g. "20% OFF". A group named `offer` (badge shape plus text) is hidden when there's no offer |
| `cta` | Text | Kept as designed (e.g. "SHOP NOW") |
| `logo`, `background` | Any | Kept as designed |

Also accepted: `name` or `headline` for title, `mrp` or `compare_price` for price, `selling_price` for sale_price, `discount` or `badge` for offer, and `button` for cta.

Any layer with another name is kept exactly as it is.

## 3. Text layers

- Keep `title`, `description`, `price`, `sale_price` and `offer` as **live, editable text**. Don't rasterize or convert them to shapes.
- Use **paragraph text** for title and description: click and drag with the Type tool to draw a box. Text wraps inside the box and shrinks (down to about 55% of its size) to fit. Long text ends with "…".
- **Point text** (single click) stays on one line and shrinks to fit. Good for prices and short offers.
- Alignment (left, centre, right), font, size, colour, tracking and All Caps are copied from the layer.
- **Drop shadow** and **stroke** effects on these layers are redrawn. Other effects (glow, gradient overlay, bevel) are not.
- Type a realistic sample (e.g. the longest product name you have) so the layout is tested in Photoshop.

## 4. Fonts

The PSD stores font names, not font files. After you upload a template, the Templates tab lists its fonts. Upload the matching `.ttf` or `.otf` file for each one, using the same weight (e.g. `Montserrat-Bold.ttf` for "Montserrat-Bold"). Until you do, Inter is used.

Make sure your font licence allows server or app use. Most Google Fonts do.

## 5. Design layers: what to flatten

The tool draws each design layer from its own pixels, without Photoshop's live effects. Before uploading:

- **Layer styles** (shadows, glows, strokes, gradient overlays) on shapes or images: right-click the layer → **Rasterize Layer Style**, or merge it into a plain layer.
- **Adjustment layers** (Curves, Hue/Saturation…): merge them into the layers they affect, or into the background.
- **Clipping masks**: merge the clipped layer into its base layer.
- **Smart objects** (other than `product`): right-click → Rasterize Layer.
- **Blend modes and opacity** on layers and groups are kept.

The quickest approach is to merge all static decoration into one `background` layer and keep only the dynamic layers, logo and badge separate.

When you upload, the **Template check** lists any layer that needs one of these fixes.

## 6. The product box

- Draw a rectangle (any colour) where the product should go and name it `product`. Its size and position are all that matter. It is not drawn.
- "Fit inside the box" keeps the whole product visible. "Fill the box" crops to fill it.
- "Sitting on the bottom" places products on the bottom edge, which is good for shoes and bottles on a surface.
- Photos with white backgrounds blend into a coloured design automatically ("Blend white photo backgrounds"). For lifestyle photos, set `REMOVE_BG_API_KEY` and turn on "Cut the product out" to remove backgrounds automatically. Each photo is processed once and cached.

## 7. Check before you scale

After uploading, the Templates tab previews three of your products: first, middle and last. Check the longest title, a product on sale, and one without an offer. When they look right, click **Create images for all products**.

## Common fixes

| Problem | Fix |
|---|---|
| Text is in the wrong font | Upload the font file with the exact name shown in the Templates tab |
| Text overflows into another element | Make the paragraph box smaller, or shorten the AI short title limit by resizing the box |
| A shadow or glow is missing | Rasterize that layer's style (section 5) |
| The offer badge shows on every product | Put the badge shape and offer text in a group named `offer` |
| Product looks tiny | Remove empty space around the `product` rectangle; transparent PNG cut-outs are trimmed automatically |
| "Save the PSD in RGB" error | Image → Mode → RGB Color, then save again |
