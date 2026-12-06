import { Link } from "@tanstack/react-router";
import { LogOut, CalendarDays, ListChecks, CalendarRange, Pencil, Gamepad2, LineChart, Ghost } from "lucide-react";
import { useAuth } from "@/lib/AuthContext";
import DevListCallCounter from "@/components/DevListCallCounter";
import PersonalizeButton from "@/components/PersonalizePanel";
import { Label } from "@/lib/LabelsContext";
import EditableText from "@/components/EditableText";
import { useTextOverride } from "@/lib/TextOverrideContext";

function Mark() {
  return (
    <Link to="/today" className="flex items-center gap-2.5">
      <span className="grid h-9 w-9 place-items-center rounded-[11px] bg-[#2E4739]">
        <svg viewBox="0 0 24 24" className="h-5 w-5" aria-hidden="true">
          <path d="M12 4.5 20 19H4z" fill="#FBF7F0" />
          <path d="M7.6 14.6h8.8l1.4 2.6H6.2z" fill="#2E4739" />
          <circle cx="12" cy="11" r="1.3" fill="#E2705A" />
        </svg>
      </span>
      <span className="font-heading text-[17px] font-semibold tracking-tight text-[#1E2A24]">
        <EditableText id="layout.brand">Onigiri Study</EditableText>
      </span>
    </Link>
  );
}

const NAV = [
  { to: "/today", key: "today", icon: CalendarDays },
  { to: "/season", key: "season", icon: CalendarRange },
  { to: "/exams", key: "exams", icon: ListChecks },
  { to: "/progress", key: "progress", icon: LineChart },
];

// Primary study navigation: a compact, tab-like segmented control, visually
// distinct from the secondary icon tiles. Active = filled pill; hover = lift.
const tabBase =
  "flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[13px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2E4739]/40";
const tabIdle = "text-[#5B5A54] hover:bg-white/70 hover:text-[#1E2A24]";
const tabActive = "bg-[#2E4739] text-[#FBF7F0] hover:bg-[#2E4739] hover:text-[#FBF7F0]";

// Secondary navigation: rounded icon tiles (squared corners, soft surface) so
// Personalize / Adventure / Companion read as a distinct utility group.
const tileBase =
  "flex items-center gap-1.5 rounded-xl border bg-white/60 px-2.5 py-1.5 text-[12px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2E4739]/40";
const tileIdle = "border-[#E2D8C7] text-[#5B5A54] hover:border-[#2E4739] hover:bg-[#F1EADF]";
const tileActive = "border-[#2E4739] bg-[#E8F0E9] text-[#2E4739] hover:border-[#2E4739] hover:bg-[#E8F0E9]";

export default function Layout({ children }) {
  const { logout } = useAuth();
  const { editMode, toggleEdit } = useTextOverride();

  return (
    <div className="min-h-screen bg-[#FBF7F0]">
      <header className="sticky top-0 z-30 border-b border-[#E7DECD] bg-[#FBF7F0]/85 backdrop-blur-xl">
        <div className="mx-auto flex h-16 w-full max-w-6xl items-center justify-between gap-3 px-4 sm:px-5 md:px-8">
          <Mark />
          {/* Primary study navigation — tab-like segmented control (desktop) */}
          <nav
            aria-label="Study navigation"
            className="hidden items-center gap-0.5 rounded-full bg-[#F1EADF] p-1 md:flex"
          >
            {NAV.map((item) => (
              <Link
                key={item.to}
                to={item.to}
                activeOptions={{ exact: item.to === "/today" }}
                className={`${tabBase} ${tabIdle}`}
                activeProps={{ className: `${tabBase} ${tabActive}` }}
              >
                <item.icon className="h-4 w-4" strokeWidth={1.8} />
                <Label k={`nav.${item.key}`} className="max-w-[150px]" />
              </Link>
            ))}
          </nav>
          {/* Right cluster: secondary icon-tile group, then account utility */}
          <div className="flex items-center gap-2 sm:gap-2.5">
            <div aria-label="Tools" className="flex items-center gap-1.5">
              <PersonalizeButton />
              <Link
                to="/arcade"
                title="Study Adventure"
                className={`${tileBase} ${tileIdle}`}
                activeProps={{ className: `${tileBase} ${tileActive}` }}
              >
                <Gamepad2 className="h-3.5 w-3.5" strokeWidth={1.8} />
                <span className="hidden sm:inline">Adventure</span>
              </Link>
              <Link
                to="/companion"
                title="Study Companion"
                className={`${tileBase} ${tileIdle}`}
                activeProps={{ className: `${tileBase} ${tileActive}` }}
              >
                <Ghost className="h-3.5 w-3.5" strokeWidth={1.8} />
                <span className="hidden sm:inline">Companion</span>
              </Link>
            </div>
            <div className="hidden h-7 w-px bg-[#E2D8C7] sm:block" />
            <button
              type="button"
              onClick={toggleEdit}
              aria-pressed={editMode}
              className={
                editMode
                  ? "flex items-center gap-1.5 rounded-full border border-[#E2705A] bg-[#E2705A] px-3 py-1.5 text-[12px] font-semibold text-white transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2E4739]/40"
                  : "flex items-center gap-1.5 rounded-full border border-[#E2D8C7] px-3 py-1.5 text-[12px] font-medium text-[#5B5A54] transition-colors hover:bg-[#F1EADF] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2E4739]/40"
              }
            >
              <Pencil className="h-3.5 w-3.5" strokeWidth={1.8} />
              <span className="hidden sm:inline">{editMode ? "Editing" : "Edit mode"}</span>
            </button>
            <button
              type="button"
              onClick={() => logout()}
              className="flex items-center gap-1.5 rounded-full border border-[#E2D8C7] px-3 py-1.5 text-[12px] font-medium text-[#5B5A54] transition-colors hover:bg-[#F1EADF] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2E4739]/40"
            >
              <LogOut className="h-3.5 w-3.5" strokeWidth={1.8} />
              <span className="hidden sm:inline">
                <EditableText id="layout.signout">Sign out</EditableText>
              </span>
            </button>
          </div>
        </div>
        {/* Mobile: primary study navigation as a scrollable segmented tab row */}
        <nav
          aria-label="Study navigation"
          className="mx-3 mb-2 flex items-center gap-0.5 overflow-x-auto rounded-full bg-[#F1EADF] p-1 md:hidden"
        >
          {NAV.map((item) => (
            <Link
              key={item.to}
              to={item.to}
              activeOptions={{ exact: item.to === "/today" }}
              className={`${tabBase} ${tabIdle} whitespace-nowrap`}
              activeProps={{ className: `${tabBase} ${tabActive} whitespace-nowrap` }}
            >
              <item.icon className="h-3.5 w-3.5" strokeWidth={1.8} />
              <Label k={`nav.${item.key}`} className="max-w-[120px]" />
            </Link>
          ))}
        </nav>
      </header>
      <main className="pb-20">{children}</main>
      <DevListCallCounter />
    </div>
  );
}