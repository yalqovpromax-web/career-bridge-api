import { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowDown,
  ArrowRight,
  BriefcaseBusiness,
  Check,
  CheckCircle2,
  ChevronDown,
  CircleHelp,
  Eye,
  EyeOff,
  FileText,
  GraduationCap,
  Languages,
  LogIn,
  LogOut,
  MapPin,
  Menu,
  Plus,
  Search,
  ShieldCheck,
  Sparkles,
  Target,
  Wallet,
  X,
} from "lucide-react";
import { api } from "./api";
import {
  AdminOpportunityModal,
  ProfilePage,
  SecureFileActions,
  SecureImage,
  StudentProfileModal,
} from "./Profile";
import type {
  Application,
  ApplicationStatus,
  LanguageLevel,
  Job,
  JobCategory,
  Stats,
  User,
} from "./types";

const categoryOptions: Array<JobCategory | ""> = [
  "",
  "Tarjima",
  "Turizm",
  "Ta'lim",
  "Boshqa",
];
const languageOptions = ["", "Ingliz", "Rus", "Nemis", "Koreys"];
const savedUser = (): User | null => {
  try {
    const value = localStorage.getItem("career-bridge-user");
    const user = value ? (JSON.parse(value) as User) : null;
    return user?.access_token ? user : null;
  } catch {
    localStorage.removeItem("career-bridge-user");
    return null;
  }
};

const money = (value: number) =>
  `${new Intl.NumberFormat("uz-UZ", { maximumFractionDigits: 0 }).format(value)} so‘m`;

const statusDetails: Record<
  ApplicationStatus,
  { title: string; className: string }
> = {
  pending: { title: "Kutilmoqda", className: "bg-amber-50 text-amber-700 ring-amber-200" },
  accepted: { title: "Qabul qilindi", className: "bg-emerald-50 text-emerald-700 ring-emerald-200" },
  rejected: { title: "Rad etildi", className: "bg-rose-50 text-rose-700 ring-rose-200" },
};

