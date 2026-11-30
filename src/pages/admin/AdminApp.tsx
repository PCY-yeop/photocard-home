// Lazy-loaded admin bundle (/admin/*). Kept out of the public bundle.
import { useEffect, useState } from 'react';
import { DESKTOP_QUERY, useMediaQuery } from '../../lib/useMediaQuery';
import { navigate, type Route } from '../../router';
import { AdminGate, AdminHeader } from './AdminLayout';
import { AdminRequest, AdminRequests } from './AdminRequests';
import { AdminSiteEdit } from './AdminSiteEdit';
import { AdminSites } from './AdminSites';

export default function AdminApp({ route }: { route: Route }) {
  const desktop = useMediaQuery(DESKTOP_QUERY);
  const sitesRoute = route.name === 'adminSites' || route.name === 'adminSiteNew' || route.name === 'adminSiteEdit';
  let page: React.ReactNode = null;
  if (desktop && sitesRoute) page = <SitesWorkspace route={route} />;
  else if (route.name === 'adminSites') page = <AdminSites />;
  else if (route.name === 'adminSiteNew') page = <AdminSiteEdit key="new" />;
  else if (route.name === 'adminSiteEdit') page = <AdminSiteEdit key={route.id} id={route.id} />;
  else if (route.name === 'adminRequests') page = <AdminRequests />;
  else if (route.name === 'adminRequestNew') page = <RedirectToInbox />; // 직접 추가 removed: never show the form
  else if (route.name === 'adminRequest') page = <AdminRequest key={route.id} id={route.id} />;
  return <AdminGate>{page}</AdminGate>;
}

/** /admin/requests/new no longer opens a form (직접 추가 was removed); send it to the inbox. */
function RedirectToInbox() {
  useEffect(() => navigate('/admin/requests', { replace: true }), []);
  return null;
}

/** PC: site list on the left, editor on the right, both on one screen. */
function SitesWorkspace({ route }: { route: Route }) {
  const [version, setVersion] = useState(0);
  const selectedId = route.name === 'adminSiteEdit' ? route.id : route.name === 'adminSiteNew' ? 'new' : undefined;
  const saved = (siteId: string) => {
    setVersion((v) => v + 1); // refresh the list and reload the editor from the database
    if (route.name === 'adminSiteNew') navigate(`/admin/sites/${siteId}`, { replace: true });
  };
  return (
    <div className="page admin">
      <AdminHeader active="sites" />
      <div className="admin-split">
        <aside className="admin-split-list">
          <AdminSites embedded selectedId={selectedId} reloadToken={version} />
        </aside>
        <section className="admin-split-main">
          {route.name === 'adminSiteNew' ? (
            <AdminSiteEdit key={`new-${version}`} embedded onSaved={saved} />
          ) : route.name === 'adminSiteEdit' ? (
            <AdminSiteEdit key={`${route.id}-${version}`} id={route.id} embedded onSaved={saved} />
          ) : (
            <div className="empty-state split-empty">
              <h1>현장을 선택하세요</h1>
              <p>왼쪽 목록에서 현장의 '수정'을 누르면 여기에서 바로 편집할 수 있어요.</p>
              <a className="btn btn-navy" href="/admin/sites/new">
                현장 추가
              </a>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
