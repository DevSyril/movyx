import { useEffect } from "react";
import { Route, Routes } from "react-router";
import { ConfigProvider } from "antd";
import { startReminderLoop } from "./nights/reminders";
import { Layout } from "./components/Layout";
import { HomePage } from "./pages/HomePage";
import { SearchPage } from "./pages/SearchPage";
import { TitlePage } from "./pages/TitlePage";
import { WatchlistPage } from "./pages/WatchlistPage";
import { NightsPage } from "./pages/NightsPage";
import { NightDetailPage } from "./pages/NightDetailPage";
import { FootballPage } from "./pages/FootballPage";
import { SettingsPage } from "./pages/SettingsPage";
import { DownloadsPage } from "./pages/DownloadsPage";
import { theme } from "./theme";

export default function App() {
  useEffect(() => startReminderLoop(), []);

  return (
    <ConfigProvider theme={theme}>
      <Layout>
        <Routes>
          <Route path="/" element={<HomePage />} />
          <Route path="/search" element={<SearchPage />} />
          <Route path="/title/:source/:kind/:id" element={<TitlePage />} />
          <Route path="/watchlist" element={<WatchlistPage />} />
          <Route path="/nights" element={<NightsPage />} />
          <Route path="/nights/:id" element={<NightDetailPage />} />
          <Route path="/football" element={<FootballPage />} />
          <Route path="/downloads" element={<DownloadsPage />} />
          <Route path="/settings" element={<SettingsPage />} />
        </Routes>
      </Layout>
    </ConfigProvider>
  );
}