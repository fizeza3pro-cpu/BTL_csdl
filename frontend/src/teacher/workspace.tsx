import { LogOut, Trash2, UserRound } from "lucide-react";
import { useEffect, useState } from "react";
import {
  api,
  errorText,
  type Profile,
  type TeacherProfile,
} from "../shared/api";
import {
  LibraryView,
  type LibraryPage,
  type LibraryScope,
} from "../shared/library/library-view";
import { Brand, ErrorNotice } from "../shared/ui/index";
import { useRemote } from "../shared/remote";
import { ChatWorkspace } from "../shared/student-chat";
import "../shared/library/library.css";
import { Thongkepage } from "./pages/statistics-page";
import { TeacherNavigation } from "./navigation";
import { IndexingNotice } from "../shared/library/indexing-notice";

type Page = LibraryPage | "profile" | "chat" | "statistics";

function TeacherDetails({
  teacher,
  initials,
}: {
  teacher: TeacherProfile;
  initials: string;
}) {
  const fields = [
    ["Tên đăng nhập", teacher.Username],
    ["Mã giảng viên", teacher.MaGV],
    ["Bộ môn", teacher.TenBoMon, teacher.MaBoMon],
    ["Khoa", teacher.TenKhoa, teacher.MaKhoa],
    ["Chức danh", teacher.ChucDanh],
    ["Học hàm", teacher.HocHam],
    ["Học vị", teacher.HocVi],
  ];
  return (
    <section
      className="collection teacher-profile"
      aria-label="Thông tin giảng viên"
    >
      <div className="teacher-profile-head">
        <span className="avatar" aria-hidden="true">
          {initials}
        </span>
        <h2>{teacher.HoTen}</h2>
      </div>
      <dl className="teacher-profile-fields">
        {fields.map(([label, value, code]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>
              {value || "Chưa cập nhật"}
              {code && <small>{code}</small>}
            </dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

export function Workspace({
  profile,
  exit,
}: {
  profile: Profile;
  exit: () => void;
}) {
  const [page, setPage] = useState<Page>("dashboard");
  const [scope, setScope] = useState<LibraryScope>("department");
  const [accountOpen, setAccountOpen] = useState(false);
  const [actionError, setActionError] = useState("");
  const initials = profile.HoTen.trim()
    .split(/\s+/)
    .slice(-2)
    .map((name) => name[0])
    .join("");
  const teacher = useRemote<TeacherProfile>("/profile");
  useEffect(() => {
    if (teacher.unauthorized) exit();
  }, [exit, teacher.unauthorized]);

  function navigate(next: Page) {
    setPage(next);
    setAccountOpen(false);
    setActionError("");
  }

  async function logout() {
    setActionError("");
    try {
      await api("/session", "DELETE");
      exit();
    } catch (error) {
      setActionError(errorText(error));
    }
  }

  return (
    <div className="library-frame">
      <LibraryView
        profile={profile}
        exit={exit}
        page={page === "profile" || page === "chat" || page === "statistics" ? "library" : page}
        onPageChange={(next) => navigate(next)}
        scope={scope}
        onScopeChange={(next) => { setScope(next); navigate("library"); }}
        sidebarNavigation={<TeacherNavigation
          page={page}
          scope={scope}
          onNavigate={navigate}
          onScopeChange={(next) => { setScope(next); navigate("library"); }}
          onStatistics={() => navigate("statistics")}
        />}
        sidebarHeader={
          <button
            type="button"
            className="sidebar-brand-button"
            aria-label="Về kho tài liệu"
            onClick={() => navigate("library")}
          >
            <Brand />
          </button>
        }
        sidebarFooter={
          <div
            className="sidebar-account-area"
            onKeyDown={(event) => {
              if (event.key === "Escape") setAccountOpen(false);
            }}
          >
            <IndexingNotice />
            <button
              type="button"
              className="avatar"
              aria-label="Tài khoản giảng viên"
              aria-expanded={accountOpen}
              title={profile.HoTen}
              onClick={() => setAccountOpen((open) => !open)}
            >
              {initials || "GV"}
            </button>
            {accountOpen && (
              <div className="account-menu">
                <strong>{profile.HoTen}</strong>
                <button type="button" onClick={() => navigate("profile")}>
                  <UserRound size={17} /> Hồ sơ giảng viên
                </button>
                <button type="button" onClick={() => navigate("trash")}>
                  <Trash2 size={17} /> Thùng rác
                </button>
                <button type="button" onClick={logout}>
                  <LogOut size={17} /> Đăng xuất
                </button>
              </div>
            )}
          </div>
        }
        customPage={
          page === "chat" ? (
            <ChatWorkspace />
          ) : page === "profile" ? (
            <main className="library-content library-aux">
              <button
                className="breadcrumb-link"
                onClick={() => navigate("library")}
              >
                Kho tài liệu
              </button>
              <h1>Hồ sơ giảng viên</h1>
              <ErrorNotice message={actionError || teacher.error} />
              {teacher.loading && (
                <p role="status">Đang tải hồ sơ giảng viên…</p>
              )}
              {teacher.data && (
                <TeacherDetails teacher={teacher.data} initials={initials} />
              )}
            </main>
          ) : page === "statistics" ? (
            <Thongkepage />
          ) : undefined
        }
      />
    </div>
  );
}
