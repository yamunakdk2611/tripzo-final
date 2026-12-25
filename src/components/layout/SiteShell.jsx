/** Wraps the public site and gives it the smaller type scale. */
export function SiteShell({ children }) {
  return <div className="site-type flex min-h-screen flex-col">{children}</div>;
}
