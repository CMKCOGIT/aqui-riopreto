export type FeedItem = {
  id: string;
  slug: string;
  title: string;
  subtitle: string | null;
  excerpt: string | null;
  cover_url: string | null;
  cover_alt: string | null;
  published_at: string;
  is_featured: boolean;
  urgent_now: boolean;
  reading_minutes: number;
  category_slug: string | null;
  category_name: string | null;
};

export type Block =
  | { type: 'text'; html: string }
  | { type: 'image'; url: string; alt?: string; caption?: string; credit?: string }
  | { type: 'embed'; url: string }
  | { type: 'link'; url: string; label?: string };

export type Post = FeedItem & {
  cover_credit: string | null;
  author_name: string | null;
  updated_at: string;
  body: Block[];
  category_id: number | null;
};

export type CategoryStat = { id: number; name: string; slug: string; position: number; published_count: number };

export const FEED_COLUMNS =
  'id,slug,title,subtitle,excerpt,cover_url,cover_alt,published_at,is_featured,urgent_now,reading_minutes,category_slug,category_name';
