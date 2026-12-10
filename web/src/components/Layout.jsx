import { Outlet } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext';

export default function Layout() {
  const { user, logout } = useAuth();

  return (
    <div className="shell">
      <header className="topbar">
        <strong className="brand">BOMTrace</strong>
        <div className="user">
          <span>{user.email}</span>
          <span className={`badge badge-${user.role.toLowerCase()}`}>{user.role}</span>
          <button type="button" className="link" onClick={logout}>
            Log out
          </button>
        </div>
      </header>
      <main className="content">
        <Outlet />
      </main>
    </div>
  );
}