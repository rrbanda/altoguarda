import { redirect } from "next/navigation";

export default function ApprovalsPage() {
  redirect("/proposals?tab=pending");
}
