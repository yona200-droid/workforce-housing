import { useCallback, useEffect, useState } from 'react';
import Login from './screens/Login';
import CorporationDashboard from './screens/CorporationDashboard';
import AdminDashboard from './screens/AdminDashboard';
import BrokerOffer from './screens/BrokerOffer';
import { adminLogin, corpLogin, loadAdminWorkspace, loadCorpWorkspace } from './lib/api';
import type { AdminWorkspace, Corporation, Workspace } from './lib/types';

type Session =
  | { kind: 'corporation'; corp: Corporation; pin: string; workspace: Workspace }
  | { kind: 'admin'; pin: string; workspace: AdminWorkspace }
  | null;

function isBrokerPath(): boolean {
  return window.location.hash.startsWith('#/broker-offer/');
}

function brokerTokenFromPath(): string {
  const hash = window.location.hash;
  return hash.replace('#/broker-offer/', '').trim();
}

function App() {
  const [session, setSession] = useState<Session>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Broker link route: hash-based so it works on any static host without rewrites
  const [brokerToken, setBrokerToken] = useState<string | null>(
    isBrokerPath() ? brokerTokenFromPath() : null
  );

  useEffect(() => {
    const onHash = () => {
      setBrokerToken(isBrokerPath() ? brokerTokenFromPath() : null);
      window.scrollTo(0, 0);
    };
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  const handleCorpLogin = async (pin: string) => {
    setLoading(true);
    setError(null);
    try {
      const corp = await corpLogin(pin);
      if (!corp) {
        setError('קוד הגישה שגוי. נסו שוב.');
        return;
      }
      const ws = await loadCorpWorkspace(pin);
      if (!ws) {
        setError('טעינת הנתונים נכשלה. נסו שוב.');
        return;
      }
      setSession({ kind: 'corporation', corp, pin, workspace: ws });
    } catch (err) {
      console.error(err);
      setError('שגיאת תקשורת מול השרת. נסו שוב.');
    } finally {
      setLoading(false);
    }
  };

  const handleAdminLogin = async (pin: string) => {
    setLoading(true);
    setError(null);
    try {
      const ok = await adminLogin(pin);
      if (!ok) {
        setError('קוד הגישה שגוי. נסו שוב.');
        return;
      }
      const ws = await loadAdminWorkspace(pin);
      if (!ws) {
        setError('טעינת הנתונים נכשלה. נסו שוב.');
        return;
      }
      setSession({ kind: 'admin', pin, workspace: ws });
    } catch (err) {
      console.error(err);
      setError('שגיאת תקשורת מול השרת. נסו שוב.');
    } finally {
      setLoading(false);
    }
  };

  const refresh = useCallback(async () => {
    if (!session) return;
    setLoading(true);
    try {
      if (session.kind === 'corporation') {
        const ws = await loadCorpWorkspace(session.pin);
        if (ws) setSession({ ...session, workspace: ws });
      } else {
        const ws = await loadAdminWorkspace(session.pin);
        if (ws) setSession({ ...session, workspace: ws });
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  }, [session]);

  if (brokerToken !== null) {
    return <BrokerOffer token={brokerToken} />;
  }

  if (!session) {
    return (
      <Login
        onCorpLogin={handleCorpLogin}
        onAdminLogin={handleAdminLogin}
        loading={loading}
        error={error}
      />
    );
  }

  if (session.kind === 'corporation') {
    return (
      <CorporationDashboard
        corporation={session.corp}
        pin={session.pin}
        workspace={session.workspace}
        loading={loading}
        onRefresh={refresh}
        onLogout={() => setSession(null)}
      />
    );
  }

  return (
    <AdminDashboard
      workspace={session.workspace}
      loading={loading}
      onRefresh={refresh}
      onLogout={() => setSession(null)}
    />
  );
}

export default App;
