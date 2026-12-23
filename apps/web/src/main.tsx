import React, { useEffect, useRef, useState } from 'react';
import ReactDOM from 'react-dom/client';
import { CssBaseline, ThemeProvider } from '@mui/material';
import App from './App';
import { GoogleIdentityProvider } from './auth';
import DashboardPage from './DashboardPage';
import AdminBlogsPage from './AdminBlogsPage';
import LandingPage from './LandingPage';
import { ContactPage, MethodPage, PricingPage } from './marketing/MarketingPages';
import { BlogIndexPage, BlogPostPage, BlogTypePage } from './BlogPages';
import SiteLayout from './SiteLayout';
import LegalPage from './legal/LegalPage';
import { parseRoute, routeHref, type Route } from './router';
import theme from './theme';
import './styles.css';
import './marketing/marketing.css';
import './neo-theme.css';
import './dashboard.css';

function currentHash(): string {
  return window.location.hash;
}

function RouteView({ route }: { route: Route }) {
  switch (route.name) {
    case 'home':
      return <LandingPage />;
    case 'method':
      return <MethodPage />;
    case 'pricing':
      return <PricingPage />;
    case 'contact':
      return <ContactPage />;
    case 'calculator':
      return <App />;
    case 'dashboard':
      return <DashboardPage />;
    case 'blog-index':
      return <BlogIndexPage />;
    case 'blog-type':
      return <BlogTypePage type={route.type} />;
    case 'blog-post':
      return <BlogPostPage type={route.type} slug={route.slug} />;
    case 'admin-blogs':
      return <AdminBlogsPage />;
    case 'legal':
      return <LegalPage doc={route.doc} />;
    default:
      return (
        <SiteLayout current="home">
          <div className="blog-page">
            <header className="page-heading">
              <h1 className="page-title">Page not found</h1>
              <p className="page-lede">The page you asked for does not exist.</p>
              <a className="landing-cta" href="#/">Back to the home page</a>
            </header>
          </div>
        </SiteLayout>
      );
  }
}

function Root() {
  const [hash, setHash] = useState(currentHash);
  const previousHash = useRef(hash);

  useEffect(() => {
    const onChange = () => {
      const next = currentHash();
      // Old guide links redirect to their blog post URL.
      const route = parseRoute(next);
      if (route.name === 'blog-post' && next.startsWith('#/guides/')) {
        window.location.replace(routeHref(route));
        return;
      }
      const previousRoute = parseRoute(previousHash.current);
      const staysWithinBlogListings =
        (previousRoute.name === 'blog-index' || previousRoute.name === 'blog-type') &&
        (route.name === 'blog-index' || route.name === 'blog-type');
      previousHash.current = next;
      setHash(next);
      if (!staysWithinBlogListings) window.scrollTo({ top: 0 });
    };
    window.addEventListener('hashchange', onChange);
    return () => window.removeEventListener('hashchange', onChange);
  }, []);

  return <RouteView route={parseRoute(hash)} />;
}

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <ThemeProvider theme={theme}>
      <CssBaseline />
      <GoogleIdentityProvider>
        <Root />
      </GoogleIdentityProvider>
    </ThemeProvider>
  </React.StrictMode>,
);
