import { useEffect, useState } from "react";
import { Link, NavLink, useLocation, useNavigate, useSearchParams } from "react-router";
import { Drawer } from "antd";
import { Nav, navItems } from "./Nav";
import { Icon } from "./Icon";
import { Brand } from "./Brand";

const TAB_PATHS = ["/", "/browse", "/search", "/watchlist"];
const tabs = navItems.filter((i) => TAB_PATHS.includes(i.to));
const more = navItems.filter((i) => !TAB_PATHS.includes(i.to));

/** Pages that open on a full-bleed image slide under the transparent top bar. */
const isBleed = (path: string) => path === "/" || path.startsWith("/title/");

/** Back one page inside the app; home when there is none (the app opened on this page). */
function BackButton() {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const [search, setSearch] = useSearchParams();
  const goBack = () => {
    // A title being watched: back to its sheet first.
    if (pathname.startsWith("/title/") && search.get("play") === "1") {
      setSearch((prev) => { const next = new URLSearchParams(prev); next.delete("play"); return next; }, { replace: true });
      return;
    }
    // The router numbers its entries in the browser's history: 0 is the first page opened.
    const index = (window.history.state as { idx?: number } | null)?.idx ?? 0;
    if (index > 0) navigate(-1);
    else navigate("/", { replace: true });
  };
  return (
    <button type="button" className="icon-btn topbar__back" aria-label="Retour" title="Retour" onClick={goBack}>
      <Icon name="chevron-left" size={26} />
    </button>
  );
}

export function Layout({ children }: { children: React.ReactNode }) {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const [solid, setSolid] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);

  useEffect(() => {
    const onScroll = () => setSolid(window.scrollY > 24);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    window.scrollTo?.({ top: 0 });
    setMoreOpen(false);
  }, [pathname]);

  const moreActive = more.some((i) => pathname.startsWith(i.to));

  return (
    <div className="shell">
      <header className={"topbar" + (solid || !isBleed(pathname) ? " topbar--solid" : "")}>
        <div className="topbar__start">
          {pathname !== "/" && <BackButton />}
          <Link to="/" aria-label="Movyx, accueil">
            <Brand />
          </Link>
        </div>
        <Nav />
        <div className="topbar__end">
          <button type="button" className="icon-btn" aria-label="Rechercher" onClick={() => navigate("/search")}>
            <Icon name="search" />
          </button>
        </div>
      </header>

      <main className={"shell__main" + (isBleed(pathname) ? " shell__main--bleed" : "")}>{children}</main>

      <nav className="tabbar" aria-label="Navigation mobile">
        {tabs.map((t) => (
          <NavLink key={t.to} to={t.to} end={t.to === "/"} className="tabbar__link">
            <Icon name={t.icon} size={22} />
            {t.label}
          </NavLink>
        ))}
        <button
          type="button"
          className="tabbar__link icon-btn"
          style={{ width: "auto", height: "auto", borderRadius: 0 }}
          aria-current={moreActive ? "page" : undefined}
          aria-expanded={moreOpen}
          onClick={() => setMoreOpen(true)}
        >
          <Icon name="menu" size={22} />
          Plus
        </button>
      </nav>

      <Drawer placement="bottom" height="auto" open={moreOpen} onClose={() => setMoreOpen(false)} title="Plus" closable>
        <ul className="more-list">
          {more.map((i) => (
            <li key={i.to}>
              <NavLink to={i.to} className="more-list__link">
                <Icon name={i.icon} />
                {i.label}
              </NavLink>
            </li>
          ))}
        </ul>
      </Drawer>
    </div>
  );
}
