/** A product (or variant) in Google Merchant Center field terms. */
export type Product = {
  id: string;
  item_group_id?: string;
  title: string;
  description?: string;
  link: string;
  image_link?: string;
  additional_image_links?: string[];
  price?: number;
  sale_price?: number;
  currency?: string;
  availability: 'in stock' | 'out of stock' | 'preorder' | 'backorder';
  condition?: 'new' | 'refurbished' | 'used';
  brand?: string;
  gtin?: string;
  mpn?: string;
  google_product_category?: string;
  product_type?: string;
  color?: string;
  size?: string;
  gender?: string;
  age_group?: string;
  material?: string;
};

/** Text written by the AI or by hand, layered over the source data. Empty means "use the source value". */
export type Overrides = {
  seo_title?: string;
  short_title?: string;
  short_description?: string;
  offer?: string;
  color?: string;
  gender?: string;
  material?: string;
  google_product_category?: string;
  exclude?: boolean;
};

export type ProductRow = {
  id: string;
  source_id: string;
  data: Product;
  overrides: Overrides;
  hash: string;
  first_seen: string;
  updated_at: string;
  removed: 0 | 1;
};

export type SourceType = 'shopify' | 'woocommerce' | 'feed' | 'scrape';

export type SourceConfig = {
  type: SourceType;
  url: string;
  /** Scrape: max product pages to read. */
  maxPages?: number;
  /** Scrape: only URLs containing this text count as product pages. */
  urlPattern?: string;
  /** Currency to assume when the source doesn't say. */
  currency?: string;
};

export type Role = 'background' | 'logo' | 'product' | 'title' | 'description' | 'price' | 'sale_price' | 'offer' | 'cta';

export type TextSpec = {
  font: string;
  size: number;
  color: string;
  bold: boolean;
  italic: boolean;
  align: 'left' | 'center' | 'right';
  /** Box (paragraph) text has a fixed area; point text is a single line from an anchor. */
  box?: { x: number; y: number; w: number; h: number };
  anchor?: { x: number; y: number };
  maxWidth: number;
  lineHeight: number;
  uppercase: boolean;
  letterSpacing: number;
  shadow?: { color: string; blur: number; dx: number; dy: number };
  stroke?: { color: string; width: number };
  sample: string;
};

export type LayerSpec = {
  id: string;
  name: string;
  role?: Role;
  kind: 'pixel' | 'text' | 'group';
  hidden: boolean;
  opacity: number;
  blend: string;
  rect: { x: number; y: number; w: number; h: number };
  /** Static pixels saved as PNG (relative to the template folder). */
  asset?: string;
  text?: TextSpec;
  children?: LayerSpec[];
  /** Group whose visibility follows the offer (hidden when a product has no offer). */
  offerGroup?: boolean;
};

export type TemplateSpec = {
  width: number;
  height: number;
  layers: LayerSpec[];
  fonts: string[];
  roles: Role[];
  warnings: string[];
};

export type TemplateOptions = {
  fit: 'contain' | 'cover';
  /** Make white product backgrounds blend into the template (multiply). */
  blendWhite: boolean;
  /** Use this template's images as the main image in the Meta feed. */
  primary: boolean;
  /** Vertical placement of the product inside its box. */
  valign: 'center' | 'bottom';
  /** Cut the product out of its photo background (needs REMOVE_BG_API_KEY). */
  removeBg?: boolean;
};

export type TemplateRow = {
  id: string;
  name: string;
  width: number;
  height: number;
  spec: TemplateSpec;
  options: TemplateOptions;
  created_at: string;
};

export type Settings = {
  source?: SourceConfig;
  /** e.g. "{discount}% OFF" — {discount} is filled for products on sale. */
  offerOnSale: string;
  /** Used when a product isn't on sale. Empty hides the offer group. */
  offerDefault: string;
  minDiscount: number;
  syncHours: number;
  autoAi: boolean;
  autoPushMeta: boolean;
  autoPushGoogle: boolean;
  /** Google image: "original" (policy-safe) or a template id. */
  googleImage: string;
  currencyOverride?: string;
  feedLabel: string;
  contentLanguage: string;
};

export type Job = {
  id: number;
  kind: string;
  status: 'running' | 'done' | 'error';
  progress: number;
  total: number;
  message: string;
  started_at: string;
  finished_at?: string;
};
