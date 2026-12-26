import Link from "next/link";
import { BrandMark } from "@/components/product/brand-mark";

export const dynamic = "force-dynamic";

export default function PrivacyPage() {
  const entity = process.env.PRIVACY_ENTITY;
  const contact = process.env.PRIVACY_CONTACT_EMAIL;
  return (
    <main className="mx-auto max-w-2xl space-y-4 px-6 py-12 leading-7 [&_h2]:pt-4 [&_h2]:text-xl [&_h2]:font-bold">
      <BrandMark />
      <h1 className="text-3xl font-bold">TrackCrow privacy policy</h1>
      <p>Last updated 27 December 2026.</p>
      <p className="rounded-lg border-2 bg-card p-4">{entity ? `TrackCrow is run by ${entity}.` : "The operator of this server hasn’t added their name yet."} {contact ? <>For privacy questions, corrections or help deleting your data, email <a className="break-all underline" href={`mailto:${contact}`}>{contact}</a>.</> : "There’s no privacy contact yet."}</p>
      <h2>Your account and spending</h2>
      <p>Google verifies your sign-in and supplies your email, name and profile picture link. You can also connect the phone with a personal access token. The phone keeps credentials in secure storage. TrackCrow uses account identifiers and sessions to control access.</p>
      <p>Your selected TrackCrow server receives your expenses, amounts, times, payment methods, accounts, references, recipients and aliases, categories, rules, notes and any places you enter or save. It uses these to sync your ledger, classify payments and show spending summaries. Searches and filters also go to that server.</p>
      <h2>Optional features on Android</h2>
      <p>If you allow it, the app receives new SMS, also while it’s closed. The phone checks the sender and looks for payment alerts from supported banks, and skips one-time passwords. Filters can make mistakes. It sends matching text, sender, time and a retry identifier to your server to record the payment.</p>
      <p>If you turn on payment location, the app also reads where you are when a payment alert arrives, even while the app is closed or not in use, and saves it with that payment. The location may be precise. Turn it off in More at any time.</p>
      <p>Without SMS access you can paste or share a bank message. The phone checks that it looks like a payment, then sends its text to your server, which reads the payment and discards the text. You can also let the app save where you are with an expense you add by hand. It checks only while you add one.</p>
      <p>The mobile importer asks the server to discard message text after parsing. The server keeps import details and results. Other import clients may save the text. The phone queues up to 200 alerts for retry, drops entries seven days old when it next checks and clears pending alerts on sign-out. Turn off payment location in More or revoke permissions in Android settings.</p>
      <p>Sending a Diagnostics report shares app and phone details, permission and import status, recent events and your note for troubleshooting. A bank request shares the bank name. You can skip both.</p>
      <h2>Who receives information</h2>
      <p>The service operator and its hosting providers process data to run the service. Choose a server you trust. Opening a place in Maps sends it to your map provider. Apps you authorize can access data within the permissions you grant. Revoke tokens and connections in web Settings.</p>
      <h2>Retention and deletion</h2>
      <p>Ledger data, imports and submitted reports can remain until you delete your account. Deleting one payment can leave import details. Security and service logs may include identifiers and request details. Backups and logs don’t have a fixed deletion date yet, so copies can remain there after you delete a payment or your account. They’re there to restore the service and look into problems. Email the contact above to ask about yours.</p>
      <p>Choose More, then Delete account, or <Link className="underline" href="/delete-account">delete your account on the web</Link>. This removes your account data from the active database and ends access. Clear storage on other phones to remove local copies. Contact connected services about copies they already received.</p>
    </main>
  );
}
