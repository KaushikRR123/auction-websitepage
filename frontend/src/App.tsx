import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { HomePage } from './pages/HomePage';
import { CreateAuctionPage } from './pages/CreateAuctionPage';
import { JoinAuctionPage } from './pages/JoinAuctionPage';
import { HostDashboardPage } from './pages/HostDashboardPage';
import { LiveAuctionPage } from './pages/LiveAuctionPage';
import { PlayersPage } from './pages/PlayersPage';
import { BiddingHistoryPage } from './pages/BiddingHistoryPage';
import { RankingsPage } from './pages/RankingsPage';
import { TeamStatsPage } from './pages/TeamStatsPage';
import { FinalResultsPage } from './pages/FinalResultsPage';

export function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<HomePage />} />
        <Route path="/create" element={<CreateAuctionPage />} />
        <Route path="/join" element={<JoinAuctionPage />} />
        <Route path="/auction/:roomId" element={<LiveAuctionPage />} />
        <Route path="/auction/:roomId/host" element={<HostDashboardPage />} />
        <Route path="/auction/:roomId/players" element={<PlayersPage />} />
        <Route path="/auction/:roomId/history" element={<BiddingHistoryPage />} />
        <Route path="/auction/:roomId/rankings/highest" element={<RankingsPage mode="highest" />} />
        <Route path="/auction/:roomId/rankings/lowest" element={<RankingsPage mode="lowest" />} />
        <Route path="/auction/:roomId/stats" element={<TeamStatsPage />} />
        <Route path="/auction/:roomId/results" element={<FinalResultsPage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  );
}

export default App;
