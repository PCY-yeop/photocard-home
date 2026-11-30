import { Toaster } from './components/Feedback';
import { PublicHeader } from './components/Header';
import { Home } from './pages/Home';
import { SiteDetail } from './pages/SiteDetail';
import { SiteList } from './pages/SiteList';
import { StudioEdit } from './pages/studio/StudioEdit';
import { StudioList } from './pages/studio/StudioList';
import { useRoute } from './router';

export default function App() {
  const route = useRoute();
  let page: React.ReactNode;
  switch (route.name) {
    case 'home':
      page = <Home />;
      break;
    case 'list':
      page = <SiteList key={`${route.query}|${route.saleType}|${route.region}`} initial={route} />;
      break;
    case 'site':
      page = <SiteDetail key={route.id} id={route.id} />;
      break;
    case 'studio':
      page = <StudioList />;
      break;
    case 'studioNew':
      page = <StudioEdit key="new" />;
      break;
    case 'studioEdit':
      page = <StudioEdit key={route.id} id={route.id} />;
      break;
    default:
      page = (
        <div className="page">
          <PublicHeader showSns={false} />
          <div className="empty-state">
            <h1>페이지를 찾을 수 없습니다</h1>
            <a className="btn btn-primary" href="#/">홈으로</a>
          </div>
        </div>
      );
  }
  return (
    <div className="app-shell">
      {page}
      <Toaster />
    </div>
  );
}
