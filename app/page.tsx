import { redirect } from "next/navigation";
import { getViewer } from "@/lib/viewer";

export default async function Index() {
  redirect((await getViewer()) ? "/home" : "/login");
}
