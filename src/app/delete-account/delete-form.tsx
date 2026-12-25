"use client";

import { useState } from "react";
import { signOut } from "next-auth/react";
import { Button } from "@/components/ui/button";

export function DeleteForm({ account, email }: { account: string; email?: string | null }) {
  const [status, setStatus] = useState<"idle" | "busy" | "error" | "done">("idle");
  if (status === "done") return <p role="status">Your TrackCrow account has been deleted.</p>;
  return (
    <form className="space-y-4 rounded-lg border-2 bg-card p-5" onSubmit={async (event) => {
      event.preventDefault();
      const confirmation = new FormData(event.currentTarget).get("confirmation");
      setStatus("busy");
      try {
        const response = await fetch("/api/account/delete", {
          method: "POST", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ account, confirmation }),
        });
        if (response.status !== 204) return setStatus("error");
        setStatus("done");
        void signOut({ redirect: false });
      } catch {
        setStatus("error");
      }
    }}>
      <label className="block break-words">Type DELETE to permanently delete <strong>{email}</strong>
        <input className="mt-2 block min-h-11 w-full rounded border-2 px-3" required pattern="DELETE" name="confirmation" autoComplete="off" />
      </label>
      {status === "error" && <p role="alert">Could not confirm deletion. Refresh and check your sign-in.</p>}
      <Button disabled={status === "busy"} variant="destructive">Delete account</Button>
      <Button type="button" variant="ghost" disabled={status === "busy"} onClick={() => void signOut({ callbackUrl: "/delete-account" })}>Switch account</Button>
    </form>
  );
}
