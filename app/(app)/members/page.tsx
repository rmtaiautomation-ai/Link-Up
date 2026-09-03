import { redirect } from "next/navigation";

/**
 * `/members` was the Module 2 preview name for the people directory. Module 3 renamed it
 * to `/people` (spec §2 calls the area "People"). This redirect keeps any old bookmark or
 * link working.
 */
export default function MembersPage() {
  redirect("/people");
}
