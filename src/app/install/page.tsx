import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { ChevronRight, Download, EllipsisVertical, FileDown, Settings, ShieldCheck } from "lucide-react";

import { BrandMark } from "@/components/product/brand-mark";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export const dynamic = "force-dynamic";

// Shared by link with people the operator knows, so search engines should leave it out.
export const metadata: Metadata = {
  title: "Install TrackCrow on Android",
  description: "Download the TrackCrow Android app and install it in a few minutes.",
  robots: { index: false, follow: false },
};

// Every Android release uploads its APK under this name, so the link always gives the newest one.
const APK_URL = "https://github.com/adhirajpandey/trackcrow/releases/latest/download/trackcrow.apk";

export default function InstallPage() {
  const operator = process.env.PRIVACY_ENTITY;
  const contact = process.env.PRIVACY_CONTACT_EMAIL;
  return (
    <main className="mx-auto max-w-xl px-5 pb-16 pt-8 leading-7">
      <Link href="/" aria-label="TrackCrow home" className="inline-block"><BrandMark /></Link>
      <h1 className="mt-8 text-4xl font-extrabold leading-[1.05] tracking-[-0.03em]">Install TrackCrow on Android</h1>
      <p className="mt-4 text-lg leading-8 text-secondary-foreground">
        TrackCrow reads your bank’s payment texts and adds each expense for you. That works with Kotak, HDFC and PNB for now. With any other bank, you can paste the text or add expenses by hand.
      </p>
      <p className="mt-3 text-secondary-foreground">
        On an iPhone or a computer? <Link className="font-bold underline underline-offset-4" href="/login">Use TrackCrow on the web</Link>.
      </p>

      <section aria-labelledby="before" className="mt-8 rounded-[10px] border-2 bg-[var(--paper-yellow)] p-5">
        <h2 id="before" className="text-xl font-extrabold">Before you install</h2>
        <p className="mt-2">
          Your payments, and their locations if you turn that on, are saved on a server run by {operator ?? "the person who runs this site"}, who could technically see them.
        </p>
        <p className="mt-3">
          The app isn’t on Google Play yet, and Google blocks apps that read texts when they come from anywhere else. To install it, you turn off one phone protection for a minute. Only do this if you know and trust the person who sent you this link.
        </p>
      </section>

      <ol className="mt-10 space-y-10">
        <Step number={1} title="Download the app">
          <p>Save the file, but don’t open it yet. It’s about 40 MB. If your browser says the file might be harmful, choose to download it anyway.</p>
          <Button asChild className="mt-4 min-h-14 w-full text-base">
            <a href={APK_URL}><Download aria-hidden="true" className="h-5 w-5" />Download TrackCrow</a>
          </Button>
        </Step>

        <Step number={2} title="Turn off Play Protect">
          <p>
            Open the <strong>Play Store</strong> and tap your photo, then <strong>Play Protect</strong>, then the settings icon at the top. Turn off <strong>Scan apps with Play Protect</strong>.
          </p>
          <Sketch>
            <Row icon={<ShieldCheck className="h-5 w-5" />} label="Play Protect" end={<Ring><Settings className="h-5 w-5" /></Ring>} />
            <Row label="Scan apps with Play Protect" end={<Ring><Switch on={false} /></Ring>} />
          </Sketch>
        </Step>

        <Step number={3} title="Install TrackCrow">
          <p>
            Go back to your browser, open its menu and tap <strong>Downloads</strong>. Open <strong>trackcrow.apk</strong> and tap <strong>Install</strong>. If your phone asks, allow installs from your browser.
          </p>
          <Sketch>
            <Row label="Your browser" end={<Ring><EllipsisVertical className="h-5 w-5" /></Ring>} />
            <Row icon={<FileDown className="h-5 w-5" />} label="trackcrow.apk" end={<ChevronRight className="h-5 w-5" />} />
          </Sketch>
        </Step>

        <Step number={4} title="Turn Play Protect back on" important>
          <p>Don’t skip this one. It checks every other app on your phone. If it asks about TrackCrow, choose to keep the app.</p>
          <Sketch>
            <Row label="Scan apps with Play Protect" end={<Ring><Switch on /></Ring>} />
          </Sketch>
        </Step>

        <Step number={5} title="Open TrackCrow">
          <p>Sign in with Google and follow the setup. If your phone won’t let you allow SMS, the app shows you what to tap.</p>
        </Step>
      </ol>

      <section aria-labelledby="stuck" className="mt-12">
        <h2 id="stuck" className="text-xl font-extrabold">If it doesn’t install</h2>
        <div className="mt-3 divide-y-2 border-y-2">
          <Problem title="“App blocked to protect your device”">
            Play Protect is still on. Go back to step 2, then open the file again.
          </Problem>
          <Problem title="A Samsung phone says Auto Blocker stopped it">
            Open Settings, then Security and privacy, then Auto Blocker, and turn it off. Install the app, then turn it back on.
          </Problem>
          <Problem title="“App not installed”">
            The app needs a 64-bit phone with Android 7 or newer, so it may not run on an older or basic phone. You can still use TrackCrow on the web.
          </Problem>
          <Problem title="Something else">
            {contact ? <>Send a screenshot to <a className="break-all font-bold underline underline-offset-4" href={`mailto:${contact}`}>{contact}</a>.</> : "Send a screenshot to the person who gave you this link."}
          </Problem>
        </div>
      </section>

      <section aria-labelledby="updates" className="mt-10">
        <h2 id="updates" className="text-xl font-extrabold">Updates</h2>
        <p className="mt-2">The app doesn’t update by itself. This page always has the newest version. Install it over the one you have, and you stay signed in. If Google blocks it, follow the same steps again.</p>
      </section>

      <p className="mt-10 flex flex-wrap gap-x-6 gap-y-2 font-bold">
        <Link className="underline underline-offset-4" href="/privacy">Privacy policy</Link>
        <Link className="underline underline-offset-4" href="/delete-account">Delete your account</Link>
      </p>
    </main>
  );
}

