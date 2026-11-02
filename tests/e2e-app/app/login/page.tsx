import LoginForm from "../../../../app/login/login-form";
export default function Page() {
  return (
    <main className="mx-auto max-w-sm p-8">
      <h1>지원 기록장 로그인</h1>
      <LoginForm configured callbackError={false} />
    </main>
  );
}
