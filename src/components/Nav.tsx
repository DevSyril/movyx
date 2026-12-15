import { NavLink } from "react-router";
import { Icon, type IconName } from "./Icon";

export const navItems: { to: string; label: string; icon: IconName }[] = [
  { to: "/", label: "Accueil", icon: "home" },
  { to: "/search", label: "Recherche", icon: "search" },
  { to: "/watchlist", label: "Watchlist", icon: "list" },
  { to: "/nights", label: "Soirées", icon: "ticket" },
  { to: "/football", label: "Foot", icon: "ball" },
  { to: "/settings", label: "Réglages", icon: "gear" },
];

export function Nav() {
  return (
    <nav className="nav" aria-label="Navigation principale">
      <div className="nav__brand">
        Movyx
      </div>
      {navItems.map((item) => (
        <NavLink
          key={item.to}
          to={item.to}
          end={item.to === "/"}
          className={({ isActive }) => "nav__link" + (isActive ? " is-active" : "")}
        >
          <Icon name={item.icon} />
          <span>{item.label}</span>
        </NavLink>
      ))}
    </nav>
  );
}
