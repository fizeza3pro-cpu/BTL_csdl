import { Eye, EyeOff, LibraryBig } from "lucide-react";
import {
  StrictMode,
  useCallback,
  useEffect,
  useState,
  type FormEvent,
} from "react";
import { createRoot } from "react-dom/client";
import "@fontsource/be-vietnam-pro/400.css";
import "@fontsource/be-vietnam-pro/500.css";
import "@fontsource/be-vietnam-pro/600.css";
import "@fontsource/be-vietnam-pro/700.css";
import "@fontsource/newsreader/500.css";
import "./style.css";
import { ApiError, api, errorText, type Profile } from "./shared/api";
import { Workspace } from "./teacher/workspace";
import { StudentWorkspace } from "./student/student-workspace";
import { ManagementWorkspace } from "./admin/management";
import { Brand, ErrorNotice } from "./shared/ui";

function Login({
  enter,
  initialError,
}: {
  enter: (profile: Profile) => void;
  initialError: string;
}) {
  const [visible, setVisible] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(initialError);

  async function login(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setBusy(true);
    setError("");
    try {
      enter(
        await api<Profile>("/session", "POST", {
          username: form.get("username"),
          password: form.get("password"),
        }),
      );
    } catch (failure) {
      setError(errorText(failure));
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="login-layout">
      <section className="login-cover">
        <div className="cover-content">
          <div className="cover-symbol">
            <LibraryBig size={49} strokeWidth={1.25} />
          </div>
          <h1>
            Kho tài liệu
            <br />
            học phần
          </h1>
          <p>Tìm, xem và chia sẻ tài liệu theo lớp học phần.</p>
        </div>
        <div aria-hidden="true" className="cover-rules">
          <i />
          <i />
          <i />
          <i />
        </div>
      </section>
      <section className="login-form">
        <form onSubmit={login}>
          <h2>Đăng nhập</h2>

          <ErrorNotice message={error} />
          <label>
            Tên đăng nhập
            <input
              name="username"
              required
              maxLength={50}
              autoComplete="username"
            />
          </label>
          <div className="grid gap-1.5">
            <label htmlFor="password">Mật khẩu</label>
            <span className="password-field">
              <input
                id="password"
                name="password"
                type={visible ? "text" : "password"}
                required
                maxLength={256}
                autoComplete="current-password"
              />
              <button
                className="icon-button"
                type="button"
                aria-label={visible ? "Ẩn mật khẩu" : "Hiện mật khẩu"}
                onClick={() => setVisible(!visible)}
              >
                {visible ? <EyeOff size={19} /> : <Eye size={19} />}
              </button>
            </span>
          </div>
          <button className="primary" disabled={busy} type="submit">
            {busy ? "Đang đăng nhập…" : "Đăng nhập"}
          </button>
        </form>
      </section>
    </main>
  );
}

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
  if (!profile) return <Login enter={setProfile} initialError={error} />;
  if (profile.Role === "training" || profile.Role === "admin")
    return <ManagementWorkspace profile={profile} exit={exit} />;
  return profile.Role === "student" ? (
    <StudentWorkspace profile={profile} exit={exit} />
  ) : (
    <Workspace profile={profile} exit={exit} />
  );
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
