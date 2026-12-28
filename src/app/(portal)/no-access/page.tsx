import type { Metadata } from "next";
import { PageHeader } from "@/components/ui/page";

export const metadata: Metadata = { title: "No access" };

export default function NoAccessPage() {
  return <PageHeader title="You don't have access to that page" description="Ask your administrator if you need it for your work." />;
}
