import { StrictMode, useCallback, useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import "@fontsource/be-vietnam-pro/400.css";
import "@fontsource/be-vietnam-pro/500.css";
import "@fontsource/be-vietnam-pro/600.css";
import "@fontsource/be-vietnam-pro/700.css";
import "@fontsource/newsreader/500.css";
import "./style.css";
import { ApiError, api, errorText, type Profile } from "./shared/api";
import { LoginPage } from "./pages/login-page";
import { RoleWorkspace } from "./pages/role-workspace";

function App() {
  const [profile, setProfile] = useState<Profile | null | undefined>();
  const [error, setError] = useState("");
  const exit = useCallback(() => setProfile(null), []);
  useEffect(() => {
    let active = true;
    api<Profile>("/session").then(
      (loggedIn) => {
        if (active) setProfile(loggedIn);
      },
      (failure) => {
        if (!active) return;
        if (!(failure instanceof ApiError && failure.status === 401))
          setError(errorText(failure));
        setProfile(null);
      },
    );
    return () => {
      active = false;
    };
  }, []);

  if (profile === undefined)
    return (
      <main className="app-loading" role="status">
        Đang mở kho tài liệu…
      </main>
    );
  if (!profile) return <LoginPage enter={setProfile} initialError={error} />;
  return <RoleWorkspace profile={profile} exit={exit} />;
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
