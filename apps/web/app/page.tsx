import Link from "next/link";
import { ArrowRight, AudioLines, BookOpen, Braces, Check, Cloud, Globe2, Keyboard, LockKeyhole, Mic, Play, Sparkles, WandSparkles } from "lucide-react";
import { Demo } from "@/components/demo";
import { DownloadLink } from "@/components/download-link";
import { Footer } from "@/components/footer";
import { MarketingNav } from "@/components/marketing-nav";
import { brand, siteUrl } from "@/lib/brand";
import { plans } from "@/lib/content";

const features = [
  { icon: WandSparkles, title: "Give speech a little polish.", text: "Choose the cleanup level and writing style. Keep the raw words alongside the formatted result.", href: "/features", name: "Explore writing styles" },
  { icon: Globe2, title: "Use the language that feels right.", text: "Select a language or let the configured model detect it from your recording.", href: "/languages", name: "Explore languages" },
  { icon: BookOpen, title: "Make it speak your language.", text: "Remember the names, technical terms and favorite phrases you use every day.", href: "/studio?view=dictionary", name: "Open your dictionary" },
  { icon: Braces, title: "Bring technical ideas into focus.", text: "Keep identifiers, paths and programming terms in view with the Developer style.", href: "/developers", name: "Explore Developer mode" },
  { icon: LockKeyhole, title: "Decide what gets remembered.", text: "Keep transcript history off or enable it when you want a searchable record of your work.", href: "/security", name: "See privacy controls" },
  { icon: Cloud, title: "Pick up where you left off.", text: "Sign in to your workspace from another browser to access your vocabulary, snippets and saved transcripts.", href: "/features", name: "Explore the workspace" },
];

const questions = [
  ["Do I need to install anything?", "The browser studio can record your microphone and transcribe uploaded audio once the server has a speech provider configured. Installation is optional for the web studio."],
  ["Where can I use the finished text?", "Copy your transcript into email, documents, messaging, code editors and AI tools. Native typing into external applications is planned."],
  ["Can I run transcription offline?", "Operators can run the API and whisper.cpp locally with a model already on disk. The browser connects to that local server."],
  ["Can I keep my raw transcript?", "Yes. The studio shows raw and formatted text. Turn on history in Settings if you want to save both across sessions."],
];

export default function Home() {
  const jsonLd = JSON.stringify({ "@context": "https://schema.org", "@type": "SoftwareApplication", name: brand, url: siteUrl, applicationCategory: "ProductivityApplication", operatingSystem: "Web" }).replace(/</g, "\\u003c");
  return <>
    <MarketingNav />
    <main id="main">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd }}/>
      <section className="hero wrap">
        <div className="hero-copy">
          <div className="eyebrow"><span><AudioLines size={13}/></span> YOUR VOICE. YOUR WORDS. EFFORTLESSLY.</div>
          <h1>Stop typing.<br/><em>Start talking.</em></h1>
          <p className="hero-text">Turn natural speech into clear, polished writing in seconds. Write emails, messages, documents, code and AI prompts using only your voice.</p>
          <div className="hero-actions"><DownloadLink/><Link href="#demo" className="button outline"><Play size={16}/> Try live demo</Link></div>
          <div className="hero-note"><span><Check size={14}/></span> Try it in your browser. No installation needed.</div>
        </div>
        <Demo/>
      </section>

      <div className="compatibility"><div className="wrap compat-inner">
        <p>TAKE YOUR WORDS WHERE YOU WORK</p>
        <div className="compat-items" aria-label="Example destinations"><span><span className="app-glyph gmail">M</span> Gmail</span><span><span className="app-glyph notion">N</span> Notion</span><span><span className="app-glyph slack">✦</span> Slack</span><span><span className="app-glyph docs">▤</span> Google Docs</span><span><span className="app-glyph code">❮</span> VS Code</span><span><Sparkles size={21}/> ChatGPT</span></div>
      </div></div>

      <section id="how" className="section wrap">
        <div className="section-intro centered"><span className="kicker"><AudioLines size={14}/> HOW IT WORKS</span><h2>From thought to text.</h2><p>Speak naturally, see what you said, and take the finished words with you.</p></div>
        <div className="steps">
          <article><span className="tile-icon"><Mic size={23}/></span><h3>Say it out loud</h3><p>Record in the studio or upload a voice memo.</p></article>
          <article><span className="tile-icon"><Sparkles size={23}/></span><h3>Find the right words</h3><p>Apply your vocabulary, then choose a style and cleanup level.</p></article>
          <article><span className="tile-icon"><ArrowRight size={23}/></span><h3>Use it anywhere</h3><p>Review, edit, and copy the finished text into your next task.</p></article>
        </div>
      </section>

      <section className="section feature-section"><div className="wrap">
        <div className="section-intro"><span className="kicker"><Sparkles size={14}/> BUILT FOR YOUR WORKFLOW</span><h2>Say it your way.</h2><p>Use the same studio to draft emails, get a thought down quickly, or work through a technical idea.</p></div>
        <div className="feature-grid">{features.map(({ icon: Icon, title, text, href, name }) => <article key={title}>
          <span className="tile-icon"><Icon size={23}/></span><h3>{title}</h3><p>{text}</p><Link href={href}>{name} <ArrowRight size={15}/></Link>
        </article>)}</div>
      </div></section>

      <section className="section wrap use-grid">
        <article className="dark-panel"><span className="tile-icon"><LockKeyhole size={23}/></span><h2>Keep inference close to home.</h2><p>Run a configured whisper.cpp model on your own machine, with local formatting and no cloud provider calls.</p><Link href="/security">Explore local processing <ArrowRight size={16}/></Link></article>
        <article className="plain-panel"><span className="tile-icon"><Keyboard size={23}/></span><h2>Give your keyboard a break.</h2><p>Dictate an email, a study note, or a software brief. Compare both versions in the studio and measure how much time you save in your own workflow.</p><div className="inline-links"><Link href="/students">For students</Link><Link href="/teams">For teams</Link><Link href="/developers">For developers</Link></div></article>
      </section>

      <section className="section pricing-section"><div className="wrap">
        <div className="section-intro centered"><span className="kicker">PLANS</span><h2>Start with a workspace.</h2><p>Paid plans and checkout are planned. The studio displays the allowance configured for this workspace.</p></div>
        <div className="price-grid">{plans.map((plan) => <article key={plan.name}><h3>{plan.name}</h3><strong>{plan.price}</strong><p>{plan.detail}</p></article>)}</div>
        <div className="centered"><Link href="/pricing" className="button outline">View pricing <ArrowRight size={16}/></Link></div>
      </div></section>

      <section className="section wrap faq"><div className="section-intro"><span className="kicker">FAQ</span><h2>Good to know.</h2></div><div>{questions.map(([question, answer]) => <details key={question}><summary>{question}</summary><p>{answer}</p></details>)}</div></section>

      <section className="wrap bottom-cta"><AudioLines size={35}/><h2>What’s on your mind?</h2><p>Open the studio and say it out loud.</p><Link href="/studio" className="button light">Open Dictation Studio <ArrowRight size={17}/></Link></section>
    </main>
    <Footer />
  </>;
}
