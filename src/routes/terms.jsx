import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowLeft } from "lucide-react";

export const Route = createFileRoute("/terms")({
  head: () => ({
    meta: [
      { title: "Terms of use — Onigiri Study" },
      { name: "description", content: "Terms for using Onigiri Study and its optional Google Drive import." },
    ],
  }),
  component: TermsPage,
});

function TermsPage() {
  return (
    <main className="min-h-screen bg-[#FBF7F0] px-5 py-10 text-[#1E2A24] md:px-8 md:py-16">
      <article className="mx-auto max-w-3xl">
        <Link to="/" className="inline-flex items-center gap-2 text-sm font-medium text-[#2E4739] hover:underline">
          <ArrowLeft className="h-4 w-4" aria-hidden="true" /> Onigiri Study
        </Link>
        <p className="label-tiny mt-10">Terms</p>
        <h1 className="mt-3 text-4xl font-semibold sm:text-5xl">Terms of use</h1>
        <p className="mt-5 text-base leading-7 text-[#6B6A60]">
          By using Onigiri Study, you agree to these terms. If you do not agree, do not use the service.
        </p>

        <div className="mt-8 space-y-8">
          <section>
            <h2 className="text-xl font-semibold">Using the service</h2>
            <p className="mt-2 text-sm leading-6 text-[#6B6A60]">
              Onigiri Study helps you organize exam topics and study materials, review past-paper topic matches, and plan study activities. Use the service only in ways permitted by applicable law and these terms.
            </p>
          </section>

          <section>
            <h2 className="text-xl font-semibold">Your account and materials</h2>
            <p className="mt-2 text-sm leading-6 text-[#6B6A60]">
              You are responsible for your account and for the materials and information you add. You must have the rights and permissions needed to upload or import those materials and to let the app process them to provide its features. You retain responsibility for keeping your own copies of important materials.
            </p>
          </section>

          <section>
            <h2 className="text-xl font-semibold">Optional Google Drive imports</h2>
            <p className="mt-2 text-sm leading-6 text-[#6B6A60]">
              Connecting Google Drive is optional. If you connect your account, you choose which files to import. The app reads selected files and stores imported copies as study materials; it does not edit or delete the original files in Drive. Disconnecting Drive does not remove copies already imported into the app. Your use of Google Drive is also subject to Google’s terms and policies.
            </p>
          </section>

          <section>
            <h2 className="text-xl font-semibold">Acceptable use</h2>
            <p className="mt-2 text-sm leading-6 text-[#6B6A60]">
              Do not use the service unlawfully, upload content you are not allowed to use, interfere with its operation, attempt unauthorized access, or use it to infringe another person’s rights.
            </p>
          </section>

          <section>
            <h2 className="text-xl font-semibold">Changes and availability</h2>
            <p className="mt-2 text-sm leading-6 text-[#6B6A60]">
              Features may change, be suspended, or be discontinued. The service is provided subject to availability, and study plans, automated analysis, and topic matches may be incomplete or incorrect. Check important study decisions against your own course materials.
            </p>
          </section>

          <section>
            <h2 className="text-xl font-semibold">Disclaimer and termination</h2>
            <p className="mt-2 text-sm leading-6 text-[#6B6A60]">
              To the extent permitted by law, the service is provided “as is” without promises that it will be uninterrupted, error-free, or suitable for every purpose. You may stop using it at any time. Access may be suspended or ended for misuse, to protect users or the service, or when the service is discontinued.
            </p>
          </section>

          <section>
            <h2 className="text-xl font-semibold">Contact</h2>
            <p className="mt-2 text-sm leading-6 text-[#6B6A60]">
              Questions about these terms? Email{" "}
              <a className="font-medium text-[#2E4739] underline underline-offset-2" href="mailto:onigiristudy-support@gmail.com">
                onigiristudy-support@gmail.com
              </a>.
            </p>
          </section>
        </div>

        <footer className="mt-12 flex flex-wrap gap-x-6 gap-y-2 border-t border-[#E7DECD] pt-6 text-sm text-[#6B6A60]">
          <Link to="/privacy" className="font-medium text-[#2E4739] hover:underline">Privacy policy</Link>
          <Link to="/" className="font-medium text-[#2E4739] hover:underline">Return to Onigiri Study</Link>
        </footer>
      </article>
    </main>
  );
}
