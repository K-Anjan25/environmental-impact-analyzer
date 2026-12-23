/*
 * Blog posts: one store for guides, explainers, and news.
 * Posts live in localStorage for now, so CRUD works in the browser without a server.
 * The admin screen that edits them is hidden (route #/admin/blogs, not linked from any menu).
 */

export type PostType = 'guide' | 'explainer' | 'news';
export type PostStatus = 'draft' | 'published';

export interface PostReference {
  title: string;
  url: string;
}

export interface Post {
  id: string;
  type: PostType;
  slug: string;
  title: string;
  summary: string;
  /** Organization or person credited as the author. */
  author?: string;
  /** Editorial, image, or contributor credits. */
  credits?: string;
  /** References shown on the public article. */
  references?: PostReference[];
  /** Set when first published; preserved when an article is edited. */
  publishedAt?: string;
  /** Paragraphs of the post body, shown on the post page. */
  body: string[];
  image?: string;
  imageAlt?: string;
  /** Optional external link, for news items and online resources. Must be http or https. */
  externalUrl?: string;
  status: PostStatus;
  updatedAt: string;
}

export interface PostInput {
  type: PostType;
  title: string;
  summary: string;
  author: string;
  credits: string;
  /** One reference per line: title | https://source.example */
  references: string;
  body: string;
  image: string;
  imageAlt: string;
  externalUrl: string;
  status: PostStatus;
}

export type PostErrors = Partial<Record<keyof PostInput, string>>;

export const POST_TYPES: PostType[] = ['guide', 'explainer', 'news'];

export const POST_TYPE_LABEL: Record<PostType, string> = {
  guide: 'Guide',
  explainer: 'Explainer',
  news: 'News',
};

/** URL segment for each post type: #/blogs/guides, #/blogs/explainers, #/blogs/news. */
export const POST_TYPE_SEGMENT: Record<PostType, string> = {
  guide: 'guides',
  explainer: 'explainers',
  news: 'news',
};

export const POST_TYPE_PLURAL: Record<PostType, string> = {
  guide: 'Guides',
  explainer: 'Explainers',
  news: 'News',
};

export function postTypeFromSegment(segment: string): PostType | undefined {
  return POST_TYPES.find((type) => POST_TYPE_SEGMENT[type] === segment);
}

const RETIRED_NEWS_IMAGE = '/images/recycling-tshirt-cropped.jpg';

export const POSTS_STORAGE_KEY = 'ecoimpact.posts.v1';
export const POSTS_CHANGED_EVENT = 'ecoimpact:posts-changed';

const SEED_POSTS: Post[] = [
  {
    id: 'seed-guide-factors',
    type: 'guide',
    slug: 'factors',
    title: 'How a process factor becomes a number',
    summary: 'A published factor pairs a process with a reference unit. Here is how a quantity you enter becomes an indicator value.',
    author: 'EcoImpact Lab editorial team',
    credits: 'Research and editing: EcoImpact Lab',
    references: [
      { title: 'Carbonfact Open Source LCA Database', url: 'https://github.com/carbonfact/lca-database-footwear-apparel' },
      { title: 'JRC EF 3.1 normalisation and weighting workbook', url: 'https://eplca.jrc.ec.europa.eu/permalink/EF3_1/Normalisation_Weighting_Factors_EF_3.1.xlsx' },
    ],
    publishedAt: '2026-10-01T00:00:00.000Z',
    body: [
      'Each published factor pairs a process with a reference unit, such as one kilogram of material or one piece of product.',
      'When you enter a quantity, the calculator converts it to that reference unit and multiplies it by the factor for each indicator. Check the unit shown next to each factor before you enter a quantity.',
    ],
    image: '/images/recycling-globe.webp',
    imageAlt: 'Illustration of a recycling globe.',
    status: 'published',
    updatedAt: '2026-10-01T00:00:00.000Z',
  },
  {
    id: 'seed-explainer-indicators',
    type: 'explainer',
    slug: 'indicators',
    title: 'Reading the 16 EF 3.1 indicators',
    summary: 'The 16 impact categories, why each has its own unit, and why values are not added together.',
    author: 'EcoImpact Lab editorial team',
    credits: 'Research and editing: EcoImpact Lab',
    references: [
      { title: 'JRC EF 3.1 normalisation and weighting workbook', url: 'https://eplca.jrc.ec.europa.eu/permalink/EF3_1/Normalisation_Weighting_Factors_EF_3.1.xlsx' },
      { title: 'JRC EF weighting report', url: 'https://eplca.jrc.ec.europa.eu/permalink/2018_JRC_Weighting_EF.pdf' },
    ],
    publishedAt: '2026-10-01T00:00:00.000Z',
    body: [
      'The Environmental Footprint 3.1 method reports 16 impact categories, including climate change, water use, land use, and resource use.',
      'Each indicator has its own unit, so values cannot be added together or ranked across indicators without a separate weighting step. The results table shows each indicator on its own line.',
    ],
    image: '/images/recycling-icon.webp',
    imageAlt: 'Recycling icon.',
    status: 'published',
    updatedAt: '2026-10-01T00:00:00.000Z',
  },
  {
    id: 'seed-news-scope',
    type: 'news',
    slug: 'scope',
    title: 'Why results are not whole-product footprints',
    summary: 'The calculator sums the processes you select. It does not model every supplier, transport leg, or use phase of a finished item.',
    author: 'EcoImpact Lab editorial team',
    credits: 'Research and editing: EcoImpact Lab',
    references: [
      { title: 'Carbonfact Open Source LCA Database', url: 'https://github.com/carbonfact/lca-database-footwear-apparel' },
      { title: 'JRC EF weighting report', url: 'https://eplca.jrc.ec.europa.eu/permalink/2018_JRC_Weighting_EF.pdf' },
    ],
    publishedAt: '2026-10-01T00:00:00.000Z',
    body: [
      'This tool sums the processes you select. It does not model every upstream supplier, transport leg, use phase, or end-of-life step for a finished item.',
      'Treat a result as the impact of the processes you chose, and state that scope whenever you share it.',
    ],
    image: '/images/news-process-boundary.webp',
    imageAlt: 'Illustration of a green recycling T-shirt held in a hand, with leaves and a hanger.',
    status: 'published',
    updatedAt: '2026-10-01T00:00:00.000Z',
  },
];

