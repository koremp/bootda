import WorkspacePage from "./workspace-page";
export const metadata = { robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";
export default function Page() {
  return <WorkspacePage />;
}
