import { useLocation, useNavigate } from "react-router";
import { Menu } from "antd";
import { Icon, type IconName } from "./Icon";

export const navItems: { to: string; label: string; icon: IconName }[] = [
  { to: "/", label: "Accueil", icon: "home" },
  { to: "/search", label: "Recherche", icon: "search" },
  { to: "/watchlist", label: "Watchlist", icon: "list" },
  { to: "/nights", label: "Soirées", icon: "ticket" },
  { to: "/football", label: "Foot", icon: "ball" },
  { to: "/downloads", label: "Téléchargements", icon: "download" },
  { to: "/settings", label: "Réglages", icon: "gear" },
];

export function Nav() {
  const location = useLocation();
  const navigate = useNavigate();

  const items = navItems.map((item) => ({
    key: item.to,
    label: (
      <>
        <Icon name={item.icon} style={{ marginRight: 8 }} />
        <span>{item.label}</span>
      </>
    ),
  }));

  return (
    <Menu
      mode="inline"
      theme="dark"
      items={items}
      selectedKeys={[location.pathname]}
      onClick={(info) => navigate(info.key as string)}
    />
  );
}