function App() {
  const [user, setUser] = useState<User | null>(savedUser);
  const [jobs, setJobs] = useState<Job[]>([]);
  const [allJobs, setAllJobs] = useState<Job[]>([]);
  const [applications, setApplications] = useState<Application[]>([]);
  const [stats, setStats] = useState<Stats | null>(null);
  const [language, setLanguage] = useState("");
  const [category, setCategory] = useState("");
  const [showAuth, setShowAuth] = useState(false);
  const [authMode, setAuthMode] = useState<"login" | "register">("login");
  const [activeTab, setActiveTab] = useState<"home" | "profile">("home");
  const [mobileMenu, setMobileMenu] = useState(false);
  const [loadingJobs, setLoadingJobs] = useState(true);
  const [loadingDashboard, setLoadingDashboard] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [applyingJob, setApplyingJob] = useState<Job | null>(null);
  const [showJobForm, setShowJobForm] = useState(false);
  const [selectedApplicant, setSelectedApplicant] = useState<Application | null>(null);
  const [selectedAdminJob, setSelectedAdminJob] = useState<Job | null>(null);
  const scrollToJobsAfterHome = useRef(false);

  useEffect(() => {
    const showFileError = (event: Event) => {
      const message = (event as CustomEvent<string>).detail;
      if (message) setError(message);
    };
    window.addEventListener("career-bridge-error", showFileError);
    return () => window.removeEventListener("career-bridge-error", showFileError);
  }, []);

  const loadJobs = async () => {
    setLoadingJobs(true);
    try {
      setJobs(await api.jobs(language, category));
      setError("");
    } catch (issue) {
      setError(issue instanceof Error ? issue.message : "Vakansiyalarni yuklab bo‘lmadi.");
    } finally {
      setLoadingJobs(false);
    }
  };

  const loadDashboardData = async (activeUser: User) => {
    setLoadingDashboard(true);
    try {
      const [allApplications, everyJob] = await Promise.all([
        api.applications(),
        api.jobs(),
      ]);
      setApplications(allApplications);
      setAllJobs(everyJob);
      if (activeUser.role === "admin") setStats(await api.stats());
    } catch (issue) {
      setError(issue instanceof Error ? issue.message : "Kabinet ma’lumotlari yuklanmadi.");
    } finally {
      setLoadingDashboard(false);
    }
  };

  useEffect(() => {
    void loadJobs();
  }, [language, category]);

  useEffect(() => {
    if (user) void loadDashboardData(user);
    else {
      setApplications([]);
      setStats(null);
    }
  }, [user]);

  useEffect(() => {
    if (activeTab === "home" && scrollToJobsAfterHome.current) {
      scrollToJobsAfterHome.current = false;
      document.getElementById("vakansiyalar")?.scrollIntoView({ behavior: "smooth" });
    }
  }, [activeTab]);

  const visibleApplications = useMemo(() => {
    if (!user) return [];
    if (user.role === "student") {
      return applications.filter((application) => application.student_id === user.id);
    }
    if (user.role === "employer") {
      const employerJobIds = new Set(
        allJobs.filter((job) => job.employer_id === user.id).map((job) => job.id),
      );
      return applications.filter((application) => employerJobIds.has(application.job_id));
    }
    return applications;
  }, [applications, allJobs, user]);

  const signIn = (account: User) => {
    localStorage.setItem("career-bridge-user", JSON.stringify(account));
    setUser(account);
    setShowAuth(false);
    setActiveTab("home");
    setError("");
    setNotice(`Xush kelibsiz, ${account.full_name}!`);
  };

  const signOut = () => {
    localStorage.removeItem("career-bridge-user");
    setUser(null);
    setActiveTab("home");
    setNotice("Hisobingizdan muvaffaqiyatli chiqdingiz.");
  };

  const submitApplication = async (draft: {
    languages: LanguageLevel[];
    cover_letter: string;
    file?: File;
  }) => {
    if (!applyingJob || !user) return;
    try {
      const uploaded = draft.file ? await api.upload(draft.file) : null;
      await api.apply({
        job_id: applyingJob.id,
        student_id: user.id,
        languages: draft.languages,
        cover_letter: draft.cover_letter,
        attachment_url: uploaded?.file_url,
        attachment_name: uploaded?.original_filename,
      });
      setApplyingJob(null);
      setNotice("Arizangiz ish beruvchiga yuborildi.");
      await loadDashboardData(user);
    } catch (issue) {
      setError(issue instanceof Error ? issue.message : "Ariza yuborilmadi.");
    }
  };

  const updateStoredUser = (patch: Partial<User>) => {
    setUser((current) => {
      if (!current) return current;
      const updated = { ...current, ...patch };
      localStorage.setItem("career-bridge-user", JSON.stringify(updated));
      return updated;
    });
  };

  const changeApplicationStatus = async (
    applicationId: number,
    status: "accepted" | "rejected",
  ) => {
    try {
      await api.updateApplication(applicationId, status);
      if (user) await loadDashboardData(user);
      setNotice(status === "accepted" ? "Ariza qabul qilindi." : "Ariza rad etildi.");
    } catch (issue) {
      setError(issue instanceof Error ? issue.message : "Ariza holatini o‘zgartirib bo‘lmadi.");
    }
  };

  const submitJob = async (payload: Omit<Job, "id">) => {
    try {
      await api.createJob(payload);
      setShowJobForm(false);
      setNotice("Yangi vakansiya e’lon qilindi.");
      await Promise.all([loadJobs(), user ? loadDashboardData(user) : Promise.resolve()]);
    } catch (issue) {
      setError(issue instanceof Error ? issue.message : "Vakansiya qo‘shilmadi.");
    }
  };

  const dashboardTitle =
    user?.role === "student"
      ? "Talaba kabineti"
      : user?.role === "employer"
        ? "Ish beruvchi kabineti"
        : "Admin paneli";

  const showJobs = () => {
    setMobileMenu(false);
    if (activeTab === "home") {
      document.getElementById("vakansiyalar")?.scrollIntoView({ behavior: "smooth" });
    } else {
      scrollToJobsAfterHome.current = true;
      setActiveTab("home");
    }
  };

  return (
    <div className="min-h-screen">
      <header className="sticky top-0 z-30 border-b border-slate-200/70 bg-white/90 backdrop-blur-xl">
        <div className="mx-auto flex h-[76px] max-w-7xl items-center justify-between px-5 sm:px-8">
          <button
            className="flex items-center gap-3 text-left"
            onClick={() => {
              setMobileMenu(false);
              setActiveTab("home");
              window.scrollTo({ top: 0, behavior: "smooth" });
            }}
            aria-label="Bosh sahifa"
          >
            <span className="flex h-10 w-10 items-center justify-center rounded-[14px] bg-brand-600 text-white shadow-lg shadow-brand-600/20">
              <BriefcaseBusiness size={19} strokeWidth={2.2} />
            </span>
            <span>
              <span className="font-display block text-[17px] font-extrabold leading-tight tracking-tight text-ink">
                career<span className="text-brand-600">bridge</span>
              </span>
              <span className="mt-0.5 block text-[10px] font-semibold uppercase tracking-[0.16em] text-slate-400">
                imkoniyatlar ko‘prigi
              </span>
            </span>
          </button>

          <nav className="hidden items-center gap-8 md:flex">
            <button
              onClick={showJobs}
              className={`text-sm font-semibold transition ${activeTab === "home" ? "text-brand-600" : "text-slate-500 hover:text-ink"}`}
            >
              Vakansiyalar
            </button>
            {user && activeTab === "home" && (
              <button
                onClick={() => document.getElementById("dashboard")?.scrollIntoView({ behavior: "smooth" })}
                className="text-sm font-semibold text-slate-500 transition hover:text-ink"
              >
                {user.role === "student" ? "Mening arizalarim" : dashboardTitle}
              </button>
            )}
          </nav>

          <div className="hidden items-center gap-3 md:flex">
            {user ? (
              <>
                <button
                  onClick={() => setActiveTab("profile")}
                  className="mr-1 flex cursor-pointer items-center gap-2.5 rounded-xl px-2 py-1.5 text-left transition hover:bg-slate-50"
                  aria-label="Profilni ochish"
                >
                  <SecureImage fileUrl={user.avatar_url} className="h-9 w-9 rounded-full object-cover" alt="" />
                  <span className="max-w-36 truncate text-sm font-semibold text-slate-700">{user.full_name}</span>
                </button>
                <button onClick={signOut} className="btn-outline !px-4 !py-2.5">
                  <LogOut size={15} /> Chiqish
                </button>
              </>
            ) : (
              <>
                <button
                  onClick={() => {
                    setAuthMode("login");
                    setShowAuth(true);
                  }}
                  className="px-3 py-2 text-sm font-semibold text-slate-600 transition hover:text-brand-600"
                >
                  Kirish
                </button>
                <button
                  onClick={() => {
                    setAuthMode("register");
                    setShowAuth(true);
                  }}
                  className="btn-primary !px-5 !py-2.5"
                >
                  Ro‘yxatdan o‘tish <ArrowRight size={15} />
                </button>
              </>
            )}
          </div>

          <button
            className="flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 text-slate-600 md:hidden"
            onClick={() => setMobileMenu((open) => !open)}
            aria-label="Menyuni ochish"
          >
            {mobileMenu ? <X size={20} /> : <Menu size={20} />}
          </button>
        </div>
        {mobileMenu && (
          <div className="border-t border-slate-100 bg-white px-5 py-4 md:hidden">
            {user ? (
              <div className="flex flex-col gap-3">
                <button className="btn-outline w-full" onClick={() => { setActiveTab("profile"); setMobileMenu(false); }}>
                  <SecureImage fileUrl={user.avatar_url} className="h-8 w-8 rounded-full object-cover" alt="" />
                  {user.full_name}
                </button>
                <button className="btn-outline w-full" onClick={showJobs}>Vakansiyalar</button>
                <button className="btn-outline w-full" onClick={signOut}><LogOut size={16} /> Chiqish</button>
              </div>
            ) : (
              <div className="flex gap-3">
                <button className="btn-outline flex-1" onClick={showJobs}>Vakansiyalar</button>
                <button className="btn-outline flex-1" onClick={() => { setShowAuth(true); setAuthMode("login"); }}>Kirish</button>
                <button className="btn-primary flex-1" onClick={() => { setShowAuth(true); setAuthMode("register"); }}>Ro‘yxatdan o‘tish</button>
              </div>
            )}
          </div>
        )}
      </header>

      <main className="mx-auto max-w-7xl px-5 pb-20 sm:px-8">
        {error && (
          <div role="alert" className="mt-5 flex items-center justify-between rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
            <span>{error}</span>
            <button onClick={() => setError("")} aria-label="Xabarni yopish"><X size={17} /></button>
          </div>
        )}
        {notice && (
          <div role="status" className="mt-5 flex items-center justify-between rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
            <span>{notice}</span>
            <button onClick={() => setNotice("")} aria-label="Xabarni yopish"><X size={17} /></button>
          </div>
        )}

        {user && activeTab === "profile" ? (
          <ProfilePage
            user={user}
            onUserUpdate={updateStoredUser}
            onError={setError}
            onNotice={setNotice}
          />
        ) : (
          <>
        <section className="relative mt-8 overflow-hidden rounded-[30px] bg-gradient-to-br from-[#233b9e] via-[#3d59c8] to-[#5879ed] px-7 py-9 text-white shadow-[0_24px_70px_rgba(47,73,170,0.2)] sm:mt-10 sm:px-12 sm:py-12 lg:px-16 lg:py-[58px]">
          <div className="hero-orb hero-orb-one" />
          <div className="hero-orb hero-orb-two" />
          <div className="relative z-10 max-w-2xl">
            <div className="mb-5 inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/10 px-3.5 py-1.5 text-xs font-semibold tracking-wide text-blue-50 backdrop-blur">
              <Sparkles size={14} /> TALABALAR UCHUN YANGI IMKONIYATLAR
            </div>
            <h1 className="font-display max-w-xl text-[34px] font-extrabold leading-[1.13] tracking-[-0.04em] sm:text-[46px] lg:text-[54px]">
              Bilimingiz bilan <span className="text-blue-200">kelajagingizni</span> quring.
            </h1>
            <p className="mt-5 max-w-lg text-sm leading-7 text-blue-100 sm:text-base">
              Til ko‘nikmalaringizga mos ish va amaliyotlarni toping. Sizga mos imkoniyatlar Career Bridge’da.
            </p>
            <div className="mt-8 flex flex-wrap items-center gap-4">
              <a href="#vakansiyalar" className="inline-flex items-center gap-2 rounded-xl bg-white px-5 py-3 text-sm font-bold text-brand-700 shadow-lg transition hover:-translate-y-0.5 hover:bg-blue-50">
                Vakansiyalarni ko‘rish <ArrowDown size={16} />
              </a>
              <span className="text-xs font-medium text-blue-100/90">Talabalar va ish beruvchilar uchun yagona platforma</span>
            </div>
          </div>
          <div className="relative z-10 mt-9 flex flex-wrap gap-6 border-t border-white/15 pt-5 sm:absolute sm:bottom-9 sm:right-10 sm:mt-0 sm:gap-8 sm:border-0 sm:pt-0 lg:right-16">
            <div><p className="font-display text-2xl font-extrabold">{jobs.length}+</p><p className="mt-1 text-[11px] text-blue-100">ochiq vakansiya</p></div>
            <div><p className="font-display text-2xl font-extrabold">3</p><p className="mt-1 text-[11px] text-blue-100">ish sohasi</p></div>
            <div><p className="font-display text-2xl font-extrabold">100%</p><p className="mt-1 text-[11px] text-blue-100">yangi imkoniyat</p></div>
          </div>
        </section>

        <section id="vakansiyalar" className="scroll-mt-24 pt-12 sm:pt-16">
          <div className="mb-6 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
            <div>
              <p className="mb-2 text-xs font-bold uppercase tracking-[0.16em] text-brand-600">SIZ UCHUN TANLANDI</p>
              <h2 className="font-display text-2xl font-extrabold tracking-tight text-ink sm:text-[30px]">Ochiq vakansiyalar</h2>
              <p className="mt-2 text-sm text-slate-500">Ko‘nikmalaringizga mos ish imkoniyatlarini toping.</p>
            </div>
            {user?.role === "employer" && (
              <button onClick={() => setShowJobForm(true)} className="btn-primary self-start sm:self-auto">
                <Plus size={17} /> Vakansiya qo‘shish
              </button>
            )}
          </div>

          <div className="mb-7 flex flex-col gap-3 rounded-2xl border border-slate-200/80 bg-white p-3 shadow-sm sm:flex-row sm:items-center sm:p-4">
            <div className="flex flex-1 items-center gap-3 px-2">
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand-50 text-brand-600"><Search size={17} /></span>
              <div>
                <p className="text-xs font-semibold text-slate-400">QIDIRUV FILTRLARI</p>
                <p className="text-sm font-semibold text-slate-700">O‘zingizga mosini tanlang</p>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3 sm:flex">
              <label className="relative">
                <Languages size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-brand-600" />
                <select value={language} onChange={(event) => setLanguage(event.target.value)} className="filter-select pl-9">
                  {languageOptions.map((option) => <option key={option || "all"} value={option}>{option || "Barchasi"}</option>)}
                </select>
                <ChevronDown size={14} className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-slate-400" />
              </label>
              <label className="relative">
                <BriefcaseBusiness size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-brand-600" />
                <select value={category} onChange={(event) => setCategory(event.target.value)} className="filter-select pl-9">
                  {categoryOptions.map((option) => <option key={option || "all"} value={option}>{option || "Barchasi"}</option>)}
                </select>
                <ChevronDown size={14} className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-slate-400" />
              </label>
            </div>
          </div>

          {loadingJobs ? (
            <div className="grid gap-4 lg:grid-cols-2">
              {[1, 2, 4, 5].map((item) => <div key={item} className="h-[245px] animate-pulse rounded-3xl bg-white shadow-sm" />)}
            </div>
          ) : jobs.length === 0 ? (
            <div className="rounded-3xl border border-dashed border-slate-300 bg-white px-6 py-16 text-center">
              <CircleHelp className="mx-auto text-slate-300" size={35} />
              <h3 className="mt-4 font-display text-lg font-bold text-ink">Vakansiyalar topilmadi</h3>
              <p className="mt-1 text-sm text-slate-500">Filtrlarni o‘zgartirib qayta urinib ko‘ring.</p>
              <button className="mt-4 text-sm font-bold text-brand-600" onClick={() => { setLanguage(""); setCategory(""); }}>Filtrlarni tozalash</button>
            </div>
          ) : (
            <div className="grid gap-4 lg:grid-cols-2">
              {jobs.map((job, index) => (
                <JobCard
                  key={job.id}
                  job={job}
                  index={index}
                  user={user}
                  onApply={() => {
                    if (!user) {
                      setAuthMode("login");
                      setShowAuth(true);
                    } else if (user.role === "student") {
                      setApplyingJob(job);
                    } else if (user.role === "admin") {
                      setSelectedAdminJob(job);
                    } else {
                      setNotice("Ariza topshirish faqat talabalar uchun.");
                    }
                  }}
                />
              ))}
            </div>
          )}
        </section>

        {user && (
          <section id="dashboard" className="scroll-mt-24 pt-16">
            <div className="mb-6 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
              <div>
                <p className="mb-2 text-xs font-bold uppercase tracking-[0.16em] text-brand-600">SHAXSIY MAYDON</p>
                <h2 className="font-display text-2xl font-extrabold tracking-tight text-ink sm:text-[30px]">{dashboardTitle}</h2>
                <p className="mt-2 text-sm text-slate-500">Salom, {user.full_name}. Kerakli ma’lumotlar shu yerda.</p>
              </div>
              <button onClick={() => void loadDashboardData(user)} className="btn-outline self-start sm:self-auto">
                Yangilash <ArrowDown size={15} />
              </button>
            </div>

            {loadingDashboard ? (
              <div className="h-48 animate-pulse rounded-3xl bg-white" />
            ) : user.role === "admin" ? (
              <AdminDashboard stats={stats} />
            ) : user.role === "student" ? (
              <StudentDashboard applications={visibleApplications} jobs={allJobs} />
            ) : (
              <EmployerDashboard
                applications={visibleApplications}
                jobs={allJobs.filter((job) => job.employer_id === user.id)}
                onStatusChange={changeApplicationStatus}
                onAddJob={() => setShowJobForm(true)}
                onOpenApplicant={setSelectedApplicant}
              />
            )}
          </section>
        )}

        {!user && <section className="mt-16 overflow-hidden rounded-[28px] border border-indigo-100 bg-gradient-to-r from-indigo-50 via-white to-blue-50 px-6 py-8 sm:flex sm:items-center sm:justify-between sm:px-10 sm:py-9">
          <div className="flex items-start gap-4">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-white text-brand-600 shadow-sm"><GraduationCap size={22} /></span>
            <div>
              <h3 className="font-display text-lg font-extrabold text-ink">Keyingi qadamingizga tayyormisiz?</h3>
              <p className="mt-1 max-w-xl text-sm leading-6 text-slate-500">Profil yarating va sizga mos imkoniyatlardan birinchilardan bo‘lib xabardor bo‘ling.</p>
            </div>
          </div>
          <button onClick={() => { setShowAuth(true); setAuthMode("register"); }} className="btn-primary mt-5 sm:mt-0">Bepul boshlash <ArrowRight size={16} /></button>
        </section>}
          </>
        )}
      </main>

      <footer className="border-t border-slate-200/80 bg-white">
        <div className="mx-auto flex max-w-7xl flex-col gap-3 px-5 py-6 text-xs text-slate-400 sm:flex-row sm:items-center sm:justify-between sm:px-8">
          <p>© 2026 Career Bridge. Talabalar kelajagi uchun.</p>
          <p className="flex items-center gap-1.5"><MapPin size={13} /> O‘zbekiston bo‘ylab imkoniyatlar</p>
        </div>
      </footer>

      {showAuth && (
        <AuthModal
          mode={authMode}
          onClose={() => setShowAuth(false)}
          onModeChange={setAuthMode}
          onSignedIn={signIn}
        />
      )}
      {applyingJob && user && (
        <ApplyModal
          job={applyingJob}
          onClose={() => setApplyingJob(null)}
          onSubmit={submitApplication}
        />
      )}
      {showJobForm && user?.role === "employer" && (
        <JobModal
          employer={user}
          onClose={() => setShowJobForm(false)}
          onSubmit={submitJob}
        />
      )}
      {selectedApplicant && (
        <StudentProfileModal
          application={selectedApplicant}
          onClose={() => setSelectedApplicant(null)}
        />
      )}
      {selectedAdminJob && user?.role === "admin" && (
        <AdminOpportunityModal
          job={selectedAdminJob}
          applications={applications}
          onClose={() => setSelectedAdminJob(null)}
          onStatusChange={changeApplicationStatus}
          onOpenApplicant={setSelectedApplicant}
        />
      )}
    </div>
  );
}

