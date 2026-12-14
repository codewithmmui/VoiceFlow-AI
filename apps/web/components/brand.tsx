import Link from "next/link";
import { AudioLines } from "lucide-react";
import { brand } from "@/lib/brand";

export function Brand({ href = "/" }: { href?: string }) {
  return <Link className="brand" href={href}><span className="brand-mark"><AudioLines size={20} strokeWidth={2.4} /></span><span>{brand}</span></Link>;
}
