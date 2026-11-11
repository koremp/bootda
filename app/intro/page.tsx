import { contactLinkProps } from "@/lib/contact-form";
import Link from "next/link";
import type { Metadata } from "next";
import Image from "next/image";
import { ArrowRight, ArrowUpRight, Check, CirclePlay, FolderHeart, Layers2, ListChecks, MoveRight, Sprout } from "lucide-react";
import { extensionStoreUrl } from "@/lib/extension-store";
import { supabaseConfig } from "@/lib/supabase/config";
import { createClient } from "@/lib/supabase/server";
import ExtensionInstallBanner from "./extension-install-banner";
import styles from "./intro.module.css";

export const metadata: Metadata = {
  title: "붙다 BootDa | 취업·이직 지원 현황 관리",
  description: "사람인·잡코리아·원티드의 지원 기록을 한곳에. 지원 현황부터 회사별 메모까지, 취업과 이직의 여정을 차곡차곡 정리하세요.",
  alternates: { canonical: "/intro" },
  robots: { index: true, follow: true },
  openGraph: {
    type: "website",
    locale: "ko_KR",
    siteName: "붙다 BootDa",
    url: "/intro",
    title: "붙다 BootDa | 취업·이직 지원 현황 관리",
    description: "사람인·잡코리아·원티드의 지원 기록부터 면접 일정과 회사별 메모까지 한곳에서 관리하세요.",
  },
};

const examples = [
  { company: "초록스튜디오", position: "프론트엔드 개발자", source: "원티드", status: "면접 진행", letter: "C" },
  { company: "넥스트랩", position: "프로덕트 디자이너", source: "사람인", status: "지원 완료", letter: "N" },
  { company: "온유컴퍼니", position: "서비스 기획자", source: "잡코리아", status: "최종 합격", letter: "O" },
];

