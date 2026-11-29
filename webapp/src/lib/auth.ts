import { createContext, useContext } from "react";

export type User = {
  id: number;
  full_name: string;
  phone: string;
  role: string;
  teacher_id?: number | null;
  initials?: string;
};

type AuthCtx = {
  user: User | null;
  loading: boolean;
  isTeacher: boolean;
  login: (user: User) => void;
  logout: () => void;
  refresh: () => Promise<User | null>;
};

export const AuthContext = createContext<AuthCtx | null>(null);

export function useAuth() {
  const v = useContext(AuthContext);
  if (!v) throw new Error("useAuth outside provider");
  return v;
}

export function redirectAfterLogin(user: User) {
  if (user.role === "admin") {
    window.location.href = "/admin/";
    return;
  }
  if (user.role === "teacher" || user.teacher_id) {
    window.location.href = "/espace/#/prof-espace";
    return;
  }
  window.location.href = "/espace/#/accueil";
}
