import {
  Archive,
  ChevronDown,
  ChevronRight,
  FileText,
  Folder,
  LayoutDashboard,
  MessageCircle,
  Plus,
  Search,
  Trash2,
} from "lucide-react";
import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import {
  api,
  date,
  errorText,
  kinds,
  type AdminDashboardSummary,
  type Course,
  type MaterialSummary,
  type Profile,
  type Topic,
  type TrashItem,
} from "./api";
import { CreateMaterial } from "./create-material";
import { Dashboard } from "./dashboard";
import { MaterialPage } from "./material";
import { useRemote } from "./remote";
import { Dialog, ErrorNotice } from "./ui";

export type LibraryPage = "dashboard" | "library" | "trash";
export type LibraryScope = "department" | "mine";

export type LibraryViewProps = {
  profile: Profile;
  exit: () => void;
  page?: LibraryPage;
  initialPage?: LibraryPage;
  onPageChange?: (page: LibraryPage) => void;
  scope?: LibraryScope;
  initialScope?: LibraryScope;
  onScopeChange?: (scope: LibraryScope) => void;
  course?: string | null;
  onCourseChange?: (course: string | null) => void;
  revision?: number;
  onRevisionChange?: (revision: number) => void;
  hideSidebar?: boolean;
  sidebarHeader?: ReactNode;
  sidebarFooter?: ReactNode;
  chatActive?: boolean;
  onChatClick?: () => void;
  onUnauthorized?: () => void;
  departmentLabel?: string;
  adminSummary?: AdminDashboardSummary | null;
  customPage?: ReactNode;
};