function JobCard({
  job,
  index,
  user,
  onApply,
}: {
  job: Job;
  index: number;
  user: User | null;
  onApply: () => void;
}) {
  const colors = [
    "bg-violet-50 text-violet-700",
    "bg-blue-50 text-blue-700",
    "bg-emerald-50 text-emerald-700",
    "bg-amber-50 text-amber-700",
  ];
  return (
    <article className="group rounded-[24px] border border-slate-200/80 bg-white p-5 shadow-sm transition duration-300 hover:-translate-y-1 hover:border-brand-100 hover:shadow-card sm:p-6">
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <span className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl text-lg font-extrabold ${colors[index % colors.length]}`}>
            {job.company_name.charAt(0)}
          </span>
          <div className="min-w-0">
            <p className="truncate text-sm font-bold text-ink">{job.company_name}</p>
            <p className="mt-1 flex items-center gap-1 text-xs text-slate-400"><MapPin size={12} /> O‘zbekiston</p>
          </div>
        </div>
        <span className="shrink-0 rounded-full bg-slate-100 px-3 py-1.5 text-[11px] font-bold text-slate-600">{job.category}</span>
      </div>
      <h3 className="font-display mt-5 text-lg font-extrabold tracking-tight text-ink transition group-hover:text-brand-700">{job.title}</h3>
      <div className="mt-3 flex flex-wrap gap-2">
        <span className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-50 px-2.5 py-1.5 text-[11px] font-semibold text-indigo-700"><Languages size={13} /> {job.language_required}</span>
        <span className="rounded-lg bg-slate-100 px-2.5 py-1.5 text-[11px] font-semibold text-slate-600">Daraja: {job.level_required}</span>
      </div>
      <p className="mt-3 min-h-[42px] text-[13px] leading-[1.65] text-slate-500">{job.description}</p>
      <div className="mt-4 flex flex-col gap-4 border-t border-slate-100 pt-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="font-display text-[15px] font-extrabold text-ink">{job.salary}</p>
          <p className="mt-0.5 text-[10px] font-medium uppercase tracking-wide text-slate-400">oylik maosh</p>
        </div>
        {(user?.role === "admin" || user?.role === "student" || !user) && (
          <button onClick={onApply} className="btn-primary w-full sm:w-auto">
            {user?.role === "admin" ? "Imkoniyatlarni ko‘rish" : user?.role === "student" ? "Ariza topshirish" : "Kirish"} <ArrowRight size={15} />
          </button>
        )}
      </div>
    </article>
  );
}

function AuthModal({
  mode,
  onClose,
  onModeChange,
  onSignedIn,
}: {
  mode: "login" | "register";
  onClose: () => void;
  onModeChange: (mode: "login" | "register") => void;
  onSignedIn: (user: User) => void;
}) {
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [role, setRole] = useState<"student" | "employer" | "">("");
  const [language, setLanguage] = useState("");
  const [level, setLevel] = useState("");
  const [busy, setBusy] = useState(false);
  const [localError, setLocalError] = useState("");

  const submit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (mode === "register" && (!language || !level)) {
      setLocalError("Iltimos, til va darajani tanlang");
      return;
    }
    if (mode === "register" && !role) {
      setLocalError("Iltimos, hisob turini tanlang");
      return;
    }
    setBusy(true);
    setLocalError("");
    try {
      const account =
        mode === "login"
          ? await api.login(email, password)
          : await api.register({
              full_name: fullName,
              email,
              password,
              role: role === "employer" ? "employer" : "student",
              language,
              level,
            });
      onSignedIn(account);
    } catch (issue) {
      setLocalError(issue instanceof Error ? issue.message : "So‘rov bajarilmadi.");
    } finally {
      setBusy(false);
    }
  };

  const demoAccounts = [
    { title: "Talaba", email: "madina@student.uz", password: "Talaba123!", icon: GraduationCap },
    { title: "Ish beruvchi", email: "hr@zamintravel.uz", password: "Ish123!", icon: BriefcaseBusiness },
    { title: "Admin", email: "admin@careerbridge.uz", password: "Admin123!", icon: ShieldCheck },
  ];

  return (
    <div className="modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <section role="dialog" aria-modal="true" aria-labelledby="auth-title" className="modal-card max-h-[92vh] overflow-y-auto sm:max-w-[480px]">
        <div className="flex items-start justify-between">
          <div>
            <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-brand-50 text-brand-600"><LogIn size={19} /></span>
            <h2 id="auth-title" className="font-display mt-4 text-2xl font-extrabold tracking-tight text-ink">{mode === "login" ? "Hisobingizga kiring" : "Hisob yarating"}</h2>
            <p className="mt-1 text-sm text-slate-500">{mode === "login" ? "Career Bridge imkoniyatlarini davom ettiring." : "Yangi imkoniyatlar sari ilk qadamni qo‘ying."}</p>
          </div>
          <button className="icon-btn" onClick={onClose} aria-label="Yopish"><X size={19} /></button>
        </div>

        <div className="mt-5 grid grid-cols-2 rounded-xl bg-slate-100 p-1">
          <button onClick={() => { onModeChange("login"); setLocalError(""); }} className={`rounded-lg py-2.5 text-sm font-bold transition ${mode === "login" ? "bg-white text-brand-700 shadow-sm" : "text-slate-500"}`}>Kirish</button>
          <button onClick={() => { onModeChange("register"); setLocalError(""); }} className={`rounded-lg py-2.5 text-sm font-bold transition ${mode === "register" ? "bg-white text-brand-700 shadow-sm" : "text-slate-500"}`}>Ro‘yxatdan o‘tish</button>
        </div>

        <form className="mt-5 space-y-3.5" onSubmit={(event) => void submit(event)}>
          {mode === "register" && (
            <>
              <label className="form-label">To‘liq ism
                <input required minLength={2} value={fullName} onChange={(event) => setFullName(event.target.value)} className="form-input" placeholder="Ism Familiya" />
              </label>
              <label className="form-label">Hisob turi
                <select value={role} onChange={(event) => setRole(event.target.value as "student" | "employer" | "")} className="form-input">
                  <option value="" disabled>Tanlang</option>
                  <option value="student">Talaba</option><option value="employer">Ish beruvchi</option>
                </select>
              </label>
              <div className="grid grid-cols-2 gap-3">
                <label className="form-label">Til
                  <select value={language} onChange={(event) => setLanguage(event.target.value)} className="form-input">
                    <option value="" disabled>Tanlang</option>
                    <option>Ingliz tili</option><option>Rus tili</option><option>Nemis tili</option><option>Koreys tili</option>
                  </select>
                </label>
                <label className="form-label">Daraja
                  <select value={level} onChange={(event) => setLevel(event.target.value)} className="form-input">
                    <option value="" disabled>Tanlang</option>
                    <option>A1</option><option>A2</option><option>B1</option><option>B2</option><option>C1</option><option>C2</option>
                  </select>
                </label>
              </div>
            </>
          )}
          <label className="form-label">Elektron pochta
            <input required type="email" autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} className="form-input" placeholder="siz@example.com" />
          </label>
          <label className="form-label">Parol
            <span className="relative mt-1.5 block">
              <input required minLength={mode === "register" ? 8 : undefined} type={showPassword ? "text" : "password"} autoComplete={mode === "login" ? "current-password" : "new-password"} value={password} onChange={(event) => setPassword(event.target.value)} className="form-input !mt-0 pr-11" placeholder="Kamida 8 ta belgi" />
              <button
                type="button"
                onClick={() => setShowPassword((visible) => !visible)}
                className="absolute inset-y-0 right-0 flex w-11 items-center justify-center text-slate-400 transition hover:text-brand-600"
                aria-label={showPassword ? "Parolni yashirish" : "Parolni ko‘rsatish"}
              >
                {showPassword ? <EyeOff size={17} /> : <Eye size={17} />}
              </button>
            </span>
          </label>
          {localError && <p role="alert" className="rounded-xl bg-rose-50 px-3 py-2.5 text-xs font-medium text-rose-700">{localError}</p>}
          <button type="submit" disabled={busy} className="btn-primary w-full !py-3 disabled:cursor-not-allowed disabled:opacity-60">
            {busy ? "Kuting..." : mode === "login" ? "Kirish" : "Hisob yaratish"} <ArrowRight size={16} />
          </button>
        </form>

        {mode === "login" && (
          <div className="mt-5 rounded-2xl border border-indigo-100 bg-indigo-50/60 p-4">
            <p className="flex items-center gap-2 text-[11px] font-extrabold uppercase tracking-[0.1em] text-indigo-800"><ShieldCheck size={14} /> Himoyada sinash uchun test akkauntlar</p>
            <div className="mt-3 space-y-2">
              {demoAccounts.map(({ title, email: demoEmail, password: demoPassword, icon: Icon }) => (
                <button key={title} onClick={() => { setEmail(demoEmail); setPassword(demoPassword); }} className="flex w-full items-center justify-between rounded-xl bg-white px-3 py-2.5 text-left transition hover:bg-indigo-100/70">
                  <span className="flex min-w-0 items-center gap-2.5"><Icon size={15} className="shrink-0 text-brand-600" /><span className="min-w-0"><span className="block text-xs font-bold text-slate-700">{title}</span><span className="mt-0.5 block truncate text-[10px] text-slate-500">{demoEmail}</span></span></span>
                  <span className="ml-3 shrink-0 rounded-md bg-indigo-50 px-2 py-1 text-[10px] font-bold text-indigo-700">Parol: {demoPassword}</span>
                </button>
              ))}
            </div>
            <p className="mt-2 text-[10px] leading-5 text-slate-500">Tanlangach, login maydonlari avtomatik to‘ldiriladi.</p>
          </div>
        )}
      </section>
    </div>
  );
}

function StudentDashboard({ applications, jobs }: { applications: Application[]; jobs: Job[] }) {
  const jobMap = new Map(jobs.map((job) => [job.id, job]));
  return (
    <div className="rounded-3xl border border-slate-200/80 bg-white p-5 shadow-sm sm:p-7">
      <div className="mb-5 flex items-center justify-between border-b border-slate-100 pb-4">
        <div><h3 className="font-display font-extrabold text-ink">Mening arizalarim</h3><p className="mt-1 text-xs text-slate-400">Yuborgan arizalaringiz holati</p></div>
        <span className="rounded-full bg-brand-50 px-3 py-1.5 text-xs font-bold text-brand-700">{applications.length} ta ariza</span>
      </div>
      {applications.length === 0 ? (
        <EmptyDashboard icon={GraduationCap} title="Hozircha arizalar yo‘q" text="Sizga mos vakansiyani topib, birinchi arizangizni yuboring." />
      ) : (
        <div className="divide-y divide-slate-100">
          {applications.map((application) => {
            const job = jobMap.get(application.job_id);
            return (
              <div key={application.id} className="flex flex-col justify-between gap-3 py-4 first:pt-0 last:pb-0 sm:flex-row sm:items-center">
                <div>
                  <p className="font-bold text-ink">{job?.title ?? `Vakansiya #${application.job_id}`}</p>
                  <p className="mt-1 text-xs text-slate-500">{job?.company_name ?? "Kompaniya"}{application.message ? ` · ${application.message}` : ""}</p>
                </div>
                <StatusBadge status={application.status} />
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

function EmployerDashboard({
  applications,
  jobs,
  onStatusChange,
  onAddJob,
  onOpenApplicant,
}: {
  applications: Application[];
  jobs: Job[];
  onStatusChange: (id: number, status: "accepted" | "rejected") => void;
  onAddJob: () => void;
  onOpenApplicant: (application: Application) => void;
}) {
  const jobMap = new Map(jobs.map((job) => [job.id, job]));
  return (
    <div className="grid gap-5 lg:grid-cols-[0.8fr_1.2fr]">
      <div className="rounded-3xl border border-slate-200/80 bg-white p-6 shadow-sm">
        <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-indigo-50 text-brand-600"><BriefcaseBusiness size={20} /></span>
        <h3 className="font-display mt-4 text-lg font-extrabold text-ink">Vakansiyalaringiz</h3>
        <p className="mt-1 text-sm text-slate-500">Faol e’lonlar soni: <strong className="text-ink">{jobs.length}</strong></p>
        <button onClick={onAddJob} className="btn-primary mt-5 w-full"><Plus size={17} /> Yangi vakansiya qo‘shish</button>
        {jobs.length > 0 && <div className="mt-5 space-y-2.5">{jobs.map((job) => <div key={job.id} className="rounded-xl bg-slate-50 p-3"><p className="text-sm font-bold text-slate-700">{job.title}</p><p className="mt-1 text-xs text-slate-400">{job.category} · {job.language_required}</p></div>)}</div>}
      </div>
      <div className="rounded-3xl border border-slate-200/80 bg-white p-6 shadow-sm">
        <div className="mb-5 flex items-center justify-between"><div><h3 className="font-display font-extrabold text-ink">Kelgan arizalar</h3><p className="mt-1 text-xs text-slate-400">Vakansiyalaringizga yuborilgan arizalar</p></div><span className="rounded-full bg-brand-50 px-3 py-1.5 text-xs font-bold text-brand-700">{applications.length} ta</span></div>
        {applications.length === 0 ? (
          <EmptyDashboard icon={CircleHelp} title="Arizalar hozircha yo‘q" text="Vakansiyangizga ariza kelishi bilan shu yerda ko‘rinadi." />
        ) : (
          <div className="space-y-3">
            {applications.map((application) => {
              const job = jobMap.get(application.job_id);
              return (
                <div key={application.id} className="rounded-2xl border border-slate-100 p-4">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="flex min-w-0 items-center gap-3">
                      <SecureImage fileUrl={application.student_profile.avatar_url} className="h-10 w-10 rounded-xl object-cover" alt="Talaba rasmi" />
                      <div className="min-w-0"><p className="font-bold text-ink">{job?.title ?? `Vakansiya #${application.job_id}`}</p><p className="mt-1 truncate text-xs text-slate-500">{application.student_profile.full_name} · {application.student_profile.email}</p></div>
                    </div>
                    <StatusBadge status={application.status} />
                  </div>
                  {application.languages.length > 0 && <div className="mt-3 flex flex-wrap gap-2">{application.languages.map((language) => <span key={`${language.language}-${language.level}`} className="rounded-lg bg-indigo-50 px-2.5 py-1 text-[11px] font-semibold text-indigo-700">{language.language} · {language.level}</span>)}</div>}
                  {(application.cover_letter || application.message) && <p className="mt-3 whitespace-pre-wrap text-sm leading-6 text-slate-600">{application.cover_letter || application.message}</p>}
                  <div className="mt-3 flex flex-wrap gap-2">
                    <button onClick={() => onOpenApplicant(application)} className="file-action">Talaba profili</button>
                    {application.attachment_url && <SecureFileActions fileUrl={application.attachment_url} filename={application.attachment_name ?? "Ariza fayli"} />}
                  </div>
                  {application.status === "pending" && <div className="mt-3 flex gap-2"><button onClick={() => onStatusChange(application.id, "accepted")} className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-50 px-3 py-2 text-xs font-bold text-emerald-700 transition hover:bg-emerald-100"><Check size={14} /> Qabul qilish</button><button onClick={() => onStatusChange(application.id, "rejected")} className="inline-flex items-center gap-1.5 rounded-lg bg-rose-50 px-3 py-2 text-xs font-bold text-rose-700 transition hover:bg-rose-100"><X size={14} /> Rad etish</button></div>}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}

function AdminDashboard({ stats }: { stats: Stats | null }) {
  const cards = [
    { label: "Jami talabalar", value: stats?.students ?? 0, icon: GraduationCap, accent: "bg-blue-50 text-blue-700", hint: "Ro‘yxatdan o‘tgan talabalar" },
    { label: "Jami vakansiyalar", value: stats?.jobs ?? 0, icon: BriefcaseBusiness, accent: "bg-violet-50 text-violet-700", hint: "E’lon qilingan ishlar" },
    { label: "Ishga joylashganlar", value: stats?.accepted_applications ?? 0, icon: CheckCircle2, accent: "bg-emerald-50 text-emerald-700", hint: "Qabul qilingan arizalar" },
    { label: "Tasdiqlangan daromad", value: money(stats?.accepted_revenue ?? 0), icon: Wallet, accent: "bg-amber-50 text-amber-700", hint: "Qabul qilingan arizalardan", isMoney: true },
    { label: "Kutilayotgan daromad", value: money(stats?.pending_revenue ?? 0), icon: FileText, accent: "bg-orange-50 text-orange-700", hint: "Pending arizalar tasdiqlansa", isMoney: true },
    { label: "O‘rtacha moslik", value: `${stats?.avg_match_rate ?? 0}%`, icon: Target, accent: "bg-cyan-50 text-cyan-700", hint: "Til va daraja mezonlari bo‘yicha" },
  ];
  return (
    <div>
      <div className="mb-5 rounded-2xl border border-indigo-100 bg-indigo-50/60 p-4 text-sm text-indigo-900"><ShieldCheck size={17} className="mr-2 inline text-brand-600" /> Platforma faoliyati bo‘yicha umumiy ko‘rsatkichlar.</div>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {cards.map(({ label, value, icon: Icon, accent, hint, isMoney }) => (
          <article key={label} className="rounded-3xl border border-slate-200/80 bg-white p-5 shadow-sm transition hover:shadow-card">
            <div className="flex items-start justify-between"><span className={`flex h-11 w-11 items-center justify-center rounded-2xl ${accent}`}><Icon size={21} /></span><span className="rounded-full bg-slate-50 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">JAMI</span></div>
            <p className={`font-display mt-5 font-extrabold tracking-tight text-ink ${isMoney ? "text-xl" : "text-3xl"}`}>{value}</p>
            <p className="mt-1 text-sm font-bold text-slate-700">{label}</p>
            <p className="mt-1 text-xs text-slate-400">{hint}</p>
          </article>
        ))}
      </div>
      <div className="mt-5 rounded-3xl border border-slate-200/80 bg-white p-5 shadow-sm sm:p-6">
        <h3 className="font-display font-extrabold text-ink">Daromad kompaniyalar kesimida</h3>
        <p className="mt-1 text-xs text-slate-400">Tasdiqlangan tushum va kutilayotgan xizmat haqlari</p>
        {stats?.company_revenue.length ? (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[560px] text-left text-sm">
              <thead className="text-[11px] uppercase tracking-wide text-slate-400"><tr><th className="pb-3 font-bold">Kompaniya</th><th className="pb-3 font-bold">Ishga joylashgan</th><th className="pb-3 font-bold">Daromad</th><th className="pb-3 font-bold">Kutilmoqda</th></tr></thead>
              <tbody className="divide-y divide-slate-100">{stats.company_revenue.map((company) => <tr key={company.company_name}><td className="py-3 font-bold text-slate-700">{company.company_name}</td><td className="py-3 text-slate-600">{company.accepted_applications}</td><td className="py-3 font-semibold text-emerald-700">{money(company.accepted_revenue)}</td><td className="py-3 text-amber-700">{money(company.pending_revenue)}</td></tr>)}</tbody>
            </table>
          </div>
        ) : <p className="mt-4 rounded-xl bg-slate-50 p-4 text-sm text-slate-400">Kompaniyalar bo‘yicha ariza ma’lumoti yo‘q.</p>}
      </div>
    </div>
  );
}

function ApplyModal({
  job,
  onClose,
  onSubmit,
}: {
  job: Job;
  onClose: () => void;
  onSubmit: (draft: { languages: LanguageLevel[]; cover_letter: string; file?: File }) => Promise<void>;
}) {
  const [languages, setLanguages] = useState<LanguageLevel[]>([
    {
      language: "",
      level: "",
    },
  ]);
  const [coverLetter, setCoverLetter] = useState("");
  const [file, setFile] = useState<File>();
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState("");
  const levelRank = ["A1", "A2", "B1", "B2", "C1", "C2"];
  const normalizedRequiredLanguage = job.language_required.toLowerCase().replace(/\s+tili$/i, "").trim();
  const matchingLanguage = languages.some(
    (item) => item.language.toLowerCase().replace(/\s+tili$/i, "").trim() === normalizedRequiredLanguage,
  );
  const matchingLevel = languages.some(
    (item) => item.language.toLowerCase().replace(/\s+tili$/i, "").trim() === normalizedRequiredLanguage
      && levelRank.indexOf(item.level.toUpperCase()) >= levelRank.indexOf(job.level_required.toUpperCase()),
  );
  const matchRate = Math.round(((Number(matchingLanguage) + Number(matchingLevel)) / 2) * 100);

  const submit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (languages.some((item) => !item.language || !item.level)) {
      setFormError("Iltimos, til va darajani tanlang");
      return;
    }
    setFormError("");
    setBusy(true);
    try {
      await onSubmit({ languages, cover_letter: coverLetter, file });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <section role="dialog" aria-modal="true" aria-labelledby="apply-title" className="modal-card max-h-[92vh] overflow-y-auto sm:max-w-[600px]">
        <div className="flex items-start justify-between"><div><span className="text-xs font-bold uppercase tracking-wider text-brand-600">{job.company_name}</span><h2 id="apply-title" className="font-display mt-1 text-xl font-extrabold text-ink">{job.title}</h2></div><button className="icon-btn" onClick={onClose} aria-label="Yopish"><X size={19} /></button></div>
        <p className="mt-2 text-sm text-slate-500">Arizangizni to‘ldiring va til ko‘nikmalaringizni ko‘rsating.</p>
        <div className={`mt-4 rounded-2xl border p-4 ${matchRate >= 75 ? "border-emerald-200 bg-emerald-50" : matchRate >= 50 ? "border-amber-200 bg-amber-50" : "border-slate-200 bg-slate-50"}`}>
          <div className="flex items-center justify-between"><p className="text-xs font-extrabold uppercase tracking-wide text-slate-600">Vakansiyaga moslik</p><p className="font-display text-xl font-extrabold text-ink">{matchRate}%</p></div>
          <p className="mt-1 text-xs text-slate-500">Talab: {job.language_required} · {job.level_required}. Moslik til va daraja bo‘yicha hisoblanadi.</p>
        </div>
        <form onSubmit={(event) => void submit(event)} className="mt-5 space-y-4">
          <div>
            <div className="mb-2 flex items-center justify-between"><label className="form-label">Til ko‘nikmalari</label><button type="button" onClick={() => setLanguages((items) => [...items, { language: "", level: "" }])} className="text-xs font-bold text-brand-600">+ Til qo‘shish</button></div>
            <div className="space-y-2">
              {languages.map((item, index) => (
                <div key={index} className="grid grid-cols-[1fr_100px_36px] gap-2">
                  <select value={item.language} onChange={(event) => setLanguages((items) => items.map((current, position) => position === index ? { ...current, language: event.target.value } : current))} className="form-input !mt-0">
                    <option value="" disabled>Tanlang</option><option>Ingliz</option><option>Rus</option><option>Nemis</option><option>Koreys</option><option>O‘zbek</option><option>Fransuz</option><option>Boshqa</option>
                  </select>
                  <select value={item.level} onChange={(event) => setLanguages((items) => items.map((current, position) => position === index ? { ...current, level: event.target.value } : current))} className="form-input !mt-0">
                    <option value="" disabled>Tanlang</option>{levelRank.map((level) => <option key={level}>{level}</option>)}
                  </select>
                  <button type="button" disabled={languages.length === 1} onClick={() => setLanguages((items) => items.filter((_, position) => position !== index))} className="icon-btn border border-slate-200 disabled:opacity-30" aria-label="Tilni o‘chirish"><X size={15} /></button>
                </div>
              ))}
            </div>
          </div>
          {formError && <p role="alert" className="rounded-xl bg-rose-50 px-3 py-2.5 text-xs font-medium text-rose-700">{formError}</p>}
          <label className="form-label">Izoh yoki cover letter
            <textarea value={coverLetter} onChange={(event) => setCoverLetter(event.target.value)} rows={4} maxLength={5000} className="form-input resize-none" placeholder="Nima uchun ushbu vakansiyaga mos ekaningizni yozing..." />
          </label>
          <label className="form-label">Arizaga fayl biriktirish (ixtiyoriy)
            <input type="file" accept=".pdf,.docx,.png,.jpg,.jpeg" onChange={(event) => setFile(event.target.files?.[0])} className="form-input file:mr-2 file:border-0 file:bg-transparent file:text-xs file:font-bold file:text-brand-700" />
          </label>
          {file && <p className="text-xs font-semibold text-slate-500">{file.name} · {(file.size / 1024 / 1024).toFixed(2)} MB</p>}
          <div className="flex justify-end gap-3"><button type="button" onClick={onClose} className="btn-outline">Bekor qilish</button><button disabled={busy} className="btn-primary disabled:opacity-60">{busy ? "Yuborilmoqda..." : "Ariza yuborish"} <ArrowRight size={15} /></button></div>
        </form>
      </section>
    </div>
  );
}

function JobModal({
  employer,
  onClose,
  onSubmit,
}: {
  employer: User;
  onClose: () => void;
  onSubmit: (payload: Omit<Job, "id">) => Promise<void>;
}) {
  const [title, setTitle] = useState("");
  const [company, setCompany] = useState(employer.full_name);
  const [category, setCategory] = useState<JobCategory | "">("");
  const [language, setLanguage] = useState("");
  const [level, setLevel] = useState("");
  const [salary, setSalary] = useState("");
  const [fee, setFee] = useState("");
  const [description, setDescription] = useState("");
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState("");

  const submit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!language || !level) {
      setFormError("Iltimos, til va darajani tanlang");
      return;
    }
    if (!category) {
      setFormError("Iltimos, sohani tanlang");
      return;
    }
    setFormError("");
    setBusy(true);
    try {
      await onSubmit({
        title,
        company_name: company,
        category,
        language_required: language,
        level_required: level,
        salary,
        description,
        placement_fee: Number(fee),
        employer_id: employer.id,
      });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <section role="dialog" aria-modal="true" aria-labelledby="job-form-title" className="modal-card max-h-[92vh] overflow-y-auto sm:max-w-[620px]">
        <div className="flex items-start justify-between"><div><span className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-50 text-brand-600"><Plus size={20} /></span><h2 id="job-form-title" className="font-display mt-3 text-xl font-extrabold text-ink">Yangi vakansiya</h2><p className="mt-1 text-sm text-slate-500">Talabalar uchun ish imkoniyatini e’lon qiling.</p></div><button className="icon-btn" onClick={onClose} aria-label="Yopish"><X size={19} /></button></div>
        <form onSubmit={(event) => void submit(event)} className="mt-5 grid gap-3.5 sm:grid-cols-2">
          <label className="form-label sm:col-span-2">Lavozim nomi<input required minLength={2} maxLength={200} value={title} onChange={(event) => setTitle(event.target.value)} className="form-input" placeholder="Masalan, Ingliz tili tarjimoni" /></label>
          <label className="form-label">Kompaniya nomi<input required value={company} onChange={(event) => setCompany(event.target.value)} className="form-input" placeholder="Kompaniya" /></label>
          <label className="form-label">Soha<select value={category} onChange={(event) => setCategory(event.target.value as JobCategory | "")} className="form-input"><option value="" disabled>Tanlang</option>{categoryOptions.filter(Boolean).map((value) => <option key={value} value={value}>{value}</option>)}</select></label>
          <label className="form-label">Kerakli til<select value={language} onChange={(event) => setLanguage(event.target.value)} className="form-input"><option value="" disabled>Tanlang</option><option>Ingliz tili</option><option>Rus tili</option><option>Nemis tili</option><option>Koreys tili</option><option>O‘zbek tili</option></select></label>
          <label className="form-label">Til darajasi<select value={level} onChange={(event) => setLevel(event.target.value)} className="form-input"><option value="" disabled>Tanlang</option><option>A1</option><option>A2</option><option>B1</option><option>B2</option><option>C1</option><option>C2</option></select></label>
          <label className="form-label">Maosh<input required value={salary} onChange={(event) => setSalary(event.target.value)} className="form-input" placeholder="Masalan, 5 000 000 so‘m" /></label>
          <label className="form-label">Joylashtirish to‘lovi (so‘m)<input required type="number" min="0" step="1000" value={fee} onChange={(event) => setFee(event.target.value)} className="form-input" placeholder="350000" /></label>
          <label className="form-label sm:col-span-2">Ish haqida batafsil<textarea required value={description} onChange={(event) => setDescription(event.target.value)} rows={4} className="form-input resize-none" placeholder="Vazifalar va talablar haqida yozing..." /></label>
          {formError && <p role="alert" className="rounded-xl bg-rose-50 px-3 py-2.5 text-xs font-medium text-rose-700 sm:col-span-2">{formError}</p>}
          <div className="flex justify-end gap-3 pt-1 sm:col-span-2"><button type="button" onClick={onClose} className="btn-outline">Bekor qilish</button><button disabled={busy} className="btn-primary disabled:opacity-60">E’lon qilish <ArrowRight size={15} /></button></div>
        </form>
      </section>
    </div>
  );
}

function StatusBadge({ status }: { status: ApplicationStatus }) {
  const info = statusDetails[status];
  return <span className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-bold ring-1 ring-inset ${info.className}`}><span className="h-1.5 w-1.5 rounded-full bg-current" />{info.title}</span>;
}

function EmptyDashboard({
  icon: Icon,
  title,
  text,
}: {
  icon: typeof GraduationCap;
  title: string;
  text: string;
}) {
  return <div className="rounded-2xl border border-dashed border-slate-200 bg-slate-50/60 px-5 py-10 text-center"><Icon className="mx-auto text-slate-300" size={29} /><p className="mt-3 text-sm font-bold text-slate-700">{title}</p><p className="mx-auto mt-1 max-w-sm text-xs leading-5 text-slate-400">{text}</p></div>;
}

export default App;