export default async function IntroPage() {
  let signedIn = false;
  if (supabaseConfig()) {
    const supabase = await createClient();
    const { data, error } = await supabase.auth.getClaims();
    signedIn = !error && Boolean(data?.claims?.sub);
  }
  const destination = signedIn ? "/" : "/login";
  const recordsLabel = "내 지원 기록";

  return (
    <div className={styles.intro}>
      <a className={styles.skip} href="#main">본문으로 건너뛰기</a>
      <ExtensionInstallBanner />
      <header className={`page-shell ${styles.header}`}>
        <Link href="/intro" className={styles.brand} aria-label="붙다 소개 홈"><Image src="/logo.svg" alt="" width={34} height={34} />붙다 <span>BootDa</span></Link>
        <nav aria-label="소개 페이지 메뉴"><a href="#why">만든 이유</a><a href="#for-you">이런 분께</a><a href="#how">사용 방법</a></nav>
        <Link href={destination} className={styles.headerCta}>{signedIn ? recordsLabel : "시작하기"} <ArrowUpRight size={15} /></Link>
      </header>

      <main id="main">
        <section className={`page-shell ${styles.hero}`} aria-labelledby="hero-title">
          <div className={styles.heroCopy}>
            <p className={styles.eyebrow}><span /> YOUR NEXT CHAPTER</p>
            <h1 id="hero-title">지원은 여기저기,<br />가능성은 <em>한곳에.</em></h1>
            <p className={styles.lead}>흩어진 지원 내역을 붙다로 가져오세요.<br className={styles.desktopBreak} /> 지원한 회사의 잡플래닛 평점과 리뷰 수도 한곳에서 볼 수 있어요.</p>
            <div className={styles.actions}><Link href={destination} className={styles.primary}>{signedIn ? recordsLabel : "나의 지원 기록 모으기"} <ArrowRight size={18} /></Link><a href="#demo" className={styles.textLink}><CirclePlay size={17} aria-hidden="true" /> 30초 사용 영상 보기</a></div>
            <p className={styles.heroNote}><Check size={14} /> 지원 내역부터 면접 메모까지, 나만의 커리어 기록장</p>
          </div>
          <div className={styles.visual}>
          <span className={styles.visualCaption}>LESS SCATTER. MORE POSSIBILITY.</span>
          <span className={styles.orbit} aria-hidden="true">✳</span>
          <div className={styles.preview}>
            <div className={styles.previewTop}><span><Layers2 size={17} /> 나의 지원 기록</span><span className={styles.demo}>예시 화면</span></div>
            <div className={styles.previewHeading}><div><p>조금씩, 다음 챕터로</p><h2>나의 가능성이 쌓이는 중.</h2></div><Sprout size={35} strokeWidth={1.4} /></div>
            <div className={styles.stats}><div><span>전체 지원</span><strong>03</strong></div><div><span>면접 진행</span><strong>01</strong></div><div><span>최종 합격</span><strong>01 <span>✦</span></strong></div></div>
            <div className={styles.records}>{examples.map((item, i) => <div className={styles.record} key={item.company}><span className={styles.companyIcon}>{item.letter}</span><div><strong>{item.company}</strong><p>{item.position} <span>· {item.source}</span></p></div><span className={`${styles.status} ${styles[`status${i}`]}`}>{item.status}</span></div>)}</div>
            <div className={styles.previewFoot}><span><span className={styles.liveDot} /> 나의 한 걸음이 기록되는 곳</span><span>MY CAREER LOG ↗</span></div>
            <div className={styles.stickyNote}><FolderHeart size={20} /><p>정리하는 시간은 줄이고,<br /><strong>나에게 집중하는 시간은 더.</strong></p></div>
          </div>
          <span className={styles.visualIndex}>YOUR CAREER, COLLECTED. <span>↗</span></span>
          </div>
        </section>

        <div className={styles.platforms}><p>여러 곳의 지원 기록, 하나의 흐름으로</p><div><span>사람인</span><span>잡코리아</span><span>wanted</span><MoveRight size={22} /><strong>붙다</strong></div></div>

        <section className={`page-shell ${styles.section} ${styles.why}`}>
          <div><p id="why" className={`${styles.eyebrow} ${styles.sectionAnchor}`} tabIndex={-1}>01 — WHY BOOTDA</p><h2>취업 준비만으로도 바쁜데,<br />정리까지 일이 되지 않도록.</h2></div>
          <div className={styles.whyCopy}><p>지원한 회사는 늘어나는데 기록은 채용 사이트와 메모장, 엑셀에 흩어져 있죠. 어디까지 진행됐는지 확인하려고 여러 탭을 오가다 보면, 정작 준비에 써야 할 시간이 줄어듭니다.</p><p>붙다는 이 번거로움을 줄이기 위한 프로젝트입니다. <strong>지원 기록과 진행 상황, 회사에 대한 생각을 한곳에 모아</strong> 다음 행동을 더 쉽게 결정할 수 있도록 만들었습니다.</p><div className={styles.manifesto}><Sprout size={22} /><span>합격이라는 결과까지, 그 사이의 노력도 남도록.</span></div></div>
        </section>

        <section className={`page-shell ${styles.section} ${styles.audience}`}>
          <p id="for-you" className={`${styles.eyebrow} ${styles.sectionAnchor}`} tabIndex={-1}>02 — MADE FOR YOU</p><div className={styles.sectionHeading}><h2>이런 순간이라면,<br />붙다가 필요해요.</h2><p>첫 취업도, 새로운 도전도.<br />지원이 쌓일수록 더 가벼워지는 관리.</p></div>
          <div className={styles.audienceGrid}>{[
            { number: "01", title: "여러 채용 사이트를 오가는 분", quote: "“이 회사, 어디서 지원했더라?”", text: "사람인·잡코리아·원티드의 기록을 모아 사이트마다 확인하던 지원 내역을 한곳에서 살펴보세요.", icon: Layers2 },
            { number: "02", title: "지원한 회사의 평점을 비교하는 분", quote: "“이 회사의 잡플래닛 평점은 어떨까?”", text: "지원 기록에 잡플래닛 평점과 리뷰 수를 연결해 회사별 정보를 한눈에 살펴보세요.", icon: ListChecks },
            { number: "03", title: "나만의 기준으로 회사를 고르는 분", quote: "“이 회사에서 어떤 점이 좋았지?”", text: "전형 진행 상황과 개인 메모를 지원 기록에 함께 남겨, 다음 선택을 위한 나만의 기준을 쌓으세요.", icon: FolderHeart },
          ].map(({ number, title, quote, text, icon: Icon }) => <article key={number} className={styles.audienceCard}><div className={styles.cardTop}><Icon size={25} strokeWidth={1.5} /><span>{number}</span></div><p className={styles.quote}>{quote}</p><h3>{title}</h3><p>{text}</p></article>)}</div>
        </section>

        <section className={`page-shell ${styles.section} ${styles.how}`}>
          <div><p id="how" className={`${styles.eyebrow} ${styles.sectionAnchor}`} tabIndex={-1}>03 — A LITTLE MORE ORGANIZED</p><h2>모으고, 살펴보고,<br />다음을 준비해요.</h2><p className={styles.howLead}>복잡한 관리 대신, 단순한 세 단계.<br />지금까지의 지원이 다음을 위한 기록이 됩니다.</p><Link href={destination} className={styles.textLink}>{signedIn ? recordsLabel : "내 기록 시작하기"} <ArrowRight size={17} /></Link></div>
          <ol className={styles.steps}>{[
            ["흩어진 기록을 가져오세요", "Chrome 확장에서 지원 내역을 수집하고, 미리보기에서 저장할 항목을 승인하세요. 직접 입력하거나 CSV·JSON 파일로 가져올 수도 있어요."],
            ["잡플래닛 평점을 연결하세요", "잡플래닛에 로그인하고 붙다에서 미연결 회사의 평점을 검색하세요. 지원 기록에서 회사 평점과 리뷰 수를 함께 볼 수 있어요."],
            ["기록을 바탕으로 다음을 준비하세요", "현재 진행 중인 전형을 살피고 다음 지원과 면접을 준비하세요. 필요하면 CSV로 내보내 나의 기록을 보관할 수 있어요."],
          ].map(([title, text], i) => <li key={title}><span className={styles.stepNumber}>0{i + 1}</span><div><h3>{title}</h3><p>{text}</p>{i === 0 && <a href={extensionStoreUrl} className={styles.extensionLink} target="_blank" rel="noreferrer">Chrome 확장 설치 <ArrowUpRight size={13} /><span className="sr-only"> (새 탭)</span></a>}</div></li>)}</ol>
          <section id="demo" className={styles.videoDemo} aria-labelledby="demo-title">
            <div className={styles.videoHeading}>
              <div>
                <p className={styles.eyebrow}>30초 사용 영상</p>
                <h3 id="demo-title">지원 내역 가져오기와 잡플래닛 평점 연동</h3>
              </div>
              <p id="demo-description">가상 지원 기록과 예시 평점으로 촬영한 붙다 사용 화면입니다.</p>
            </div>
            <div id="account-connection" className={styles.connectionNote} tabIndex={-1}>
              <strong>처음이라면 Chrome 확장을 설치하고 계정을 연결하세요.</strong>
              <p>붙다에 로그인한 뒤 확장에서 <b>계정 연결 관리 → 웹앱 계정 연결 설정 열기</b>를 누르세요. 설정 화면에서 로그인한 계정을 확인하고 연결하면, 선택해 저장한 기록을 붙다 웹에서 볼 수 있어요. 연결 전에는 확장에만 저장돼요.</p>
            </div>
            <video className={styles.demoVideo} controls playsInline preload="none" poster="/bootda-demo.webp" width={1280} height={720} aria-labelledby="demo-title" aria-describedby="demo-description">
              <source src="/bootda-demo.mp4" type="video/mp4" />
              <a href="/bootda-demo.mp4">사용 영상 내려받기</a>
            </video>
            <details className={styles.videoTranscript}>
              <summary>영상 내용을 글로 보기</summary>
              <ol>
                <li>붙다에 로그인하고 Chrome 확장에 같은 계정을 연결합니다.</li>
                <li>채용 사이트의 지원 내역 페이지에서 확장을 열고 <b>지원 기록 미리보기</b>를 누릅니다. 이 단계에서는 아직 저장되지 않습니다.</li>
                <li>가상 지원 기록 3건 중 2건을 체크한 상태에서 <b>선택 항목 저장 및 동기화</b>를 누릅니다.</li>
                <li>잡플래닛에 로그인한 상태에서 붙다의 <b>미연결 회사 평점 검색</b>을 누릅니다. <b>일괄 연동 후 나중에 선택</b>으로 검색을 시작하고, 연결된 회사의 평점과 리뷰 수를 지원 기록에서 확인합니다.</li>
              </ol>
            </details>
          </section>
        </section>

        <section className={styles.closing}><p className={styles.eyebrow}>ONE STEP CLOSER</p><h2>당신의 다음 챕터,<br />붙다와 차곡차곡.</h2><p>어제의 지원이 오늘의 준비로, 그리고 다음 기회로 이어지도록.</p><Link href={destination} className={styles.primary}>{signedIn ? recordsLabel : "붙다 시작하기"} <ArrowRight size={18} /></Link><span className={styles.closingMark} aria-hidden="true">✳</span></section>
      </main>
      <footer className={`page-shell ${styles.footer}`}>
        <div><strong>붙다 <span>BootDa</span></strong><p>지원부터 합격까지, 나의 커리어를 차곡차곡.</p></div>
        <nav aria-label="서비스 링크">
          <Link href={destination}>{signedIn ? recordsLabel : "로그인"}</Link>
          <Link href="/terms">이용약관</Link>
          <Link href="/privacy">개인정보 처리방침</Link>
          <a {...contactLinkProps}>문의하기</a>
          <a href="https://github.com/koremp/bootda" target="_blank" rel="noreferrer">GitHub <span className="sr-only">(새 탭)</span><ArrowUpRight size={12} /></a>
        </nav>
      </footer>
    </div>
  );
}
