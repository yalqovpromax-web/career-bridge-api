export type UserRole = "student" | "employer" | "admin";
export type ApplicationStatus = "pending" | "accepted" | "rejected";
export type JobCategory = "Tarjima" | "Turizm" | "Ta'lim" | "Boshqa";

export interface User {
  id: number;
  full_name: string;
  email: string;
  role: UserRole;
  language: string | null;
  level: string | null;
  avatar_url?: string | null;
  bio?: string | null;
  skills_json?: string;
  access_token: string;
}

export interface ProfileFile {
  id: number;
  title: string;
  file_url: string;
  file_type: string;
  uploaded_at: string;
}

export interface UserProfile extends Omit<User, "access_token"> {
  skills: string[];
  profile_files: ProfileFile[];
}

export interface LanguageLevel {
  language: string;
  level: string;
}

export interface Job {
  id: number;
  title: string;
  company_name: string;
  category: JobCategory;
  language_required: string;
  level_required: string;
  salary: string;
  description: string;
  placement_fee: number;
  employer_id: number;
}

export interface Application {
  id: number;
  job_id: number;
  student_id: number;
  status: ApplicationStatus;
  message: string;
  languages: LanguageLevel[];
  cover_letter: string;
  attachment_url: string | null;
  attachment_name: string | null;
  student_profile: {
    id: number;
    full_name: string;
    email: string;
    avatar_url: string | null;
    bio: string | null;
    profile_files: ProfileFile[];
  };
}

export interface Stats {
  students: number;
  jobs: number;
  accepted_applications: number;
  placement_fee_revenue: number;
  pending_revenue: number;
  accepted_revenue: number;
  avg_match_rate: number;
  company_revenue: Array<{
    company_name: string;
    accepted_applications: number;
    accepted_revenue: number;
    pending_revenue: number;
    total_revenue: number;
  }>;
}

export interface UploadedFile {
  file_url: string;
  original_filename: string;
  file_type: string;
  size: number;
}
