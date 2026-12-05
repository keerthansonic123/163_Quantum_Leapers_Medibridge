import { useEffect, useState } from 'react';
import { AuthSession, Language, MediBridgeState } from './types';
import { AddonStoreState } from './types/addons';
import { t } from './i18n/translations';
import { canAccessRoleRoute } from './utils/clinicalLogic';
import {
  loadAuthSession,
  loadLanguage,
  loadMediBridgeState,
  saveAuthSession,
  saveLanguage,
  saveMediBridgeState,
} from './utils/storage';
import {
  getUserLayoutMode,
  loadAddonState,
  saveAddonState,
  setUserLayoutMode,
} from './utils/addonStorage';
import { flushQueuedAlerts } from './services/messagingService';
import { Header } from './components/Header';
import { OfflineIndicator } from './components/OfflineIndicator';
import { LandingPage } from './components/LandingPage';
import { LoginChoiceScreen } from './components/LoginChoiceScreen';
import { AuthScreen } from './components/AuthScreen';
import { DoctorDashboard } from './components/DoctorDashboard';
import { PatientDashboard, PatientTab } from './components/PatientDashboard';
import { PortalShell } from './components/PortalShell';
import { AlertsMessagingPanel } from './components/AlertsMessagingPanel';
import { EmergencyDonorHub } from './emergencyDonors/components/EmergencyDonorHub';

function getCurrentPath(): string {
  if (typeof window === 'undefined') return '/';
  return window.location.pathname || '/';
}

function isDoctorPath(path: string): boolean {
  const clean = path.split('?')[0];
  return clean === '/doctor' || clean === '/doctor/alerts';
}

function isPatientPath(path: string): boolean {
  const clean = path.split('?')[0];
  return clean === '/patient' || clean === '/patient/alerts';
}

