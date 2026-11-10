import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "개인정보 처리방침 · 붙다",
  description: "붙다 웹앱과 Chrome 확장의 개인정보 수집·이용, 보관 및 삭제에 관한 안내입니다.",
  alternates: { canonical: "/privacy" },
  robots: { index: true, follow: true },
};

export default function PrivacyPage() {
  return (
    <main className="mx-auto max-w-3xl px-6 py-12 text-sm leading-8">
      <Link href="/login" className="underline">
        로그인 화면으로
      </Link>
      <h1 className="mb-3 mt-8 text-3xl font-semibold">개인정보 처리방침</h1>
      <p className="text-muted-foreground">
        버전 2026-11-06 · 시행일 2026년 11월 6일
      </p>
      <h2 className="mt-8 text-lg font-semibold">1. 수집 항목과 이용 목적</h2>
      <p>
        회원 관리와 로그인에 계정 식별자, 이메일, 인증 정보를 이용합니다. Google
        로그인 시 Google에서 제공하는 계정 프로필 정보가 인증 서비스에 저장될 수
        있습니다. 이메일 가입의 비밀번호는 인증 서비스가 처리합니다.
      </p>
      <p>
        기록 관리와 동기화를 위해 이용자가 입력하거나 가져온 기록의 출처,
        지원 ID, 회사명, 직무, 지원일, 지원 상태, 공고 URL, 메모, 변경 이력 및
        기업 연결 정보를 저장합니다. 메모에는 주민등록번호, 건강정보 등 불필요한
        개인정보를 입력하지 마세요.
      </p>
      <h2 className="mt-8 text-lg font-semibold">2. 수집 방법과 선택권</h2>
      <p>
        회원가입, 로그인, 직접 입력, 파일 가져오기 및 Chrome 확장을 통해
        정보를 수집합니다. 확장은 이용자가 수집을 요청하면 이용자의 브라우저에서
        로그인한 사람인·잡코리아·원티드의 지원 내역을 읽습니다.
      </p>
      <ul className="list-disc space-y-2 pl-6">
        <li>
          <strong>확장 팝업에서 수집</strong> · 미리보기에서 이용자가 선택해
          저장한 기록만 연결된 붙다 계정에 전송합니다. 계정이 연결되지 않은
          경우에는 선택한 기록을 브라우저에 저장합니다.
        </li>
        <li>
          <strong>붙다 웹앱에서 수집·업로드 시작</strong> · 이용자가 웹앱에서
          수집·업로드를 시작하면 확장이 지원 내역을 읽고, 별도의 기록 선택
          단계 없이 수집한 기록을 시작 당시 로그인한 붙다 계정에 자동으로
          전송합니다.
        </li>
      </ul>
      <p>
        지원 기록 등록과 확장 연결은 선택 사항입니다. 필수 계정 정보의
        수집·이용 동의를 거부할 수 있으나 가입은 제한됩니다.
      </p>
      <h2 className="mt-8 text-lg font-semibold">3. 보유 기간과 파기</h2>
      <p>
        계정 정보와 서버의 지원 기록·변경 이력·동기화 내역은 회원 탈퇴 처리 시
        삭제합니다. 개별 기록은 이용자가 삭제할 수 있습니다. 확장에 저장된
        기록·전송 대기 내역과 내려받은 파일은 서버 탈퇴와 별개로 기기에 남을 수
        있으며 이용자가 직접 삭제할 수 있습니다.
      </p>
      <h2 className="mt-8 text-lg font-semibold">
        4. 서비스 제공업체와 외부 서비스
      </h2>
      <p>
        Supabase를 계정 인증 및 데이터베이스에, Vercel을 웹사이트 호스팅에
        사용합니다. Google 로그인은 Google 인증 서비스를 이용합니다. 서비스 제공
        과정에서 이들 업체가 인증 정보, 저장 데이터 또는 접속 관련 정보를 처리할
        수 있습니다. 잡플래닛 검색 링크를 열면 해당 사이트로 검색어가 전달됩니다.
      </p>
      <p>
        문의 페이지에 제출한 제목, 내용, 선택 입력한 답변 이메일은 문의 접수와
        답변을 위해 운영팀에 이메일로 전달됩니다. Formspree로 문의를 접수하는
        경우 입력한 내용이 Formspree에도 저장됩니다.
      </p>
      <h2 className="mt-8 text-lg font-semibold">5. 쿠키와 기기 저장소</h2>
      <p>
        로그인 유지를 위한 인증 쿠키를 사용하며, 확장은 브라우저 저장소에
        수집·저장 기록, 계정 연결 정보와 전송 대기 내역을 보관합니다. 브라우저
        설정에서 쿠키를 차단하거나 삭제할 수 있으나 로그인과 동기화가 제한될 수
        있습니다.
      </p>
      <h2 className="mt-8 text-lg font-semibold">
        6. 이용자의 권리와 보호 조치
      </h2>
      <p>
        로그인 후 자신의 기록을 조회·수정·삭제·내보내기 할 수 있고 회원 탈퇴로
        계정 삭제를 요청할 수 있습니다. 서비스는 인증된 계정별로 기록 접근을
        제한하고, 전송 시 HTTPS를 사용합니다. 로컬 개발 환경에는 이 설명이
        적용되지 않습니다.
      </p>
      <h2 className="mt-8 text-lg font-semibold">7. 개인정보 보호책임자 및 문의</h2>
      <p>운영자: 붙다 · 개인정보 보호책임자: 임도균</p>
      <p>
        개인정보 열람·정정·삭제·처리정지
        및 동의 철회 요청은 아래 이메일로 접수할 수 있습니다. 본인 확인 후
        요청을 처리하고 결과를 안내합니다.
      </p>
      <a href="mailto:boot.da.good.job@gmail.com" className="underline">
        boot.da.good.job@gmail.com
      </a>
      <h2 className="mt-8 text-lg font-semibold">8. 방침 변경</h2>
      <p>
        처리방침이 변경되면 변경 내용과 시행일을 서비스에서 안내하며, 추가
        동의가 필요한 경우 별도로 요청합니다.
      </p>
    </main>
  );
}
