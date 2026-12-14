import { Eye, EyeOff, LibraryBig } from "lucide-react";
import { useState, type FormEvent } from "react";
import { api, errorText } from "../services/api";
import type { Profile } from "../types/profile";
import { ErrorNotice } from "../shared/ui/index";

export function LoginPage({ enter, initialError }: { enter: (profile: Profile) => void; initialError: string }) {
  const [visible, setVisible] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(initialError);

  async function login(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setBusy(true);
    setError("");
    try {
      enter(await api<Profile>("/session", "POST", { username: form.get("username"), password: form.get("password") }));
    } catch (failure) {
      setError(errorText(failure));
    } finally {
      setBusy(false);
    }
  }

  return <main className="login-layout">
    <section className="login-cover"><div className="cover-content">
      <div className="cover-symbol"><LibraryBig size={49} strokeWidth={1.25} /></div>
      <h1>Kho tài liệu<br />học phần</h1>
      <p>Tìm, xem và chia sẻ tài liệu theo lớp học phần.</p>
    </div><div aria-hidden="true" className="cover-rules"><i /><i /><i /><i /></div></section>
    <section className="login-form"><form onSubmit={login}>
      <h2>Đăng nhập</h2><ErrorNotice message={error} />
      <label>Tên đăng nhập<input name="username" required maxLength={50} autoComplete="username" /></label>
      <div className="grid gap-1.5"><label htmlFor="password">Mật khẩu</label><span className="password-field">
        <input id="password" name="password" type={visible ? "text" : "password"} required maxLength={256} autoComplete="current-password" />
        <button className="icon-button" type="button" aria-label={visible ? "Ẩn mật khẩu" : "Hiện mật khẩu"} onClick={() => setVisible(!visible)}>{visible ? <EyeOff size={19} /> : <Eye size={19} />}</button>
      </span></div>
      <button className="primary" disabled={busy} type="submit">{busy ? "Đang đăng nhập…" : "Đăng nhập"}</button>
    </form></section>
  </main>;
}