export function LibraryView({
  profile,
  exit,
  page: pageProp,
  initialPage = "library",
  onPageChange,
  scope: scopeProp,
  initialScope = "department",
  onScopeChange,
  course: courseProp,
  onCourseChange,
  revision: externalRevision,
  onRevisionChange,
  hideSidebar = false,
  sidebarHeader,
  sidebarFooter,
  chatActive = false,
  onChatClick,
  onUnauthorized,
  departmentLabel = "Kho bộ môn",
  adminSummary,
  customPage,
}: LibraryViewProps) {
  const [internalPage, setInternalPage] = useState<LibraryPage>(initialPage);
  const [internalScope, setInternalScope] =
    useState<LibraryScope>(initialScope);
  const [internalCourse, setInternalCourse] = useState<string | null>(null);
  const [topic, setTopic] = useState("");
  const [query, setQuery] = useState("");
  const [kind, setKind] = useState("");
  const [internalRevision, setInternalRevision] = useState(0);
  const [selection, setSelection] = useState<string | null>(null);
  const [lastOpened, setLastOpened] = useState<string | null>(null);
  const [notice, setNotice] = useState("");
  const [actionError, setActionError] = useState("");
  const [restoring, setRestoring] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<MaterialSummary | null>(
    null,
  );
  const [purgeTarget, setPurgeTarget] = useState<TrashItem | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [deleteError, setDeleteError] = useState("");
  const [deferred, setDeferred] = useState("");
  const isAdmin = profile.Role === "admin" || profile.Role === "training";
  const scroll = useRef(0);
  const restoreScroll = useRef(false);

  const page = pageProp ?? internalPage;
  const scope = scopeProp ?? internalScope;
  const courseChoice = courseProp !== undefined ? courseProp : internalCourse;
  const revision = (externalRevision ?? 0) + internalRevision;
  const hasCustomPage = Boolean(customPage);

  useEffect(() => {
    const timer = window.setTimeout(() => setDeferred(query.trim()), 220);
    return () => window.clearTimeout(timer);
  }, [query]);

  useEffect(() => {
    setSelection(null);
    setActionError("");
    setNotice("");
  }, [page, hasCustomPage]);

  const initials = profile.HoTen.trim()
    .split(/\s+/)
    .slice(-2)
    .map((name) => name[0])
    .join("");
  const courses = useRemote<Course[]>(
    scope === "department" ? "/courses/for-creation" : "/courses",
    revision,
  );
  const course = courseChoice ?? courses.data?.[0]?.MaHocPhan ?? "";
  const courseInfo = courses.data?.find((item) => item.MaHocPhan === course);
  const topics = useRemote<Topic[]>(
    course ? "/courses/" + course + "/topics" : null,
    revision,
  );
  const topicInfo = topics.data?.find((item) => item.MaChuDe === topic);

  const params = new URLSearchParams({ scope });
  if (course) params.set("course", course);
  if (topic) params.set("topic", topic);
  if (kind) params.set("kind", kind);
  if (deferred) params.set("q", deferred);

  const library = useRemote<MaterialSummary[]>(
    !hasCustomPage && page === "library" && !courses.loading
      ? "/materials?" + params
      : null,
    revision,
  );
  const trash = useRemote<TrashItem[]>(
    !hasCustomPage && page === "trash" ? "/trash" : null,
    revision,
  );

  const expired =
    courses.unauthorized ||
    topics.unauthorized ||
    library.unauthorized ||
    trash.unauthorized;
  useEffect(() => {
    if (expired) (onUnauthorized ?? exit)();
  }, [exit, expired, onUnauthorized]);

  useLayoutEffect(() => {
    window.scrollTo(
      0,
      !selection && restoreScroll.current ? scroll.current : 0,
    );
    restoreScroll.current = false;
  }, [selection, page, hasCustomPage]);

  function open(id: string) {
    scroll.current = window.scrollY;
    if (id !== "new") setLastOpened(id);
    setSelection(id);
  }

  function back() {
    restoreScroll.current = true;
    setSelection(null);
  }

  function refresh(message: string) {
    setInternalRevision((value) => {
      const next = value + 1;
      onRevisionChange?.((externalRevision ?? 0) + next);
      return next;
    });
    setNotice(message);
  }

  function navigate(next: LibraryPage) {
    if (pageProp === undefined) setInternalPage(next);
    onPageChange?.(next);
    setSelection(null);
    setActionError("");
    setNotice("");
  }

  function setCourseValue(next: string | null) {
    if (courseProp === undefined) setInternalCourse(next);
    onCourseChange?.(next);
  }

  function chooseScope(next: LibraryScope) {
    if (scope !== next) {
      if (scopeProp === undefined) setInternalScope(next);
      onScopeChange?.(next);
      setCourseValue(null);
      setTopic("");
    }
    navigate("library");
    if (course || topic) window.scrollTo(0, 0);
  }

  async function restore(item: TrashItem) {
    setRestoring(true);
    setActionError("");
    const suffix = item.DoiTuong === "TEP" ? "/files/" + item.TepTaiLieuID : "";
    try {
      await api("/materials/" + item.TaiLieuID + suffix + "/restore", "POST");
      refresh(
        "Đã khôi phục " +
          (item.DoiTuong === "BO" ? "bộ tài liệu." : "mục tệp."),
      );
    } catch (error) {
      setActionError(errorText(error));
    } finally {
      setRestoring(false);
    }
  }

  async function confirmDeleteMaterial(permanent: boolean) {
    if (!deleteTarget || deleteBusy) return;
    setDeleteBusy(true);
    setDeleteError("");
    try {
      await api(
        "/materials/" +
          deleteTarget.TaiLieuID +
          (permanent ? "/permanent" : ""),
        "DELETE",
      );
      setDeleteTarget(null);
      refresh(
        permanent
          ? "Đã xóa vĩnh viễn bộ tài liệu."
          : "Đã chuyển bộ vào thùng rác.",
      );
    } catch (error) {
      setDeleteError(errorText(error));
    } finally {
      setDeleteBusy(false);
    }
  }

  async function confirmPurgeTrash() {
    if (!purgeTarget || deleteBusy) return;
    setDeleteBusy(true);
    setDeleteError("");
    const suffix =
      purgeTarget.DoiTuong === "TEP"
        ? "/files/" + purgeTarget.TepTaiLieuID
        : "";
    try {
      await api(
        "/materials/" + purgeTarget.TaiLieuID + suffix + "/permanent",
        "DELETE",
      );
      setPurgeTarget(null);
      refresh("Đã xóa vĩnh viễn khỏi hệ thống.");
    } catch (error) {
      setDeleteError(errorText(error));
    } finally {
      setDeleteBusy(false);
    }
  }

  const region = (
    <div
      key={`${hasCustomPage ? "custom" : page}-${scope}-${course ?? ""}`}
      className="library-region page-transition"
    >
      <div hidden={hasCustomPage || page !== "dashboard" || !!selection}>
        <Dashboard
          revision={revision}
          open={open}
          visible={!hasCustomPage && page === "dashboard" && !selection}
          adminSummary={adminSummary}
          onUnauthorized={onUnauthorized ?? exit}
        />
      </div>
      {!hasCustomPage &&
        (selection === "new" ? (
          <CreateMaterial
            initials={initials}
            initialCourse={course}
            initialTopic={topic}
            cancel={back}
            saved={(id, shared) => {
              refresh(
                shared
                  ? "Đã lưu và chia sẻ bộ tài liệu."
                  : "Đã lưu bộ tài liệu vào kho.",
              );
              setLastOpened(id);
              setSelection(id);
            }}
          />
        ) : selection ? (
          <MaterialPage
            key={selection}
            id={selection}
            scopeLabel={
              page === "dashboard"
                ? "Dashboard"
                : scope === "mine"
                  ? "Tài liệu tôi tạo"
                  : departmentLabel
            }
            close={back}
            changed={refresh}
            canHardDelete={isAdmin}
          />
        ) : null)}
      <div hidden={hasCustomPage || page !== "library" || !!selection}>
        <main className="library-content">
          <div className="library-page-head">
            <h1>
              {courseInfo?.TenHocPhan ??
                (scope === "mine" ? "Tài liệu tôi tạo" : departmentLabel)}
            </h1>
            <button
              className="primary"
              type="button"
              onClick={() => open("new")}
            >
              <Plus size={17} /> Tạo tài liệu mới
            </button>
          </div>
          <ErrorNotice
            message={
              actionError || courses.error || topics.error || library.error
            }
          />
          <p className="notice" role="status">
            {notice}
          </p>
          {!!course && (
            <section className="library-topics" aria-label="Chủ đề">
              <div className="topic-grid">
                <button
                  type="button"
                  aria-pressed={!topic}
                  onClick={() => setTopic("")}
                >
                  Tất cả chủ đề
                </button>
                {topics.data?.map((item) => (
                  <button
                    type="button"
                    key={item.MaChuDe}
                    aria-pressed={topic === item.MaChuDe}
                    onClick={() => setTopic(item.MaChuDe)}
                  >
                    {item.TenChuDe}
                  </button>
                ))}
              </div>
              {topics.loading && !topics.data && (
                <p className="muted" role="status">
                  Đang tải chủ đề…
                </p>
              )}
              {topics.data?.length === 0 && (
                <p className="muted">Môn học chưa có chủ đề.</p>
              )}
            </section>
          )}
          <section
            className="library-documents"
            aria-label="Danh sách bộ tài liệu"
            aria-busy={library.loading}
          >
            <div className="library-section-head">
              <h2>{topicInfo?.TenChuDe ?? "Bộ tài liệu"}</h2>
              <div className="library-search">
                {hideSidebar && (
                  <>
                    <label className="library-select">
                      <select
                        aria-label="Phạm vi tài liệu"
                        value={scope}
                        onChange={(event) =>
                          chooseScope(event.target.value as LibraryScope)
                        }
                      >
                        <option value="department">{departmentLabel}</option>
                        <option value="mine">Tài liệu của tôi</option>
                      </select>
                      <ChevronDown size={15} aria-hidden="true" />
                    </label>
                    <label className="library-select">
                      <select
                        aria-label="Môn học"
                        value={course}
                        onChange={(event) => {
                          setCourseValue(event.target.value);
                          setTopic("");
                        }}
                      >
                        <option value="">Tất cả môn học</option>
                        {courses.data?.map((item) => (
                          <option key={item.MaHocPhan} value={item.MaHocPhan}>
                            {item.TenHocPhan}
                          </option>
                        ))}
                      </select>
                      <ChevronDown size={15} aria-hidden="true" />
                    </label>
                  </>
                )}
                <label className="search">
                  <Search size={16} aria-hidden="true" />
                  <input
                    type="search"
                    value={query}
                    maxLength={100}
                    onChange={(event) => setQuery(event.target.value)}
                    aria-label="Tìm tên bộ tài liệu hoặc tệp"
                    placeholder="Tìm tài liệu hoặc tệp"
                  />
                </label>
                <label className="library-select">
                  <select
                    aria-label="Loại tài liệu"
                    value={kind}
                    onChange={(event) => setKind(event.target.value)}
                  >
                    <option value="">Tất cả loại tài liệu</option>
                    {kinds.map((item, index) => (
                      <option key={item} value={index}>
                        {item}
                      </option>
                    ))}
                  </select>
                  <ChevronDown size={15} aria-hidden="true" />
                </label>
              </div>
            </div>
            {library.loading && !library.data && (
              <p className="empty" role="status">
                Đang tải kho tài liệu…
              </p>
            )}
            {library.data?.length === 0 && (
              <div className="empty">
                <Folder size={29} />
                <p>
                  {deferred || kind
                    ? "Không tìm thấy tài liệu khớp với bộ lọc."
                    : "Chưa có tài liệu ở đây."}
                </p>
              </div>
            )}
            {library.data?.map((item) => (
              <div className="library-row-item" key={item.TaiLieuID}>
                <button
                  type="button"
                  className="library-row"
                  data-recent={item.TaiLieuID === lastOpened}
                  onClick={() => open(item.TaiLieuID)}
                >
                  <FileText size={19} aria-hidden="true" />
                  <span>
                    <strong>{item.TieuDe}</strong>
                    <small>
                      {item.LoaiTaiLieu === 0
                        ? "Slide"
                        : kinds[item.LoaiTaiLieu]}{" "}
                      · {item.SoTep} tệp
                    </small>
                  </span>
                  <ChevronRight size={17} aria-hidden="true" />
                </button>
                {(isAdmin || scope === "mine") && (
                  <button
                    type="button"
                    className="icon-button material-trash library-row-delete"
                    aria-label={"Xóa " + item.TieuDe}
                    title="Xóa bộ tài liệu"
                    onClick={() => {
                      setDeleteError("");
                      setDeleteTarget(item);
                    }}
                  >
                    <Trash2 size={16} />
                  </button>
                )}
              </div>
            ))}
          </section>
        </main>
      </div>
      {!hasCustomPage && page === "trash" && (
        <main className="library-content library-aux">
          {(!hideSidebar || onPageChange) && (
            <button
              className="breadcrumb-link"
              onClick={() => navigate("library")}
            >
              Kho tài liệu
            </button>
          )}
          <h1>Thùng rác</h1>
          <ErrorNotice message={actionError || trash.error} />
          <p className="notice" role="status">
            {notice}
          </p>
          <section
            className="collection"
            aria-label="Nội dung thùng rác"
            aria-busy={trash.loading}
          >
            {trash.loading && !trash.data && (
              <p className="empty" role="status">
                Đang tải thùng rác…
              </p>
            )}
            {trash.data?.length === 0 && (
              <div className="empty">
                <Archive size={30} />
                <p>Thùng rác đang trống.</p>
              </div>
            )}
            {trash.data?.map((item) => (
              <div
                className="trash-row"
                key={item.TepTaiLieuID ?? item.TaiLieuID}
              >
                <span className="row-title">
                  <strong>{item.TieuDe}</strong>
                  <small>
                    {item.DoiTuong === "BO" ? "Bộ tài liệu" : "Mục tệp"} · Đã
                    xóa {date(item.XoaMemLuc)}
                  </small>
                </span>
                <span className="muted">Hạn {date(item.HanKhoiPhuc)}</span>
                <div className="trash-row-actions">
                  <button
                    className="secondary"
                    type="button"
                    disabled={!item.CoTheKhoiPhuc || restoring}
                    onClick={() => restore(item)}
                  >
                    Khôi phục
                  </button>
                  {isAdmin && (
                    <button
                      className="danger"
                      type="button"
                      disabled={restoring || deleteBusy}
                      onClick={() => {
                        setDeleteError("");
                        setPurgeTarget(item);
                      }}
                    >
                      Xóa vĩnh viễn
                    </button>
                  )}
                </div>
              </div>
            ))}
          </section>
        </main>
      )}
      {customPage}
      {deleteTarget && (
        <Dialog
          title={
            isAdmin ? "Xóa bộ tài liệu?" : "Chuyển bộ tài liệu vào thùng rác?"
          }
          subtitle={deleteTarget.TieuDe}
          className="library-dialog"
          close={() => {
            if (!deleteBusy) setDeleteTarget(null);
          }}
        >
          <div className="dialog-body stack">
            <ErrorNotice message={deleteError} />
            <p>
              {isAdmin
                ? "Bạn có thể chuyển bộ vào thùng rác (khôi phục được) hoặc xóa vĩnh viễn khỏi hệ thống."
                : "Bộ và các tệp sẽ được ẩn khỏi kho và các lớp đang chia sẻ."}
            </p>
            <div className="actions">
              <button
                type="button"
                className="secondary"
                disabled={deleteBusy}
                onClick={() => setDeleteTarget(null)}
              >
                Hủy
              </button>
              <button
                className={isAdmin ? "secondary" : "danger"}
                type="button"
                disabled={deleteBusy}
                onClick={() => confirmDeleteMaterial(false)}
              >
                Chuyển vào thùng rác
              </button>
              {isAdmin && (
                <button
                  className="danger"
                  type="button"
                  disabled={deleteBusy}
                  onClick={() => confirmDeleteMaterial(true)}
                >
                  Xóa vĩnh viễn
                </button>
              )}
            </div>
          </div>
        </Dialog>
      )}
      {purgeTarget && (
        <Dialog
          title="Xóa vĩnh viễn khỏi hệ thống?"
          subtitle={purgeTarget.TieuDe}
          className="library-dialog"
          close={() => {
            if (!deleteBusy) setPurgeTarget(null);
          }}
        >
          <div className="dialog-body stack">
            <ErrorNotice message={deleteError} />
            <p>
              Thao tác này sẽ xóa hoàn toàn dữ liệu và các tệp vật lý liên quan,
              không thể khôi phục.
            </p>
            <div className="actions">
              <button
                type="button"
                className="secondary"
                disabled={deleteBusy}
                onClick={() => setPurgeTarget(null)}
              >
                Hủy
              </button>
              <button
                className="danger"
                type="button"
                disabled={deleteBusy}
                onClick={confirmPurgeTrash}
              >
                Xóa vĩnh viễn
              </button>
            </div>
          </div>
        </Dialog>
      )}
    </div>
  );

  if (hideSidebar) return region;

  return (
    <div className="library-layout">
      <aside className="library-sidebar">
        {sidebarHeader && (
          <div className="library-sidebar-brand">{sidebarHeader}</div>
        )}
        <nav aria-label="Phạm vi kho">
          <button
            type="button"
            aria-pressed={!hasCustomPage && page === "dashboard"}
            onClick={() => navigate("dashboard")}
          >
            <LayoutDashboard size={18} /> Dashboard
          </button>
          <button
            type="button"
            aria-pressed={
              !hasCustomPage && page === "library" && scope === "department"
            }
            onClick={() => chooseScope("department")}
          >
            <Folder size={18} /> {departmentLabel}
          </button>
          <button
            type="button"
            aria-pressed={
              !hasCustomPage && page === "library" && scope === "mine"
            }
            onClick={() => chooseScope("mine")}
          >
            <FileText size={18} /> Tài liệu tôi tạo
          </button>
          {onChatClick && (
            <button
              type="button"
              aria-pressed={chatActive}
              onClick={onChatClick}
            >
              <MessageCircle size={18} /> Hỏi đáp tài liệu
            </button>
          )}
        </nav>
        <nav aria-label="Môn học">
          <p>Môn học</p>
          <button
            type="button"
            aria-pressed={!hasCustomPage && page === "library" && !course}
            onClick={() => {
              setCourseValue("");
              setTopic("");
              navigate("library");
            }}
          >
            <Folder size={17} /> Tất cả môn học
          </button>
          {courses.data?.map((item) => (
            <button
              key={item.MaHocPhan}
              type="button"
              aria-pressed={
                !hasCustomPage &&
                page === "library" &&
                course === item.MaHocPhan
              }
              onClick={() => {
                setCourseValue(item.MaHocPhan);
                setTopic("");
                navigate("library");
              }}
            >
              <Folder size={17} /> {item.TenHocPhan}
            </button>
          ))}
          {courses.loading && <p role="status">Đang tải môn học…</p>}
        </nav>
        {sidebarFooter && <div className="sidebar-footer">{sidebarFooter}</div>}
      </aside>
      {region}
    </div>
  );
}
