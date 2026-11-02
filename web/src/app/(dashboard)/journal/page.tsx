import { redirect } from "next/navigation";

/**
 * Journal has been merged into Trade Reflections.
 * Redirect preserves bookmarks and old links.
 */
export default function JournalPage() {
  redirect("/reflections");
}
