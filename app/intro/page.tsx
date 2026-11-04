import Link from "next/link";
import type { Metadata } from "next";
import Image from "next/image";
import {
  ArrowDown,
  ArrowRight,
  ArrowUpRight,
  Check,
  FolderHeart,
  Layers2,
  ListChecks,
  MoveRight,
  Sprout,
} from "lucide-react";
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
  {
    company: "초록스튜디오",
    position: "프론트엔드 개발자",
    source: "원티드",
    status: "면접 진행",
    letter: "C",
  },
  {
    company: "넥스트랩",
    position: "프로덕트 디자이너",
    source: "사람인",
    status: "지원 완료",
    letter: "N",
  },
  {
    company: "온유컴퍼니",
    position: "서비스 기획자",
    source: "잡코리아",
    status: "최종 합격",
    letter: "O",
  },
];

export default function IntroPage() {
  return (
    <div className={styles.intro}>
      <a className={styles.skip} href="#main">
        본문으로 건너뛰기
      </a>
      <header className={styles.header}>
        <Link href="/intro" className={styles.brand} aria-label="붙다 소개 홈">
          <Image src="/logo.svg" alt="" width={34} height={34} />
          붙다 <span>BootDa</span>
        </Link>
        <nav aria-label="소개 페이지 메뉴">
          <a href="#why">만든 이유</a>
          <a href="#for-you">이런 분께</a>
          <a href="#how">사용 방법</a>
        </nav>
        <Link href="/login" className={styles.headerCta}>
          시작하기 <ArrowUpRight size={15} />
        </Link>
      </header>

      <main id="main">
        <section className={styles.hero} aria-labelledby="hero-title">
          <div className={styles.heroCopy}>
            <p className={styles.eyebrow}>
              <span /> YOUR NEXT CHAPTER
            </p>
            <h1 id="hero-title">
              지원은 여기저기,
              <br />
              가능성은 <em>한곳에.</em>
            </h1>
            <p className={styles.lead}>
              어디에 지원했는지 찾느라, 다음 기회를 놓치지 않도록.
              <br className={styles.desktopBreak} /> 흩어진 지원 기록을 모으고,
              나의 취업 여정을 이어가세요.
            </p>
            <div className={styles.actions}>
              <Link href="/login" className={styles.primary}>
                나의 지원 기록 모으기 <ArrowRight size={18} />
              </Link>
              <a href="#why" className={styles.textLink}>
                붙다 알아보기 <ArrowDown size={16} />
              </a>
            </div>
            <p className={styles.heroNote}>
              <Check size={14} /> 지원 내역부터 면접 메모까지, 나만의 커리어
              기록장
            </p>
          </div>
          <div className={styles.visual}>
            <span className={styles.visualCaption}>
              LESS SCATTER. MORE POSSIBILITY.
            </span>
            <span className={styles.orbit} aria-hidden="true">
              ✳
            </span>
            <div className={styles.preview}>
              <div className={styles.previewTop}>
                <span>
                  <Layers2 size={17} /> 나의 지원 기록
                </span>
                <span className={styles.demo}>예시 화면</span>
              </div>
              <div className={styles.previewHeading}>
                <div>
                  <p>조금씩, 다음 챕터로</p>
                  <h2>나의 가능성이 쌓이는 중.</h2>
                </div>
                <Sprout size={35} strokeWidth={1.4} />
              </div>
              <div className={styles.stats}>
                <div>
                  <span>전체 지원</span>
                  <strong>03</strong>
                </div>
                <div>
                  <span>면접 진행</span>
                  <strong>01</strong>
                </div>
                <div>
                  <span>최종 합격</span>
                  <strong>
                    01 <span>✦</span>
                  </strong>
                </div>
              </div>
              <div className={styles.records}>
                {examples.map((item, i) => (
                  <div className={styles.record} key={item.company}>
                    <span className={styles.companyIcon}>{item.letter}</span>
                    <div>
                      <strong>{item.company}</strong>
                      <p>
                        {item.position} <span>· {item.source}</span>
                      </p>
                    </div>
                    <span
                      className={`${styles.status} ${styles[`status${i}`]}`}
                    >
                      {item.status}
                    </span>
                  </div>
                ))}
              </div>
              <div className={styles.previewFoot}>
                <span>
                  <span className={styles.liveDot} /> 나의 한 걸음이 기록되는 곳
                </span>
                <span>MY CAREER LOG ↗</span>
              </div>
              <div className={styles.stickyNote}>
                <FolderHeart size={20} />
                <p>
                  정리하는 시간은 줄이고,
                  <br />
                  <strong>나에게 집중하는 시간은 더.</strong>
                </p>
              </div>
            </div>
            <span className={styles.visualIndex}>
              YOUR CAREER, COLLECTED. <span>↗</span>
            </span>
          </div>
        </section>

        <div className={styles.platforms}>
          <p>여러 곳의 지원 기록, 하나의 흐름으로</p>
          <div>
            <span>사람인</span>
            <span>잡코리아</span>
            <span>wanted</span>
            <MoveRight size={22} />
            <strong>붙다</strong>
          </div>
        </div>

        <section id="why" className={`${styles.section} ${styles.why}`}>
          <div>
            <p className={styles.eyebrow}>01 — WHY BOOTDA</p>
            <h2>
              취업 준비만으로도 바쁜데,
              <br />
              정리까지 일이 되지 않도록.
            </h2>
          </div>
          <div className={styles.whyCopy}>
            <p>
              지원한 회사는 늘어나는데 기록은 채용 사이트와 메모장, 엑셀에
              흩어져 있죠. 어디까지 진행됐는지 확인하려고 여러 탭을 오가다 보면,
              정작 준비에 써야 할 시간이 줄어듭니다.
            </p>
            <p>
              붙다는 이 번거로움을 줄이기 위한 프로젝트입니다.{" "}
              <strong>
                지원 기록과 진행 상황, 회사에 대한 생각을 한곳에 모아
              </strong>{" "}
              다음 행동을 더 쉽게 결정할 수 있도록 만들었습니다.
            </p>
            <div className={styles.manifesto}>
              <Sprout size={22} />
              <span>합격이라는 결과까지, 그 사이의 노력도 남도록.</span>
            </div>
          </div>
        </section>

        <section
          id="for-you"
          className={`${styles.section} ${styles.audience}`}
        >
          <p className={styles.eyebrow}>02 — MADE FOR YOU</p>
          <div className={styles.sectionHeading}>
            <h2>
              이런 순간이라면,
              <br />
              붙다가 필요해요.
            </h2>
            <p>
              첫 취업도, 새로운 도전도.
              <br />
              지원이 쌓일수록 더 가벼워지는 관리.
            </p>
          </div>
          <div className={styles.audienceGrid}>
            {[
              {
                number: "01",
                title: "여러 채용 사이트를 오가는 분",
                quote: "“이 회사, 어디서 지원했더라?”",
                text: "사람인·잡코리아·원티드의 기록을 모아 사이트마다 확인하던 지원 내역을 한곳에서 살펴보세요.",
                icon: Layers2,
              },
              {
                number: "02",
                title: "여러 전형을 동시에 준비하는 분",
                quote: "“지금 면접 준비할 곳이 어디지?”",
                text: "지원 완료부터 면접, 최종 결과까지. 목록과 칸반 보드로 현재 진행 상황을 정리하세요.",
                icon: ListChecks,
              },
              {
                number: "03",
                title: "나만의 기준으로 회사를 고르는 분",
                quote: "“이 회사에서 어떤 점이 좋았지?”",
                text: "회사별 정보와 개인 메모를 지원 기록에 함께 남겨, 다음 선택을 위한 나만의 기준을 쌓으세요.",
                icon: FolderHeart,
              },
            ].map(({ number, title, quote, text, icon: Icon }) => (
              <article key={number} className={styles.audienceCard}>
                <div className={styles.cardTop}>
                  <Icon size={25} strokeWidth={1.5} />
                  <span>{number}</span>
                </div>
                <p className={styles.quote}>{quote}</p>
                <h3>{title}</h3>
                <p>{text}</p>
              </article>
            ))}
          </div>
        </section>

        <section id="how" className={`${styles.section} ${styles.how}`}>
          <div>
            <p className={styles.eyebrow}>03 — A LITTLE MORE ORGANIZED</p>
            <h2>
              모으고, 살펴보고,
              <br />
              다음을 준비해요.
            </h2>
            <p className={styles.howLead}>
              복잡한 관리 대신, 단순한 세 단계.
              <br />
              지금까지의 지원이 다음을 위한 기록이 됩니다.
            </p>
            <Link href="/login" className={styles.textLink}>
              내 기록 시작하기 <ArrowRight size={17} />
            </Link>
          </div>
          <ol className={styles.steps}>
            {[
              [
                "흩어진 기록을 가져오세요",
                "Chrome 확장에서 지원 내역을 수집하고, 미리보기에서 저장할 항목을 승인하세요. 직접 입력하거나 CSV·JSON 파일로 가져올 수도 있어요.",
              ],
              [
                "내가 보기 편한 방식으로 정리하세요",
                "목록에서 검색하고, 회사별로 모아보고, 칸반 보드에서 지원 상태를 관리하세요. 회사에 대한 메모도 함께 남길 수 있어요.",
              ],
              [
                "기록을 바탕으로 다음을 준비하세요",
                "현재 진행 중인 전형을 살피고 다음 지원과 면접을 준비하세요. 필요하면 CSV로 내보내 나의 기록을 보관할 수 있어요.",
              ],
            ].map(([title, text], i) => (
              <li key={title}>
                <span className={styles.stepNumber}>0{i + 1}</span>
                <div>
                  <h3>{title}</h3>
                  <p>{text}</p>
                  {i === 0 && (
                    <a
                      href="https://github.com/koremp/boot-da-good-job/releases"
                      className={styles.extensionLink}
                      target="_blank"
                      rel="noreferrer"
                    >
                      Chrome 확장 다운로드 · 설치 안내{" "}
                      <ArrowUpRight size={13} />
                      <span className="sr-only"> (새 탭)</span>
                    </a>
                  )}
                </div>
              </li>
            ))}
          </ol>
        </section>

        <section className={styles.closing}>
          <p className={styles.eyebrow}>ONE STEP CLOSER</p>
          <h2>
            당신의 다음 챕터,
            <br />
            붙다와 차곡차곡.
          </h2>
          <p>어제의 지원이 오늘의 준비로, 그리고 다음 기회로 이어지도록.</p>
          <Link href="/login" className={styles.primary}>
            붙다 시작하기 <ArrowRight size={18} />
          </Link>
          <span className={styles.closingMark} aria-hidden="true">
            ✳
          </span>
        </section>
      </main>
      <footer className={styles.footer}>
        <div>
          <strong>
            붙다 <span>BootDa</span>
          </strong>
          <p>지원부터 합격까지, 나의 커리어를 차곡차곡.</p>
        </div>
        <nav aria-label="서비스 링크">
          <Link href="/login">로그인</Link>
          <Link href="/terms">이용약관</Link>
          <Link href="/privacy">개인정보 처리방침</Link>
          <a
            href="https://github.com/koremp/boot-da-good-job"
            target="_blank"
            rel="noreferrer"
          >
            GitHub <span className="sr-only">(새 탭)</span>
            <ArrowUpRight size={12} />
          </a>
        </nav>
      </footer>
    </div>
  );
}
