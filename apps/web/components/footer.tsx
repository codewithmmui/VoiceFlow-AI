import Link from "next/link";
import { Brand } from "./brand";
import { brand, tagline } from "@/lib/brand";

const columns = [
  ["Product", [["Features","features"],["Download","download"],["Pricing","pricing"],["Languages","languages"],["Changelog","changelog"],["Roadmap","roadmap"]]],
  ["Solutions", [["Developers","developers"],["Teams","teams"],["Enterprise","enterprise"],["Students","students"]]],
  ["Resources", [["Help","help"],["Docs","docs"],["Blog","blog"],["Contact","contact"],["Status","status"]]],
  ["Company", [["About","about"],["Security","security"],["Privacy","privacy"],["Terms","terms"]]],
] as const;

export function Footer() {
  return <footer className="site-footer"><div className="wrap">
    <div className="footer-grid"><div><Brand/><p>{tagline}</p></div>{columns.map(([title, items]) => <div key={title}><h2>{title}</h2>{items.map(([label, slug]) => <Link href={`/${slug}`} key={slug}>{label}</Link>)}</div>)}</div>
    <div className="footer-end"><span>© {new Date().getUTCFullYear()} {brand}</span><Link href="/studio">Open Dictation Studio</Link></div>
  </div></footer>;
}
