import { useEffect } from "react";
import { Route, Routes } from "react-router";
import { ConfigProvider } from "antd";
import frFR from "antd/locale/fr_FR";
import "dayjs/locale/fr";
import dayjs from "dayjs";
import { startReminderLoop } from "./nights/reminders";
import { loadPlugins } from "./plugins/loader";
import { Layout } from "./components/Layout";
import { HomePage } from "./pages/HomePage";
import { SearchPage } from "./pages/SearchPage";
import { BrowsePage } from "./pages/BrowsePage";
import { TitlePage } from "./pages/TitlePage";
import { WatchlistPage } from "./pages/WatchlistPage";
import { NightsPage } from "./pages/NightsPage";
import { NightDetailPage } from "./pages/NightDetailPage";
import { FootballPage } from "./pages/FootballPage";
import { HistoryPage } from "./pages/HistoryPage";
import { DownloadsPage } from "./pages/DownloadsPage";
import { theme } from "./theme";

dayjs.locale("fr");

export default function App() {
  useEffect(() => {
    startReminderLoop();
    loadPlugins();
  }, []);

  return (
    <ConfigProvider theme={theme} locale={frFR}>
      <Layout>
        <Routes>
          <Route path="/" element={<HomePage />} />
          <Route path="/browse" element={<BrowsePage />} />
          <Route path="/search" element={<SearchPage />} />
          <Route path="/title/:source/:kind/:id" element={<TitlePage />} />
          <Route path="/watchlist" element={<WatchlistPage />} />
          <Route path="/history" element={<HistoryPage />} />
          <Route path="/nights" element={<NightsPage />} />
          <Route path="/nights/:id" element={<NightDetailPage />} />
          <Route path="/football" element={<FootballPage />} />
          <Route path="/downloads" element={<DownloadsPage />} />
        </Routes>
      </Layout>
    </ConfigProvider>
  );
}