export default function App() {
  const [language, setLanguage] = useState<Language>(() => loadLanguage());
  const [state, setState] = useState<MediBridgeState>(() => loadMediBridgeState());
  const [addonState, setAddonState] = useState<AddonStoreState>(() => loadAddonState(state));
  const [session, setSession] = useState<AuthSession | null>(() => loadAuthSession());
  const [route, setRoute] = useState<string>(() => getCurrentPath());
  const [roleNotice, setRoleNotice] = useState('');
  const [requestedPatientTab, setRequestedPatientTab] = useState<PatientTab | null>(null);
  const [lastLoginRoute, setLastLoginRoute] = useState<string>('/login');

  useEffect(() => {
    saveLanguage(language);
  }, [language]);

  useEffect(() => {
    saveMediBridgeState(state);
  }, [state]);

  useEffect(() => {
    saveAddonState(addonState);
  }, [addonState]);

  useEffect(() => {
    if (typeof document !== 'undefined') {
      document.documentElement.classList.toggle('larger-text', Boolean(addonState.largerText));
    }
  }, [addonState.largerText]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const handleOnline = () => {
      setAddonState((prev) => flushQueuedAlerts(prev));
    };
    window.addEventListener('online', handleOnline);
    return () => window.removeEventListener('online', handleOnline);
  }, []);

  useEffect(() => {
    saveAuthSession(session);
  }, [session]);

  useEffect(() => {
    const onPopState = () => setRoute(getCurrentPath());
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const navigate = (path: string) => {
    setRoleNotice('');
    const cleanPath = path.split('?')[0] || '/';

    if (isDoctorPath(cleanPath) && !canAccessRoleRoute(session, 'doctor')) {
      if (session?.role === 'patient') {
        setRoleNotice(t(language, 'roleBlockedMsg'));
        window.history.pushState({}, '', '/patient');
        setRoute('/patient');
        return;
      }
      window.history.pushState({}, '', '/login/doctor');
      setRoute('/login/doctor');
      return;
    }

    if (isPatientPath(cleanPath) && !canAccessRoleRoute(session, 'patient')) {
      if (session?.role === 'doctor') {
        setRoleNotice(t(language, 'roleBlockedMsg'));
        window.history.pushState({}, '', '/doctor');
        setRoute('/doctor');
        return;
      }
      window.history.pushState({}, '', '/login/patient');
      setRoute('/login/patient');
      return;
    }

    window.history.pushState({}, '', path);
    setRoute(cleanPath);
  };

  // Enforce role separation on direct URL load as well
  useEffect(() => {
    if (isDoctorPath(route) && !canAccessRoleRoute(session, 'doctor')) {
      if (session?.role === 'patient') {
        setRoleNotice(t(language, 'roleBlockedMsg'));
        window.history.replaceState({}, '', '/patient');
        setRoute('/patient');
      } else {
        window.history.replaceState({}, '', '/login/doctor');
        setRoute('/login/doctor');
      }
    } else if (isPatientPath(route) && !canAccessRoleRoute(session, 'patient')) {
      if (session?.role === 'doctor') {
        setRoleNotice(t(language, 'roleBlockedMsg'));
        window.history.replaceState({}, '', '/doctor');
        setRoute('/doctor');
      } else {
        window.history.replaceState({}, '', '/login/patient');
        setRoute('/login/patient');
      }
    }
  }, [route, session, language]);

  const handleLoginSuccess = (newSession: AuthSession) => {
    setSession(newSession);
    setRoleNotice('');
    const dest = newSession.role === 'doctor' ? '/doctor' : '/patient';
    window.history.pushState({}, '', dest);
    setRoute(dest);
  };

  const handleSignOut = () => {
    setSession(null);
    setRoleNotice('');
    window.history.pushState({}, '', '/');
    setRoute('/');
  };

  const relevantAlertCount = session
    ? addonState.alertLogs.filter(
        (l) => !l.acknowledged && (l.recipientId === session.userId || l.status === 'Queued')
      ).length
    : 0;

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <Header
        language={language}
        onChangeLanguage={setLanguage}
        session={session}
        onNavigate={navigate}
        onSignOut={handleSignOut}
        showNavLinks={route !== '/' && route !== '/login'}
        largerText={addonState.largerText}
        onToggleLargerText={() =>
          setAddonState((prev) => ({ ...prev, largerText: !prev.largerText }))
        }
        layoutMode={session ? getUserLayoutMode(addonState, session.userId) : 'focus'}
        onChangeLayoutMode={(mode) =>
          session && setAddonState((prev) => setUserLayoutMode(prev, session.userId, mode))
        }
      />

      {roleNotice && (
        <div
          role="alert"
          className="mx-auto mt-4 max-w-7xl px-4 sm:px-6 lg:px-8"
        >
          <div className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-2.5 text-xs font-medium text-amber-900">
            {roleNotice}
          </div>
        </div>
      )}

      {route === '/login' && (
        <LoginChoiceScreen
          language={language}
          onBackHome={() => navigate('/')}
          onSelectDoctorPortal={() =>
            navigate(session?.role === 'doctor' ? '/doctor' : '/login/doctor')
          }
          onSelectPatientPortal={() =>
            navigate(session?.role === 'patient' ? '/patient' : '/login/patient')
          }
          onOpenEmergencyDonors={() => {
            setLastLoginRoute('/login');
            navigate('/emergency-donors');
          }}
        />
      )}

      {route === '/login/doctor' && (
        <AuthScreen
          role="doctor"
          language={language}
          doctors={state.doctors}
          patients={state.patients}
          onBackHome={() => navigate('/')}
          onLoginSuccess={handleLoginSuccess}
          onOpenEmergencyDonors={() => {
            setLastLoginRoute('/login/doctor');
            navigate('/emergency-donors');
          }}
        />
      )}

      {route === '/login/patient' && (
        <AuthScreen
          role="patient"
          language={language}
          doctors={state.doctors}
          patients={state.patients}
          onBackHome={() => navigate('/')}
          onLoginSuccess={handleLoginSuccess}
          onOpenEmergencyDonors={() => {
            setLastLoginRoute('/login/patient');
            navigate('/emergency-donors');
          }}
        />
      )}

      {route === '/emergency-donors' && (
        <EmergencyDonorHub
          language={language}
          backPath={lastLoginRoute}
          onNavigateBack={() => navigate(lastLoginRoute)}
        />
      )}

      {isDoctorPath(route) && session?.role === 'doctor' && (
        <PortalShell
          role="doctor"
          language={language}
          activeSection={route === '/doctor/alerts' ? 'alerts' : 'dashboard'}
          onSelectSection={(sec) => navigate(sec === 'alerts' ? '/doctor/alerts' : '/doctor')}
          alertCountBadge={relevantAlertCount}
        >
          {route === '/doctor/alerts' ? (
            <AlertsMessagingPanel
              role="doctor"
              userId={session.userId}
              language={language}
              state={state}
              addonState={addonState}
              onUpdateAddonState={setAddonState}
            />
          ) : (
            <DoctorDashboard
              language={language}
              doctorId={session.userId}
              state={state}
              onUpdateState={setState}
              addonState={addonState}
              onUpdateAddonState={setAddonState}
              onOpenMessageLog={() => navigate('/doctor/alerts')}
            />
          )}
        </PortalShell>
      )}

      {isPatientPath(route) && session?.role === 'patient' && (
        <PortalShell
          role="patient"
          language={language}
          activeSection={route === '/patient/alerts' ? 'alerts' : 'dashboard'}
          onSelectSection={(sec) => {
            setRequestedPatientTab(null);
            navigate(sec === 'alerts' ? '/patient/alerts' : '/patient');
          }}
          alertCountBadge={relevantAlertCount}
        >
          {route === '/patient/alerts' ? (
            <AlertsMessagingPanel
              role="patient"
              userId={session.userId}
              language={language}
              state={state}
              addonState={addonState}
              onUpdateAddonState={setAddonState}
              onOneTapRebook={() => {
                setRequestedPatientTab('visits');
                navigate('/patient');
              }}
            />
          ) : (
            <PatientDashboard
              language={language}
              patientId={session.userId}
              state={state}
              onUpdateState={setState}
              addonState={addonState}
              onUpdateAddonState={setAddonState}
              requestedTab={requestedPatientTab}
            />
          )}
        </PortalShell>
      )}

      {route === '/' && (
        <LandingPage
          language={language}
          chw={state.villageHealthWorker}
          onGoToLogin={() => navigate('/login')}
        />
      )}

      <OfflineIndicator language={language} />
    </div>
  );
}
