import { Link } from "@tanstack/react-router";
import { LogOut, CalendarDays, ListChecks, MonitorSmartphone, CalendarRange } from "lucide-react";
import { useAuth } from "@/lib/AuthContext";
import DevListCallCounter from "@/components/DevListCallCounter";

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
      <span className="font-heading text-[17px] font-semibold tracking-tight text-[#1E2A24]">Onigiri Study</span>
    </Link>
  );
}

const NAV = [
  { to: "/", label: "Today", icon: CalendarDays },
  { to: "/season", label: "Season", icon: CalendarRange },
  { to: "/exams", label: "Exams", icon: ListChecks },
  { to: "/gadget", label: "Gadget", icon: MonitorSmartphone },
];

export default function Layout({ children }) {
  const { logout } = useAuth();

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
                {item.label}
              </Link>
            ))}
          </nav>
          <button
            type="button"
            onClick={() => logout()}
            className="flex items-center gap-1.5 rounded-full border border-[#E2D8C7] px-3 py-1.5 text-[12px] font-medium text-[#5B5A54] transition-colors hover:bg-[#F1EADF]"
          >
            <LogOut className="h-3.5 w-3.5" strokeWidth={1.8} />
            <span className="hidden sm:inline">Sign out</span>
          </button>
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
              {item.label}
            </Link>
          ))}
        </nav>
      </header>
      <main className="pb-20">{children}</main>
      <DevListCallCounter />
    </div>
  );
}