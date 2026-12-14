import {
  FileText,
  Folder,
  LayoutDashboard,
  MessageCircle,
} from "lucide-react";
import type { ReactNode } from "react";
import type { Course } from "../api";
import type { LibraryPage, LibraryScope } from "./library-view";

type LibrarySidebarProps = {
  page: LibraryPage;
  scope: LibraryScope;
  course: string;
  courses?: Course[];
  coursesLoading: boolean;
  hasCustomPage: boolean;
  departmentLabel: string;
  chatActive: boolean;
  onChatClick?: () => void;
  sidebarHeader?: ReactNode;
  sidebarFooter?: ReactNode;
  primaryNavigation?: ReactNode;
  onNavigate: (page: LibraryPage) => void;
  onChooseScope: (scope: LibraryScope) => void;
  onChooseCourse: (course: string) => void;
};

export function LibrarySidebar({
  page,
  scope,
  course,
  courses,
  coursesLoading,
  hasCustomPage,
  departmentLabel,
  chatActive,
  onChatClick,
  sidebarHeader,
  sidebarFooter,
  primaryNavigation,
  onNavigate,
  onChooseScope,
  onChooseCourse,
}: LibrarySidebarProps) {
  return (
    <aside className="library-sidebar">
      {sidebarHeader && (
        <div className="library-sidebar-brand">{sidebarHeader}</div>
      )}
      {primaryNavigation ?? <nav aria-label="Phạm vi kho">
        <button
          type="button"
          aria-pressed={!hasCustomPage && page === "dashboard"}
          onClick={() => onNavigate("dashboard")}
        >
          <LayoutDashboard size={18} /> Dashboard
        </button>
        <button
          type="button"
          aria-pressed={!hasCustomPage && page === "library" && scope === "department"}
          onClick={() => onChooseScope("department")}
        >
          <Folder size={18} /> {departmentLabel}
        </button>
        <button
          type="button"
          aria-pressed={!hasCustomPage && page === "library" && scope === "mine"}
          onClick={() => onChooseScope("mine")}
        >
          <FileText size={18} /> Tài liệu của tôi
        </button>
        {onChatClick && (
          <button type="button" aria-pressed={chatActive} onClick={onChatClick}>
            <MessageCircle size={18} /> Hỏi đáp tài liệu
          </button>
        )}
      </nav>}
      <nav aria-label="Môn học">
        <p>Môn học</p>
        <button
          type="button"
          aria-pressed={!hasCustomPage && page === "library" && !course}
          onClick={() => onChooseCourse("")}
        >
          <Folder size={17} /> Tất cả môn học
        </button>
        {courses?.map((item) => (
          <button
            key={item.MaHocPhan}
            type="button"
            aria-pressed={
              !hasCustomPage && page === "library" && course === item.MaHocPhan
            }
            onClick={() => onChooseCourse(item.MaHocPhan)}
          >
            <Folder size={17} /> {item.TenHocPhan}
          </button>
        ))}
        {coursesLoading && <p role="status">Đang tải môn học…</p>}
      </nav>
      {sidebarFooter && <div className="sidebar-footer">{sidebarFooter}</div>}
    </aside>
  );
}
