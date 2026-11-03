import Link from "next/link";
export const metadata = { title: "이용약관 · 붙다-굿잡" };
export default function TermsPage() {
  return (
    <main className="mx-auto max-w-3xl px-6 py-12 text-sm leading-8">
      <Link href="/login" className="underline">
        로그인 화면으로
      </Link>
      <h1 className="mb-3 mt-8 text-3xl font-semibold">이용약관</h1>
      <p className="text-muted-foreground">
        버전 2026-11-03 · 시행일 2026년 11월 3일
      </p>
      <p>
        운영자: 붙다굿잡 · 문의:{" "}
        <a href="mailto:boot.da.good.job@gmail.com" className="underline">
          boot.da.good.job@gmail.com
        </a>
      </p>
      <h2 className="mt-8 text-lg font-semibold">1. 목적과 서비스</h2>
      <p>
        붙다-굿잡은 이용자가 자신의 취업 지원 기록을 저장·편집·내보내고, Chrome
        확장에서 승인한 기록을 계정에 동기화하는 서비스입니다. 채용 플랫폼이나
        채용 기업을 대리하지 않으며 채용 결과를 보장하지 않습니다.
      </p>
      <h2 className="mt-8 text-lg font-semibold">2. 가입과 계정 관리</h2>
      <p>
        이용자는 본인의 이메일 또는 Google 계정으로 가입하고 로그인합니다.
        계정과 로그인 수단을 안전하게 관리하고 다른 사람의 계정을 무단으로
        사용해서는 안 됩니다.
      </p>
      <h2 className="mt-8 text-lg font-semibold">3. 이용자의 기록과 의무</h2>
      <p>
        기록의 권리는 이용자에게 있습니다. 이용자는 접근 권한이 있는 자신의
        기록만 등록하고, 타인의 개인정보나 권리를 침해하는 자료, 불법 자료를
        올리거나 서비스 운영을 방해해서는 안 됩니다. 외부 사이트 이용 시 해당
        사이트의 약관을 준수해야 합니다.
      </p>
      <h2 className="mt-8 text-lg font-semibold">4. 저장과 동기화</h2>
      <p>
        확장 수집 결과는 이용자가 저장을 승인한 뒤 처리됩니다. 확장에만 저장한
        기록은 계정 연결 및 동기화 전까지 웹사이트에 표시되지 않습니다. 이용자는
        수집 결과와 동기화 상태를 확인하고 필요한 기록을 내보내 보관할 수
        있습니다.
      </p>
      <h2 className="mt-8 text-lg font-semibold">5. 변경·중단과 책임</h2>
      <p>
        점검, 장애 또는 외부 서비스 변경으로 서비스가 제한될 수 있습니다. 중요한
        변경은 서비스 내에서 안내합니다. 서비스의 책임은 관련 법령에 따르며, 이
        약관은 법령상 이용자의 권리나 운영자의 책임을 배제하지 않습니다.
      </p>
      <h2 className="mt-8 text-lg font-semibold">6. 탈퇴와 개인정보</h2>
      <p>
        이용자는 계정 메뉴에서 회원 탈퇴를 요청할 수 있습니다. 계정 및 서버
        기록은 탈퇴 처리 시 삭제되며, 확장의 로컬 기록과 내보낸 파일은 이용자가
        별도로 삭제해야 합니다. 개인정보 처리에 관한 사항은{" "}
        <Link href="/privacy" className="underline">
          개인정보 처리방침
        </Link>
        을 따릅니다.
      </p>
      <h2 className="mt-8 text-lg font-semibold">7. 약관 변경과 분쟁</h2>
      <p>
        약관 변경 시 변경 내용과 시행일을 서비스 내에 안내하고, 필요한 경우 다시
        동의를 받습니다. 분쟁에는 대한민국 법령이 적용되며 관할은 관련 법령에
        따릅니다.
      </p>
    </main>
  );
}
