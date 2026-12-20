import { NavLink } from "react-router";
import type { IconName } from "./Icon";

export const navItems: { to: string; label: string; icon: IconName }[] = [
  { to: "/", label: "Accueil", icon: "home" },
  { to: "/browse", label: "Explorer", icon: "compass" },
  { to: "/search", label: "Recherche", icon: "search" },
  { to: "/watchlist", label: "Watchlist", icon: "list" },
  { to: "/history", label: "Historique", icon: "history" },
  { to: "/nights", label: "Soirées", icon: "ticket" },
  { to: "/football", label: "Foot", icon: "ball" },
  { to: "/downloads", label: "Téléchargements", icon: "download" },
];

/** Primary text navigation shown in the top bar (search lives behind its own icon). */
export function Nav({ onNavigate }: { onNavigate?: () => void }) {
  return (
    <nav aria-label="Navigation principale">
      <ul className="nav">
        {navItems.filter((i) => i.to !== "/search").map((item) => (
          <li key={item.to}>
            <NavLink to={item.to} end={item.to === "/"} className="nav__link" onClick={onNavigate}>
              {item.label}
            </NavLink>
          </li>
        ))}
      </ul>
    </nav>
  );
}
