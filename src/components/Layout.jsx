import { Link } from "@tanstack/react-router";
import { LogOut, CalendarDays, ListChecks, MonitorSmartphone, CalendarRange, Pencil, Gamepad2, LineChart, Ghost } from "lucide-react";
import { useAuth } from "@/lib/AuthContext";
import DevListCallCounter from "@/components/DevListCallCounter";
import PersonalizeButton from "@/components/PersonalizePanel";
import { Label } from "@/lib/LabelsContext";
import EditableText from "@/components/EditableText";
import { useTextOverride } from "@/lib/TextOverrideContext";

function Mark() {
  return (
    <Link to="/" className="flex items-center gap-2.5">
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
  { to: "/", key: "today", icon: CalendarDays },
  { to: "/season", key: "season", icon: CalendarRange },
  { to: "/exams", key: "exams", icon: ListChecks },
  { to: "/progress", key: "progress", icon: LineChart },
  { to: "/gadget", key: "gadget", icon: MonitorSmartphone },
];

export default function Layout({ children }) {
  const { logout } = useAuth();
  const { editMode, toggleEdit } = useTextOverride();

  return (
    <div className="min-h-screen bg-[#FBF7F0]">
      <header className="sticky top-0 z-30 border-b border-[#E7DECD] bg-[#FBF7F0]/85 backdrop-blur-xl">
        <div className="mx-auto flex h-16 w-full max-w-6xl items-center justify-between px-5 md:px-8">
          <Mark />
          <nav className="hidden items-center gap-1 md:flex">
            {NAV.map((item) => (
              <Link
                key={item.to}
                to={item.to}
                activeOptions={{ exact: item.to === "/" }}
                className="flex items-center gap-1.5 rounded-full px-3.5 py-2 text-[13px] font-medium text-[#5B5A54] transition-colors hover:bg-[#F1EADF] hover:text-[#1E2A24]"
                activeProps={{ className: "bg-[#2E4739] text-[#FBF7F0] hover:bg-[#2E4739] hover:text-[#FBF7F0]" }}
              >
                <item.icon className="h-4 w-4" strokeWidth={1.8} />
                <Label k={`nav.${item.key}`} className="max-w-[150px]" />
              </Link>
            ))}
          </nav>
          <div className="flex items-center gap-1.5">
            <PersonalizeButton />
            <Link
              to="/arcade"
              className="flex items-center gap-1.5 rounded-full border border-[#E2D8C7] px-3 py-1.5 text-[12px] font-medium text-[#5B5A54] transition-colors hover:bg-[#F1EADF]"
              title="Study Adventure"
            >
              <Gamepad2 className="h-3.5 w-3.5" strokeWidth={1.8} />
              <span className="hidden sm:inline">Adventure</span>
            </Link>
            <Link
              to="/companion"
              className="flex items-center gap-1.5 rounded-full border border-[#E2D8C7] px-3 py-1.5 text-[12px] font-medium text-[#5B5A54] transition-colors hover:bg-[#F1EADF]"
              title="Study Companion"
            >
              <Ghost className="h-3.5 w-3.5" strokeWidth={1.8} />
              <span className="hidden sm:inline">Companion</span>
            </Link>
            <button
              type="button"
              onClick={toggleEdit}
              aria-pressed={editMode}
              className={
                editMode
                  ? "flex items-center gap-1.5 rounded-full border border-[#E2705A] bg-[#E2705A] px-3 py-1.5 text-[12px] font-semibold text-white transition-colors"
                  : "flex items-center gap-1.5 rounded-full border border-[#E2D8C7] px-3 py-1.5 text-[12px] font-medium text-[#5B5A54] transition-colors hover:bg-[#F1EADF]"
              }
            >
              <Pencil className="h-3.5 w-3.5" strokeWidth={1.8} />
              <span className="hidden sm:inline">{editMode ? "Editing" : "Edit mode"}</span>
            </button>
            <button
              type="button"
              onClick={() => logout()}
            className="flex items-center gap-1.5 rounded-full border border-[#E2D8C7] px-3 py-1.5 text-[12px] font-medium text-[#5B5A54] transition-colors hover:bg-[#F1EADF]"
          >
              <LogOut className="h-3.5 w-3.5" strokeWidth={1.8} />
              <span className="hidden sm:inline">
              <EditableText id="layout.signout">Sign out</EditableText>
            </span>
            </button>
          </div>
        </div>
        <nav className="flex items-center gap-1 overflow-x-auto px-4 pb-2 md:hidden">
          {NAV.map((item) => (
            <Link
              key={item.to}
              to={item.to}
              activeOptions={{ exact: item.to === "/" }}
              className="flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[12px] font-medium text-[#5B5A54]"
              activeProps={{ className: "bg-[#2E4739] text-[#FBF7F0]" }}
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