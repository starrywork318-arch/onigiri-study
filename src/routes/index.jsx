import { createFileRoute, Link } from "@tanstack/react-router";
import {
  ArrowRight,
  BookOpen,
  CalendarDays,
  Check,
  FileText,
  ListChecks,
  LockKeyhole,
  Sparkles,
  Upload,
} from "lucide-react";
import { AuthLink } from "@/components/auth/parts";
import { useAuth } from "@/lib/AuthContext";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Onigiri Study — A calmer way to prepare for exams" },
      {
        name: "description",
        content: "Organize study materials, map past-paper questions to topics, and follow a study plan built around your exams.",
      },
    ],
    }),
  component: LandingPage,
});

function BrandMark() {
  return (
    <span className="grid h-10 w-10 place-items-center rounded-[13px] bg-[#2E4739]">
      <svg viewBox="0 0 24 24" className="h-5 w-5" aria-hidden="true">
        <path d="M12 4.5 20 19H4z" fill="#FBF7F0" />
        <path d="M7.6 14.6h8.8l1.4 2.6H6.2z" fill="#2E4739" />
        <circle cx="12" cy="11" r="1.3" fill="#E2705A" />
      </svg>
    </span>
  );
}

const highlights = [
  {
    icon: CalendarDays,
    title: "Plan around exam day",
    body: "Keep exam dates, topics, and a flexible daily plan together. Priorities reflect what is coming up and what you want to work on.",
  },
  {
    icon: FileText,
    title: "Make past papers useful",
    body: "Match questions and subparts to topics, see the evidence behind each match, and review or adjust uncertain results.",
  },
  {
    icon: ListChecks,
    title: "Practice and track progress",
    body: "Work through focused study activities, record how confident you feel, and use that context to guide what comes next.",
  },
];

