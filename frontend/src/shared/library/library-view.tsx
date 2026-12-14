import {
  Archive,
  ChevronDown,
  ChevronRight,
  FileText,
  Folder,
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
} from "../api";
import { CreateMaterial } from "../material/create-material";
import { Dashboard } from "../dashboard";
import { MaterialPage } from "../material/material-page";
import { useRemote } from "../remote";
import { Dialog, ErrorNotice } from "../ui/index";
import { LibrarySidebar } from "./library-sidebar";
import { TrashPage } from "./trash-page";
import { LibraryList } from "./library-list";
import { LibraryDialogs } from "./library-dialogs";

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
  sidebarNavigation?: ReactNode;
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
  sidebarNavigation,
  chatActive = false,
  onChatClick,
  onUnauthorized,
  departmentLabel = "Kho bá»™ mÃ´n",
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
        "ÄÃ£ khÃ´i phá»¥c " +
          (item.DoiTuong === "BO" ? "bá»™ tÃ i liá»‡u." : "má»¥c tá»‡p."),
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
          ? "ÄÃ£ xÃ³a vÄ©nh viá»…n bá»™ tÃ i liá»‡u."
          : "ÄÃ£ chuyá»ƒn bá»™ vÃ o thÃ¹ng rÃ¡c.",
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
      refresh("ÄÃ£ xÃ³a vÄ©nh viá»…n khá»i há»‡ thá»‘ng.");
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
                  ? "ÄÃ£ lÆ°u vÃ  chia sáº» bá»™ tÃ i liá»‡u."
                  : "ÄÃ£ lÆ°u bá»™ tÃ i liá»‡u vÃ o kho.",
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
                  ? "TÃ i liá»‡u tÃ´i táº¡o"
                  : departmentLabel
            }
            close={back}
            changed={refresh}
            canHardDelete={isAdmin}
          />
        ) : null)}
      <LibraryList
        visible={!hasCustomPage && page === "library" && !selection}
        course={course} courseInfo={courseInfo} topic={topic} topicInfo={topicInfo}
        topics={topics} courses={courses} scope={scope} departmentLabel={departmentLabel}
        hideSidebar={hideSidebar} query={query} kind={kind} deferred={deferred}
        library={library} actionError={actionError} notice={notice} isAdmin={isAdmin} lastOpened={lastOpened}
        onCreate={() => open("new")} onChooseScope={chooseScope} onChooseCourse={(next) => { setCourseValue(next); setTopic(""); }}
        onTopic={setTopic} onQuery={setQuery} onKind={setKind} onOpen={open}
        onDelete={(item) => { setDeleteError(""); setDeleteTarget(item); }}
      />      <TrashPage
        visible={!hasCustomPage && page === "trash"}
        showBack={!hideSidebar || Boolean(onPageChange)}
        actionError={actionError}
        notice={notice}
        trash={trash}
        restoring={restoring}
        deleteBusy={deleteBusy}
        isAdmin={isAdmin}
        onBack={() => navigate("library")}
        onRestore={restore}
        onPurge={(item) => { setDeleteError(""); setPurgeTarget(item); }}
      />
      {customPage}
      <LibraryDialogs
        deleteTarget={deleteTarget} purgeTarget={purgeTarget} isAdmin={isAdmin}
        deleteBusy={deleteBusy} deleteError={deleteError}
        onCloseDelete={() => { if (!deleteBusy) setDeleteTarget(null) }}
        onDelete={confirmDeleteMaterial}
        onClosePurge={() => { if (!deleteBusy) setPurgeTarget(null) }}
        onPurge={confirmPurgeTrash}
      />
    </div>
  );
  if (hideSidebar) return region;

  return (
    <div className="library-layout">
      <LibrarySidebar
        page={page}
        scope={scope}
        course={course}
        courses={courses.data}
        coursesLoading={courses.loading}
        hasCustomPage={hasCustomPage}
        departmentLabel={departmentLabel}
        chatActive={chatActive}
        onChatClick={onChatClick}
        sidebarHeader={sidebarHeader}
        sidebarFooter={sidebarFooter}
        primaryNavigation={sidebarNavigation}
        onNavigate={navigate}
        onChooseScope={chooseScope}
        onChooseCourse={(next) => {
          setCourseValue(next);
          setTopic("");
          navigate("library");
        }}
      />
      {region}
    </div>
  );
}



