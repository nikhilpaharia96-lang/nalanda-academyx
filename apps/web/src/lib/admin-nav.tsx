import {
  LayoutDashboard,
  Users,
  UserPlus,
  ClipboardList,
  GraduationCap,
  UserCog,
  Wallet,
  Smartphone,
  CreditCard,
  AlertCircle,
  Receipt,
  BarChart3,
  CalendarCheck,
  Building2,
  UsersRound,
  Award,
  Megaphone,
  FolderKanban,
  FileBarChart,
  Settings,
  ShoppingCart,
  PackagePlus,
  Tags,
  ListOrdered,
  Boxes,
  Percent,
  SlidersHorizontal,
  CalendarDays,
  CalendarClock,
  BookOpen,
  BedDouble,
  ArrowUpCircle,
  Bus,
  CalendarOff,
  NotebookPen,
  FileBadge,
  BadgePercent,
  Banknote,
  KeyRound,
  Globe,
} from "lucide-react";

export interface AdminNavLeaf {
  href: string;
  label: string;
  icon?: React.ComponentType<{ className?: string }>;
  /** True once the page behind this link is actually implemented. Items with
   * comingSoon are still shown (so the full information architecture is
   * visible), but are visually marked and — for now — route to a real
   * "coming soon" placeholder rather than a broken or fake page. */
  comingSoon?: boolean;
}

export interface AdminNavGroup {
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  /** A group with no children is itself a single link (e.g. Dashboard, Attendance). */
  href?: string;
  children?: AdminNavLeaf[];
  comingSoon?: boolean;
}

export const ADMIN_NAV: AdminNavGroup[] = [
  { label: "Dashboard", icon: LayoutDashboard, href: "/admin/dashboard" },
  {
    label: "Students",
    icon: Users,
    children: [
      { href: "/admin/students", label: "All Students" },
      { href: "/admin/students/new", label: "Add Student", icon: UserPlus },
      { href: "/admin/admissions", label: "Admissions", icon: ClipboardList },
    ],
  },
  {
    label: "Teachers",
    icon: GraduationCap,
    children: [
      { href: "/admin/teachers", label: "All Teachers" },
      { href: "/admin/teachers/new", label: "Add Teacher", icon: UserCog },
    ],
  },
  {
    label: "Fees & Payments",
    icon: Wallet,
    children: [
      { href: "/admin/fees", label: "Fee Structure", icon: FileBarChart },
      { href: "/admin/payments", label: "Payments", icon: CreditCard },
      { href: "/admin/payments/receive", label: "Receive Payment", icon: Wallet },
      { href: "/admin/payments/upi", label: "UPI Auto-Approval", icon: Smartphone },
      { href: "/admin/fees/pending", label: "Pending Fees", icon: AlertCircle },
      { href: "/admin/payments/receipts", label: "Receipts", icon: Receipt },
      { href: "/admin/fees/concessions", label: "Concessions", icon: BadgePercent },
      { href: "/admin/fees/reports", label: "Fee Reports", icon: BarChart3 },
    ],
  },
  { label: "Attendance", icon: CalendarCheck, href: "/admin/attendance" },
  { label: "AttendX Phone Link", icon: KeyRound, href: "/admin/attendx" },
  { label: "Classes & Departments", icon: Building2, href: "/admin/classes" },
  { label: "Timetable", icon: CalendarClock, href: "/admin/timetable" },
  { label: "Library", icon: BookOpen, href: "/admin/library" },
  { label: "Transport", icon: Bus, href: "/admin/transport" },
  { label: "Homework", icon: NotebookPen, href: "/admin/homework" },
  { label: "Leave Requests", icon: CalendarOff, href: "/admin/leave" },
  { label: "Certificates", icon: FileBadge, href: "/admin/certificates" },
  { label: "Payroll", icon: Banknote, href: "/admin/payroll" },
  { label: "Staff Logins", icon: KeyRound, href: "/admin/staff-accounts" },
  { label: "Hostel", icon: BedDouble, href: "/admin/hostel" },
  { label: "Promotions", icon: ArrowUpCircle, href: "/admin/promotions" },
  { label: "Parents", icon: UsersRound, href: "/admin/parents" },
  { label: "Exams & Results", icon: Award, href: "/admin/exams" },
  {
    label: "School Store",
    icon: ShoppingCart,
    children: [
      { href: "/admin/store", label: "Store Dashboard", icon: LayoutDashboard },
      { href: "/admin/store/products", label: "Products", icon: Boxes },
      { href: "/admin/store/products/new", label: "Add Product", icon: PackagePlus },
      { href: "/admin/store/categories", label: "Categories", icon: Tags },
      { href: "/admin/store/orders", label: "Orders", icon: ListOrdered },
      { href: "/admin/store/inventory", label: "Inventory", icon: Boxes },
      { href: "/admin/store/coupons", label: "Coupons / Discounts", icon: Percent },
      { href: "/admin/store/settings", label: "Store Settings", icon: SlidersHorizontal },
    ],
  },
  {
    label: "Events",
    icon: CalendarDays,
    children: [
      { href: "/admin/events", label: "All Events" },
      { href: "/admin/events/new", label: "Add Event", icon: CalendarDays },
    ],
  },
  {
    label: "Notices",
    icon: Megaphone,
    children: [
      { href: "/admin/notices", label: "All Notices" },
      { href: "/admin/notices/new", label: "Add Notice", icon: Megaphone },
    ],
  },
  { label: "Documents", icon: FolderKanban, href: "/admin/documents" },
  { label: "Reports", icon: FileBarChart, href: "/admin/reports" },
  { label: "Website Content", icon: Globe, href: "/admin/website" },
  { label: "Faculty (Website)", icon: UsersRound, href: "/admin/faculty" },
  { label: "Settings", icon: Settings, href: "/admin/settings" },
];

/** Accountants only get the money screens. The API enforces this too; this keeps the menu and URLs tidy. */
const ADMIN_ONLY_UPI = "/admin/payments/upi";
export const ACCOUNTANT_ALLOWED_PREFIXES = ["/admin/fees", "/admin/payments", "/admin/payroll"];

export function navForRole(role: string | undefined): AdminNavGroup[] {
  if (role !== "ACCOUNTANT") return ADMIN_NAV;
  // UPI auto-approval decides what counts as paid, so it stays admin-only (the API enforces it as well).
  return ADMIN_NAV.filter((g) => g.label === "Fees & Payments" || g.label === "Payroll").map((g) => ({
    ...g,
    children: g.children?.filter((c) => c.href !== ADMIN_ONLY_UPI),
  }));
}

export const isAccountantPathAllowed = (pathname: string) =>
  pathname !== ADMIN_ONLY_UPI &&
  ACCOUNTANT_ALLOWED_PREFIXES.some((p) => pathname === p || pathname.startsWith(p + "/"));
