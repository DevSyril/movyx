import { Layout as AntLayout, Drawer, Button } from "antd";
import { useState } from "react";
import { Nav } from "./Nav";
import { Icon } from "./Icon";

const { Header, Sider, Content } = AntLayout;

export function Layout({ children }: { children: React.ReactNode }) {
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  return (
    <AntLayout style={{ minHeight: "100vh" }}>
      <Sider
        trigger={null}
        collapsible
        collapsed={collapsed}
        breakpoint="lg"
        onBreakpoint={(broken) => setMobileOpen(broken)}
        onCollapse={(collapsed) => setCollapsed(collapsed)}
        theme="dark"
        style={{
          height: "100vh",
          position: "fixed",
          left: 0,
          top: 0,
          zIndex: 100,
        }}
      >
        <div style={{ padding: 16, height: 48, display: "flex", alignItems: "center" }}>
          <span style={{ fontSize: 18, fontWeight: 600, color: "#f5b13d" }}>Movyx</span>
        </div>
        <Nav />
      </Sider>
      <AntLayout style={{ marginLeft: collapsed ? 80 : 256, transition: "margin-left 0.2s" }}>
        <Header
          style={{
            position: "fixed",
            top: 0,
            right: 0,
            left: collapsed ? 80 : 256,
            zIndex: 99,
            background: "#171412",
            borderBottom: "1px solid #2c2622",
            padding: "0 24px",
            height: 64,
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            transition: "left 0.2s",
          }}
        >
          <Button
            type="text"
            icon={<Icon name="menu" />}
            onClick={() => setMobileOpen(true)}
            style={{ display: collapsed ? "none" : "block" }}
            aria-label="Ouvrir le menu"
          />
        </Header>
        <Content
          style={{
            marginTop: 64,
            padding: 24,
            minHeight: "calc(100vh - 64px)",
            background: "#0d0b0a",
          }}
        >
          {children}
        </Content>
      </AntLayout>
      <Drawer
        title="Menu"
        placement="left"
        open={mobileOpen}
        onClose={() => setMobileOpen(false)}
        width={256}
      >
        <Nav />
      </Drawer>
    </AntLayout>
  );
}

Layout.Sider = Sider;
Layout.Content = Content;