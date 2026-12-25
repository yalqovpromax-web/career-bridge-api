import { useEffect, useState } from "react";
import {
  ArrowDownToLine,
  ArrowUpRight,
  FileText,
  ImagePlus,
  LoaderCircle,
  Trash2,
  UserRound,
  X,
} from "lucide-react";
import { api } from "./api";
import type {
  Application,
  ApplicationStatus,
  Job,
  ProfileFile,
  User,
  UserProfile,
} from "./types";

const levels = ["A1", "A2", "B1", "B2", "C1", "C2"];
const languages = ["Ingliz tili", "Rus tili", "Nemis tili", "Koreys tili", "O‘zbek", "O‘zbek tili"];

export function SecureImage({
  fileUrl,
  className,
  alt,
}: {
  fileUrl: string | null | undefined;
  className: string;
  alt: string;
}) {
  const [src, setSrc] = useState("");

  useEffect(() => {
    let active = true;
    let objectUrl = "";
    if (fileUrl) {
      void api
        .uploadBlob(fileUrl, true)
        .then((blob) => {
          if (!active) return;
          objectUrl = URL.createObjectURL(blob);
          setSrc(objectUrl);
        })
        .catch(() => setSrc(""));
    } else {
      setSrc("");
    }
    return () => {
      active = false;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [fileUrl]);

  return src ? (
    <img src={src} className={className} alt={alt} />
  ) : (
    <span className={`${className} flex items-center justify-center bg-indigo-50 text-brand-600`}>
      <UserRound size={22} />
    </span>
  );
}

export function SecureFileActions({
  fileUrl,
  filename,
}: {
  fileUrl: string;
  filename: string;
}) {
  const [busy, setBusy] = useState(false);

  const openFile = async () => {
    const newWindow = window.open("about:blank", "_blank");
    if (newWindow) newWindow.opener = null;
    setBusy(true);
    try {
      const blob = await api.uploadBlob(fileUrl, true);
      const objectUrl = URL.createObjectURL(blob);
      if (newWindow) newWindow.location.href = objectUrl;
      else downloadBlob(objectUrl, filename, false);
      window.setTimeout(() => URL.revokeObjectURL(objectUrl), 60_000);
    } catch (issue) {
      newWindow?.close();
      window.dispatchEvent(
        new CustomEvent("career-bridge-error", {
          detail: issue instanceof Error ? issue.message : "Fayl ochilmadi.",
        }),
      );
    } finally {
      setBusy(false);
    }
  };

  const downloadFile = async () => {
    setBusy(true);
    try {
      const blob = await api.uploadBlob(fileUrl);
      const objectUrl = URL.createObjectURL(blob);
      downloadBlob(objectUrl, filename, true);
    } catch (issue) {
      window.dispatchEvent(
        new CustomEvent("career-bridge-error", {
          detail: issue instanceof Error ? issue.message : "Fayl yuklab olinmadi.",
        }),
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex items-center gap-2">
      <button onClick={() => void openFile()} disabled={busy} className="file-action">
        {busy ? <LoaderCircle size={14} className="animate-spin" /> : <ArrowUpRight size={14} />}
        Ochish
      </button>
      <button onClick={() => void downloadFile()} disabled={busy} className="file-action">
        <ArrowDownToLine size={14} /> Yuklab olish
      </button>
    </div>
  );
}

function downloadBlob(url: string, filename: string, revoke = true) {
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.rel = "noopener";
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  if (revoke) window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

export function ProfilePage({
  user,
  onUserUpdate,
  onError,
  onNotice,
}: {
  user: User;
  onUserUpdate: (patch: Partial<User>) => void;
  onError: (message: string) => void;
  onNotice: (message: string) => void;
}) {
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [bio, setBio] = useState("");
  const [language, setLanguage] = useState("");
  const [level, setLevel] = useState("");
  const [skills, setSkills] = useState("");
  const [fileTitle, setFileTitle] = useState("");
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);

  const reload = async () => {
    try {
      const response = await api.profile();
      setProfile(response);
      setBio(response.bio ?? "");
      setLanguage(response.language ?? "");
      setLevel(response.level ?? "");
      setSkills(response.skills.join(", "));
    } catch (issue) {
      onError(issue instanceof Error ? issue.message : "Profil ma’lumotlari yuklanmadi.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void reload();
  }, [user.id]);

  const handleAvatar = async (file?: File) => {
    if (!file) return;
    if (file.size > 10 * 1024 * 1024) {
      onError("Rasm hajmi 10 MB dan oshmasligi kerak.");
      return;
    }
    setBusy(true);
    try {
      const uploaded = await api.upload(file);
      const updated = await api.updateProfile({ avatar_url: uploaded.file_url });
      setProfile(updated);
      onUserUpdate({ avatar_url: updated.avatar_url });
      onNotice("Profil rasmi yangilandi.");
    } catch (issue) {
      onError(issue instanceof Error ? issue.message : "Rasmni yuklab bo‘lmadi.");
    } finally {
      setBusy(false);
    }
  };

  const saveProfile = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!language || !level) {
      onError("Iltimos, til va darajani tanlang");
      return;
    }
    setBusy(true);
    try {
      const updated = await api.updateProfile({
        bio,
        language,
        level,
        skills: skills.split(",").map((skill) => skill.trim()).filter(Boolean),
      });
      setProfile(updated);
      setBio(updated.bio ?? "");
      setLanguage(updated.language ?? "");
      setLevel(updated.level ?? "");
      setSkills(updated.skills.join(", "));
      onUserUpdate({
        bio: updated.bio,
        language: updated.language,
        level: updated.level,
        skills_json: JSON.stringify(updated.skills),
      });
      onNotice("Profil ma’lumotlari saqlandi.");
    } catch (issue) {
      onError(issue instanceof Error ? issue.message : "Profilni saqlab bo‘lmadi.");
    } finally {
      setBusy(false);
    }
  };

  const addFile = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const input = event.currentTarget.elements.namedItem("profile-file") as HTMLInputElement | null;
    const file = input?.files?.[0];
    if (!file) {
      onError("Avval fayl tanlang.");
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      onError("Fayl hajmi 10 MB dan oshmasligi kerak.");
      return;
    }
    setBusy(true);
    try {
      const uploaded = await api.upload(file);
      await api.addProfileFile(fileTitle.trim() || uploaded.original_filename, uploaded.file_url);
      setFileTitle("");
      if (input) input.value = "";
      await reload();
      onNotice("Fayl profilingizga qo‘shildi.");
    } catch (issue) {
      onError(issue instanceof Error ? issue.message : "Faylni profilga qo‘shib bo‘lmadi.");
    } finally {
      setBusy(false);
    }
  };

  const removeFile = async (file: ProfileFile) => {
    setBusy(true);
    try {
      await api.deleteProfileFile(file.id);
      setProfile((current) =>
        current
          ? {
              ...current,
              profile_files: current.profile_files.filter((item) => item.id !== file.id),
            }
          : current,
      );
      onNotice("Profil fayli o‘chirildi.");
    } catch (issue) {
      onError(issue instanceof Error ? issue.message : "Faylni o‘chirib bo‘lmadi.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="pt-10">
      <div className="mb-7">
        <p className="mb-2 text-xs font-bold uppercase tracking-[0.16em] text-brand-600">SHAXSIY MA’LUMOTLAR</p>
        <h1 className="font-display text-3xl font-extrabold tracking-tight text-ink">Mening profilim</h1>
        <p className="mt-2 text-sm text-slate-500">Profilingizni yangilang va kerakli hujjatlarni saqlang.</p>
      </div>
      {loading ? (
        <div className="h-52 animate-pulse rounded-3xl bg-white" />
      ) : profile ? (
        <div className="grid gap-5 lg:grid-cols-[0.85fr_1.15fr]">
          <div className="rounded-3xl border border-slate-200/80 bg-white p-6 shadow-sm">
            <div className="flex items-center gap-4">
              <SecureImage fileUrl={profile.avatar_url} className="h-20 w-20 rounded-3xl object-cover" alt="Profil rasmi" />
              <div className="min-w-0">
                <h2 className="font-display truncate text-xl font-extrabold text-ink">{profile.full_name}</h2>
                <p className="mt-1 truncate text-sm text-slate-500">{profile.email}</p>
                <span className="mt-2 inline-flex rounded-full bg-indigo-50 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wide text-brand-700">{roleLabel(profile.role)}</span>
              </div>
            </div>
            <label className="btn-outline mt-5 w-full cursor-pointer">
              <ImagePlus size={16} /> {busy ? "Yuklanmoqda..." : "Avatarni yuklash"}
              <input
                type="file"
                accept="image/png,image/jpeg,.jpg,.jpeg"
                className="sr-only"
                disabled={busy}
                onChange={(event) => void handleAvatar(event.target.files?.[0])}
              />
            </label>
            <form onSubmit={(event) => void saveProfile(event)} className="mt-6 border-t border-slate-100 pt-5">
              <div className="grid grid-cols-2 gap-3">
                <label className="form-label">Til
                  <select value={language} onChange={(event) => setLanguage(event.target.value)} className="form-input">
                    <option value="" disabled>Tanlang</option>
                    {languages.map((item) => <option key={item}>{item}</option>)}
                  </select>
                </label>
                <label className="form-label">Daraja
                  <select value={level} onChange={(event) => setLevel(event.target.value)} className="form-input">
                    <option value="" disabled>Tanlang</option>
                    {levels.map((item) => <option key={item}>{item}</option>)}
                  </select>
                </label>
              </div>
              <label className="form-label">O‘zingiz haqingizda
                <textarea value={bio} onChange={(event) => setBio(event.target.value)} rows={6} maxLength={2000} className="form-input resize-none" placeholder="Tajriba, qiziqish va maqsadlaringiz haqida yozing..." />
              </label>
              <label className="form-label mt-3">Ko‘nikmalar
                <input value={skills} onChange={(event) => setSkills(event.target.value)} className="form-input" placeholder="Masalan: tarjima, muloqot, MS Office" />
                <span className="mt-1 block text-[10px] font-normal text-slate-400">Ko‘nikmalarni vergul bilan ajrating.</span>
              </label>
              <button disabled={busy} className="btn-primary mt-3 w-full disabled:opacity-60">Saqlash</button>
            </form>
          </div>

          <div className="space-y-5">
            <div className="rounded-3xl border border-slate-200/80 bg-white p-6 shadow-sm">
              <div className="mb-4 flex items-center justify-between">
                <div><h2 className="font-display font-extrabold text-ink">Ko‘nikmalar</h2><p className="mt-1 text-xs text-slate-400">Profilingizga kiritilgan ko‘nikmalar</p></div>
              </div>
              {profile.skills.length > 0 && <div className="flex flex-wrap gap-2">{profile.skills.map((skill) => <span key={skill} className="rounded-full bg-slate-100 px-3 py-1.5 text-xs font-semibold text-slate-600">{skill}</span>)}</div>}
            </div>

            <div className="rounded-3xl border border-slate-200/80 bg-white p-6 shadow-sm">
              <div className="mb-4 flex items-center justify-between">
                <div><h2 className="font-display font-extrabold text-ink">Mening fayllarim</h2><p className="mt-1 text-xs text-slate-400">PDF, DOCX, PNG yoki JPG · 10 MB gacha</p></div>
                <span className="rounded-full bg-brand-50 px-3 py-1.5 text-xs font-bold text-brand-700">{profile.profile_files.length}</span>
              </div>
              <form onSubmit={(event) => void addFile(event)} className="grid gap-3 rounded-2xl bg-slate-50 p-4 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
                <label className="form-label">Fayl nomi
                  <input value={fileTitle} onChange={(event) => setFileTitle(event.target.value)} className="form-input !bg-white" placeholder="Rezyume, portfolio..." />
                </label>
                <label className="form-label">Faylni tanlang
                  <input required name="profile-file" type="file" accept=".pdf,.docx,.png,.jpg,.jpeg" className="form-input !bg-white file:mr-2 file:border-0 file:bg-transparent file:text-xs file:font-bold file:text-brand-700" />
                </label>
                <button disabled={busy} className="btn-primary disabled:opacity-60"><ImagePlus size={15} /> Qo‘shish</button>
              </form>
              <div className="mt-4 space-y-3">
                {profile.profile_files.length === 0 ? (
                  <p className="rounded-xl border border-dashed border-slate-200 py-7 text-center text-sm text-slate-400">Hozircha fayl qo‘shilmagan.</p>
                ) : (
                  profile.profile_files.map((file) => (
                    <div key={file.id} className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-100 p-3">
                      <div className="flex min-w-0 items-center gap-3">
                        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-indigo-50 text-brand-600"><FileText size={17} /></span>
                        <div className="min-w-0"><p className="truncate text-sm font-bold text-slate-700">{file.title}</p><p className="mt-0.5 text-[10px] text-slate-400">{file.file_type} · {new Date(file.uploaded_at).toLocaleDateString("uz-UZ")}</p></div>
                      </div>
                      <div className="flex items-center gap-2">
                        <SecureFileActions fileUrl={file.file_url} filename={file.title} />
                        <button disabled={busy} onClick={() => void removeFile(file)} className="icon-btn !text-rose-500" aria-label="Faylni o‘chirish"><Trash2 size={15} /></button>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        </div>
      ) : null}
    </section>
  );
}

export function StudentProfileModal({
  application,
  onClose,
}: {
  application: Application;
  onClose: () => void;
}) {
  const profile = application.student_profile;
  return (
    <div className="modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <section role="dialog" aria-modal="true" aria-labelledby="student-profile-title" className="modal-card max-h-[92vh] overflow-y-auto sm:max-w-[600px]">
        <div className="flex items-start justify-between">
          <div className="flex items-center gap-4">
            <SecureImage fileUrl={profile.avatar_url} className="h-16 w-16 rounded-2xl object-cover" alt="Talaba rasmi" />
            <div><h2 id="student-profile-title" className="font-display text-xl font-extrabold text-ink">{profile.full_name}</h2><p className="mt-1 text-sm text-slate-500">{profile.email}</p></div>
          </div>
          <button className="icon-btn" onClick={onClose} aria-label="Yopish"><X size={19} /></button>
        </div>
        <div className="mt-5 rounded-2xl bg-slate-50 p-4"><p className="text-xs font-bold uppercase tracking-wider text-slate-400">Talaba haqida</p><p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-slate-700">{profile.bio || "Talaba hozircha profil tavsifini kiritmagan."}</p></div>
        <div className="mt-4 rounded-2xl border border-slate-100 p-4">
          <p className="text-xs font-bold uppercase tracking-wider text-slate-400">Arizada ko‘rsatilgan tillar</p>
          <div className="mt-3 flex flex-wrap gap-2">
            {application.languages.length ? application.languages.map((language) => <span key={`${language.language}-${language.level}`} className="rounded-xl bg-indigo-50 px-3 py-2 text-xs font-bold text-indigo-700">{language.language} · {language.level}</span>) : <span className="text-sm text-slate-400">Til ma’lumoti ko‘rsatilmagan.</span>}
          </div>
        </div>
        <div className="mt-4">
          <h3 className="font-display font-extrabold text-ink">Profil fayllari</h3>
          <div className="mt-3 space-y-2">
            {profile.profile_files.length ? profile.profile_files.map((file) => <ProfileFileRow key={file.id} file={file} />) : <p className="rounded-xl bg-slate-50 p-4 text-sm text-slate-400">Profilga fayl yuklanmagan.</p>}
          </div>
        </div>
      </section>
    </div>
  );
}

export function AdminOpportunityModal({
  job,
  applications,
  onClose,
  onStatusChange,
  onOpenApplicant,
}: {
  job: Job;
  applications: Application[];
  onClose: () => void;
  onStatusChange: (id: number, status: "accepted" | "rejected") => void;
  onOpenApplicant: (application: Application) => void;
}) {
  const jobApplications = applications.filter((application) => application.job_id === job.id);
  const accepted = jobApplications.filter((application) => application.status === "accepted").length;
  const pending = jobApplications.filter((application) => application.status === "pending").length;
  const exportRows = jobApplications.map((application) => ({
    ariza_id: application.id,
    talaba: application.student_profile.full_name,
    email: application.student_profile.email,
    holat: application.status,
    xizmat_haqi: job.placement_fee,
    daromad: application.status === "accepted" ? job.placement_fee : 0,
  }));
  const exportData = (format: "json" | "csv") => {
    const content =
      format === "json"
        ? JSON.stringify(
            {
              vakansiya: job,
              hisoblash: {
                formula: "Qabul qilingan arizalar soni × joylashtirish to‘lovi",
                joylashtirilganlar: accepted,
                kutilayotganlar: pending,
                daromad: accepted * job.placement_fee,
                kutilayotgan_daromad: pending * job.placement_fee,
              },
              arizalar: exportRows,
            },
            null,
            2,
          )
        : [
            "ariza_id,talaba,email,holat,xizmat_haqi,daromad",
            ...exportRows.map((row) =>
              [
                row.ariza_id,
                csvCell(row.talaba),
                csvCell(row.email),
                row.holat,
                row.xizmat_haqi,
                row.daromad,
              ].join(","),
            ),
          ].join("\r\n");
    const blob = new Blob([content], {
      type: format === "json" ? "application/json" : "text/csv;charset=utf-8",
    });
    const url = URL.createObjectURL(blob);
    downloadBlob(url, `vakansiya-${job.id}.${format}`);
  };

  return (
    <div className="modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <section role="dialog" aria-modal="true" aria-labelledby="opportunity-title" className="modal-card max-h-[92vh] overflow-y-auto sm:max-w-[720px]">
        <div className="flex items-start justify-between">
          <div><span className="rounded-full bg-indigo-50 px-3 py-1 text-[11px] font-bold text-brand-700">{job.category}</span><h2 id="opportunity-title" className="font-display mt-3 text-2xl font-extrabold text-ink">{job.title}</h2><p className="mt-1 text-sm text-slate-500">{job.company_name} · {job.language_required} · {job.level_required}</p></div>
          <button className="icon-btn" onClick={onClose} aria-label="Yopish"><X size={19} /></button>
        </div>
        <p className="mt-4 text-sm leading-6 text-slate-600">{job.description}</p>
        <div className="mt-4 grid gap-3 sm:grid-cols-3">
          <DetailMetric label="Joylashtirish haqi" value={formatMoney(job.placement_fee)} />
          <DetailMetric label="Qabul qilingan arizalar" value={String(accepted)} />
          <DetailMetric label="Kutilayotgan arizalar" value={String(pending)} />
        </div>
        <div className="mt-4 rounded-2xl border border-indigo-100 bg-indigo-50/60 p-4">
          <p className="text-xs font-extrabold uppercase tracking-wider text-indigo-900">Daromad formulasi</p>
          <p className="mt-2 text-sm text-indigo-900">Qabul qilingan arizalar × joylashtirish haqi</p>
          <p className="mt-1 font-display text-lg font-extrabold text-brand-700">{accepted} × {formatMoney(job.placement_fee)} = {formatMoney(accepted * job.placement_fee)}</p>
          <p className="mt-1 text-xs text-indigo-700">Kutilayotgan tushum: {pending} × {formatMoney(job.placement_fee)} = {formatMoney(pending * job.placement_fee)}</p>
        </div>
        <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
          <h3 className="font-display font-extrabold text-ink">Arizalar holati</h3>
          <div className="flex gap-2"><button onClick={() => exportData("csv")} className="btn-outline !px-3 !py-2 text-xs">CSV yuklab olish</button><button onClick={() => exportData("json")} className="btn-outline !px-3 !py-2 text-xs">JSON yuklab olish</button></div>
        </div>
        <div className="mt-3 space-y-2">
          {jobApplications.length ? jobApplications.map((application) => (
            <div key={application.id} className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-100 p-3">
              <div><p className="text-sm font-bold text-ink">{application.student_profile.full_name}</p><p className="mt-1 text-xs text-slate-400">Ariza #{application.id} · {statusLabel(application.status)}</p></div>
              <div className="flex flex-wrap gap-2">
                <button onClick={() => onOpenApplicant(application)} className="file-action">Talaba profili</button>
                {application.status === "pending" && <><button onClick={() => onStatusChange(application.id, "accepted")} className="file-action text-emerald-700">Qabul qilish</button><button onClick={() => onStatusChange(application.id, "rejected")} className="file-action text-rose-700">Rad etish</button></>}
              </div>
            </div>
          )) : <p className="rounded-xl bg-slate-50 p-5 text-center text-sm text-slate-400">Ushbu vakansiyaga ariza kelmagan.</p>}
        </div>
      </section>
    </div>
  );
}

function ProfileFileRow({ file }: { file: ProfileFile }) {
  const filename = /\.[a-z0-9]{2,5}$/i.test(file.title)
    ? file.title
    : `${file.title}.${file.file_type.toLowerCase()}`;
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-100 p-3">
      <div className="flex items-center gap-2.5"><span className="flex h-9 w-9 items-center justify-center rounded-xl bg-slate-50 text-brand-600"><FileText size={16} /></span><div><p className="text-sm font-bold text-slate-700">{file.title}</p><p className="text-[10px] text-slate-400">{file.file_type}</p></div></div>
      <SecureFileActions fileUrl={file.file_url} filename={filename} />
    </div>
  );
}

function DetailMetric({ label, value }: { label: string; value: string }) {
  return <div className="rounded-2xl bg-slate-50 p-4"><p className="text-[11px] font-bold text-slate-400">{label}</p><p className="font-display mt-1 text-lg font-extrabold text-ink">{value}</p></div>;
}

function roleLabel(role: User["role"]) {
  return role === "student" ? "Talaba" : role === "employer" ? "Ish beruvchi" : "Administrator";
}

function formatMoney(value: number) {
  return `${new Intl.NumberFormat("uz-UZ").format(value)} so‘m`;
}

function csvCell(value: string) {
  return `"${value.replace(/"/g, '""')}"`;
}

function statusLabel(status: ApplicationStatus) {
  return status === "accepted" ? "Qabul qilindi" : status === "rejected" ? "Rad etildi" : "Kutilmoqda";
}
