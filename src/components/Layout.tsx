import { Layout as AntLayout, Drawer, Button } from "antd";
import { useState } from "react";
import { Nav } from "./Nav";
import { Icon } from "./Icon";
import { Brand } from "./Brand";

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
          background: "var(--bg-raised)",
          borderRight: "1px solid var(--line)",
        }}
      >
        <div style={{ padding: 16, height: 48, display: "flex", alignItems: "center" }}>
          <Brand />
        </div>
        <Nav />
      </Sider>
      <AntLayout>
        <Header
          style={{
            background: "var(--bg-raised)",
            borderBottom: "1px solid var(--line)",
            padding: "0 24px",
            height: 64,
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            position: "sticky",
            top: 0,
            zIndex: 10,
          }}
        >
          <Button
            type="text"
            icon={<Icon name="menu" />}
            onClick={() => setMobileOpen(true)}
            style={{ display: mobileOpen ? "none" : "block" }}
            aria-label="Ouvrir le menu"
          />
        </Header>
        <Content
          style={{
            marginTop: 0,
            padding: 24,
            minHeight: "calc(100vh - 64px)",
            background: "var(--bg)",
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