function LandingPage() {
  const { isAuthenticated } = useAuth();

  return (
    <div className="min-h-screen overflow-hidden bg-[#FBF7F0] text-[#1E2A24]">
      <header className="relative z-10 border-b border-[#E7DECD] bg-[#FBF7F0]/90 backdrop-blur">
        <div className="mx-auto flex h-[76px] max-w-6xl items-center justify-between gap-4 px-5 md:px-8">
          <Link to="/" className="flex items-center gap-3" aria-label="Onigiri Study home">
            <BrandMark />
            <span className="font-heading text-lg font-semibold tracking-tight">Onigiri Study</span>
          </Link>
          <nav aria-label="Main navigation" className="flex items-center gap-3 text-sm sm:gap-6">
            <a href="#how-it-works" className="hidden text-[#6B6A60] transition hover:text-[#1E2A24] sm:inline">
              How it works
            </a>
            <Link to="/privacy" className="text-[#6B6A60] transition hover:text-[#1E2A24]">
              Privacy
            </Link>
            {isAuthenticated ? (
              <Link to="/today" className="font-medium text-[#2E4739] hover:underline">Go to study plan</Link>
            ) : (
              <AuthLink to="/login" returnTo="/today" className="font-medium text-[#2E4739] hover:underline">
                Sign in
              </AuthLink>
            )}
          </nav>
        </div>
      </header>

      <main>
        <section className="paper-grain relative">
          <div className="pointer-events-none absolute -right-32 -top-20 h-96 w-96 rounded-full bg-[#E2705A]/[0.07] blur-3xl" />
          <div className="mx-auto grid max-w-6xl items-center gap-12 px-5 py-16 md:grid-cols-[1.05fr_0.95fr] md:px-8 md:py-24">
            <div className="relative">
              <p className="label-tiny flex items-center gap-2">
                <span className="h-2 w-2 rounded-full bg-[#E2705A]" />
                A thoughtful study space
              </p>
              <h1 className="mt-5 max-w-2xl text-5xl font-semibold leading-[1.05] tracking-tight text-[#1E2A24] sm:text-6xl">
                Make room for the learning that matters.
              </h1>
              <p className="mt-6 max-w-xl text-base leading-7 text-[#6B6A60] sm:text-lg">
                Onigiri Study helps you organize exam topics and materials, understand what past papers test, and turn your next study session into a clear, manageable plan.
              </p>
              <div className="mt-8 flex flex-wrap items-center gap-3">
                {isAuthenticated ? (
                  <Link
                    to="/today"
                    className="inline-flex h-12 items-center gap-2 rounded-full bg-[#2E4739] px-5 text-sm font-semibold text-[#FBF7F0] shadow-sm transition hover:bg-[#24392D] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2E4739] focus-visible:ring-offset-2"
                  >
                    Open my study space <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </Link>
                ) : (
                  <>
                    <AuthLink
                      to="/login"
                      returnTo="/today"
                      className="inline-flex h-12 items-center gap-2 rounded-full bg-[#2E4739] px-5 text-sm font-semibold text-[#FBF7F0] shadow-sm transition hover:bg-[#24392D] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2E4739] focus-visible:ring-offset-2"
                    >
                      Open my study space <ArrowRight className="h-4 w-4" aria-hidden="true" />
                    </AuthLink>
                    <AuthLink
                      to="/register"
                      returnTo="/today"
                      className="inline-flex h-12 items-center rounded-full border border-[#D8CCB8] bg-white/70 px-5 text-sm font-semibold text-[#2E4739] transition hover:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2E4739] focus-visible:ring-offset-2"
                    >
                      Create an account
                    </AuthLink>
                  </>
                )}
              </div>
              <p className="mt-4 text-xs leading-5 text-[#8A867C]">
                Your study space is linked to your signed-in account.{" "}
                <Link to="/privacy" className="font-medium text-[#2E4739] underline underline-offset-2">
                  Read the privacy policy
                </Link>
                .
              </p>
            </div>

            <div className="relative mx-auto w-full max-w-[500px]">
              <div className="absolute -left-7 top-14 h-24 w-24 rounded-full bg-[#E7B85A]/20 blur-2xl" />
              <div className="card-craft relative rounded-[28px] p-5 sm:p-7">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="label-tiny">A sample study day</p>
                    <h2 className="mt-2 font-heading text-2xl font-semibold">Steady progress, one topic at a time</h2>
                  </div>
                  <span className="rounded-full bg-[#E8F0E9] px-3 py-1 text-[10px] font-semibold uppercase tracking-wide text-[#2E4739]">
                    Example
                  </span>
                </div>
                <div className="mt-6 space-y-3">
                  {[
                    { time: "09:00", title: "Review a core topic", detail: "Use your notes to refresh the key ideas", done: true },
                    { time: "10:15", title: "Try a past-paper question", detail: "See which topic it tests and why", done: false },
                    { time: "11:00", title: "Check what you remember", detail: "Practice, then update your confidence", done: false },
                  ].map((item) => (
                    <div key={item.time} className="flex gap-3 rounded-2xl border border-[#EEE6D9] bg-[#FFFEFC] p-3.5">
                      <span className="w-12 shrink-0 pt-0.5 font-mono text-[10px] text-[#8A867C]">{item.time}</span>
                      <span className={`mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full ${item.done ? "bg-[#2E4739] text-white" : "border border-[#D8CCB8] text-transparent"}`}>
                        <Check className="h-3 w-3" aria-hidden="true" />
                      </span>
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-[#1E2A24]">{item.title}</p>
                        <p className="mt-1 text-xs leading-5 text-[#8A867C]">{item.detail}</p>
                      </div>
                    </div>
                  ))}
                </div>
                <div className="mt-5 flex items-center gap-2 border-t border-[#EEE6D9] pt-4 text-xs text-[#6B6A60]">
                  <Sparkles className="h-4 w-4 text-[#E2705A]" aria-hidden="true" />
                  Your plan can adapt as you make progress.
                </div>
              </div>
              <div className="absolute -bottom-5 -right-4 hidden items-center gap-2 rounded-2xl border border-[#E7DECD] bg-white px-4 py-3 text-xs font-medium text-[#2E4739] shadow-md sm:flex">
                <BookOpen className="h-4 w-4" aria-hidden="true" />
                Notes + topics + practice
              </div>
            </div>
          </div>
        </section>

        <section id="how-it-works" className="mx-auto max-w-6xl px-5 py-16 md:px-8 md:py-20">
          <div className="max-w-2xl">
            <p className="label-tiny">A calmer workflow</p>
            <h2 className="mt-3 text-3xl font-semibold leading-tight sm:text-4xl">From scattered materials to a study plan you can use.</h2>
            <p className="mt-4 text-sm leading-6 text-[#6B6A60] sm:text-base">
              Start with the exam you are preparing for. Onigiri Study helps you turn your own topics and materials into useful next steps.
            </p>
          </div>
          <div className="mt-9 grid gap-4 md:grid-cols-3">
            {highlights.map(({ icon: Icon, title, body }, index) => (
              <article key={title} className="card-craft rounded-[24px] p-5 sm:p-6">
                <div className="flex items-center justify-between">
                  <span className="grid h-11 w-11 place-items-center rounded-2xl bg-[#E8F0E9] text-[#2E4739]">
                    <Icon className="h-5 w-5" strokeWidth={1.8} aria-hidden="true" />
                  </span>
                  <span className="font-mono text-xs text-[#B9AE9B]">0{index + 1}</span>
                </div>
                <h3 className="mt-5 text-lg font-semibold">{title}</h3>
                <p className="mt-2 text-sm leading-6 text-[#6B6A60]">{body}</p>
              </article>
            ))}
          </div>
          <div className="mt-7 flex flex-wrap items-center gap-x-6 gap-y-2 rounded-2xl border border-[#E7DECD] bg-[#F1EADF]/65 px-5 py-4 text-sm text-[#5B5A54]">
            <span className="flex items-center gap-2"><Upload className="h-4 w-4 text-[#2E4739]" aria-hidden="true" /> Upload notes and papers</span>
            <span className="flex items-center gap-2"><LockKeyhole className="h-4 w-4 text-[#2E4739]" aria-hidden="true" /> Keep study work in your account</span>
          </div>
        </section>

        <section className="border-y border-[#E7DECD] bg-[#F1EADF]/55">
          <div className="mx-auto grid max-w-6xl gap-6 px-5 py-12 md:grid-cols-[1fr_auto] md:items-center md:px-8 md:py-14">
            <div>
              <p className="label-tiny">Optional connection</p>
              <h2 className="mt-2 text-2xl font-semibold">Google Drive is entirely optional.</h2>
              <p className="mt-3 max-w-3xl text-sm leading-6 text-[#6B6A60]">
                You can upload files directly instead. If you choose to connect Drive, you authorize your own Google account and select the files to import. The connection is read-only: Onigiri Study does not edit or delete files in Drive, and you can disconnect it from Review materials.
              </p>
            </div>
            <Link to="/privacy" className="inline-flex w-fit items-center gap-2 text-sm font-semibold text-[#2E4739] underline underline-offset-4">
              How Drive is used <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </div>
        </section>
      </main>

      <footer className="mx-auto flex max-w-6xl flex-col gap-3 px-5 py-8 text-xs text-[#8A867C] sm:flex-row sm:items-center sm:justify-between md:px-8">
        <p>Onigiri Study · A little structure for the work ahead.</p>
        <div className="flex items-center gap-5">
          <Link to="/privacy" className="font-medium text-[#2E4739] hover:underline">Privacy policy</Link>
          <Link to="/terms" className="font-medium text-[#2E4739] hover:underline">Terms of use</Link>
          {isAuthenticated ? (
            <Link to="/today" className="font-medium text-[#2E4739] hover:underline">Go to study plan</Link>
          ) : (
            <AuthLink to="/login" returnTo="/today" className="font-medium text-[#2E4739] hover:underline">Sign in</AuthLink>
          )}
        </div>
      </footer>
    </div>
  );
}
