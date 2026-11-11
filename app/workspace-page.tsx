import { redirect } from "next/navigation";
import { createClient } from "../lib/supabase/server";
import { supabaseConfig } from "../lib/supabase/config";
import Ledger from "./ledger";
import AccountControls from "./account-controls";

export default async function Page({ board = false }: { board?: boolean }) {
  if (!supabaseConfig()) redirect(board ? "/login" : "/intro");
  const supabase = await createClient();
  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user) redirect(board ? "/login" : "/intro");
  return (
    <>
      <AccountControls
        email={data.user.email || "로그인됨"}
        userId={data.user.id}
        feedbackFormUrl={process.env.FEEDBACK_FORM_URL?.trim()}
        canChangePassword={
          data.user.identities?.some(
            (identity) => identity.provider === "email",
          ) ?? false
        }
      />
      <Ledger key={data.user.id} userId={data.user.id} board={board} />
    </>
  );
}
