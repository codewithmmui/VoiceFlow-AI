import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, Monitor, Smartphone } from "lucide-react";
import { notFound } from "next/navigation";
import { Footer } from "@/components/footer";
import { MarketingNav } from "@/components/marketing-nav";
import { ProviderStatus } from "@/components/provider-status";
import { pages, plans } from "@/lib/content";

type Props = { params: Promise<{ slug: string }> };
type Slug = keyof typeof pages;
function isPage(slug: string): slug is Slug { return Object.hasOwn(pages, slug); }
export const dynamicParams = false;
export function generateStaticParams() { return Object.keys(pages).map(slug => ({ slug })); }
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  if (!isPage(slug)) return {};
  return { title: pages[slug].label, description: pages[slug].body, alternates: { canonical: `/${slug}` } };
}

const platforms = [
  ["macos", "macOS", "Apple Silicon and Intel"], ["windows", "Windows", "Windows x64 and ARM64"],
  ["linux", "Linux", "Ubuntu and compatible distributions"], ["ios", "iOS and iPadOS", "iPhone and iPad"],
  ["android", "Android", "Android phones and tablets"], ["extension", "Browser extension", "Chrome and Edge"],
];

export default async function MarketingPage({ params }: Props) {
  const { slug } = await params;
  if (!isPage(slug)) notFound();
  const page = pages[slug];
  return <><MarketingNav/><main id="main" className="wrap interior">
    <section className="section-intro"><span className="kicker">{page.label}</span><h1>{page.title}</h1><p>{page.body}</p></section>
    {slug === "download" && <div className="feature-grid download-grid">{platforms.map(([id, title, subtitle], index) => {
      const Icon = index === 3 || index === 4 ? Smartphone : Monitor;
      return <article id={id} key={id}><span className="tile-icon"><Icon size={23}/></span><h3>{title}</h3><p>{subtitle}</p><small>Native release pending</small></article>;
    })}</div>}
    {slug === "pricing" && <div className="price-grid">{plans.map(plan => <article key={plan.name}><h3>{plan.name}</h3><strong>{plan.price}</strong><p>{plan.detail}</p></article>)}</div>}
    {slug === "status" && <ProviderStatus/>}
    <div className="hero-actions">{page.related.map(([label, href], index) => <Link className={`button ${index === 0 ? "primary" : "outline"}`} key={href} href={href}>{label} <ArrowRight size={16}/></Link>)}</div>
  </main><Footer/></>;
}
