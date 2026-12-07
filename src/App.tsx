import { Layout } from './components/Layout';
import { CampusChargeProvider, useCampusCharge } from './context/CampusChargeContext';
import { AdminDashboard } from './pages/AdminDashboard';
import { AllocationEnginePage } from './pages/AllocationEnginePage';
import { InfrastructurePlannerPage } from './pages/InfrastructurePlannerPage';
import { LandingPage } from './pages/LandingPage';
import { StudentDashboard } from './pages/StudentDashboard';
import { SustainabilityPage } from './pages/SustainabilityPage';

function PageRouter() {
  const { currentPage } = useCampusCharge();

  switch (currentPage) {
    case 'landing':
      return <LandingPage />;
    case 'student':
      return <StudentDashboard />;
    case 'admin':
      return <AdminDashboard />;
    case 'planner':
      return <InfrastructurePlannerPage />;
    case 'allocation':
      return <AllocationEnginePage />;
    case 'sustainability':
      return <SustainabilityPage />;
    default:
      return <LandingPage />;
  }
}

export function App() {
  return (
    <CampusChargeProvider>
      <Layout>
        <PageRouter />
      </Layout>
    </CampusChargeProvider>
  );
}

export default App;
