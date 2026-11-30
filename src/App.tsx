import { lazy, Suspense, useEffect } from 'react';
import { Toaster } from './components/Feedback';
import { TopBar } from './components/Header';
import { backend } from './data';
import { Home } from './pages/Home';
import { RequestForm } from './pages/RequestForm';
import { SiteDetail } from './pages/SiteDetail';
import { registerStudioWorker, setStudioHead } from './lib/pwa';
import { useRoute } from './router';

const AdminApp = lazy(() => import('./pages/admin/AdminApp'));

export default function App() {
  const route = useRoute();
  const isAdmin = route.name.startsWith('admin');

  useEffect(() => {
    document.title = isAdmin ? '내집쇼츠 Studio' : '내집쇼츠 · 분양 현장을 한눈에';
    // Studio PWA: manifest + service worker only on /admin pages, never on customer pages.
    setStudioHead(isAdmin);
    if (isAdmin) registerStudioWorker();
  }, [isAdmin]);

  let page: React.ReactNode;
  if (isAdmin) {
    page = (
      <Suspense fallback={<p className="empty">불러오는 중…</p>}>
        <AdminApp route={route} />
      </Suspense>
    );
  } else if (route.name === 'home') page = <Home />;
  else if (route.name === 'site') page = <SiteDetail key={route.id} id={route.id} initialTypeId={route.typeId} />;
  else if (route.name === 'request') page = <RequestForm key={`${route.id}-${route.kind}`} siteId={route.id} kind={route.kind} initialTypeId={route.typeId} />;
  else
    page = (
      <div className="page">
        <TopBar />
        <div className="empty-state">
          <h1>페이지를 찾을 수 없어요</h1>
          <a className="btn btn-navy" href="/">
            홈으로
          </a>
        </div>
      </div>
    );

  return (
    // PC widths: home and admin use the wide layout, detail/forms stay a readable narrow column.
    <div className="app-shell" data-layout={isAdmin || route.name === 'home' ? 'wide' : 'narrow'}>
      {backend.mode === 'demo' && !isAdmin && <div className="demo-ribbon">데모 데이터 · 개발용 화면</div>}
      {page}
      <Toaster />
    </div>
  );
}
