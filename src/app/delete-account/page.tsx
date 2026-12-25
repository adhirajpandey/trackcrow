import { getServerSession } from "next-auth";
import Link from "next/link";
import { BrandMark } from "@/components/product/brand-mark";
import { GoogleSignInButton } from "@/components/product/google-sign-in-button";
import { authOptions } from "@/lib/auth";
import { DeleteForm } from "./delete-form";

export default async function DeleteAccountPage() {
  const user = (await getServerSession(authOptions))?.user;
  return (
    <main className="mx-auto max-w-xl space-y-5 px-6 py-12 leading-7">
      <BrandMark />
      <h1 className="text-3xl font-bold">Delete your TrackCrow account</h1>
      <p>Sign in with the Google account you used in TrackCrow, check the email below and confirm deletion. You can do this even if you uninstalled the app.</p>
      <p>This permanently erases your profile, transactions, accounts, recipients, categories, rules, imports and diagnostic reports from this server’s active database. All sessions, tokens and connected app grants stop working. Your Google account and copies already sent to other services are unaffected.</p>
      <p>Clear app storage on any other devices to remove local data. Signing in again creates a new ledger.</p>
      {user?.uuid ? <DeleteForm account={user.uuid} email={user.email} /> :
        <GoogleSignInButton variant="default" callbackUrl="/delete-account">Sign in with Google</GoogleSignInButton>}
      <Link className="block underline" href="/privacy">Privacy policy</Link>
    </main>
  );
}
