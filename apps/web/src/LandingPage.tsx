import ArrowForwardRoundedIcon from '@mui/icons-material/ArrowForwardRounded';
import SiteLayout from './SiteLayout';
import { BackToTop, StickyCta } from './marketing/widgets';
import { FEATURES, HERO, USE_CASES } from './marketing/content';
import { useDocumentMeta } from './marketing/site';
import { POST_TYPES, publishedPosts, type Post, type PostType } from './posts';
import { postHref } from './router';
import './marketing/neo.css';

/*
 * Public home page: clear product summary, a live published-factor example, catalog facts,
 * concise benefits, real use cases, latest posts, and a direct calculator action.
 */
function latestPostOf(type: PostType): Post | undefined {
  return publishedPosts(type)[0];
}

export default function LandingPage() {
  const latest = POST_TYPES.map((type) => ({ type, post: latestPostOf(type) }));
  useDocumentMeta(
    'Environmental Impact Analyzer',
    'Explore published apparel and footwear process factors. Review EF 3.1 indicators, reference units, geography, and scope before totaling selected rows.',
  );

  return (
    <SiteLayout current="home" variant="landing">
      <div className="nb-home" id="nb-home">
        <section className="nb-hero" aria-labelledby="hero-title">
          <div className="nb-hero-copy">
            <h1 id="hero-title" className="nb-title">{HERO.title}</h1>
            <p className="nb-lede">{HERO.lede}</p>
            <div className="nb-actions">
              <a className="nb-button nb-button-primary" href="#/calculator">
                Open the calculator <ArrowForwardRoundedIcon fontSize="small" aria-hidden="true" />
              </a>
              <a className="nb-button nb-button-secondary" href="#/method">How calculations work</a>
            </div>
          </div>
        </section>

        <div className="nb-features">
          {FEATURES.map((feature, index) => (
            <section key={feature.title} className="nb-feature" aria-labelledby={`feature-${index}-title`}>
              <h2 id={`feature-${index}-title`} className="nb-h2">{feature.title}</h2>
              <p className="nb-body">{feature.body}</p>
              <ul className="nb-checklist">
                {feature.bullets.map((bullet) => <li key={bullet}>{bullet}</li>)}
              </ul>
            </section>
          ))}
        </div>

        <section className="nb-section" aria-labelledby="use-cases-title">
          <h2 id="use-cases-title" className="nb-h2">Three ways to put the rows to work</h2>
          <ol className="nb-cases">
            {USE_CASES.map((item) => (
              <li key={item.title} className="nb-case">
                <h3 className="nb-h3">{item.title}</h3>
                <p>{item.body}</p>
              </li>
            ))}
          </ol>
        </section>

        {latest.some(({ post }) => post) && (
          <section className="nb-section" aria-labelledby="latest-heading">
            <h2 id="latest-heading" className="nb-h2">Latest from the blogs</h2>
            <ul className="nb-latest">
              {latest.filter(({ post }) => post).map(({ type, post }) => post && (
                <li key={type} className="nb-latest-item">
                  <a href={postHref(post)} {...(post.externalUrl ? { target: '_blank', rel: 'noopener noreferrer' } : {})}>
                    {post.title}
                    {post.externalUrl ? <span className="sr-only"> (opens in a new tab)</span> : null}
                  </a>
                </li>
              ))}
            </ul>
          </section>
        )}

        <section className="nb-cta" aria-labelledby="cta-title">
          <h2 id="cta-title" className="nb-cta-title">Start with one process row</h2>
          <p className="nb-body">Open the calculator, choose a published factor, and read its 16 indicators before you add a second row.</p>
          <div className="nb-actions">
            <a className="nb-button nb-button-primary" href="#/calculator">Open the calculator</a>
            <a className="nb-button nb-button-secondary" href="#/pricing">See plans</a>
          </div>
        </section>
      </div>
      <StickyCta />
      <BackToTop />
    </SiteLayout>
  );
}
