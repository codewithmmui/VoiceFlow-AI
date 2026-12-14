import Link from "next/link";
import { ArrowUpRight, Menu } from "lucide-react";
import { Brand } from "./brand";

const links = [
  ["Product", "/how-it-works"], ["Features", "/features"], ["Solutions", "/teams"],
  ["Downloads", "/download"], ["Pricing", "/pricing"], ["Resources", "/help"],
];

export function MarketingNav() {
  return <header className="site-header"><div className="wrap nav-row">
    <Brand />
    <nav className="desktop-nav" aria-label="Main navigation">{links.map(([title, href]) => <Link key={href} href={href}>{title}</Link>)}</nav>
    <div className="nav-actions"><Link href="/login">Sign in</Link><Link className="button small dark" href="/register">Get started free <ArrowUpRight size={15} /></Link></div>
    <details className="mobile-nav"><summary aria-label="Open navigation"><Menu size={22}/></summary><nav aria-label="Mobile navigation">{[...links, ["Sign in", "/login"], ["Get started free", "/register"]].map(([title, href]) => <Link key={href} href={href}>{title}</Link>)}</nav></details>
  </div></header>;
}
