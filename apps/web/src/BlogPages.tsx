import { useEffect, useState } from 'react';
import SiteLayout from './SiteLayout';
import {
  POST_TYPES,
  POST_TYPE_LABEL,
  POST_TYPE_PLURAL,
  POST_TYPE_SEGMENT,
  POSTS_CHANGED_EVENT,
  findPost,
  publishedPosts,
  type Post,
  type PostType,
} from './posts';
import { postHref, routeHref } from './router';

/** Re-reads the post store when posts change in this window or another tab. */
function usePublishedPosts(type?: PostType): Post[] {
  const [posts, setPosts] = useState(() => publishedPosts(type));
  useEffect(() => {
    const refresh = () => setPosts(publishedPosts(type));
    window.addEventListener(POSTS_CHANGED_EVENT, refresh);
    window.addEventListener('storage', refresh);
    return () => {
      window.removeEventListener(POSTS_CHANGED_EVENT, refresh);
      window.removeEventListener('storage', refresh);
    };
  }, [type]);
  return posts;
}

const DEFAULT_POST_ICON = '/brand/mark.svg';

function formatPostDate(value: string): string {
  const date = new Date(value);
  return Number.isFinite(date.getTime())
    ? new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(date)
    : 'Date not recorded';
}

function hostOf(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return url;
  }
}

function PostCard({ post }: { post: Post }) {
  const href = postHref(post);
  const external = Boolean(post.externalUrl);
  return (
    <article className="post-card">
      <div className="post-card-art" aria-hidden="true">
        <img src={DEFAULT_POST_ICON} alt="" loading="lazy" />
      </div>
      <div className="post-card-body">
        <p className="post-card-kicker">
          {POST_TYPE_LABEL[post.type]}
          {external ? ' · External link' : ''}
        </p>
        <h2 className="post-card-title">
          <a
            className="post-card-link"
            href={href}
            {...(external ? { target: '_blank', rel: 'noopener noreferrer' } : {})}
          >
            {post.title}
            {external ? <span className="sr-only"> (opens in a new tab)</span> : null}
          </a>
        </h2>
        <p className="post-card-meta">
          <span>By {post.author || 'Author not recorded'}</span>
          <time dateTime={post.publishedAt ?? post.updatedAt}>{formatPostDate(post.publishedAt ?? post.updatedAt)}</time>
        </p>
        <p className="post-card-summary">{post.summary}</p>
      </div>
    </article>
  );
}

function BlogTabs({ current }: { current: PostType | 'all' }) {
  return (
    <nav className="blog-tabs" aria-label="Blog types">
      <a href="#/blogs" aria-current={current === 'all' ? 'page' : undefined}>All blogs</a>
      {POST_TYPES.map((type) => (
        <a key={type} href={routeHref({ name: 'blog-type', type })} aria-current={current === type ? 'page' : undefined}>
          {POST_TYPE_PLURAL[type]}
        </a>
      ))}
    </nav>
  );
}

const POSTS_PER_PAGE = 6;

/**
 * Posts in pages of six. "Load more" adds the next page to the list. The numbered
 * pages are the fallback: each one shows only its own six posts, so every post is
 * reachable without loading the rest.
 */
function PostList({ posts, listId }: { posts: Post[]; listId: string }) {
  const [count, setCount] = useState(POSTS_PER_PAGE);
  const [page, setPage] = useState<number | null>(null);
  const pageCount = Math.ceil(posts.length / POSTS_PER_PAGE);
  const visible = page === null ? posts.slice(0, count) : posts.slice((page - 1) * POSTS_PER_PAGE, page * POSTS_PER_PAGE);
  const remaining = Math.max(0, posts.length - count);

  return (
    <>
      <div className="post-grid" id={listId}>
        {visible.map((post) => <PostCard key={post.id} post={post} />)}
      </div>
      <p className="post-list-status" role="status">
        Showing {visible.length} of {posts.length} {posts.length === 1 ? 'post' : 'posts'}
      </p>
      {posts.length > POSTS_PER_PAGE ? (
        <div className="post-list-controls">
          {page === null && remaining > 0 ? (
            <button
              type="button"
              className="load-more"
              onClick={() => setCount((current) => current + POSTS_PER_PAGE)}
            >
              Load more ({Math.min(POSTS_PER_PAGE, remaining)} of {remaining} left)
            </button>
          ) : null}
          <nav className="post-pages" aria-label="Blog pages">
            <ul>
              <li>
                <button
                  type="button"
                  className={page === null ? 'is-current' : ''}
                  aria-current={page === null ? 'page' : undefined}
                  onClick={() => {
                    setPage(null);
                    setCount(POSTS_PER_PAGE);
                  }}
                >
                  All
                </button>
              </li>
              {Array.from({ length: pageCount }, (_, index) => index + 1).map((number) => (
                <li key={number}>
                  <button
                    type="button"
                    className={page === number ? 'is-current' : ''}
                    aria-current={page === number ? 'page' : undefined}
                    aria-label={`Page ${number}`}
                    onClick={() => setPage(number)}
                  >
                    {number}
                  </button>
                </li>
              ))}
            </ul>
          </nav>
        </div>
      ) : null}
    </>
  );
}