function Step({ number, title, important = false, children }: { number: number; title: string; important?: boolean; children: ReactNode }) {
  return (
    <li className="grid grid-cols-[2.25rem_1fr] gap-x-4">
      <span aria-hidden="true" className={cn("grid h-9 w-9 place-items-center rounded-full border-2 text-base font-extrabold", important ? "bg-primary text-primary-foreground" : "bg-foreground text-background")}>{number}</span>
      <div className="min-w-0">
        <h2 className="pt-0.5 text-2xl font-extrabold leading-8 tracking-[-0.02em]">{title}</h2>
        <div className="mt-2">{children}</div>
      </div>
    </li>
  );
}

/** A drawing of the setting to look for. The step's text already says it, so screen readers skip it. */
function Sketch({ children }: { children: ReactNode }) {
  return <div aria-hidden="true" className="mt-4 divide-y divide-border/20 rounded-[10px] border-2 bg-card px-4 shadow-[3px_4px_0_var(--foreground)]">{children}</div>;
}

function Row({ icon, label, end }: { icon?: ReactNode; label: string; end: ReactNode }) {
  return <div className="flex min-h-16 items-center gap-3 py-2 font-semibold leading-6">{icon}<span className="flex-1">{label}</span>{end}</div>;
}

function Ring({ children }: { children: ReactNode }) {
  return <span className="grid min-h-11 min-w-11 place-items-center rounded-full border-[3px] border-destructive px-1.5">{children}</span>;
}

function Switch({ on }: { on: boolean }) {
  return (
    <span className={cn("flex h-7 w-12 items-center rounded-full border-2 px-1", on ? "justify-end bg-primary" : "justify-start bg-secondary")}>
      <span className="h-4 w-4 rounded-full bg-foreground" />
    </span>
  );
}

function Problem({ title, children }: { title: string; children: ReactNode }) {
  return (
    <details className="group">
      <summary className="flex min-h-14 list-none items-center gap-3 py-3 font-bold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring [&::-webkit-details-marker]:hidden">
        <span className="flex-1">{title}</span>
        <ChevronRight aria-hidden="true" className="h-5 w-5 shrink-0 transition-transform group-open:rotate-90 motion-reduce:transition-none" />
      </summary>
      <p className="pb-4 text-secondary-foreground">{children}</p>
    </details>
  );
}