function storage(): Storage | null {
  try {
    return typeof window !== 'undefined' && window.localStorage ? window.localStorage : null;
  } catch {
    return null;
  }
}

function isPost(value: unknown): value is Post {
  if (!value || typeof value !== 'object') return false;
  const post = value as Post;
  return (
    typeof post.id === 'string' &&
    POST_TYPES.includes(post.type) &&
    typeof post.slug === 'string' &&
    typeof post.title === 'string' &&
    Array.isArray(post.body) &&
    (post.status === 'draft' || post.status === 'published')
  );
}

/** Saved posts may still point at image files that were converted to WebP. Map them to the new names. */
const LEGACY_IMAGE_PATHS: Record<string, string> = {
  [RETIRED_NEWS_IMAGE]: '/images/news-process-boundary.webp',
  '/images/news-process-boundary.jpg': '/images/news-process-boundary.webp',
  '/images/recycling-globe.jpg': '/images/recycling-globe.webp',
  '/images/recycling-icon.jpg': '/images/recycling-icon.webp',
  '/images/hero-environment.png': '/images/hero-environment.webp',
};
function migratePost(post: Post): Post {
  const nextImage = post.image ? LEGACY_IMAGE_PATHS[post.image] : undefined;
  return {
    ...post,
    ...(nextImage ? { image: nextImage } : {}),
    author: post.author ?? '',
    credits: post.credits ?? '',
    references: Array.isArray(post.references) ? post.references : [],
    publishedAt: post.publishedAt ?? (post.status === 'published' ? post.updatedAt : undefined),
  };
}

function hasPublicMetadata(post: Post): boolean {
  if (!post.author?.trim() || !post.credits?.trim() || !post.publishedAt || !Number.isFinite(Date.parse(post.publishedAt))) return false;
  const references = post.references ?? [];
  return references.length > 0 && references.every((reference) => {
    if (!reference?.title?.trim()) return false;
    try {
      return ['http:', 'https:'].includes(new URL(reference.url).protocol);
    } catch {
      return false;
    }
  });
}

export function loadPosts(): Post[] {
  const store = storage();
  const raw = store?.getItem(POSTS_STORAGE_KEY);
  if (!raw) return SEED_POSTS.map((post) => ({ ...post, body: [...post.body], references: [...(post.references ?? [])] }));
  try {
    const parsed: unknown = JSON.parse(raw);
    // Saved posts from before the image rename point at the old file; move them to the new one.
    return Array.isArray(parsed)
      ? parsed.filter(isPost).map(migratePost)
      : [];
  } catch {
    return [];
  }
}

export function savePosts(posts: Post[]): void {
  const store = storage();
  store?.setItem(POSTS_STORAGE_KEY, JSON.stringify(posts));
  if (typeof window !== 'undefined') window.dispatchEvent(new Event(POSTS_CHANGED_EVENT));
}

export function slugify(title: string): string {
  return title
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80) || 'post';
}

function uniqueSlug(posts: Post[], type: PostType, base: string, ignoreId?: string): string {
  const taken = new Set(posts.filter((post) => post.type === type && post.id !== ignoreId).map((post) => post.slug));
  if (!taken.has(base)) return base;
  let counter = 2;
  while (taken.has(`${base}-${counter}`)) counter += 1;
  return `${base}-${counter}`;
}

