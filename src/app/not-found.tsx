import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";

export default function NotFound() {
  return (
    <main className="grid min-h-svh place-items-center p-6">
      <div className="max-w-md">
        <h1 className="text-2xl font-semibold">Page not found</h1>
        <p className="mt-2 text-muted-foreground">
          The address may be mistyped, or the page may have moved.
        </p>
        <Link href="/dashboard" className={buttonVariants({ className: "mt-6" })}>
          Go to dashboard
        </Link>
      </div>
    </main>
  );
}
