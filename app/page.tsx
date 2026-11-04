import WorkspacePage from "./workspace-page";
export const dynamic = "force-dynamic";
export const metadata = { robots: { index: false, follow: false } };
export default function Page() {
  return <WorkspacePage />;
}
