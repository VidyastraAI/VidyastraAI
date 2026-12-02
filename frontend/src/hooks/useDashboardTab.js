import { useLocation, useNavigate } from 'react-router-dom';

export default function useDashboardTab(base, tabs) {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const segment = pathname.slice(base.length).replace(/^\/|\/$/g, '');
  const tab = tabs.includes(segment) ? segment : 'dashboard';
  return [tab, next => navigate(next === 'dashboard' ? base : base + '/' + next)];
}