export function validatePostInput(input: PostInput): PostErrors {
  const errors: PostErrors = {};
  if (!POST_TYPES.includes(input.type)) errors.type = 'Choose a blog type.';
  if (!input.title.trim()) errors.title = 'Enter a title.';
  if (input.title.trim().length > 140) errors.title = 'Keep the title under 140 characters.';
  if (!input.summary.trim()) errors.summary = 'Enter a short summary.';
  if (!input.author.trim()) errors.author = 'Enter the author or publishing organization.';
  if (!input.credits.trim()) errors.credits = 'Enter contributor or image credits; use “None” if not applicable.';
  if (!input.references.trim()) errors.references = 'Add at least one reference.';
  else {
    const lines = input.references.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
    if (lines.some((line) => {
      const separator = line.lastIndexOf('|');
      if (separator <= 0) return true;
      try {
        const parsed = new URL(line.slice(separator + 1).trim());
        return !['http:', 'https:'].includes(parsed.protocol);
      } catch {
        return true;
      }
    })) errors.references = 'Use one reference per line in “Title | https://example.org” format.';
  }
  if (!input.body.trim()) errors.body = 'Enter the blog text. Separate paragraphs with a blank line.';
  const url = input.externalUrl.trim();
  if (url) {
    try {
      const parsed = new URL(url);
      if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') errors.externalUrl = 'Use an http or https link.';
    } catch {
      errors.externalUrl = 'Enter a full link, such as https://example.org/article.';
    }
  }
  if (input.image.trim() && !input.image.trim().startsWith('/') && !/^https?:\/\//.test(input.image.trim())) {
    errors.image = 'Use a site path such as /images/cover.jpg, or a full https link.';
  }
  return errors;
}

function paragraphsFrom(body: string): string[] {
  return body
    .split(/\n\s*\n/)
    .map((paragraph) => paragraph.trim())
    .filter(Boolean);
}

function recordFrom(input: PostInput, id: string, slug: string, existingPublishedAt?: string): Post {
  const url = input.externalUrl.trim();
  const image = input.image.trim();
  const references = input.references.split(/\r?\n/).map((line) => line.trim()).filter(Boolean).map((line) => {
    const separator = line.lastIndexOf('|');
    return { title: line.slice(0, separator).trim(), url: line.slice(separator + 1).trim() };
  });
  return {
    id,
    type: input.type,
    slug,
    title: input.title.trim(),
    summary: input.summary.trim(),
    author: input.author.trim(),
    credits: input.credits.trim(),
    references,
    publishedAt: input.status === 'published' ? existingPublishedAt ?? new Date().toISOString() : undefined,
    body: paragraphsFrom(input.body),
    image: image || undefined,
    imageAlt: input.imageAlt.trim() || undefined,
    externalUrl: url ? new URL(url).toString() : undefined,
    status: input.status,
    updatedAt: new Date().toISOString(),
  };
}

export function createPost(input: PostInput): Post {
  const posts = loadPosts();
  const id = `post-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
  const slug = uniqueSlug(posts, input.type, slugify(input.title));
  const post = recordFrom(input, id, slug);
  savePosts([...posts, post]);
  return post;
}

export function updatePost(id: string, input: PostInput): Post {
  const posts = loadPosts();
  const existing = posts.find((post) => post.id === id);
  if (!existing) throw new Error('That blog no longer exists.');
  const slug = existing.type === input.type && existing.slug
    ? existing.slug
    : uniqueSlug(posts, input.type, slugify(input.title), id);
  const post = recordFrom(input, id, slug, existing.publishedAt);
  savePosts(posts.map((item) => (item.id === id ? post : item)));
  return post;
}

export function deletePost(id: string): void {
  savePosts(loadPosts().filter((post) => post.id !== id));
}

export function publishedPosts(type?: PostType): Post[] {
  return loadPosts()
    .filter((post) => post.status === 'published' && hasPublicMetadata(post) && (!type || post.type === type))
    .sort((a, b) => (b.publishedAt ?? b.updatedAt).localeCompare(a.publishedAt ?? a.updatedAt));
}

export function findPost(type: PostType, slug: string, options: { includeDrafts?: boolean } = {}): Post | undefined {
  return loadPosts().find(
    (post) => post.type === type && post.slug === slug && (options.includeDrafts || (post.status === 'published' && hasPublicMetadata(post))),
  );
}

export function postToInput(post: Post): PostInput {
  return {
    type: post.type,
    title: post.title,
    summary: post.summary,
    author: post.author ?? '',
    credits: post.credits ?? '',
    references: (post.references ?? []).map((reference) => `${reference.title} | ${reference.url}`).join('\n'),
    body: post.body.join('\n\n'),
    image: post.image ?? '',
    imageAlt: post.imageAlt ?? '',
    externalUrl: post.externalUrl ?? '',
    status: post.status,
  };
}

export const EMPTY_POST_INPUT: PostInput = {
  type: 'news',
  title: '',
  summary: '',
  author: '',
  credits: '',
  references: '',
  body: '',
  image: '',
  imageAlt: '',
  externalUrl: '',
  status: 'draft',
};
