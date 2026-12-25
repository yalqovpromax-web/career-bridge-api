import type {
  Application,
  Job,
  LanguageLevel,
  ProfileFile,
  Stats,
  UploadedFile,
  User,
  UserProfile,
} from "./types";

const API_URL = (import.meta.env.VITE_API_URL || "http://127.0.0.1:8000").replace(/\/+$/, "");

function getAccessToken() {
  try {
    const savedUser = localStorage.getItem("career-bridge-user");
    return savedUser ? (JSON.parse(savedUser) as Partial<User>).access_token ?? "" : "";
  } catch {
    localStorage.removeItem("career-bridge-user");
    return "";
  }
}

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  let response: Response;
  const headers = new Headers(options.headers);
  const bodyIsFormData = options.body instanceof FormData;
  if (!bodyIsFormData && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }
  const token = getAccessToken();
  if (token) headers.set("Authorization", `Bearer ${token}`);

  try {
    response = await fetch(`${API_URL}${path}`, {
      ...options,
      headers,
    });
  } catch {
    throw new Error("Server bilan bog‘lanib bo‘lmadi. Backend ishga tushganini tekshiring.");
  }

  if (!response.ok) {
    const body = (await response.json().catch(() => null)) as
      | { detail?: string }
      | null;
    throw new Error(body?.detail ?? "So‘rovni bajarishda xatolik yuz berdi.");
  }

  if (response.status === 204) return undefined as T;
  return (await response.json()) as T;
}

export const api = {
  jobs: (language?: string, category?: string) => {
    const params = new URLSearchParams();
    if (language) params.set("language", language);
    if (category) params.set("category", category);
    const query = params.size ? `?${params.toString()}` : "";
    return request<Job[]>(`/jobs${query}`);
  },
  login: (email: string, password: string) =>
    request<User>("/login", {
      method: "POST",
      body: JSON.stringify({ email, password }),
    }),
  register: (payload: {
    full_name: string;
    email: string;
    password: string;
    role: "student" | "employer";
    language: string;
    level: string;
  }) =>
    request<User>("/register", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  applications: () => request<Application[]>("/applications"),
  apply: (payload: {
    job_id: number;
    student_id: number;
    languages: LanguageLevel[];
    cover_letter: string;
    attachment_url?: string;
    attachment_name?: string;
  }) =>
    request<Application>("/applications", {
      method: "POST",
      body: JSON.stringify({
        ...payload,
        message: payload.cover_letter,
      }),
    }),
  createJob: (payload: Omit<Job, "id">) =>
    request<Job>("/jobs", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  updateApplication: (id: number, status: "accepted" | "rejected") =>
    request<Application>(`/applications/${id}/status`, {
      method: "PATCH",
      body: JSON.stringify({ status }),
    }),
  stats: () => request<Stats>("/stats"),
  profile: () => request<UserProfile>("/users/me"),
  updateProfile: (payload: {
    avatar_url?: string | null;
    bio?: string;
    skills?: string[];
    language?: string | null;
    level?: string | null;
  }) =>
    request<UserProfile>("/users/me", {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),
  upload: (file: File) => {
    const formData = new FormData();
    formData.append("file", file);
    return request<UploadedFile>("/upload", {
      method: "POST",
      body: formData,
    });
  },
  addProfileFile: (title: string, file_url: string) =>
    request<ProfileFile>("/users/me/files", {
      method: "POST",
      body: JSON.stringify({ title, file_url }),
    }),
  deleteProfileFile: (id: number) =>
    request<void>(`/users/me/files/${id}`, { method: "DELETE" }),
  uploadBlob: async (fileUrl: string, inline = false) => {
    if (/^https?:\/\//i.test(fileUrl)) {
      const response = await fetch(fileUrl);
      if (!response.ok) {
        throw new Error("Faylni ochib bo‘lmadi yoki unga ruxsatingiz yo‘q.");
      }
      return response.blob();
    }
    const query = inline ? "?inline=true" : "";
    const response = await fetch(`${API_URL}${fileUrl}${query}`, {
      headers: getAccessToken()
        ? { Authorization: `Bearer ${getAccessToken()}` }
        : {},
    });
    if (!response.ok) {
      throw new Error("Faylni ochib bo‘lmadi yoki unga ruxsatingiz yo‘q.");
    }
    return response.blob();
  },
};
