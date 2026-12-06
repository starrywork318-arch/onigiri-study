import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowLeft, HardDrive, LockKeyhole } from "lucide-react";

export const Route = createFileRoute("/privacy")({
  head: () => ({
    meta: [
      { title: "Privacy policy — Onigiri Study" },
      { name: "description", content: "How Onigiri Study handles study materials and optional Google Drive imports." },
    ],
  }),
  component: PrivacyPage,
});

function PrivacyPage() {
  return (
    <main className="min-h-screen bg-[#FBF7F0] px-5 py-10 text-[#1E2A24] md:px-8 md:py-16">
      <article className="mx-auto max-w-3xl">
        <Link to="/" className="inline-flex items-center gap-2 text-sm font-medium text-[#2E4739] hover:underline">
          <ArrowLeft className="h-4 w-4" aria-hidden="true" /> Onigiri Study
        </Link>
        <p className="label-tiny mt-10">Privacy</p>
        <h1 className="mt-3 text-4xl font-semibold sm:text-5xl">Privacy policy</h1>
        <p className="mt-5 text-base leading-7 text-[#6B6A60]">
          This page describes the data handling currently implemented in Onigiri Study, including its optional Google Drive import.
        </p>
        <div className="mt-8 rounded-2xl border border-[#E7DECD] bg-white p-5 text-sm leading-6 text-[#6B6A60]">
          This is a product privacy summary, not a statement about Base44’s separate platform policies or data-retention terms.
        </div>

        <div className="mt-8 space-y-8">
          <section>
            <h2 className="text-xl font-semibold">Study account and materials</h2>
            <p className="mt-2 text-sm leading-6 text-[#6B6A60]">
              Onigiri Study uses Base44 sign-in. It stores study information you add, such as exams, topics, schedules, progress, and notes, in the app’s Base44 data. Uploaded and imported files are stored as private app files. Materials may be processed by the app’s study and AI-assisted features when you use them.
            </p>
          </section>

          <section className="rounded-2xl border border-[#E7DECD] bg-white p-5 sm:p-6">
            <div className="flex items-start gap-3">
              <HardDrive className="mt-1 h-5 w-5 shrink-0 text-[#2E4739]" aria-hidden="true" />
              <div>
                <h2 className="text-xl font-semibold">Optional Google Drive import</h2>
                <ul className="mt-3 space-y-2 text-sm leading-6 text-[#6B6A60]">
                  <li>You do not need to connect Google Drive to use the app; you can upload files from your device.</li>
                  <li>If you connect, you authorize your own Google account through the app’s Google Drive app-user connector. The configured scopes include account email and read-only Drive access.</li>
                  <li>The app uses the connection to list and read files you choose to import. Imported copies are stored as study materials in the app. The app does not edit or delete your Google Drive files.</li>
                  <li>OAuth access tokens are handled server-side and are not returned to the browser. You can disconnect Drive from Review materials; disconnecting does not remove copies already imported into the app.</li>
                </ul>
              </div>
            </div>
          </section>

          <section>
            <div className="flex items-start gap-3">
              <LockKeyhole className="mt-1 h-5 w-5 shrink-0 text-[#2E4739]" aria-hidden="true" />
              <div>
                <h2 className="text-xl font-semibold">Your choices</h2>
                <p className="mt-2 text-sm leading-6 text-[#6B6A60]">
                  Drive is optional. You can choose which files to import, use direct uploads instead, and disconnect the Google account connection in Review materials. Removing a Drive connection does not automatically delete materials you already imported.
                </p>
              </div>
            </div>
          </section>
        </div>

        <footer className="mt-12 flex flex-wrap gap-x-6 gap-y-2 border-t border-[#E7DECD] pt-6 text-sm text-[#6B6A60]">
          <Link to="/terms" className="font-medium text-[#2E4739] hover:underline">Terms of use</Link>
          <Link to="/" className="font-medium text-[#2E4739] hover:underline">Return to Onigiri Study</Link>
        </footer>
      </article>
    </main>
  );
}