export function BlogIndexPage() {
  const posts = usePublishedPosts();
  return (
    <SiteLayout current="blogs">
      <div className="blog-page">
        <header className="page-heading">
          <h1 className="page-title">Guides, explainers, and news</h1>
          <p className="page-lede">Read how the calculator works, how to read its indicators, and what its results do and do not cover.</p>
        </header>
        <BlogTabs current="all" />
        {posts.length ? (
          <PostList key="all" posts={posts} listId="all-blogs-list" />
        ) : (
          <p className="blog-empty">No blogs published yet.</p>
        )}
      </div>
    </SiteLayout>
  );
}

export function BlogTypePage({ type }: { type: PostType }) {
  const posts = usePublishedPosts(type);
  return (
    <SiteLayout current="blogs">
      <div className="blog-page">
        <header className="page-heading">
          <h1 className="page-title">{POST_TYPE_PLURAL[type]}</h1>
        </header>
        <BlogTabs current={type} />
        {posts.length ? (
          <PostList key={type} posts={posts} listId={`${POST_TYPE_SEGMENT[type]}-list`} />
        ) : (
          <p className="blog-empty">No {POST_TYPE_PLURAL[type].toLowerCase()} published yet.</p>
        )}
      </div>
    </SiteLayout>
  );
}

export function BlogPostPage({ type, slug }: { type: PostType; slug: string }) {
  const [post, setPost] = useState(() => findPost(type, slug));
  useEffect(() => {
    const refresh = () => setPost(findPost(type, slug));
    window.addEventListener(POSTS_CHANGED_EVENT, refresh);
    return () => window.removeEventListener(POSTS_CHANGED_EVENT, refresh);
  }, [type, slug]);

  if (!post) {
    return (
      <SiteLayout current="blogs">
        <div className="blog-page">
          <header className="page-heading">
            <h1 className="page-title">Blog not found</h1>
            <p className="page-lede">This blog may have been unpublished or moved.</p>
            <a className="landing-cta" href={routeHref({ name: 'blog-type', type })}>Back to {POST_TYPE_PLURAL[type].toLowerCase()}</a>
          </header>
        </div>
      </SiteLayout>
    );
  }

  return (
    <SiteLayout current="blogs">
      <article className="blog-page post-page">
        <a className="post-back" href={routeHref({ name: 'blog-type', type })}>← All {POST_TYPE_PLURAL[type].toLowerCase()}</a>
        <p className="post-category">{POST_TYPE_LABEL[type]}</p>
        <h1 className="page-title">{post.title}</h1>
        <p className="page-lede">{post.summary}</p>
        <div className="post-byline">
          <span>By {post.author || 'Author not recorded'}</span>
          <time dateTime={post.publishedAt ?? post.updatedAt}>{formatPostDate(post.publishedAt ?? post.updatedAt)}</time>
          <span>Credits: {post.credits || 'Not recorded'}</span>
        </div>
        {post.image ? (
          <figure className="post-figure">
            <img src={post.image} alt={post.imageAlt ?? ''} />
          </figure>
        ) : null}
        <div className="post-body">
          {post.body.map((paragraph) => <p key={paragraph}>{paragraph}</p>)}
        </div>
        <section className="post-references" aria-labelledby="post-references-heading">
          <h2 id="post-references-heading">References</h2>
          <ul>
            {(post.references ?? []).map((reference) => (
              <li key={`${reference.url}-${reference.title}`}>
                <a href={reference.url} target="_blank" rel="noopener noreferrer">
                  {reference.title}<span className="sr-only"> (opens in a new tab)</span>
                </a>
              </li>
            ))}
          </ul>
        </section>
        {post.externalUrl ? (
          <p className="post-external">
            <a className="landing-cta" href={post.externalUrl} target="_blank" rel="noopener noreferrer">
              Read the source at {hostOf(post.externalUrl)}
              <span className="sr-only"> (opens in a new tab)</span>
            </a>
          </p>
        ) : null}
      </article>
    </SiteLayout>
  );
}
